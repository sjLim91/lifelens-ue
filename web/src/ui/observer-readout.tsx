import { useState } from 'react';
import { ObserverIcon } from './observer-controls';
import { CognitiveShadowPanel } from './cognitive-shadow-panel';
import type { Resident, WorldObjectsPayload } from '../runtime/core-types';
import { classicResidentAssetNotice, type ObserverSnapshot } from '../state/observer-store';
import {
  formatBelief,
  formatBiome,
  formatDay,
  formatDevelopment,
  formatGenetics,
  formatKinship,
  formatLifeCondition,
  formatLifeStage,
  formatLocationText,
  formatMemoryText,
  formatMaterial,
  formatPartnerStage,
  formatPercent,
  formatPregnancyStage,
  formatResidentName,
  formatSex,
  formatTrait,
  formatWeather,
} from './observer-format';
import { residentGatherReason, residentStatusText } from './resident-status';
import { summarizeResidentMemories } from './resident-memory';
import { deriveResidentExperienceHighlights, recentResidentArtifactRepairOutcome, recentResidentGatherAndMealOutcome } from './resident-experiences';
import { ResidentNeeds } from './resident-needs';
import { ResidentLifeHistory } from './resident-life-history';
import { ResidentCausalTimeline } from './resident-causal-timeline';
import { ResidentMindPanel } from './resident-mind-panel';
import { ResidentInventionPanel } from './resident-invention';
import { ResidentProductionPanel } from './resident-production-plan';
import { CivilizationEraBadge } from './civilization-era';

export function RuntimeBadge({
  runtime,
}: {
  runtime: ObserverSnapshot['runtime'];
}) {
  const text = runtime.status === 'ready'
    ? '시뮬레이션 코어 연결됨'
    : runtime.status === 'error'
      ? '시뮬레이션 코어 연결 실패'
      : '시뮬레이션 코어 불러오는 중…';

  const className = runtime.status === 'loading' ? 'pending' : runtime.status;
  return <div id="status" className={`status ${className}`} title={text}>
    <span className="status-dot" aria-hidden="true" />
    <span className="status-copy">{runtime.status === 'ready' ? '연결됨' : runtime.status === 'error' ? '연결 오류' : '연결 중'}</span>
    <span className="sr-only">{text}</span>
  </div>;
}

export function WorldOverlay({
  snapshot,
}: {
  snapshot: ObserverSnapshot;
}) {
  const center = snapshot.terrain?.chunks.find(
    (chunk) => chunk.x === snapshot.camera.centerChunkX
      && chunk.y === snapshot.camera.centerChunkY,
  );
  const forest = Math.round(
    Math.max(0, Math.min(1, Number(center?.forestCoverage01) || 0)) * 100,
  );

  const residentAssetNotice = classicResidentAssetNotice(snapshot);
  return (
    <div className="world-overlay">
      <div className="world-overview-card">
      <span className="world-overview-eyebrow">세계의 시간</span>
      <span id="timeLabel" className="world-overlay-primary">
        {formatDay(snapshot.world.minute)}
      </span>
      <span id="weatherLabel">
        {snapshot.environment?.available
          ? `${formatWeather(snapshot.environment.summary)} · ${Math.round(Number(snapshot.environment.airTemperatureC) || 0)}°C`
          : '날씨 분석 중'}
      </span>
      </div>
      <div className="world-context-row">
      <span id="biomeLabel">
        {center
          ? `${formatBiome(center.biome)} · 숲 ${forest}%`
          : '환경 분석 중'}
      </span>
      <CivilizationEraBadge era={snapshot.civilization.available ? snapshot.civilization.era : undefined} />
      <span id="livingOverlay">
        {snapshot.world.livingResidents !== undefined
          ? `인구 ${snapshot.world.livingResidents}`
          : '인구 —'}
      </span>
      </div>
      {residentAssetNotice && <div className="world-context-row">
        <span role="status">{residentAssetNotice === 'loading'
          ? '주민 모습 불러오는 중…' : '주민 모습을 불러오지 못했습니다.'}</span>
      </div>}
    </div>
  );
}

export function ObserverMetrics({
  snapshot,
}: {
  snapshot: ObserverSnapshot;
}) {
  return (
    <div className="metrics">
      <div><span>생존 인구</span><b id="living">{snapshot.world.livingResidents ?? '—'}</b></div>
      <div><span>가구</span><b id="households">{snapshot.world.households ?? '—'}</b></div>
      <div><span>커플</span><b id="couples">{snapshot.world.activeCouples ?? '—'}</b></div>
      <div><span>주요 사건</span><b id="events">{snapshot.world.majorLifeEvents ?? '—'}</b></div>
    </div>
  );
}

function residentDisplayName(
  residents: Resident[],
  id: string | undefined,
  fallbackName?: string,
): string {
  if (fallbackName?.trim()) return formatResidentName(fallbackName);
  if (!id) return '대상 미확인';
  const resident = residents.find((candidate) => candidate.id === String(id));
  return resident ? formatResidentName(resident.name) : `주민 #${id}`;
}

function ResidentCard({
  resident,
  residents,
  worldObjects,
  selected,
  onSelect,
}: {
  resident: Resident;
  residents: Resident[];
  worldObjects?: WorldObjectsPayload;
  selected: boolean;
  onSelect: (residentId: string) => void;
}) {
  const statusText = residentStatusText(resident, residents, worldObjects);
  return (
    <button
      type="button"
      className={`resident-card resident-card-button ${selected ? 'selected' : ''}`}
      onClick={() => onSelect(resident.id)}
      aria-pressed={selected}
    >
      <div className="resident-summary">
        <span className="resident-avatar" aria-hidden="true">{formatResidentName(resident.name).slice(0, 1)}</span>
        <div className="resident-title">
          <strong>{formatResidentName(resident.name)}</strong>
          <span>{formatSex(resident.sex)} · {statusText}</span>
        </div>
        <span className="resident-card-arrow" aria-hidden="true">↗</span>
      </div>
      <ResidentNeeds needs={resident.needs} compact />
      <small className="resident-card-footer">
        <span>{resident.hasPosition
          ? `좌표 ${resident.gridX}, ${resident.gridY}`
          : '위치 확인 불가'}</span>
        <span>자세히 보기 →</span>
      </small>
    </button>
  );
}

export function SelectedResidentReadout({
  resident,
  minute,
  residents,
  worldObjects,
  onClear,
}: {
  resident: Resident | null;
  minute: number | undefined;
  residents: Resident[];
  worldObjects?: WorldObjectsPayload;
  onClear: () => void;
}) {
  const [showAllMemories, setShowAllMemories] = useState(false);
  const [showAllBeliefs, setShowAllBeliefs] = useState(false);
  const [showAllRelationships, setShowAllRelationships] = useState(false);
  const [showAllFamily, setShowAllFamily] = useState(false);
  if (!resident) {
    return (
      <div className="focused-life-empty">
        <ObserverIcon name="people" />
        <strong>관찰할 주민을 선택해 주세요</strong>
        <span>월드의 사람을 터치하면 그 사람의 현재 삶을 자세히 관찰할 수 있습니다.</span>
      </div>
    );
  }

  const relationships = resident.relationships ?? [];
  const importantRelationships = relationships.slice(0, showAllRelationships ? 32 : 4);
  const beliefs = (resident.beliefs ?? []).slice(0, showAllBeliefs ? 32 : 3);
  const visibleMemories = summarizeResidentMemories(
    resident.memories,
    showAllMemories ? 32 : 3,
  ).map(({ memory, tags, repeatCount }) => ({
    memory,
    subjectName: memory.who === '0' ? null : residentDisplayName(residents, memory.who),
    tags,
    repeatCount,
  }));
  const experienceHighlights=deriveResidentExperienceHighlights(resident.memories,3);
  const visibleBeliefs = beliefs.map((belief) => ({
    belief,
    subjectName: belief.subject === '0' ? null : residentDisplayName(residents, belief.subject),
  }));
  const topTraits = Object.entries(resident.traits ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const emotionLabels: Record<string, string> = {
    joy: '기쁨',
    sadness: '슬픔',
    anger: '분노',
    fear: '두려움',
    embarrassment: '당혹',
    pride: '자부심',
    jealousy: '질투',
    affection: '애정',
    anxiety: '불안',
    relief: '안도',
    grief: '비탄',
  };
  const strongestEmotion = Object.entries(resident.emotion ?? {})
    .filter(
      (entry): entry is [string, number] => (
        entry[0] in emotionLabels
        && typeof entry[1] === 'number'
      ),
    )
    .sort((a, b) => b[1] - a[1])[0];

  const conditionEntries = Object.entries(resident.lifeCondition ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number');

  const geneticsEntries = Object.entries(resident.genetics ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number');

  const developmentEntries = Object.entries(resident.development ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number');
  const developmentVisible = [
    'Baby',
    'Toddler',
    'Child',
    'Teen',
  ].includes(resident.lifeStage ?? '');


  const family = resident.family;
  const household = resident.household;
  const pregnancy = resident.pregnancy;
  const ownHouseholdMember = household?.members?.find(
    (member) => member.id === resident.id,
  );
  const partner = family?.hasActivePartner && family.partnerName
    ? `${formatResidentName(family.partnerName)} · ${formatPartnerStage(family.partnerStage)}`
    : '현재 파트너 없음';
  const closeFamily = [
    ...(family?.parents ?? []),
    ...(family?.children ?? []),
    ...(family?.siblings ?? []),
  ].slice(0, showAllFamily ? 32 : 6);
  const statusText = residentStatusText(resident, residents, worldObjects);
  const healthStageLabels: Record<string, string> = {
    Well: '일반',
    Exposed: '노출',
    Ill: '질병',
    Recovering: '회복 중',
    Injured: '부상',
    Critical: '위중',
  };
  const health=resident.health;
  const healthStage = health?.stage;
  const healthStageLabel = healthStage && Object.prototype.hasOwnProperty.call(healthStageLabels, healthStage)
    ? healthStageLabels[healthStage]
    : '미확인';
  const migration=resident.migration;
  const showMigrationPressure=
    resident.alive === true && resident.hasPosition === true && migration !== undefined;
  const migrationPercent = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value)
    ? formatPercent(value) : '—';
  const gatherReason = residentGatherReason(resident);
  const foodOutcome = recentResidentGatherAndMealOutcome(resident, minute);
  const repairOutcome = recentResidentArtifactRepairOutcome(resident, minute);
  const activityTarget = !resident.presentation?.active && resident.activityTargetName
    ? ` → ${formatResidentName(resident.activityTargetName)}`
    : '';

  return (
    <article className="focused-life">
      <div className="focused-life-heading">
        <div>
          <span>집중 관찰</span>
          <strong>{formatResidentName(resident.name)}</strong>
        </div>
        <button type="button" onClick={onClear} aria-label="선택 해제">×</button>
      </div>

      <div className="focused-life-identity">
        <span>{formatSex(resident.sex)}</span>
        <span>{formatLifeStage(resident.lifeStage)}</span>
        <span>{resident.ageYears !== undefined ? `${resident.ageYears}세` : '나이 —'}</span>
      </div>

      <p className="focused-life-activity">
        현재 <b>{statusText}</b>{activityTarget}
      </p>

      {gatherReason && <p className="resident-gather-reason">{gatherReason}</p>}
      {foodOutcome && <p className="resident-food-outcome">{foodOutcome}</p>}
      {repairOutcome && <p className="hint resident-repair-outcome">{repairOutcome}</p>}
      <ResidentNeeds needs={resident.needs} />
      <ResidentLifeHistory key={`life-history-${resident.id}`} resident={resident} residents={residents} />
      <ResidentMindPanel key={resident.id} resident={resident} residents={residents} />
      <ResidentCausalTimeline resident={resident} residents={residents} />
      <ResidentProductionPanel resident={resident} />
      <ResidentInventionPanel resident={resident} />
      <CognitiveShadowPanel resident={resident} residents={residents} />
      {experienceHighlights.length > 0 ? (
        <div className="focused-life-section">
          <h3>직접 경험으로 배운 것</h3>
          <p className="hint">
            이 사람의 실제 기억입니다. AI 모델의 상상이나 별도 생성된 세계 상태가 아닙니다.
          </p>
          {experienceHighlights.map((experience) => (
            <div className="memory-row" key={experience.key}>
              <span><b>{experience.title}</b> · {experience.detail}</span>
              <small>
                {formatDay(experience.minute)}
                {experience.location
                  ? ` · ${formatLocationText(experience.location)}`
                  : ''}
              </small>
            </div>
          ))}
        </div>
      ) : null}

      {showMigrationPressure ? (
        <div className="focused-life-section">
          <h3>이동 / 이주 압력</h3>
          <p className="hint">이주 압력과 탐색 대상이며, 이주 결정이나 완료를 뜻하지 않습니다.</p>
          <div className="focused-life-chips">
            <span>
              현재 압력 <b>{migrationPercent(migration?.pressure01)}</b>
            </span>
            <span>
              부족 자원 <b>{formatMaterial(migration?.bottleneckMaterial)}</b>
            </span>
            <span>
              지역 희소성 <b>{migrationPercent(migration?.resourceScarcity01)}</b>
            </span>
            <span>
              이동 부담 <b>{migrationPercent(migration?.travelBurden01)}</b>
            </span>
            <span>
              정착 애착 <b>{migrationPercent(migration?.settlementAttachment01)}</b>
            </span>
            <span>인구 압력 <b>{migrationPercent(migration?.populationPressure01)}</b></span>
            <span>탐험 성향 <b>{migrationPercent(migration?.explorationDisposition01)}</b></span>
            {migration?.candidate
              ? <span className="life-event-chip">이주 압력 후보</span>
              : null}
            {migration?.hasFrontierTarget
              ? (
                  <span>
                    탐색 거리 <b>{Number.isFinite(migration.frontierDistanceChunks) ? migration.frontierDistanceChunks : '—'}청크</b>
                  </span>
                )
              : null}
          </div>
        </div>
      ) : null}

      <div className="focused-life-section">
        <h3>감정</h3>
        <div className="focused-life-inline">
          <span>
            중심 감정 <b>{strongestEmotion ? emotionLabels[strongestEmotion[0]] : '평온'}</b>
          </span>
          <span>
            강도 <b>{formatPercent(resident.emotion?.intensity)}</b>
          </span>
        </div>
      </div>

      <div className="focused-life-section">
        <h3>성향</h3>
        <div className="focused-life-chips">
          {topTraits.length > 0
            ? topTraits.map(([key, value]) => (
                <span key={key}>
                  {formatTrait(key)} <b>{formatPercent(value)}</b>
                </span>
              ))
            : <span>성향 데이터 확인 중</span>}
        </div>
      </div>

      <div className="focused-life-section">
        <h3>건강 지표</h3>
        <div className="focused-life-chips">
          <span>질병·부상 단계 <b>{healthStageLabel}</b></span>
          {health && <>
            <span>활동 능력 <b>{formatPercent(health.functionalCapacity)}</b></span>
            <span>병원체 부담 <b>{formatPercent(health.pathogenLoad)}</b></span>
            <span>질병 심각도 <b>{formatPercent(health.illnessSeverity)}</b></span>
            <span>면역 <b>{formatPercent(health.immunity)}</b></span>
            <span>부상 <b>{formatPercent(health.injurySeverity)}</b></span>
            <span>환경 스트레스 <b>{formatPercent(health.environmentalStress)}</b></span>
            <span>돌봄 지식 <b>{formatPercent(health.careKnowledge)}</b></span>
            {(health.infectionEpisodes ?? 0) > 0
              ? <span>감염 경험 <b>{health.infectionEpisodes}</b></span>
              : null}
            {(health.recoveryEpisodes ?? 0) > 0
              ? <span>회복 경험 <b>{health.recoveryEpisodes}</b></span>
              : null}
            {(health.accidentEpisodes ?? 0) > 0
              ? <span>사고 경험 <b>{health.accidentEpisodes}</b></span>
              : null}
          </>}
        </div>
      </div>

      {conditionEntries.length > 0 ? (
        <div className="focused-life-section">
          <h3>신체 / 생애 조건</h3>
          <div className="focused-life-chips">
            {conditionEntries.map(([key, value]) => (
              <span key={key}>
                {formatLifeCondition(key)} <b>{formatPercent(value)}</b>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {geneticsEntries.length > 0 ? (
        <div className="focused-life-section">
          <h3>유전</h3>
          <div className="focused-life-chips">
            {geneticsEntries.map(([key, value]) => (
              <span key={key}>
                {formatGenetics(key)} <b>{formatPercent(value)}</b>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {developmentVisible && developmentEntries.length > 0 ? (
        <div className="focused-life-section">
          <h3>발달</h3>
          <div className="focused-life-chips">
            {developmentEntries.map(([key, value]) => (
              <span key={key}>
                {formatDevelopment(key)} <b>{formatPercent(value)}</b>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="focused-life-section">
        <h3>관계</h3>
        {importantRelationships.length > 0
          ? importantRelationships.map((relationship) => (
              <div className="relationship-row" key={relationship.targetId}>
                <strong>{residentDisplayName(
                  residents,
                  relationship.targetId,
                  relationship.targetName,
                )}</strong>
                <span>유대 {formatPercent(relationship.socialBond)}</span>
                <span>신뢰 {formatPercent(relationship.trust)}</span>
                {Number(relationship.conflict) > 0.05
                  ? <span>갈등 {formatPercent(relationship.conflict)}</span>
                  : null}
                {Number(relationship.romancePotential) > 0.2
                  ? <span>연애 {formatPercent(relationship.romancePotential)}</span>
                  : null}
              </div>
            ))
          : <div className="focused-life-muted">아직 뚜렷한 관계가 없습니다.</div>}
        {relationships.length > 4 && <button type="button" onClick={() => setShowAllRelationships(v => !v)}>
          {showAllRelationships ? '관계 요약 보기' : `관계 더 보기 · 관찰 ${relationships.length}명`}
        </button>}
      </div>

      <div className="focused-life-section">
        <h3>가족</h3>
        <div className="focused-life-inline">
          <span>파트너 <b>{partner}</b></span>
          <span>자녀 <b>{family?.children?.length ?? 0}</b></span>
          {family?.cohabitingWithPartner
            ? <span className="life-event-chip">동거 중</span>
            : null}
          {family?.expectingChild
            ? (
                <span className="life-event-chip">
                  {family.isGestationalParent ? '본인 임신 진행 중' : '파트너 임신 진행 중'}
                </span>
              )
            : null}
        </div>
        {closeFamily.length > 0 ? (
          <div className="focused-life-chips">
            {closeFamily.map((member) => (
              <span key={member.id}>
                {residentDisplayName(residents, member.id, member.name)}
                {' · '}
                <b>{formatKinship(member.kinship)}</b>
              </span>
            ))}
          </div>
        ) : null}
        {((family?.parents?.length ?? 0) + (family?.children?.length ?? 0) + (family?.siblings?.length ?? 0)) > 6
          && <button type="button" onClick={() => setShowAllFamily(v => !v)}>{showAllFamily ? '가족 요약 보기' : '가족 더 보기'}</button>}
        {household ? (
          <div className="focused-life-chips">
            <span>가구 <b>#{household.id}</b></span>
            <span>구성원 <b>{household.members?.length ?? 0}</b></span>
            <span>공동 자원 <b>{Math.round(Number(household.resources) || 0)}</b></span>
            <span>공동 자금 <b>{Math.round(Number(household.sharedMoney) || 0)}</b></span>
            {ownHouseholdMember
              ? (
                  <span>
                    가구 기여 <b>{formatPercent(ownHouseholdMember.contributionWeight)}</b>
                  </span>
                )
              : null}
            {ownHouseholdMember?.responsibilities?.caregiving
              ? (
                  <span>
                    돌봄 역할 <b>{formatPercent(ownHouseholdMember.responsibilities.caregiving)}</b>
                  </span>
                )
              : null}
          </div>
        ) : null}
        {pregnancy ? (
          <div className="focused-life-chips">
            <span>
              임신 단계 <b>{formatPregnancyStage(pregnancy.stage)}</b>
            </span>
            {pregnancy.dueMinute !== undefined
              ? <span>출산 예정 <b>{formatDay(pregnancy.dueMinute)}</b></span>
              : null}
            <span>임신 건강 <b>{formatPercent(pregnancy.health)}</b></span>
            <span>영양 <b>{formatPercent(pregnancy.nutrition)}</b></span>
            <span>피로 <b>{formatPercent(pregnancy.fatigue)}</b></span>
            <span>스트레스 <b>{formatPercent(pregnancy.stress)}</b></span>
          </div>
        ) : null}
      </div>

      <div className="focused-life-section">
        <h3>기억</h3>
        {visibleMemories.length > 0
          ? visibleMemories.map(({ memory, subjectName, tags, repeatCount }, index) => (
              <div className="memory-row" key={`${memory.minute ?? 0}:${index}`}>
                <span>{subjectName !== null && <><b>{subjectName}</b> · </>}{formatMemoryText(memory.what)}</span>
                <small>
                  신뢰도 {formatPercent(memory.effectiveConfidence ?? memory.confidence)}
                  {memory.recallScore !== undefined
                    ? ` · 회상 ${formatPercent(memory.recallScore)}`
                    : ''}
                  {repeatCount > 1 ? ` · 반복 ${repeatCount}회` : ''}
                  {memory.where ? ` · ${formatLocationText(memory.where)}` : ''}
                  {tags.length ? (
                    <>
                      {' · '}
                      {tags.map((tag) => (
                        <span className="memory-tag" key={tag}>#{tag}</span>
                      ))}
                    </>
                  ) : null}
                </small>
              </div>
            ))
          : <div className="focused-life-muted">아직 강하게 남은 기억이 없습니다.</div>}
        {(resident.memories?.length ?? 0) > 3 && <button type="button" onClick={() => setShowAllMemories(v => !v)}>
          {showAllMemories ? '기억 요약 보기' : `기억 더 보기 · 관찰 ${resident.memories!.length}건`}
        </button>}
      </div>

      {visibleBeliefs.length > 0 ? (
        <div className="focused-life-section">
          <h3>믿음과 가설</h3>
          <p className="hint">이 주민이 현재 믿는 내용입니다. 확신이 높아도 세계의 확정된 사실을 뜻하지는 않습니다.</p>
          {visibleBeliefs.map(({ belief, subjectName }, index) => (
            <div className="belief-row" key={`${belief.subject ?? '0'}:${index}`}>
              <span>{subjectName && <><b>{subjectName}</b> · </>}{formatBelief(belief.proposition)}</span>
              <small>
                확신 {formatPercent(belief.confidence)}
                {belief.supportCount !== undefined
                  ? ` · 지지 ${belief.supportCount}`
                  : ''}
                {belief.contradictionCount !== undefined
                  ? ` · 반박 ${belief.contradictionCount}`
                  : ''}
              </small>
            </div>
          ))}
          {(resident.beliefs?.length ?? 0) > 3 && <button type="button" onClick={() => setShowAllBeliefs(v => !v)}>
            {showAllBeliefs ? '믿음 요약 보기' : `믿음 더 보기 · 관찰 ${resident.beliefs!.length}건`}
          </button>}
        </div>
      ) : null}

      <small>
        {resident.hasPosition
          ? `현재 좌표 ${resident.gridX}, ${resident.gridY}`
          : '현재 위치를 확인하는 중'}
      </small>
    </article>
  );
}

export function ResidentReadout({
  residents,
  worldObjects,
  selectedResidentId,
  onSelect,
}: {
  residents: Resident[];
  worldObjects?: WorldObjectsPayload;
  selectedResidentId: string | null;
  onSelect: (residentId: string) => void;
}) {
  return (
    <>
      <div className="panel-heading">
        <h2>주민</h2>
        <span id="residentCount">{residents.length}</span>
      </div>
      <div id="residentList" className="resident-list">
        {residents.length > 0
          ? residents.map((resident) => (
              <ResidentCard
                key={resident.id}
                resident={resident}
                residents={residents}
                worldObjects={worldObjects}
                selected={resident.id === selectedResidentId}
                onSelect={onSelect}
              />
            ))
          : <div className="empty">표시할 주민이 없습니다.</div>}
      </div>
    </>
  );
}




