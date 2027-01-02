export * from '../localization/korean';

export function formatDay(minuteValue: unknown): string {
  const minute = Math.max(0, Number(minuteValue) || 0);
  const day = Math.floor(minute / 1440) + 1;
  const clock = minute % 1440;
  const hour = String(Math.floor(clock / 60)).padStart(2, '0');
  const minuteText = String(clock % 60).padStart(2, '0');
  return `${day}일차 · ${hour}:${minuteText}`;
}

export function formatPercent(value: unknown): string {
  // Observed DTO metric fields are optional; an absent or non-finite
  // measurement is unknown, not a measured 0% (or 100%) reading.
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const normalized = Math.max(0, Math.min(1, value));
  return `${Math.round(normalized * 100)}%`;
}
