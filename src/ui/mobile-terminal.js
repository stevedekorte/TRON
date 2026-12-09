export function isMobileTerminal(device=navigator){
 if(device===navigator&&typeof window.tronMobileTerminal==='boolean')return window.tronMobileTerminal;
 // VR headsets are not phones: Quest-family browsers name themselves, and the Vision Pro's
 // Safari reports an iPad-like touch Mac but, unlike iPad Safari, has WebXR.
 if(/OculusBrowser|Quest|Pico|Wolvic/i.test(device.userAgent)||(/Macintosh|MacIntel/i.test(`${device.userAgent} ${device.platform}`)&&'xr' in device))return false;
 return device.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(device.userAgent)||(/Macintosh|MacIntel/i.test(`${device.userAgent} ${device.platform}`)&&device.maxTouchPoints>1);
}
