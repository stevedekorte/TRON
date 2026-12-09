// FEEDBACK opens an email with the player's machine details below a space for
// their message, so a bug report arrives with the graphics card, browser and
// screen without asking. Nothing is sent until the player sends the email, and
// the details are plain text they can read or delete. The address and subject
// are in feedback.js; this builds the body parameter appended to that link.
export const FEEDBACK_EMAIL=Object.freeze({
  maxBodyChars:1500, // some mail clients truncate long mailto: links
});

const value=v=>v==null||v===''?'unknown':String(v);

/** Machine-detail lines for the email body. Only device and game facts; nothing personal. */
export function machineInfoLines({build,userAgent,gpu,screen,viewport,devicePixelRatio,cpuCores,deviceMemoryGB,touchPoints,quality,cycleRenderer,warmup,vr}={}){
  const lines=[
    `Build: ${value(build)}`,
    `Browser: ${value(userAgent)}`,
    `Graphics: ${value(gpu)}`,
    `Screen: ${screen?`${screen.width}x${screen.height}`:'unknown'} at ${value(devicePixelRatio)}x; window ${viewport?`${viewport.width}x${viewport.height}`:'unknown'}`,
    `CPU cores: ${value(cpuCores)}; memory: ${deviceMemoryGB?deviceMemoryGB+' GB':'unknown'}; touch: ${touchPoints>0?'yes':'no'}`,
  ];
  if(quality)lines.push(`Quality: ${quality.ratio}x / ${quality.samples} samples`);
  if(cycleRenderer)lines.push(`Cycle renderer: ${cycleRenderer}`);
  if(warmup)lines.push(`Shader warm-up: ${warmup.complete?'complete':'incomplete'}${warmup.boot?` at boot in ${((warmup.bootMs??0)/1000).toFixed(1)} s`:''}`);
  if(vr)lines.push(`VR: ${vr}`);
  return lines;
}

/** `&body=…` for the feedback mailto: link: room to write at the top, details below. */
export function feedbackBodyParameter(info){
  let body=['','','','--- Machine details (to help with bugs; delete them if you prefer) ---',...machineInfoLines(info)].join('\n');
  if(body.length>FEEDBACK_EMAIL.maxBodyChars)body=body.slice(0,FEEDBACK_EMAIL.maxBodyChars);
  return '&body='+encodeURIComponent(body);
}
