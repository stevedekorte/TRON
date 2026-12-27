// Best-effort crash reporting. Production builds send a small, anonymous
// report of uncaught errors, unhandled rejections, error-screen failures and
// graphics-context losses to the relay Worker (POST /api/errors). Reports never
// include page content, input, or user identity; the Worker stores no IP.
// Browsers opted out of analytics (?analytics=off) send nothing.
export const ERROR_REPORTING=Object.freeze({
  maxReportsPerPage:5,      // count
  maxMessageChars:500,      // characters
  maxStackChars:4000,       // characters
  maxMetricsChars:4000,     // characters of performance metrics JSON
  path:'/api/errors',
});
import {injectedScriptError} from '../../shared/error-noise.js';

const KINDS=new Set(['error','rejection','failure','context-lost','performance']);
const sent=new Set();
let count=0,contextProvider=null,installed=false,gpu;

const clip=(value,limit)=>String(value??'').slice(0,limit);
export function optedOut(){
  try{return new URLSearchParams(location.search).get('analytics')==='off'||!!localStorage.getItem('colvmn:no-analytics');}
  catch{return false;}
}
function endpoint(){
  const base=(import.meta.env?.VITE_ERROR_API_BASE||import.meta.env?.VITE_JEV_API_BASE||'').replace(/\/$/,'');
  return base?base+ERROR_REPORTING.path:'';
}
/** GPU strings help separate driver faults from game bugs. Cached; never throws. */
export function describeGpu(renderer){
  if(gpu!==undefined)return gpu;
  try{
    const gl=renderer?.getContext?.();if(!gl)return '';
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    // A lost context answers null: don't remember that as the name.
    const name=clip(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),200);
    if(!name)return '';
    gpu=name;
  }catch{gpu='';}
  return gpu;
}
/** Supplies game state (mode, renderer, quality) at report time. */
export function setErrorContext(provider){contextProvider=provider;}

/** One line for anything that can be thrown. Errors from another frame are not
 *  `instanceof Error`, and they and DOM events turn into a bare "{}" as JSON. */
export function describeError(error){
  if(typeof error==='string')return error;
  try{
    if(error instanceof Error||typeof error?.message==='string'&&error.message)return `${error.name||'Error'}: ${error.message}`;
    const json=JSON.stringify(error);
    if(error===null||typeof error!=='object'||json!==undefined&&json!=='{}'&&!/^\{"isTrusted":\w+\}$/.test(json))return json??String(error);
    const target=error.target,from=target?.src||target?.href||target?.tagName||target?.constructor?.name;
    return `${error.constructor?.name||'Object'} without a message${error.name?` (${error.name})`:''}${error.type?` (${error.type}${from?` from ${from}`:''})`:''}`;
  }catch{return String(error);}
}

/** Builds the report body. Exported for tests. */
export function buildErrorReport(kind,error,extra={}){
  let context={};try{context=contextProvider?.()??{};}catch{}
  const message=describeError(error);
  return {
    kind:KINDS.has(kind)?kind:'error',
    message:clip(message,ERROR_REPORTING.maxMessageChars),
    stack:clip(error?.stack,ERROR_REPORTING.maxStackChars),
    source:clip(extra.source?`${extra.source}:${extra.line??0}:${extra.column??0}`:'',300),
    build:clip(import.meta.env?.VITE_BUILD_ID||'unknown',40),
    host:clip(globalThis.location?.hostname,100),
    path:clip(globalThis.location?.pathname,200),
    userAgent:clip(globalThis.navigator?.userAgent,300),
    gpu:clip(context.gpu??'',200),
    game:clip(context.game??'',40),
    mode:clip(context.mode??'',40),
    detail:clip(context.detail??'',300),
    uptimeSeconds:Math.round((globalThis.performance?.now()??0)/1000),
    metrics:clip(extra.metrics?JSON.stringify(extra.metrics):'',ERROR_REPORTING.maxMetricsChars),
  };
}

/** Sends one report unless disabled, duplicated or over the per-page cap. Never throws. */
export function reportError(kind,error,extra){
  try{
    if(!import.meta.env?.PROD||optedOut())return;
    const url=endpoint();if(!url||count>=ERROR_REPORTING.maxReportsPerPage)return;
    const report=buildErrorReport(kind,error,extra);
    // Browser/extension scripts' own errors, and module failures PWA recovery is
    // already repairing (src/pwa/recover.js reloads into the current build).
    if(injectedScriptError(report.message,report.stack))return;
    if((kind==='error'||kind==='rejection')&&globalThis.tronRecoveryActive?.())return;
    const signature=report.kind+'|'+report.message+'|'+report.source;
    if(sent.has(signature))return;
    sent.add(signature);count++;
    fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report),keepalive:true,mode:'cors',credentials:'omit'}).catch(()=>{});
  }catch{/* Reporting must never interrupt play. */}
}

/** Sends a performance report the player agreed to. Development builds keep it
 * on globalThis.__tronPerformanceReport instead. Returns whether it was sent. */
export async function sendPerformanceReport(report){
  try{
    if(!import.meta.env?.PROD){globalThis.__tronPerformanceReport=report;return true;}
    const url=endpoint();if(!url||optedOut())return false;
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report),keepalive:true,mode:'cors',credentials:'omit'});
    return response.ok;
  }catch{return false;}
}

export function installErrorReporter(){
  if(installed)return;installed=true;
  addEventListener('error',event=>{
    // Resource load errors (capture phase, no error object) are handled by PWA recovery.
    if(!event.error&&!event.message)return;
    reportError('error',event.error??event.message,{source:event.filename,line:event.lineno,column:event.colno});
  });
  addEventListener('unhandledrejection',event=>reportError('rejection',event.reason));
}
