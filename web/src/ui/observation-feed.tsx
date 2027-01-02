import { useState } from 'react';
import type { ObservationEvent } from '../state/observation-feed';
import { journalRows } from './first-look-cue';
import { formatDay } from './observer-format';

function kindLabel(kind: ObservationEvent['kind']): string {
  switch (kind) {
    case 'family': return '가족';
    case 'memory': return '기억';
    case 'relationship': return '관계';
    case 'social': return '사회';
    case 'civilization': return '문명';
    case 'facility': return '시설';
    case 'sanitation': return '위생';
    case 'life': return '생애';
    default: return '행동';
  }
}

function ObservationEventButton({
  event,
  onFocus,
  compact = false,
  allowFocus = true,
}: {
  event: ObservationEvent;
  onFocus: (event: ObservationEvent) => void;
  compact?: boolean;
  allowFocus?: boolean;
}) {
  const content = (
    <>
      <div className="observation-event-heading">
        <span className={`observation-kind ${event.importance}`}>
          {kindLabel(event.kind)}
        </span>
        <small>{formatDay(event.minute)}</small>
      </div>
      <strong>{event.summary}</strong>
      {!compact && event.detail
        ? <span className="observation-event-detail">{event.detail}</span>
        : null}
    </>
  );

  const focusable = allowFocus && (Boolean(event.residentId)
    || (event.focusGridX !== undefined && event.focusGridY !== undefined));
  if (!focusable) {
    return (
      <div className={`observation-event ${compact ? 'compact' : ''}`}>
        {content}
      </div>
    );
  }

  // The accessible name keeps the visible kind, time, summary and detail
  // (aria-label replaces descendant text); compact rows render no detail.
  const accessibleName = `${kindLabel(event.kind)} ${formatDay(event.minute)} ${event.summary}`
    + `${!compact && event.detail ? ` ${event.detail}` : ''} 사건 현장 보기`;
  return (
    <button
      type="button"
      className={`observation-event observation-event-button ${compact ? 'compact' : ''}`}
      onClick={() => onFocus(event)}
      aria-label={accessibleName}
    >
      {content}
    </button>
  );
}

export function ObservationFeedOverlay({
  observations,
  onFocus,
  compactOnMobile = false,
}: {
  observations: ObservationEvent[];
  onFocus: (event: ObservationEvent) => void;
  compactOnMobile?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const latest = observations.slice(0, 3);
  if (latest.length === 0) return null;

  return (
    <section
      className={`observation-feed-overlay ${compactOnMobile ? 'field-compact-observation' : ''} ${expanded ? 'is-expanded' : 'is-collapsed'}`}
      aria-label="최근 관찰 포착"
    >
      {compactOnMobile ? (
        <button
          type="button"
          className="observation-feed-title observation-feed-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
          aria-label={expanded ? '관찰 포착 접기' : `관찰 포착 ${latest.length}건 펼치기`}
        >
          <span>관찰 포착</span><b>{latest.length}</b>
          <span aria-hidden="true">{expanded ? '접기 −' : '보기 +'}</span>
        </button>
      ) : (
        <div className="observation-feed-title">
          <span>관찰 포착</span>
          <b>{latest.length}</b>
        </div>
      )}
      <div className="observation-feed-items">
        {latest.map((event) => (
          <ObservationEventButton
            key={event.id}
            event={event}
            onFocus={(selected) => {
              if (compactOnMobile) setExpanded(false);
              onFocus(selected);
            }}
            compact
          />
        ))}
      </div>
    </section>
  );
}

export function ObservationFeedPanel({
  observations,
  onFocus,
  pinned,
}: {
  observations: ObservationEvent[];
  pinned?: ObservationEvent;
  onFocus: (event: ObservationEvent) => void;
}) {
  const recent = journalRows(observations, pinned);

  return (
    <div className="observation-feed-panel">
      {recent.length > 0
        ? recent.map((event) => (
            <ObservationEventButton
              key={event.id}
              event={event}
              onFocus={onFocus}
              allowFocus={event.id !== pinned?.id || observations.some((item) => item.id === event.id)}
            />
          ))
        : (
          <div className="focused-life-muted">
            아직 포착된 변화가 없습니다. 시뮬레이션이 진행되면 실제 활동·관계·기억·가족 변화가 여기에 기록됩니다.
          </div>
        )}
    </div>
  );
}


export function ObservationFocusBanner({
  event,
  onClear,
}: {
  event: ObservationEvent;
  onClear: () => void;
}) {
  return (
    <aside className={`observation-focus-banner ${event.importance}`} aria-live="polite">
      <div>
        <small>현장 관찰</small>
        <strong>{event.summary}</strong>
        {event.detail ? <span>{event.detail}</span> : null}
      </div>
      <button type="button" onClick={onClear} aria-label="현장 관찰 닫기">×</button>
    </aside>
  );
}
