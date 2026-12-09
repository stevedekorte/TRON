// FEEDBACK on the program menu. Normally it opens an email with the player's
// machine details below a space for their message (src/app/feedback-email.js).
// The Board has no mail app, so there FEEDBACK becomes SEND PERFORMANCE REPORT,
// sent through the error API with the same metrics as the automatic slow-play prompt.
import {feedbackBodyParameter} from './feedback-email.js';
import {describeGpu,buildErrorReport,sendPerformanceReport} from '../analytics/error-reporter.js';
import {vrMode} from '../xr/vr-mode.js';

export const BOARD_REPORT_LABEL='SEND PERFORMANCE REPORT';
const FEEDBACK_LINK='mailto:steve@dekorte.com?subject=ENCOM%20TERMINAL%3A%20USER%20FEEDBACK';

/** `label`: the FEEDBACK button's text element. Returns {send()} for the menu's FEEDBACK choice. */
export function createFeedback({label,getView,menuWarmup,performanceWatch,board=!!globalThis.tronBoardDevice}){
  if(board)label.textContent=BOARD_REPORT_LABEL;
  let busy=false;
  async function sendBoardReport(){
    if(busy)return;busy=true;label.textContent='SENDING REPORT…';
    const report=buildErrorReport('performance','Player report from the Board console (SEND PERFORMANCE REPORT)',{metrics:performanceWatch.metrics()});
    const sent=await sendPerformanceReport(report).catch(()=>false);
    label.textContent=sent?'REPORT SENT. THANKS.':'COULD NOT SEND THE REPORT';
    setTimeout(()=>{label.textContent=BOARD_REPORT_LABEL;busy=false;},1000);
  }
  function openEmail(){
    const view=getView();
    window.location.assign(FEEDBACK_LINK+feedbackBodyParameter({build:import.meta.env.VITE_BUILD_ID,userAgent:navigator.userAgent,gpu:describeGpu(view?.renderer),
      screen:{width:screen.width,height:screen.height},viewport:{width:innerWidth,height:innerHeight},devicePixelRatio,
      cpuCores:navigator.hardwareConcurrency,deviceMemoryGB:navigator.deviceMemory,touchPoints:navigator.maxTouchPoints,
      quality:view?.adaptiveAA?.quality,cycleRenderer:view?.cycleRendererMode,warmup:menuWarmup.summary(),vr:vrMode.summary()}));
  }
  return {send(){if(board)void sendBoardReport();else openEmail();}};
}
