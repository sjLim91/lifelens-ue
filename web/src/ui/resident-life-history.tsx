import type { Resident, ResidentLifeEvent } from '../runtime/core-types';
import { formatDay, formatLifeEvent, formatResidentName, KOREAN_LIFE_EVENT_LABELS } from './observer-format';

function knownMinute(event: ResidentLifeEvent): number | undefined {
  const minute = event.minute;
  return typeof minute === 'number' && Number.isSafeInteger(minute) && minute >= 0
    ? minute : undefined;
}

export function ResidentLifeHistory({ resident, residents }: {
  resident: Resident;
  residents: Resident[];
}) {
  const history = resident.lifeHistory;
  const recent = Array.isArray(history) ? history.slice(-16).sort((a, b) =>
    (knownMinute(b) ?? -1) - (knownMinute(a) ?? -1)) : [];
  const rows = recent.map((event, index) => {
    const minute = knownMinute(event);
    const knownType = event.type && Object.prototype.hasOwnProperty.call(KOREAN_LIFE_EVENT_LABELS, event.type);
    const related = event.relatedCharacterIds ?? [];
    return (
      <li key={index}>
        <strong>{knownType ? formatLifeEvent(event.type) : '유형 미확인'}</strong>
        <span>{minute === undefined ? '시각 미확인' : formatDay(minute)}</span>
        {related.length > 0 && <small>관련 주민 · {related.map(id => {
          const person = residents.find(candidate => candidate.id === id);
          return person?.name ? `${formatResidentName(person.name)} (#${id})` : `주민 #${id}`;
        }).join(', ')}</small>}
      </li>
    );
  });

  return (
    <section aria-label="생애 기록" className="focused-life-section resident-life-history">
      <h3>생애 기록</h3>
      {rows.length > 0 ? <>
        <ol>{rows.slice(0, 3)}</ol>
        {rows.length > 3 && <details>
          <summary>이전 기록 {rows.length - 3}건</summary>
          <ol start={4}>{rows.slice(3)}</ol>
        </details>}
      </> : <p className="hint">{Array.isArray(history)
        ? '이 주민에게 기록된 생애 사건이 없습니다.'
        : '이 주민의 생애 기록을 확인할 수 없습니다.'}</p>}
    </section>
  );
}
