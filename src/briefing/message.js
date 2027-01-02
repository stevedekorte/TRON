// Alan-1's spoken message and its moments. One recording carries the time; the pictures and captions follow it.
// Made with assets/source/audio/alan-briefing/generate.mjs; the words' times were read from the recording.
export const MESSAGE=Object.freeze({
 seconds:38.7,picturesAt:19.4,holdSeconds:.8,       // the pictures of the MCP begin at "all the way to the MCP"; a caption stays that long
 // The journey before it (journey.js): each part's start; `joins`: when the Recognizer's blocks begin and have come together.
 journey:Object.freeze({tower:0,maze:3.6,joins:Object.freeze([6.5,8.75]),out:9.1,canyon:12.6,sea:14.9,peaks:16.6}),
 captions:Object.freeze([                            // when a line starts and ends being said
  [.8,2.7,"Clu, this is Alan-1. We don't have much time."],
  [3.95,6.8,'Find the broken Recognizer, somewhere in the maze,'],
  [7.05,8.2,'and bring it back to life.'],
  [9.2,11,'Fly it over the walls, out of the maze.'],
  [11.44,14.05,'Find the canyon to the west, and follow it.'],
  [15.6,16.8,'Then follow the beam,'],
  [19.65,20.75,'all the way to the MCP.'],
  [23.45,24.8,"This is what you're up against."],
  [25.2,26.6,'Nothing gets through its shield.'],
  [27.35,28.35,'But look underneath.'],
  [29.7,31.6,"There's a gap. Your disc will fit."],
  [32.8,33.45,'Put it in…'],
  [33.8,35.1,'…and the MCP is finished.'],
  [36.35,37.3,'Good luck, Clu.'],
 ].map(Object.freeze)),
});
/** The caption at a moment of the recording, typed along with the voice; '' between lines. */
export function captionAt(seconds){
 const i=MESSAGE.captions.findLastIndex(([from])=>seconds>=from);if(i<0)return '';
 const [from,to,text]=MESSAGE.captions[i];
 if(seconds>to+MESSAGE.holdSeconds)return '';
 return text.slice(0,Math.ceil(text.length*Math.min(1,(seconds-from)/(to-from))));
}
/** The pictures' own time then, or null while they have not begun. */
export const picturesTime=seconds=>seconds<MESSAGE.picturesAt?null:seconds-MESSAGE.picturesAt;
