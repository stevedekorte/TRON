import test from 'node:test';
import assert from 'node:assert/strict';
import {lockdownCapableBrowser,webglUnavailableMessage} from '../../src/app/webgl-unavailable.js';
const doc=webgl=>({createElement:()=>({getContext:()=>webgl?{}:null})});
const ua={
 iphone:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1',
 iphoneChrome:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/151.0 Mobile/15E148 Safari/604.1',
 macSafari:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
 macChrome:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36',
 android:'Mozilla/5.0 (Linux; Android 16; SM-S921U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
};
test('Lockdown Mode applies to every iOS browser, iPadOS, and Safari on the Mac only',()=>{
 for(const k of ['iphone','iphoneChrome','macSafari'])assert.equal(lockdownCapableBrowser({userAgent:ua[k],maxTouchPoints:0}),true,k);
 assert.equal(lockdownCapableBrowser({userAgent:ua.macSafari,maxTouchPoints:5}),true,'iPadOS');
 for(const k of ['macChrome','android'])assert.equal(lockdownCapableBrowser({userAgent:ua[k],maxTouchPoints:0}),false,k);
});
test('no WebGL at all on an Apple browser explains the per-site Lockdown exception',()=>{
 const phone=webglUnavailableMessage({nav:{userAgent:ua.iphone,maxTouchPoints:5},doc:doc(false),host:'encomterminal.com'});
 assert.match(phone,/Lockdown Mode/);assert.match(phone,/Website Settings/);
 const mac=webglUnavailableMessage({nav:{userAgent:ua.macSafari,maxTouchPoints:0},doc:doc(false),host:'encomterminal.com'});
 assert.match(mac,/Settings for encomterminal\.com/);
});
test('WebGL 1 present, or a non-Apple browser: the general WebGL 2 message',()=>{
 assert.match(webglUnavailableMessage({nav:{userAgent:ua.iphone,maxTouchPoints:5},doc:doc(true)}),/needs WebGL 2/);
 assert.match(webglUnavailableMessage({nav:{userAgent:ua.android,maxTouchPoints:5},doc:doc(false)}),/needs WebGL 2/);
});
