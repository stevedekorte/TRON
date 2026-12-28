// Hold-to-talk speech input with the browser's own speech recognition (Web Speech API), for
// Clu's questions to Bit. Start on the button, stop on its release; the text comes once the
// microphone has closed, so that Bit's answer is not played into it (public/bit does the same).
export const SPEECH=Object.freeze({
 language:'en-US',
 finishMs:2500,         // after the release, at most this long for the text
 headsetMs:1200,        // Bluetooth headsets take about this long to return to music quality once the microphone closes
});
const NAMES=[[/\brecogni[sz]ers\b/gi,'Recognizers'],[/\brecogni[sz]er\b/gi,'Recognizer'],[/\bm\.? ?c\.? ?p\b\.?/gi,'MCP'],[/\bclue\b/gi,'Clu'],[/\bshark'?s carrier\b/gi,"Sark's carrier"]];
/** Film names as the game writes them. */
export const tidySpeech=text=>NAMES.reduce((t,[from,to])=>t.replace(from,to),text.trim().replace(/\s+/g,' ').replace(/[?.!]+$/,''));

export class SpeechInput{
 constructor({scope=globalThis,setTimer=(f,ms)=>setTimeout(f,ms),clearTimer=id=>clearTimeout(id)}={}){
  this.scope=scope;this.setTimer=setTimer;this.clearTimer=clearTimer;this.allowed=false;this.session=null;
 }
 get supported(){return !!(this.scope.SpeechRecognition||this.scope.webkitSpeechRecognition)&&!!this.scope.navigator?.mediaDevices?.getUserMedia;}
 /** Whether the microphone may be used without asking. */
 async granted(){
  if(this.allowed)return true;
  try{this.allowed=(await this.scope.navigator.permissions.query({name:'microphone'})).state==='granted';}catch{/* Not every browser can tell. */}
  return this.allowed;
 }
 /** Asks the player for the microphone; true if allowed. Nothing is recorded. */
 async request(){
  try{const stream=await this.scope.navigator.mediaDevices.getUserMedia({audio:true});for(const track of stream.getTracks())track.stop();this.allowed=true;}
  catch{this.allowed=false;}
  return this.allowed;
 }
 /** Starts listening. onText gets what was heard so far. */
 start(onText=()=>{}){
  this.abort();
  const Recognition=this.scope.SpeechRecognition||this.scope.webkitSpeechRecognition,recognition=new Recognition();
  const session=this.session={recognition,text:'',ended:false,error:null,done:null};
  recognition.lang=SPEECH.language;recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
  recognition.onresult=event=>{
   session.text=tidySpeech(Array.from(event.results,r=>r[0].transcript).join(' '));onText(session.text);
  };
  recognition.onerror=event=>{session.error=event.error;if(event.error==='not-allowed')this.allowed=false;};
  recognition.onend=()=>{session.ended=true;session.done?.();};
  try{recognition.start();}catch(error){session.ended=true;session.error=error.name||'failed';}
 }
 /** Stops listening: {text, error} once the microphone is closed. */
 async stop(){
  const session=this.session;if(!session)return {text:'',error:null};
  if(!session.ended)await new Promise(done=>{
   const timer=this.setTimer(()=>{try{session.recognition.abort();}catch{}done();},SPEECH.finishMs);
   session.done=()=>{this.clearTimer(timer);done();};
   try{session.recognition.stop();}catch{session.done();}
  });
  this.release(session);
  return {text:session.text,error:session.error};
 }
 /** Resolves when sound plays normally again: at once, or after a moment on a Bluetooth headset. */
 async soundReady(){
  let headset=false;
  try{headset=(await this.scope.navigator.mediaDevices.enumerateDevices()).some(d=>d.kind==='audiooutput'&&/airpod|bluetooth|headset/i.test(d.label||''));}catch{}
  if(headset)await new Promise(done=>this.setTimer(done,SPEECH.headsetMs));
 }
 abort(){
  const session=this.session;if(!session)return;
  this.release(session);
  try{session.recognition.abort();}catch{}
  session.done?.();
 }
 release(session){
  session.recognition.onresult=session.recognition.onerror=session.recognition.onend=null;
  if(this.session===session)this.session=null;
 }
}
