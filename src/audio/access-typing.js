// Flynn's typing in the film, as he asks for access to the CLU program: a beep for each
// character, and now and then the click of a key under it (tools/assets/extract-access-typing.py).
export const ACCESS_TYPING=Object.freeze({
 beeps:Object.freeze([1,2,3,4,5].map(i=>`access-beep-${i}`)),clicks:Object.freeze([1,2,3,4,5,6].map(i=>`access-click-${i}`)),
 beepGain:.7,clickGain:.4,          // times the volume; the film's beeps are quieter still against its clicks
 clickChance:.35,clickLevels:Object.freeze([.55,1]),   // of the letters; the space bar and Return always click
});
/** What a typed character sounds like: [{name, gain}]. `last` keeps one sample from sounding twice running. */
export function typedSounds(character,last={},random=Math.random){
 const A=ACCESS_TYPING,sounds=[],pick=(names,kind)=>{
  const others=names.filter(n=>n!==last[kind]),name=others[Math.min(others.length-1,Math.floor(random()*others.length))];last[kind]=name;return name;};
 const blank=character===' '||character==='\n';
 if(!blank)sounds.push({name:pick(A.beeps,'beep'),gain:A.beepGain});
 if(blank||random()<A.clickChance){const [low,high]=A.clickLevels;
  sounds.push({name:pick(A.clicks,'click'),gain:A.clickGain*(character==='\n'?high:low+(high-low)*random())});}
 return sounds;
}
