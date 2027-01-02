import {sceneStudioPlugin} from './server/scene-studio.js';
import {wallStudioPlugin} from './server/wall-studio.js';
import {editModePlugin} from './server/edit-mode.js';
import {recoveryPlugin} from './tools/build/recovery.js';
import {publicAssetPlugin} from './tools/build/public-assets.js';
import {assetCompatibilityPlugin} from './server/asset-compat.js';
import {multiplayerPlugin} from './server/multiplayer.js';
import {defineConfig,loadEnv} from 'vite';
import {jevPlugin} from './server/jev.js';
import {mcpPlugin} from './server/mcp.js';
import {execSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
// Error reports name the build. CI or a clean export may set VITE_BUILD_ID instead.
if(!process.env.VITE_BUILD_ID){try{process.env.VITE_BUILD_ID=execSync('git rev-parse --short HEAD',{stdio:['ignore','pipe','ignore']}).toString().trim();}catch{}}
// A git-archive export has no .git; build-id.txt then holds the exported commit (export-subst).
if(!process.env.VITE_BUILD_ID){try{const id=readFileSync(new URL('./build-id.txt',import.meta.url),'utf8').trim();if(/^[0-9a-f]{7,40}$/.test(id))process.env.VITE_BUILD_ID=id;}catch{}}
// The release version on the main menu ("ENCOM SYSTEM V2026.12.13"): the build's
// local date, since a release is built just before it is deployed. CI may set VITE_RELEASE.
if(!process.env.VITE_RELEASE){const d=new Date(),two=n=>String(n).padStart(2,'0');process.env.VITE_RELEASE=`${d.getFullYear()}.${two(d.getMonth()+1)}.${two(d.getDate())}`;}
// Keep play sessions intact while files change; refresh explicitly to try edits.
const liveReload=process.env.TRON_HMR==='1';
export default defineConfig(({mode})=>({plugins:[editModePlugin(),wallStudioPlugin(),sceneStudioPlugin(),recoveryPlugin(),publicAssetPlugin(),assetCompatibilityPlugin(),multiplayerPlugin(),jevPlugin(loadEnv(mode,process.cwd(),'')),mcpPlugin(loadEnv(mode,process.cwd(),''))],base:'./',server:{hmr:liveReload,fs:{deny:['**/.local/**','**/.git/**','**/.env','**/.env.*','**/credentials/**','**/.dev.vars*','**/.wrangler/**','**/*.{crt,pem}']}},build:{rollupOptions:{preserveEntrySignatures:'strict',output:{entryFileNames:chunk=>chunk.name==='bitPlay'?'src/analytics/bit-play.js':'assets/[name]-[hash].js'},input:{bitPlay:'src/analytics/bit-play.js',game:'index.html',mcp:'mcp.html',canyon:'endless-canyon.html',audio:'audio.html',carrier:'carrier.html',raycastCycle:'raycast-cycle.html'}}}}));
