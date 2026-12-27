// Power-ups at the labyrinth's dead ends (src/simulation/dead-ends.js): slowly spinning
// solids hovering above the floor, one Platonic solid per kind, in the shiny black and red
// trim of Clu's tank (models.js). Picking one up bursts it outward and fades it.
import * as THREE from 'three';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {OUTLINE_DISTANCE} from './outline-distance.js';

// On radar: each power-up's own shape in green, through walls (enemies are yellow and blue).
// It dims with distance and ends where the enemies' outlines do, and never looks smaller
// than `minAngle`, so its shape can be made out from far away.
export const RADAR_MARK=Object.freeze({color:0x10ff50,widthPixels:1.5,minAngle:.038});
/** The mark's size (of the solid's own) and brightness at a distance; null beyond radar range. */
export function radarMark(distance,{fullMeters,cutoffMeters,farBrightness}=OUTLINE_DISTANCE){
  if(distance>cutoffMeters)return null;
  return {scale:Math.max(1,distance*RADAR_MARK.minAngle/POWER_UP_LOOK.sizeMeters),
    opacity:1-(1-farBrightness)*THREE.MathUtils.smoothstep(distance,fullMeters,cutoffMeters)};
}

export const POWER_UP_LOOK=Object.freeze({
  kinds:Object.freeze({
    repair:Object.freeze({solid:'cube'}),
    rapidFire:Object.freeze({solid:'tetrahedron'}),
    radar:Object.freeze({solid:'octahedron'}),
    cloak:Object.freeze({solid:'icosahedron'}),
  }),
  // Clu's tank: Upper_Body_Black and its Red_Emission trim (models.js).
  bodyColor:0x070b10, bodySpecular:0x7ed9f2, bodyShininess:48, edgeColor:0xa32619,
  sizeMeters:2.6, hoverMeters:3.2, bobMeters:.35, bobHz:.35, spinRadiansPerSecond:.6,
  burstSeconds:.7, burstScale:3.2,
});

function solidGeometry(solid,size){
  if(solid==='cube')return new THREE.BoxGeometry(size*.8,size*.8,size*.8);
  if(solid==='tetrahedron')return new THREE.TetrahedronGeometry(size*.75);
  if(solid==='octahedron')return new THREE.OctahedronGeometry(size*.7);
  return new THREE.IcosahedronGeometry(size*.62);
}

export class PowerUps{
  constructor(scene){
    this.scene=scene;this.group=new THREE.Group();this.group.name='Power-ups';scene.add(this.group);
    this.items=[];this.source=null;
    const L=POWER_UP_LOOK;
    this.kinds=Object.fromEntries(Object.entries(L.kinds).map(([kind,{solid}])=>{
      const geometry=solidGeometry(solid,L.sizeMeters);
      const edges=new THREE.EdgesGeometry(geometry);
      return [kind,{
        edges,fill:geometry,markEdges:new LineSegmentsGeometry().fromEdgesGeometry(edges),
        edgeMaterial:new THREE.LineBasicMaterial({color:L.edgeColor,transparent:true}),
        // Pushed back a little so the trim on its edges never flickers against the faces.
        fillMaterial:new THREE.MeshPhongMaterial({color:L.bodyColor,specular:L.bodySpecular,shininess:L.bodyShininess,flatShading:true,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}),
      }];
    }));
  }
  /** Rebuilds the meshes when a new run brings new power-ups. */
  sync(powerUps){
    if(this.source===powerUps)return;
    this.clear();this.source=powerUps;
    for(const p of powerUps??[]){
      const look=this.kinds[p.kind];if(!look)continue;
      const root=new THREE.Group(),solid=new THREE.Group();
      // Each item owns its edge material so its burst can fade alone.
      const edgeMaterial=look.edgeMaterial.clone();
      solid.add(new THREE.LineSegments(look.edges,edgeMaterial),new THREE.Mesh(look.fill,look.fillMaterial));
      const mark=new LineSegments2(look.markEdges,new LineMaterial({color:RADAR_MARK.color,linewidth:RADAR_MARK.widthPixels,transparent:true,depthTest:false,depthWrite:false,fog:false}));
      mark.name='Radar mark';mark.renderOrder=20;mark.visible=false;solid.add(mark);
      root.add(solid);root.position.set(p.x,p.y??0,-p.s);   // y: on top of the walls (levels/high-road.js)
      this.group.add(root);
      this.items.push({p,root,solid,mark,edgeMaterial,phase:p.id*1.7});
    }
  }
  /** `radarFrom`: the camera's position while Clu's vehicle has radar. */
  update(run,dt,visible,radarFrom=null){
    this.sync(run.powerUps);
    this.group.visible=visible;
    if(!visible)return;
    const L=POWER_UP_LOOK,t=run.time;
    for(const item of this.items){
      const {p,root,solid,mark,edgeMaterial}=item;
      const age=p.takenAt==null?null:t-p.takenAt;
      root.visible=age==null||age<L.burstSeconds;
      if(!root.visible)continue;
      solid.position.y=L.hoverMeters+Math.sin((t*L.bobHz+item.phase)*Math.PI*2)*L.bobMeters;
      solid.rotation.set(.45,t*L.spinRadiansPerSecond+item.phase,.25);
      solid.children[1].visible=age==null;
      const seen=radarFrom&&age==null?radarMark(Math.hypot(p.x-radarFrom.x,root.position.y+solid.position.y-radarFrom.y,-p.s-radarFrom.z)):null;
      mark.visible=!!seen;
      if(seen){mark.scale.setScalar(seen.scale);mark.material.opacity=seen.opacity;}
      if(age==null){solid.scale.setScalar(1);edgeMaterial.opacity=1;continue;}
      // Burst: the solid swells and fades.
      const f=age/L.burstSeconds;
      solid.scale.setScalar(1+(L.burstScale-1)*Math.sqrt(f));edgeMaterial.opacity=1-f;
    }
  }
  clear(){
    for(const item of this.items){this.group.remove(item.root);item.edgeMaterial.dispose();item.mark.material.dispose();}
    this.items=[];this.source=null;
  }
  dispose(){
    this.clear();this.scene.remove(this.group);
    for(const look of Object.values(this.kinds)){look.edges.dispose();look.markEdges.dispose();look.fill.dispose();look.edgeMaterial.dispose();look.fillMaterial.dispose();}
  }
}
