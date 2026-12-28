// Asking Bit (docs/plans/bit-questions): hold the button and speak; Bit comes to the tank and
// answers yes or no. The browser writes the question down, the game adds what Bit knows
// (simulation/bit-facts.js), and Jev chooses the answer.
import {askBit,answerBit,dropBitQuestion,canAskBit} from '../simulation/bit-guide.js';
import {bitFacts} from '../simulation/bit-facts.js';

export const BIT_TALK=Object.freeze({
 minConfidence:.2,          // below this Bit doesn't know; right answers can be this unsure (tools/validation/bit-questions.mjs)
 sureConfidence:.97,        // from this on "yes yes yes"
 answerTimeoutMs:5000,
 noticeSeconds:4,
});
const TEXT=Object.freeze({
 unsupported:'THIS BROWSER HAS NO SPEECH INPUT. TRY CHROME OR SAFARI TO ASK BIT.',
 request:'ALLOW THE MICROPHONE TO ASK BIT. YOUR BROWSER MAY SEND WHAT YOU SAY TO ITS SPEECH SERVICE.',
 allowed:'MICROPHONE READY. HOLD THE KEY, ASK BIT A YES OR NO QUESTION, LET GO.',
 denied:'BIT CAN\'T HEAR YOU: THE MICROPHONE IS NOT ALLOWED FOR THIS SITE.',
 away:'BIT CAN\'T COME TO YOU HERE.',
 listening:'BIT IS LISTENING…',
 silent:'BIT DIDN\'T HEAR A QUESTION. HOLD THE KEY WHILE YOU SPEAK.',
 speech:'SPEECH INPUT IS NOT WORKING IN THIS BROWSER JUST NOW.',
 offline:'BIT CAN\'T ANSWER JUST NOW.',
});

export class BitTalk{
 /** speech: SpeechInput; jev: JevClient; show(text, seconds|null): the line on the HUD; quiet(on): lowers the game's sound. */
 constructor({getRun,speech,jev,show,quiet}){Object.assign(this,{getRun,speech,jev,show,quiet});this.held=false;this.turn=0;this.run=null;}
 /** Each frame: whether the button is down, and whether the game is being played. */
 update(held,playing){
  if(this.run&&(!playing||this.getRun()!==this.run||!this.run.bitQuestion))this.cancel();
  held&&=playing;
  if(held===this.held)return;
  this.held=held;
  if(held)void this.begin();else if(this.listening)void this.finish();
 }
 async begin(){
  this.cancel();
  const {speech}=this,run=this.getRun(),turn=this.turn,notice=text=>this.show(text,BIT_TALK.noticeSeconds);
  if(!speech.supported)return notice(TEXT.unsupported);
  if(!canAskBit(run))return notice(TEXT.away);
  if(!await speech.granted()){
   if(turn!==this.turn||this.requesting)return;
   this.requesting=true;notice(TEXT.request);
   const allowed=await speech.request();this.requesting=false;
   return this.disposed||notice(allowed?TEXT.allowed:TEXT.denied);
  }
  if(turn!==this.turn||!this.held||!askBit(run))return;
  this.run=run;this.listening=true;this.quiet(true);this.jev.holdForQuestion(true);
  this.show(TEXT.listening,null);
  speech.start(text=>{if(turn===this.turn&&text)this.show(text.toUpperCase()+'…',null);});
 }
 async finish(){
  const turn=this.turn;this.listening=false;
  const {text,error}=await this.speech.stop();
  if(turn!==this.turn)return;
  this.quiet(false);
  if(text)return this.ask(text);
  this.end(error==='not-allowed'?TEXT.denied:error&&!['no-speech','aborted'].includes(error)?TEXT.speech:TEXT.silent);
 }
 /** Puts a question that has been written down (also used by tests and trials, without a microphone). */
 async ask(text){
  const run=this.getRun();
  if(this.run!==run){if(!askBit(run))return null;this.run=run;this.jev.holdForQuestion(true);}
  const turn=this.turn,question=text.toUpperCase()+'?';this.show(question,null);
  const request=this.request=new AbortController(),timer=setTimeout(()=>request.abort(),BIT_TALK.answerTimeoutMs);
  try{
   const [answer]=await Promise.all([this.jev.askBit(text+'?',bitFacts(run,{way:run.bitQuestion?.way}),request.signal),this.speech.soundReady()]);
   if(turn!==this.turn)return null;
   const word=answer.confidence>=BIT_TALK.minConfidence?answer.word:null;
   answerBit(run,word,answer.confidence>=BIT_TALK.sureConfidence);
   this.settle();this.show(`${question}  ${word?word.toUpperCase():'…'}`,BIT_TALK.noticeSeconds);
   return {...answer,word};
  }catch{
   if(turn===this.turn){answerBit(run,null);this.settle();this.show(TEXT.offline,BIT_TALK.noticeSeconds);}
   return null;
  }finally{clearTimeout(timer);}
 }
 settle(){this.run=null;this.request=null;this.jev.holdForQuestion(false);}
 end(text){if(this.run)dropBitQuestion(this.run);this.settle();this.show(text,BIT_TALK.noticeSeconds);}
 /** Drops whatever is going on: paused, another game, or Bit had to leave. */
 cancel(){
  this.turn++;
  if(!this.run)return;
  this.listening=false;this.speech.abort();this.request?.abort();this.quiet(false);
  dropBitQuestion(this.run);this.settle();this.show('',0);
 }
 dispose(){this.cancel();this.speech.abort();this.disposed=true;}
}
