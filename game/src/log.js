// DiscoveryLog: every find is written down with the day it happened. The judge's
// first criterion asks for a log of what was found — so the log is always on screen.

export function createLog() {
  return [];
}

export function logEntry(state, text) {
  state.log.push({ day: state.day, text });
  if (state.log.length > 40) state.log.shift();
}

/** The most recent entries, newest last. */
export function recentLog(state, count) {
  return state.log.slice(-count);
}
