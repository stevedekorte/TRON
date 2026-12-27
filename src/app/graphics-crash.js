// Remembers that the graphics driver failed while the game was loading. Compiling every
// light-cycle shader at startup can itself bring a weak driver down, and the automatic
// reload (src/app/graphics-restore.js) then repeated the same work and the same crash:
// error reports of December 14–26 show browsers losing graphics on the loading screen
// again and again. For a while after such a loss this browser starts gently: no shader
// warm-up, no POV-Ray cycles by default, and the lowest-cost starting quality.
export const GRAPHICS_CRASH=Object.freeze({
  key:'tron.graphicsLoadCrash',
  gentleDays:7,       // days of gentle starts after a loss while loading
  blockedMinutes:60,  // min during which a missing WebGL 2 is put down to that loss
});
const defaultStorage=()=>{try{return globalThis.localStorage;}catch{return null;}};

export function rememberLoadCrash({storage=defaultStorage(),now=Date.now()}={}){
  try{storage?.setItem(GRAPHICS_CRASH.key,String(now));}catch{/* private browsing: no memory */}
}
function age(storage,now){
  try{const at=Number(storage?.getItem(GRAPHICS_CRASH.key));return at>0&&now>=at?now-at:Infinity;}catch{return Infinity;}
}
export function startGently({storage=defaultStorage(),now=Date.now()}={}){return age(storage,now)<GRAPHICS_CRASH.gentleDays*86400000;}
/** Whether WebGL is probably missing because the browser blocked it after a driver failure. */
export function recentlyBlocked({storage=defaultStorage(),now=Date.now()}={}){return age(storage,now)<GRAPHICS_CRASH.blockedMinutes*60000;}
