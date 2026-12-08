import type { ObservationEvent } from '../state/observation-feed';

const OBSERVED_PREFIXES = ['social:sequence:', 'civilization:discovery:', 'facility:new:', 'facility:state:'];
const RECENT_MINUTES = 180;
const JOURNAL_LIMIT = 8;

export function firstLookCue(
  observations: readonly ObservationEvent[],
  currentMinute: number | undefined,
): ObservationEvent | null {
  if (currentMinute === undefined || !Number.isFinite(currentMinute)) return null;
  let latest: ObservationEvent | null = null;
  for (const event of observations) {
    if (!OBSERVED_PREFIXES.some((prefix) => event.id.startsWith(prefix))
      || !Number.isFinite(event.minute) || event.minute < 0
      || event.minute > currentMinute || currentMinute - event.minute > RECENT_MINUTES
      || !event.summary.trim()) continue;
    if (!latest || event.minute > latest.minute
      || (event.minute === latest.minute && event.id < latest.id)) latest = event;
  }
  return latest;
}

/** Retain the exact event selected by the viewer even if live ranking changes. */
export function journalRows(
  observations: readonly ObservationEvent[],
  pinned?: ObservationEvent,
): ObservationEvent[] {
  if (!pinned) return observations.slice(0, JOURNAL_LIMIT);
  return [pinned, ...observations.filter((event) => event.id !== pinned.id).slice(0, JOURNAL_LIMIT - 1)];
}
