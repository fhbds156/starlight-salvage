// The discovery log: the expedition's own record, newest first. Every entry
// carries the mission clock time it happened at, a short line, and a kind the
// renderer colours by. The panel shows the last few; the full list is kept.

export const LOG_GOOD = 'good';
export const LOG_INFO = 'info';
export const LOG_WARN = 'warn';

export function createLog(limit) {
  const entries = [];
  return {
    entries,
    /** Add an entry; `clock` is seconds left on the mission clock. */
    add(clock, text, kind) {
      entries.unshift({ clock, text, kind: kind || LOG_INFO });
      if (entries.length > limit) entries.length = limit;
    },
    clear() {
      entries.length = 0;
    },
  };
}

/** Mission clock time as M:SS, counting down. */
export function formatClock(secondsLeft) {
  const total = Math.max(0, Math.ceil(secondsLeft));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
