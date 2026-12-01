// Firefox has no AudioParam.cancelAndHoldAtTime: hold the current value by hand.
export function holdAt(param, time) {
  if (typeof param.cancelAndHoldAtTime === 'function') return param.cancelAndHoldAtTime(time);
  const value = param.value;
  param.cancelScheduledValues(time);
  param.setValueAtTime(value, time);
}

/** The browser's AudioContext constructor (older WebKit prefixes it), or null without Web Audio. */
export function audioContextClass(scope = globalThis) {
  return scope.AudioContext || scope.webkitAudioContext || null;
}
