// The MCP's shield tiles (src/simulation/mcp-shield.js): flat, frameless slabs of dark
// polished metal, as in the film. What shows in them is ray cast: each pixel follows its
// mirror ray to the chamber's wall or floor and takes the light there: broad soft glows
// between dark stretches, a small bright one by the entrance, and the wall's tall lamps
// as thin white lines. Tiles 30 degrees apart mirror places 60 degrees apart, so
// neighbours are dark and bright by turns, and change as the ring turns.
import * as T from 'three';
import {MCP_SHIELD} from '../simulation/mcp-shield.js';

export const SHIELD_TILE=Object.freeze({
 thickness:.3,
 // The chamber in the tower's frame (assets/source/models/mcp-tower/interior): metres, radians.
 wallRadius:27.3,
 lamps:Object.freeze({spacing:Math.PI/8,from:.7,halfWidth:.11,bottom:2,top:5.8}),   // none by the entrance (bearing 0)
 glowBearing:.3,             // the glows' places on the wall: here and 120 degrees to either side
 highlight:Object.freeze({bearing:.3,height:9.4,radius:2.1}),
 dark:[.008,.008,.045],bright:[.095,.11,.38],lamp:[.6,.58,.8],shine:[.34,.33,.5],
 edge:[.05,.13,.75],back:[.02,.018,.09],   // linear colours
});
const vec=a=>`vec3(${a.map(v=>v.toFixed(4)).join(',')})`,f=v=>v.toFixed(5);

/** `towerInverse`: world to the tower's frame. */
export function createShieldTileMaterial(towerInverse){
 const c=SHIELD_TILE,material=new T.MeshBasicMaterial({name:'MCP_Shield_Tile'});
 material.onBeforeCompile=shader=>{
  shader.uniforms.towerInverse={value:towerInverse};
  shader.vertexShader='uniform mat4 towerInverse;varying vec3 vTile,vTileNormal,vTileEye,vTileSide;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   mat4 toTower=towerInverse*modelMatrix;
   vTile=(toTower*vec4(position,1.)).xyz;vTileNormal=mat3(toTower)*normal;vTileSide=normal;
   vTileEye=(towerInverse*vec4(cameraPosition,1.)).xyz;`);
  shader.fragmentShader=`varying vec3 vTile,vTileNormal,vTileEye,vTileSide;
  vec3 chamberLight(vec3 from,vec3 ray){
   // To the wall, a cylinder about the beam; the polished floor carries its glow on.
   float a=max(dot(ray.xz,ray.xz),1e-5),b=dot(from.xz,ray.xz),q=dot(from.xz,from.xz)-${f(c.wallRadius**2)};
   vec3 hit=from+ray*(-b+sqrt(max(0.,b*b-a*q)))/a;
   float bearing=atan(hit.x,hit.z),height=abs(hit.y);
   float glow=.5+.5*cos(3.*(bearing-${f(c.glowBearing)}));
   glow*=glow*exp(-pow(max(0.,height-9.)/9.,2.));
   vec3 light=mix(${vec(c.dark)},${vec(c.bright)},glow);
   vec2 spot=vec2((bearing-${f(c.highlight.bearing)})*${f(c.wallRadius)},hit.y-${f(c.highlight.height)})/${f(c.highlight.radius)};
   light+=${vec(c.shine)}*exp(-dot(spot,spot));
   float lamp=(bearing-round(bearing/${f(c.lamps.spacing)})*${f(c.lamps.spacing)})*${f(c.wallRadius)};
   float blur=clamp(length(fwidth(hit.xz)),.02,1.5);   // about a pixel's width on the wall
   float line=(1.-smoothstep(${f(c.lamps.halfWidth)},${f(c.lamps.halfWidth)}+blur,abs(lamp)))*${f(c.lamps.halfWidth)}/max(${f(c.lamps.halfWidth)},blur*.5);
   line*=step(${f(c.lamps.from)},abs(bearing))*smoothstep(${f(c.lamps.bottom)}-.1,${f(c.lamps.bottom)}+.1,hit.y)*(1.-smoothstep(${f(c.lamps.top)}-.1,${f(c.lamps.top)}+.1,hit.y));
   return light+${vec(c.lamp)}*line;
  }
`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 tileNormal=normalize(vTileNormal),toTile=normalize(vTile-vTileEye);
   vec3 mirrored=chamberLight(vTile,reflect(toTile,tileNormal));
   diffuseColor.rgb=vTileSide.z>.5?mirrored:vTileSide.z<-.5?${vec(c.back)}:${vec(c.edge)};`);
 };
 material.customProgramCacheKey=()=>'mcp-shield-tile';
 return material;
}
/** One tile, centred, its face along +Z (outward). */
export function createShieldTileGeometry(){
 return new T.BoxGeometry(MCP_SHIELD.tileWidth,MCP_SHIELD.top-MCP_SHIELD.bottom,SHIELD_TILE.thickness);
}
