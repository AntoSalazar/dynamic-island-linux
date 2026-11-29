export function formatTime(microseconds: number): string {
  const seconds = Math.floor(microseconds / 1000000);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function calculateProgress(position: number, length: number): number {
  if (!length) return 0;
  return Math.min((position / length) * 100, 100);
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

export function formatReminderTime(timestamp: number, reference: number = Date.now()): string {
  const date = new Date(timestamp);
  const now = new Date(reference);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  let dayLabel: string;
  if (isSameLocalDay(date, now)) {
    dayLabel = 'Today';
  } else if (isSameLocalDay(date, tomorrow)) {
    dayLabel = 'Tomorrow';
  } else {
    dayLabel = date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }

  return `${dayLabel} · ${formatClockTime(timestamp)}`;
}

export function formatRelativeTime(timestamp: number, reference: number = Date.now()): string {
  const diffMinutes = Math.round((timestamp - reference) / 60000);
  const absolute = Math.abs(diffMinutes);
  const suffix = diffMinutes >= 0 ? 'in' : 'ago';

  if (absolute < 1) return 'now';
  if (absolute < 60) return `${absolute} min ${suffix}`;
  const hours = Math.round(absolute / 60);
  if (hours < 24) return `${hours} hr ${suffix}`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ${suffix}`;
}
