// The cloak, on whatever carries it (Clu's tank or the Recognizer he flies): it lasts until he
// attacks. Each further one picked up is another layer, and each attack takes one away.
const cloaked=v=>(v.cloakUntil??0)>0;
export const cloakLayers=v=>cloaked(v)?Math.max(1,v.cloakLayers??1):0;
export function addCloak(v){v.cloakLayers=cloakLayers(v)+1;v.cloakUntil=Infinity;}
export function spendCloak(v){
 const left=cloakLayers(v)-1;
 if(left>0)v.cloakLayers=left;else{v.cloakLayers=0;v.cloakUntil=0;}
}
