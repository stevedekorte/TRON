// Which end the MCP's tower comes to when Clu has won.
//  'blast'  its pieces fly apart where it stands, in the game's courtyard (mcp-blast.js)
//  'film'   the film's sequence, on a stage with the film's mesa (mcp-fall.js). Kept for when the
//           tower stands on its mesa in the game too; to look at it meanwhile, in development: /?ending=mcp-film
// `soundFrom`: where in the sound (audio/mcp-fall.js) it starts, so that its blast comes with the picture's.
import {MCP_FALL,McpFall,fallState} from './mcp-fall.js';
import {MCP_BLAST,McpBlast,blastState} from './mcp-blast.js';

export const MCP_ENDINGS=Object.freeze({
 blast:Object.freeze({seconds:MCP_BLAST.seconds,soundFrom:MCP_FALL.fling-MCP_BLAST.fling,ownStage:false,Pieces:McpBlast,state:blastState}),
 film:Object.freeze({seconds:MCP_FALL.seconds,soundFrom:0,ownStage:true,Pieces:McpFall,state:t=>{const s=fallState(t);return {...s,apart:s.shot!==null};}}),
});
const asked=import.meta.env?.DEV&&globalThis.location?new URLSearchParams(globalThis.location.search).get('ending'):null;
export const MCP_ENDING=MCP_ENDINGS[asked==='mcp-film'?'film':'blast'];
