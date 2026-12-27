import {isMobileTerminal} from './ui/mobile-terminal.js';
import {setupBoardDevice} from './board/board-device.js';
setupBoardDevice();
import {installErrorReporter} from './analytics/error-reporter.js';
installErrorReporter();
import './pwa/launch.js';
import {preventPageZoom} from './ui/no-page-zoom.js';
preventPageZoom();
performance.mark('tron:entry');
if(isMobileTerminal())document.body.classList.add('mobile-terminal');
{
  await import('./ui/style.css');
  await import('./pwa/register.js');
  // Let the static loading terminal paint before synchronous world construction.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  performance.mark('tron:module-request');
  const {createGameApp}=await import('./app/game-app.js');
  performance.mark('tron:module-ready');
  const app=await createGameApp();
  // VR headsets: the program menu's VR choices, shown only where WebXR VR is available.
  // Optional: without it the game still plays.
  try{const {setupVrMenu}=await import('./xr/vr-menu.js');setupVrMenu();}catch(error){console.warn('VR menu unavailable:',error);}
  if(import.meta.hot)import.meta.hot.dispose(app.dispose);
}
