// Explains a missing WebGL 2 context. Apple's Lockdown Mode turns WebGL off
// completely in every browser on iPhone and iPad, and in Safari on the Mac; a site
// can be excluded from it. Error reports keep these messages distinct, so Lockdown
// visitors are tracked separately from real graphics failures.

/** True for browsers where Lockdown Mode applies: any iOS/iPadOS browser, or Safari on macOS. */
export function lockdownCapableBrowser(nav = globalThis.navigator) {
  const ua = nav?.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  // iPadOS reports itself as a Mac with touch.
  if (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) return true;
  return /Macintosh/.test(ua) && /Version\/[\d.]+.*Safari/.test(ua) && !/Chrome|Chromium|Firefox|Edg\//.test(ua);
}

/** Whether this browser offers any WebGL at all (Lockdown Mode offers none). */
export function anyWebGLAvailable(doc = globalThis.document) {
  try {
    const canvas = doc.createElement('canvas');
    return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

export function webglUnavailableMessage({ nav = globalThis.navigator, doc = globalThis.document, host = globalThis.location?.hostname || 'this site' } = {}) {
  if (lockdownCapableBrowser(nav) && !anyWebGLAvailable(doc)) {
    const mobile = /iPhone|iPad|iPod/.test(nav.userAgent) || nav.maxTouchPoints > 1;
    return 'WebGL is turned off in this browser, which usually means Lockdown Mode is on. ' +
      'To play, turn it off for this site only: ' +
      (mobile
        ? 'tap the page menu in the address bar, choose Website Settings, and turn off Lockdown Mode. Then reload.'
        : `in Safari choose Safari > Settings for ${host}, clear Enable Lockdown Mode, then reload.`);
  }
  return 'This game needs WebGL 2. Try a current desktop browser with hardware acceleration enabled.';
}
