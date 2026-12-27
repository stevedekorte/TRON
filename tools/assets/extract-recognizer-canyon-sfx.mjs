// Cuts the endless canyon's Recognizer sounds from a copy of TRON (1982) with 5.1 sound:
//   node tools/assets/extract-recognizer-canyon-sfx.mjs <film file>
// Only the front left and right channels are used: the dialogue is in the centre. The takes
// are from Flynn's flight and crash (0:57:35, 1:00:12–1:00:55), where no music plays.
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
const film=process.argv[2],out='assets/runtime/audio/recognizer-canyon';if(!film)throw new Error('Give the film file');
mkdirSync(out,{recursive:true});
// `high`: cut the steady engine rumble under a cue, Hz (the engine has its own loop).
const CLIPS=[
 {name:'turn-1',at:3640.9,seconds:2.5,fade:[.35,.7],high:170,peak:-6,what:'noise swelling as the craft banks hard'},
 {name:'turn-2',at:3644.4,seconds:2.5,fade:[.35,.7],high:170,peak:-6,what:'the next bank, the other way'},
 {name:'pass',at:3455.06,seconds:1.9,fade:[.06,.9],high:45,peak:-5,what:'the craft rushing past close by'},
 {name:'crash',at:3630.83,seconds:2.6,fade:[.01,1],high:30,peak:-2,what:'striking the bridge, twice'},
 {name:'scrape',at:3617.12,seconds:1.7,fade:[.02,.6],high:30,peak:-4,what:'a leg striking the wall'},
 {name:'reform',at:3637.85,seconds:2.9,fade:[.02,.5],high:120,peak:-5,what:'a falling zip and chirps as the parts draw together'},
 {name:'engine-loop',at:3652,seconds:2.6,loop:.45,high:30,peak:-8,what:'the engine, steady'},
];
const run=args=>execFileSync('ffmpeg',['-hide_banner','-y',...args],{stdio:['ignore','ignore','pipe'],encoding:'utf8'});
const peakOf=file=>{const b=readFileSync(file);let p=0;for(let i=b.indexOf('data')+8;i+1<b.length;i+=2)p=Math.max(p,Math.abs(b.readInt16LE(i)));return 20*Math.log10(p/32768);};
// MP3 for the cues; the loop stays WAV, whose ends meet exactly.
const records=[];
for(const c of CLIPS){
 const raw=`${out}/.raw.wav`,file=`${out}/${c.name}.${c.loop?'wav':'mp3'}`,L=c.seconds,x=c.loop;
 const base=`[0:a:0]pan=stereo|c0=FL|c1=FR,highpass=f=${c.high}:p=2${c.high>100?`,highpass=f=${c.high}:p=2`:''}`;
 const shape=x?`${base},asplit=3[a][b][c];[a]atrim=${x}:${L},asetpts=N/SR/TB[m];[b]atrim=${L}:${L+x},asetpts=N/SR/TB[t];[c]atrim=0:${x},asetpts=N/SR/TB[h];[t][h]acrossfade=d=${x-.001}:c1=qsin:c2=qsin[j];[m][j]concat=n=2:v=0:a=1[o]`
  :`${base},afade=t=in:d=${c.fade[0]},afade=t=out:st=${L-c.fade[1]}:d=${c.fade[1]}[o]`;
 run(['-ss',String(c.at),'-t',String(L+(x||0)+.05),'-i',film,'-filter_complex',shape,'-map','[o]','-ar','44100','-c:a','pcm_s16le',raw]);
 run(['-i',raw,'-af',`volume=${(c.peak-peakOf(raw)).toFixed(2)}dB`,...(x?['-c:a','pcm_s16le']:['-c:a','libmp3lame','-b:a','160k']),'-map_metadata','-1','-fflags','+bitexact',file]);
 records.push({file:file.split('/').at(-1),filmSeconds:c.at,seconds:L,what:c.what,sha256:createHash('sha256').update(readFileSync(file)).digest('hex')});
}
rmSync(`${out}/.raw.wav`);
writeFileSync(`${out}/provenance.json`,JSON.stringify({source:'TRON (1982), feature film, front left and right channels of its 5.1 track; the user\'s own copy',rights:'© Disney. Short effects for this personal project; no redistribution rights established.',tool:'tools/assets/extract-recognizer-canyon-sfx.mjs',clips:records},null,1)+'\n');
