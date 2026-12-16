// city-config.js's isTypingInField, the only part keyboard-pad.js uses (the real one pulls in the city's data)
export function isTypingInField(e) {
  return e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT');
}
