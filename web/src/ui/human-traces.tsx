import type { HumanTrace, Resident, TerrainWindow } from '../runtime/core-types';
import { describeHumanTrace, visibleHumanTraces } from '../state/human-traces';

export function HumanTraceDetail({ trace, residents, onClose }: {
  trace: HumanTrace; residents: Resident[]; onClose: () => void;
}) {
  const description = describeHumanTrace(trace, residents);
  return (
    <div className="human-trace-detail">
      <div className="human-trace-heading">
        <strong>{description.title}</strong>
        <button type="button" className="human-trace-close" onClick={onClose} aria-label="장소 선택 해제">×</button>
      </div>
      <span className={`human-trace-status trace-${trace.kind}`}>{description.status}</span>
      <p>{description.detail}</p>
      <small>{description.note}</small>
      {trace.kind === 'Facility' && <small>{trace.state === 'Planned' || trace.state === 'UnderConstruction'
        ? '건설 장소를 표시합니다. 선택한 곳은 바닥의 위치 강조선으로 확인할 수 있습니다.'
        : '시설은 실제 구조물로 표시되며, 선택한 시설만 바닥에 얇은 위치 강조선이 나타납니다.'}</small>}
    </div>
  );
}

export function HumanTracePanel({ terrain, selectedId, onFocus }: {
  terrain: TerrainWindow | null; selectedId: string | null; onFocus: (id: string) => void;
}) {
  const traces = visibleHumanTraces(terrain);
  if (!terrain?.available || !terrain.humanTraces) {
    return <p className="focused-life-muted">자원 변화와 생활 흔적 정보를 사용할 수 없습니다.</p>;
  }
  if (!traces.length) {
    return <p className="focused-life-muted">이 주변의 자원 변화와 주민이 남긴 흔적을 살펴볼 수 있습니다.</p>;
  }
  const renderTrace = (trace: HumanTrace) => {
    const description = describeHumanTrace(trace);
    return (
      <button type="button" key={trace.id}
        className={`human-trace-item ${trace.id === selectedId ? 'selected' : ''}`}
        onClick={() => onFocus(trace.id)}
        aria-label={`${description.title}, ${description.status}, 이 장소 보기`}
        aria-pressed={trace.id === selectedId}>
        <span><strong>{description.title}</strong><small>{description.status}</small></span>
        <span aria-hidden="true">보기 ↗</span>
      </button>
    );
  };
  return (
    <div className="human-trace-list">
      <p className="hint">주변의 자원 변화와 생활 흔적 {terrain.humanTraces.total}곳 · 선택하면 그 장소로 이동합니다.</p>
      {traces.slice(0, 6).map(renderTrace)}
      {traces.length > 6 && <details>
        <summary>주변 흔적 {traces.length - 6}곳 더 보기</summary>
        {traces.slice(6).map(renderTrace)}
      </details>}
      {terrain.humanTraces.total > traces.length && <p className="hint">가까운 {traces.length}곳을 표시 중입니다. 다른 곳으로 이동하면 주변 흔적이 바뀝니다.</p>}
    </div>
  );
}
