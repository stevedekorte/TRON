// Firefox has no AudioParam.cancelAndHoldAtTime: hold the current value by hand.
export function holdAt(param, time) {
  if (typeof param.cancelAndHoldAtTime === 'function') return param.cancelAndHoldAtTime(time);
  const value = param.value;
  param.cancelScheduledValues(time);
  param.setValueAtTime(value, time);
}
