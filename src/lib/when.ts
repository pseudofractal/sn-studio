const MS_PER_DAY = 86_400_000;

/** A past moment for a list: today's as a clock time, yesterday by name, older ones as a date. */
export function shortWhen(ms: number, now = Date.now()): string {
  const date = new Date(ms);
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  if (ms >= startOfToday)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (ms >= startOfToday - MS_PER_DAY) return 'yesterday';
  const isThisYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: isThisYear ? undefined : 'numeric',
  });
}
