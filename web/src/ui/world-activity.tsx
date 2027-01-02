import { buildingStatus } from '../state/human-traces';
import type {
  CivilizationDiscovery,
  CivilizationWorldFacility,
  CivilizationWorldPayload,
  CivilizationWorldResource,
  HumanTrace,
  Resident,
  WorldObjectsPayload,
} from '../runtime/core-types';
import { observerActions } from '../state/observer-actions';
import { settlementLabel } from '../state/settlement-observation';
import {
  KOREAN_COLLECTIVE_RECORD_STAGE_LABELS,
  KOREAN_SOCIETY_COORDINATION_TASK_LABELS,
  KOREAN_SOCIETY_INSTITUTION_LABELS,
  KOREAN_SOCIETY_RESOURCE_DISPOSITION_LABELS,
  KOREAN_SOCIETY_ROLE_LABELS,
} from '../localization/korean';
import {
  formatFacilityKind,
  formatFacilityState,
  formatMaterial,
  formatPercent,
  formatSanitationSiteKind,
  formatResidentName,
  formatTechnique,
} from './observer-format';

interface TechnologySummary {
  technique: string;
  firstFactId: string;
  firstDiscovererId: string;
  firstDiscovererName: string;
  firstMinute: number;
  latestMinute: number;
  livingKnowerCount: number | null;
}

function groupTechnologyDiscoveries(
  discoveries: CivilizationDiscovery[],
): TechnologySummary[] {
  const grouped = new Map<string, TechnologySummary>();

  for (const discovery of discoveries) {
    const technique = discovery.technique || discovery.factId;
    const minute = Number(discovery.minute) || 0;
    // Legacy data without a current count is not evidence of zero.
    const knowerCount = Number.isSafeInteger(discovery.livingKnowerCount) && discovery.livingKnowerCount >= 0
      ? discovery.livingKnowerCount : null;
    const existing = grouped.get(technique);

    if (!existing) {
      grouped.set(technique, {
        technique,
        firstFactId: discovery.factId,
        firstDiscovererId: discovery.discovererId,
        firstDiscovererName: discovery.discovererName,
        firstMinute: minute,
        latestMinute: minute,
        livingKnowerCount: knowerCount,
      });
      continue;
    }

    if (minute < existing.firstMinute) {
      existing.firstFactId = discovery.factId;
      existing.firstDiscovererId = discovery.discovererId;
      existing.firstDiscovererName = discovery.discovererName;
      existing.firstMinute = minute;
    }

    existing.latestMinute = Math.max(existing.latestMinute, minute);
    if (knowerCount !== null) {
      existing.livingKnowerCount = Math.max(existing.livingKnowerCount ?? knowerCount, knowerCount);
    }
  }

  return [...grouped.values()]
    .sort((a, b) => b.firstMinute - a.firstMinute);
}

function currentKnowledgeCount(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value : null;
}

function formatKnowledgePopulation(count: number | null, living: number | null): string {
  if (count === null || (living !== null && count > living)) return '미확인';
  return living !== null && living > 0 ? `${count}/${living}명` : `${count}명`;
}

function facilitySort(a: CivilizationWorldFacility, b: CivilizationWorldFacility): number {
  const priority = (facility: CivilizationWorldFacility): number => {
    if (facility.state === 'UnderConstruction') return 3;
    if (facility.state === 'Planned') return 2;
    if (facility.state === 'Operational') return 1;
    return 0;
  };
  const byPriority = priority(b) - priority(a);
  if (byPriority !== 0) return byPriority;
  return (Number(b.startedMinute) || 0) - (Number(a.startedMinute) || 0);
}

// Only join a pressure row to a visible, currently corroborated Core trace.
function focusedResourceTrace(resource: CivilizationWorldResource, traces: readonly HumanTrace[]) {
  return traces.find(trace => trace.kind === 'ResourceUse'
    && trace.id === `resource:${resource.id}`
    && trace.gridX === resource.gridX && trace.gridY === resource.gridY
    && trace.material === resource.material
    && trace.quantity === resource.quantity
    && trace.baselineQuantity === resource.maxQuantity);
}

export function WorldActivityPanel({
  civilization,
  worldObjects,
  residents,
  onFocusGrid,
  visibleTraces = [],
  onFocusResourceTrace,
}: {
  civilization: CivilizationWorldPayload;
  worldObjects: WorldObjectsPayload;
  residents: Resident[];
  onFocusGrid: (gridX: number, gridY: number) => void;
  visibleTraces?: readonly HumanTrace[];
  onFocusResourceTrace?: (id: string) => void;
}) {
  const names = new Map(residents.map(resident => [
    resident.id, resident.name?.trim() ? formatResidentName(resident.name) : resident.name,
  ]));
  const settlements = [...(civilization.settlements ?? [])]
    .filter(settlement => settlement.active)
    .sort((a, b) => (
      Number(b.residentCount) - Number(a.residentCount)
      || Number(b.operationalFacilityCount) - Number(a.operationalFacilityCount)
      || String(a.id).localeCompare(String(b.id))
    ));
  const tradeRoutes = [...(civilization.tradeRoutes ?? [])]
    .sort((a, b) => (
      Number(b.active) - Number(a.active)
      || Number(b.exchangeCount) - Number(a.exchangeCount)
      || String(a.id).localeCompare(String(b.id))
    ));
  const facilities = [...(civilization.facilities ?? [])]
    .sort(facilitySort)
    .slice(0, 4);
  const technologySummaries = groupTechnologyDiscoveries(
    civilization.recentDiscoveries ?? [],
  ).slice(0, 6);
  // A filtered resident list is not a population total. Only Core supplies
  // the denominator; legacy snapshots can show a count without one.
  const livingResidentCount = currentKnowledgeCount(civilization.society?.livingResidentCount);
  const pressuredResources = [...(civilization.resources ?? [])]
    .filter(resource => (
      Number(resource.maxQuantity) > 0
      && Number(resource.quantity) / Number(resource.maxQuantity) <= 0.35
    ))
    .sort((a, b) => (
      (Number(a.quantity) / Math.max(1, Number(a.maxQuantity)))
      - (Number(b.quantity) / Math.max(1, Number(b.maxQuantity)))
    ))
    .slice(0, 3);
  const sanitationSites = worldObjects.sanitationSites ?? [];
  const activeSanitation = sanitationSites.filter(site => site.active);
  const smartObjects = worldObjects.smartObjects ?? [];
  const reservedObjects = smartObjects.filter(object => (
    object.reservedById
    && object.reservedById !== '0'
  )).length;
  const society = civilization.society;
  const activeInstitutions = (society?.institutions ?? [])
    .filter(institution => institution.active)
    .sort((a, b) => Number(b.strength01) - Number(a.strength01));
  const pressuredDemands = (society?.demands ?? [])
    .filter(demand => Number(demand.demand01) >= 0.25)
    .sort((a, b) => Number(b.demand01) - Number(a.demand01))
    .slice(0, 4);
  const roleCounts = new Map<string, number>();
  for (const resident of society?.residents ?? []) {
    roleCounts.set(resident.role, (roleCounts.get(resident.role) ?? 0) + 1);
  }
  const roleSummary = [...roleCounts.entries()]
    .filter(([role]) => role !== 'Generalist')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const coordinationSummary = (society?.coordination ?? [])
    .filter(directive => directive.task !== 'None')
    .sort((a, b) => Number(b.priority01) - Number(a.priority01))
    .slice(0, 4);

  if (
    civilization.available !== true
    && worldObjects.available !== true
  ) {
    return (
      <div className="focused-life-muted">
        월드 활동 정보를 불러오는 중입니다.
      </div>
    );
  }

  return (
    <div className="observation-feed-panel world-activity-panel">
      <div className="focused-life-chips">
        <span>자원 노드 <b>{civilization.resourceNodeCount ?? 0}</b></span>
        <span>저장량 <b>{civilization.totalStoredUnits ?? 0}</b></span>
        <span>시설 <b>{civilization.facilityCount ?? 0}</b></span>
        <span>
          정착지 <b>{civilization.activeSettlementCount ?? settlements.length}</b>
        </span>
        <span>
          교역로 <b>{civilization.activeTradeRouteCount ?? tradeRoutes.filter(route => route.active).length}</b>
        </span>
        <span>재현 가능 기술 <b>{civilization.uniqueReproducibleTechniqueTypes ?? 0}</b></span>
      </div>

      {society ? (
        <div className="focused-life-section">
          <h3>사회·경제</h3>
          <div className="focused-life-chips">
            <span>전문화 <b>{society.specializedResidentCount}/{society.livingResidentCount}명</b></span>
            <span>최근 교육 전수 <b>{society.recentTeachingReceipts}</b></span>
            <span>도제 관계 <b>{society.apprenticeshipCount}</b></span>
            <span>교환 기록 <b>{society.exchangeFactCount}</b></span>
            <span>거래 파트너 <b>{society.tradePartnershipCount}</b></span>
            <span>조직 멤버십 <b>{society.institutionMembershipCount}</b></span>
            <span>활성 조직 <b>{society.activeInstitutionCount}</b></span>
            <span>생산 조정 <b>{society.coordinatedResidentCount}명</b></span>
            <span>공동 기여 <b>{society.sharedContributionFactCount}</b></span>
            <span>기록 매체 <b>{society.recordMediaUnits}</b></span>
            <span>영구 기록 <b>{society.durableRecordFactCount}</b></span>
            <span>
              전승 단계 <b>{KOREAN_COLLECTIVE_RECORD_STAGE_LABELS[society.recordStage] ?? society.recordStage}</b>
            </span>
          </div>
          {roleSummary.length > 0 ? (
            <div className="focused-life-inline">
              {roleSummary.map(([role, count]) => (
                <span key={role}>
                  {KOREAN_SOCIETY_ROLE_LABELS[role] ?? role} <b>{count}명</b>
                </span>
              ))}
            </div>
          ) : null}
          {coordinationSummary.length > 0 ? (
            <div className="focused-life-inline">
              {coordinationSummary.map(directive => (
                <span key={`${directive.residentId}:${directive.task}`}>
                  {names.get(directive.residentId) || directive.residentId}
                  {' · '}
                  {KOREAN_SOCIETY_COORDINATION_TASK_LABELS[directive.task] ?? directive.task}
                  {' · '}
                  {KOREAN_SOCIETY_RESOURCE_DISPOSITION_LABELS[directive.resourceDisposition]
                    ?? directive.resourceDisposition}
                </span>
              ))}
            </div>
          ) : null}
          {activeInstitutions.length > 0 ? (
            <div className="focused-life-chips">
              {activeInstitutions.map(institution => (
                <span key={institution.kind}>
                  {KOREAN_SOCIETY_INSTITUTION_LABELS[institution.kind] ?? institution.kind}
                  {' '}
                  <b>{formatPercent(institution.strength01)}</b>
                </span>
              ))}
            </div>
          ) : null}
          {pressuredDemands.length > 0 ? (
            <div className="focused-life-inline">
              {pressuredDemands.map(demand => (
                <span key={demand.material}>
                  {formatMaterial(demand.material)} 부족
                  {' '}
                  <b>{demand.deficitUnits}</b>
                  {' · '}
                  수요 {formatPercent(demand.demand01)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {settlements.length > 0 ? (
        <div className="focused-life-section">
          <h3>정착지</h3>
          {settlements.slice(0, 6).map((settlement) => (
            <button
              type="button"
              className="observation-event observation-event-button"
              key={settlement.id}
              onClick={() => observerActions.selectSettlement(settlement.id, true)}
            >
              <strong>
                {settlementLabel(settlement.id)}
                {settlement.established ? ' · 정착 기반 형성' : ' · 형성 중'}
              </strong>
              <span className="observation-event-detail">
                주민 {settlement.residentCount}명
                {' · '}
                시설 {settlement.operationalFacilityCount}/{settlement.facilityCount}
                {' · '}
                저장소 {settlement.storageSiteCount}
                {' · 생활권 살펴보기'}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {tradeRoutes.length > 0 ? (
        <div className="focused-life-section">
          <h3>정착지 교역망</h3>
          {tradeRoutes.slice(0, 6).map(route => (
            <div
              className="observation-event"
              key={route.id}
            >
              <strong>
                {route.active ? '활성 교역로' : '교역 관계 형성 중'}
              </strong>
              <span className="observation-event-detail">
                거래 증거 {route.exchangeCount}회
                {' · '}
                거래 파트너 {route.partnerCount}쌍
                {' · '}
                거리 {route.distanceGrid}칸
              </span>
              <div className="focused-life-inline">
                <button
                  type="button"
                  className="observation-event-button"
                  onClick={() => onFocusGrid(route.firstGridX, route.firstGridY)}
                >
                  출발 정착지 보기
                </button>
                <button
                  type="button"
                  className="observation-event-button"
                  onClick={() => onFocusGrid(route.secondGridX, route.secondGridY)}
                >
                  도착 정착지 보기
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {facilities.length > 0 ? (
        <div className="focused-life-section">
          <h3>시설 현황</h3>
          {facilities.map(facility => {
            // Core seeds lastWorkedBy with the planner before any labor.
            const improvement=facility.state==='Operational' && buildingStatus(facility.kind,facility);
            const work = facility.constructionWork;
            const workerName = Number.isFinite(work) && work > 0 && facility.lastWorkedBy !== '0'
              ? names.get(facility.lastWorkedBy) : undefined;
            const plannerName = work === 0 && (facility.state === 'Planned' || facility.state === 'UnderConstruction')
              && facility.initiatedBy !== '0' ? names.get(facility.initiatedBy) : undefined;
            return (
              <button
                type="button"
                className="observation-event observation-event-button"
                key={facility.id}
                onClick={() => onFocusGrid(facility.gridX, facility.gridY)}
              >
                <strong>
                  {formatFacilityKind(facility.kind)} · {formatFacilityState(facility.state)}
                </strong>
                <span className="observation-event-detail">
                  {improvement || `진행 ${formatPercent(facility.workProgress)}`}
                  {!improvement && facility.requiredMaterialUnits > 0
                    ? ` · 재료 ${facility.deliveredMaterialUnits}/${facility.requiredMaterialUnits}`
                    : ''}
                  {workerName ? ` · 최근 작업 ${workerName}` : plannerName ? ` · 계획한 주민 ${plannerName}` : ''}
                  {' · 위치 보기'}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {pressuredResources.length > 0 ? (
        <div className="focused-life-section">
          <h3>자원 압박</h3>
          {pressuredResources.map(resource => {
            const trace = onFocusResourceTrace && focusedResourceTrace(resource, visibleTraces);
            return (
              <button
                type="button"
                className="observation-event observation-event-button"
                key={resource.id}
                onClick={() => trace
                  ? onFocusResourceTrace?.(trace.id)
                  : onFocusGrid(resource.gridX, resource.gridY)}
              >
                <strong>{formatMaterial(resource.material)} · 잔량 {resource.quantity}/{resource.maxQuantity}</strong>
                <span className="observation-event-detail">
                  {resource.renewable ? '재생 가능' : '비재생'} · {trace ? '자원 흔적 보기' : '주변 보기'}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {(civilization.constructionPatterns?.length ?? 0) > 0 && <details className="focused-life-section">
        <summary>생활에서 형성된 건축 양식</summary>
        {civilization.constructionPatterns?.map(pattern => <p key={pattern.facilityKind}>
          {['공동 보관소', '화덕', '작업대', '잠자리', '쉼터', '용광로', '경작지'][pattern.facilityKind] ?? '미확인 시설'}
          {' · '}실제 완공 {pattern.completed}곳 · 현재 운영 {pattern.operational}곳 · 사용 {pattern.uses}회
        </p>)}
      </details>}

      {(civilization.inventionCultures?.length ?? 0) > 0 && (
        <details className="focused-life-section">
          <summary>실험 설계의 전파와 쇠퇴</summary>
          {civilization.inventionCultures?.slice(0, 24).map(culture => <p key={culture.designId}>
            설계 #{culture.designId} · 재현 가능 {culture.livingKnowers}명
            {' · '}제작 경험 {culture.livingMakers}명 · 파손되지 않은 물건 {culture.workingArtifacts}개
            {' · '}실제 사용 {culture.uses}회 · 보수 {culture.repairs}회 · 기록 {culture.records}개
            {culture.historicalKnowers > 0 && culture.livingKnowers === 0 ? ' · 생존한 제작 지식 보유자 없음' : ''}
          </p>)}
        </details>
      )}

      {technologySummaries.length > 0 ? (
        <div className="focused-life-section">
          <h3>기술 발전</h3>
          {technologySummaries.map(technology => {
            const discovererName = technology.firstDiscovererName
              || names.get(technology.firstDiscovererId)
              || '알 수 없음';
            const population = civilization.technologyPopulation?.find(
              status => status.technology === technology.technique,
            );
            // Observation and unproven hypotheses count as knowledge records,
            // not as evidence of transmission or ability to reproduce.
            const knownCount = currentKnowledgeCount(population?.livingKnowerCount)
              ?? technology.livingKnowerCount;
            const countLabel = formatKnowledgePopulation(knownCount, livingResidentCount);
            const reproducibleCount = currentKnowledgeCount(population?.reproducibleKnowerCount);
            const reproducibleLabel = formatKnowledgePopulation(
              reproducibleCount !== null && knownCount !== null && reproducibleCount > knownCount
                ? null : reproducibleCount,
              livingResidentCount,
            );

            return (
              <div
                className="observation-event"
                key={technology.technique}
              >
                <strong>{formatTechnique(technology.technique)}</strong>
                <span className="observation-event-detail">
                  최초 발견 {formatResidentName(discovererName)}
                  {' · '}
                  현재 지식 기록 {countLabel}
                  {countLabel !== '미확인' && knownCount !== null && knownCount > 0
                    && ' (관찰이나 가설 포함)'}
                  {' · 재현 가능 '}{reproducibleLabel}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="focused-life-section">
        <h3>생활 인프라</h3>
        <div className="focused-life-inline">
          <span>
            위생 장소 <b>{activeSanitation.length}/{sanitationSites.length}</b>
          </span>
          <span>
            위생 이용 <b>{sanitationSites.reduce((sum, site) => sum + (Number(site.useCount) || 0), 0)}</b>
          </span>
          <span>
            생활 오브젝트 사용 중 <b>{reservedObjects}/{smartObjects.length}</b>
          </span>
        </div>
        {activeSanitation.slice(0, 3).map(site => (
          <button
            type="button"
            className="observation-event observation-event-button"
            key={site.id}
            onClick={() => onFocusGrid(site.gridX, site.gridY)}
          >
            <strong>
              {formatSanitationSiteKind(site.kind)}
            </strong>
            <span className="observation-event-detail">
              이용 {site.useCount}회
              {site.active === true && site.kind === 'DesignatedArea' &&
                typeof site.improvementWork === 'number' && Number.isFinite(site.improvementWork) &&
                site.improvementWork > 0 ? ' · 일부 굴착됨' : ''}
              {' · 위치 보기'}
            </span>
          </button>
        ))}
      </div>

      {(civilization.depletedResourceNodeCount ?? 0) > 0 ? (
        <div className="life-event-chip">
          고갈된 자원 노드 {civilization.depletedResourceNodeCount}곳
        </div>
      ) : null}
    </div>
  );
}

