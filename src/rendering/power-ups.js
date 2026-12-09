// Power-ups at the labyrinth's dead ends (src/simulation/dead-ends.js): slowly spinning
// wireframe solids hovering above the floor, one Platonic solid per kind, with glowing
// edges, a faint inner fill and a thin light column so they can be spotted down a corridor.
// Picking one up bursts it outward and fades it.
import * as THREE from 'three';

export const POWER_UP_LOOK=Object.freeze({
  kinds:Object.freeze({
    repair:Object.freeze({solid:'cube',color:0x5dff9a}),
    rapidFire:Object.freeze({solid:'tetrahedron',color:0xff5ad1}),
    radar:Object.freeze({solid:'octahedron',color:0xffe45c}),
    cloak:Object.freeze({solid:'icosahedron',color:0xb08cff}),
  }),
  sizeMeters:2.6, hoverMeters:3.2, bobMeters:.35, bobHz:.35, spinRadiansPerSecond:.6,
  fillOpacity:.12, columnHeightMeters:60, columnRadiusMeters:.08, columnOpacity:.07,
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
    this.kinds=Object.fromEntries(Object.entries(L.kinds).map(([kind,{solid,color}])=>{
      const geometry=solidGeometry(solid,L.sizeMeters);
      return [kind,{
        edges:new THREE.EdgesGeometry(geometry),fill:geometry,
        edgeMaterial:new THREE.LineBasicMaterial({color:new THREE.Color(color).multiplyScalar(2.2),transparent:true,toneMapped:false,fog:false}),
        fillMaterial:new THREE.MeshBasicMaterial({color,transparent:true,opacity:L.fillOpacity,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false}),
        columnMaterial:new THREE.MeshBasicMaterial({color,transparent:true,opacity:L.columnOpacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}),
      }];
    }));
    this.column=new THREE.CylinderGeometry(L.columnRadiusMeters,L.columnRadiusMeters,L.columnHeightMeters,6,1,true);
    this.column.translate(0,L.columnHeightMeters/2,0);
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
      const column=new THREE.Mesh(this.column,look.columnMaterial);
      root.add(solid,column);root.position.set(p.x,0,-p.s);
      this.group.add(root);
      this.items.push({p,root,solid,column,edgeMaterial,phase:p.id*1.7});
    }
  }
  update(run,dt,visible){
    this.sync(run.powerUps);
    this.group.visible=visible;
    if(!visible)return;
    const L=POWER_UP_LOOK,t=run.time;
    for(const item of this.items){
      const {p,root,solid,column,edgeMaterial}=item;
      const age=p.takenAt==null?null:t-p.takenAt;
      root.visible=age==null||age<L.burstSeconds;
      if(!root.visible)continue;
      solid.position.y=L.hoverMeters+Math.sin((t*L.bobHz+item.phase)*Math.PI*2)*L.bobMeters;
      solid.rotation.set(.45,t*L.spinRadiansPerSecond+item.phase,.25);
      solid.children[1].visible=age==null;
      if(age==null){solid.scale.setScalar(1);edgeMaterial.opacity=1;column.visible=true;continue;}
      // Burst: the solid swells and fades; its column goes at once.
      const f=age/L.burstSeconds;
      solid.scale.setScalar(1+(L.burstScale-1)*Math.sqrt(f));edgeMaterial.opacity=1-f;column.visible=false;
    }
  }
  clear(){
    for(const item of this.items){this.group.remove(item.root);item.edgeMaterial.dispose();}
    this.items=[];this.source=null;
  }
  dispose(){
    this.clear();this.scene.remove(this.group);this.column.dispose();
    for(const look of Object.values(this.kinds)){look.edges.dispose();look.fill.dispose();look.edgeMaterial.dispose();look.fillMaterial.dispose();look.columnMaterial.dispose();}
  }
}
