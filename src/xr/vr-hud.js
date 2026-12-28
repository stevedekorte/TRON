// The HUD inside the headset (docs/plans/vr). A headset does not show the page's
// overlays, so a small panel floats ahead of and below the viewer, fixed to the
// vehicle's heading, and mirrors what the page HUD currently shows: its visible
// meters as bars and its visible notices as text. It reads the page rather than the
// game state, so the HUD logic stays in one place (src/ui/hud-presenter.js).
// Created on the first VR frame; never used outside VR.
import * as THREE from 'three';

export const VR_HUD=Object.freeze({
  widthMeters:1,heightMeters:.5,         // panel size (about 35° wide at 1.6 m)
  aheadMeters:1.6,belowMeters:.75,tiltRadians:.4, // tilted back to face the eyes above it
  canvasWidth:1024,canvasHeight:512,
  refreshSeconds:.2,
  font:'FilmTerminal, monospace',
});

const visible=el=>!!el&&!el.closest('[hidden]')&&el.getClientRects().length>0;
const text=el=>(el?.textContent??'').replace(/\s+/g,' ').trim();
const scale=el=>{const m=/scaleX\(([-\d.]+)\)/.exec(el?.style?.transform??'');return m?Math.max(0,Math.min(1,Number(m[1]))):null;};

// The page's key hints, in the headset's terms (B acts as Start in VR; vr-mode.js).
const controllerWords=line=>line.replace(/ARROW KEYS TO FOLLOW/g,'STICK TO FOLLOW').replace(/ENTER TO RESTART/g,'B TO RESTART')
  .replace(/RETURN \/ NEW MATCH/g,'B / NEW MATCH').replace(/ARROWS \/ SPECTATE/g,'STICK / SPECTATE').replace(/ESC \/ RETURN HOME/g,'LEAVE VR / RETURN HOME');

/** What the page HUD shows now: {meters:[{label,value}], lines:[text]}. */
export function hudSnapshot(doc=document){
  const hud=doc.getElementById('hud');
  if(!visible(hud))return {meters:[],lines:[]};
  const meters=[];
  for(const box of doc.querySelectorAll('#vehicle-meters .turbo-indicator')){
    if(!visible(box)||box.id==='power-up-status')continue;
    const label=text(box.querySelector('span')),meter=box.querySelector('[role=meter]');
    const value=meter?Number(meter.getAttribute('aria-valuenow'))/Number(meter.getAttribute('aria-valuemax')||100):scale(box.querySelector('i'));
    if(label&&Number.isFinite(value))meters.push({label:label.replace(/^[^/]*\/\s*(?:[^/]*\/\s*)?/,'')||label,value:Math.max(0,Math.min(1,value))});
  }
  const lines=[];
  for(const id of ['cycle-result','cycle-controls','cycle-speed-notice','bit-question','arena-arrival-notice','power-up-status','system-warnings']){
    const el=doc.getElementById(id);if(visible(el)&&text(el))lines.push(id==='cycle-controls'?controllerWords(text(el)):text(el));
  }
  const offer=doc.getElementById('multiplayer-offer');
  if(visible(offer)){
    lines.push(text(doc.getElementById('multiplayer-offer-text')));
    const choices=[...offer.querySelectorAll('button')].filter(visible).map(b=>`${b.getAttribute('aria-pressed')==='true'?'▶ ':'  '}${text(b)}`);
    lines.push(...choices,'STICK / CHOOSE · B / SELECT');
  }
  return {meters,lines:lines.filter(Boolean)};
}

export class VrHud{
  constructor(){
    this.canvas=document.createElement('canvas');this.canvas.width=VR_HUD.canvasWidth;this.canvas.height=VR_HUD.canvasHeight;
    this.texture=new THREE.CanvasTexture(this.canvas);this.texture.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshBasicMaterial({map:this.texture,transparent:true,depthTest:false,depthWrite:false,fog:false,toneMapped:false});
    this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(VR_HUD.widthMeters,VR_HUD.heightMeters),material);
    this.mesh.name='VR HUD';this.mesh.renderOrder=10000;this.mesh.frustumCulled=false;
    this.mesh.position.set(0,-VR_HUD.belowMeters,-VR_HUD.aheadMeters);this.mesh.rotation.x=-VR_HUD.tiltRadians;
    this.key='';this.lastRead=-Infinity;
  }
  /** `parent`: the viewer rig (follows the vehicle heading, not the head). */
  update(parent,now=performance.now(),doc=document){
    if(this.mesh.parent!==parent)parent.add(this.mesh);
    if(now-this.lastRead<VR_HUD.refreshSeconds*1000)return;
    this.lastRead=now;
    const snapshot=hudSnapshot(doc),key=JSON.stringify(snapshot);
    if(key===this.key)return;
    this.key=key;this.draw(snapshot);
  }
  draw({meters,lines}){
    const c=this.canvas.getContext('2d'),W=this.canvas.width,H=this.canvas.height;
    c.clearRect(0,0,W,H);
    this.mesh.visible=meters.length+lines.length>0;
    if(!this.mesh.visible)return;
    // The panel is as tall as its content: the texture is cropped and the mesh scaled to match.
    meters=meters.slice(0,4);
    const used=Math.min(H,Math.ceil(46+meters.length*50+lines.length*48));
    c.fillStyle='rgba(2,7,16,0.72)';c.fillRect(0,0,W,used);
    c.strokeStyle='rgba(21,157,221,0.8)';c.lineWidth=3;c.strokeRect(1.5,1.5,W-3,used-3);
    this.texture.repeat.set(1,used/H);this.texture.offset.set(0,1-used/H);
    this.mesh.scale.y=used/H;
    c.textBaseline='middle';let y=46;
    for(const {label,value} of meters){
      c.font=`30px ${VR_HUD.font}`;c.fillStyle='#9fd6f2';c.fillText(label.toUpperCase(),32,y);
      c.fillStyle='rgba(21,157,221,0.25)';c.fillRect(330,y-9,W-370,18);
      c.fillStyle='#c8ecff';c.fillRect(330,y-9,(W-370)*value,18);
      y+=50;
    }
    c.font=`34px ${VR_HUD.font}`;c.fillStyle='#e8f6ff';
    for(const line of lines){
      if(y>H-30)break;
      c.fillText(line.toUpperCase().slice(0,52),32,y+6);y+=48;
    }
    this.texture.needsUpdate=true;
  }
  dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.texture.dispose();}
}
