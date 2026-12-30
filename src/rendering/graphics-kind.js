// What kind of graphics WebGL runs on, for what is too costly to compile there.
import {softwareRenderer} from '../ui/cycle-renderer-control.js';

/** Whether WebGL runs on Direct3D (every Windows browser's default), from the renderer string and platform. */
export function direct3DRenderer(name='',userAgent=''){
  if(softwareRenderer(name))return false;
  if(/Direct3D|D3D1[01]|D3D9/i.test(name))return true;
  return /Windows/i.test(userAgent)&&!/OpenGL|Vulkan/i.test(name);
}
/** Whether the MCP tower's body may be ray-cast. Its shader (110 CSG shapes) is among the largest,
 *  and is compiled with the very first picture, before the menu. Direct3D's compiler is slowest at
 *  such shaders: most Windows graphics losses while loading (error reports, December 14–27, at
 *  85–108 s, one with no other shader compiled yet) date from after the tower came into the game.
 *  There, on software rendering, and after a loss while loading, its polygons are drawn instead.
 *  `?tower=ray` or `?tower=polygons` overrides it for comparison. */
export function tracesTower({renderer='',userAgent='',gentle=false,search=globalThis.location?.search??''}={}){
  const forced=new URLSearchParams(search).get('tower');
  if(forced==='ray'||forced==='polygons')return forced==='ray';
  return !gentle&&!softwareRenderer(renderer)&&!direct3DRenderer(renderer,userAgent);
}
