import { observedSettlements, observedTradeRoutes } from '../render/settlement-presentation';
import { useEffect, useMemo, useRef } from 'react';
import { observerActions } from '../state/observer-actions';
import type { ObserverSnapshot } from '../state/observer-store';
import { representativeStorage, settlementLabel } from '../state/settlement-observation';
import { WORLD_PRESENTATION } from '../render/world-presentation-config';
import { formatItem, formatMaterial } from './observer-format';
import type { ResidentCivilizationItem } from '../runtime/core-types';

function storageStockRows(inventory: ResidentCivilizationItem[] | undefined) {
  const rows = new Map<string, { key: string; label: string; quantity: number }>();
  for (const entry of inventory ?? []) {
    const { item, material, quantity } = entry;
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
    // Quality/durability are not displayed in this compact stock summary.
    // Group only equal typed item and material; processed goods aren't raw stock.
    const key = JSON.stringify([item, material]);
    const row = rows.get(key);
    if (row) {
      row.quantity += quantity;
    } else {
      const label = item === 'RawMaterial' ? formatMaterial(material)
        : formatItem(item) + (material && material !== 'Unknown' ? ` (${formatMaterial(material)})` : '');
      rows.set(key, { key, label, quantity });
    }
  }
  return [...rows.values()].slice(0, WORLD_PRESENTATION.storage.maxInventoryRows);
}

/** Exactly one dialog, with native keyboard focus and Escape handling. */
export function SettlementDetail({ snapshot }: { snapshot: ObserverSnapshot }) {
  const ref = useRef<HTMLDialogElement>(null);
  const settlement = useMemo(() => snapshot.selectedSettlementId && snapshot.civilization.available === true
    ? observedSettlements(snapshot.civilization).find(entry => entry.id === snapshot.selectedSettlementId) : undefined,
  [snapshot.civilization, snapshot.selectedSettlementId]);
  useEffect(() => {
    const dialog = ref.current;
    if (settlement && dialog && !dialog.open) dialog.showModal();
    if (!settlement && dialog?.open) dialog.close();
  }, [settlement?.id]);
  const close = () => observerActions.selectSettlement(null);
  const storage = useMemo(() => settlement && representativeStorage(settlement.id, snapshot.civilization),
    [settlement, snapshot.civilization]);
  const stock = useMemo(() => storageStockRows(storage?.inventory), [storage]);
  const routes = useMemo(() => settlement ? observedTradeRoutes(snapshot.civilization).filter(route =>
    route.firstSettlement === settlement.id || route.secondSettlement === settlement.id)
    .slice(0, WORLD_PRESENTATION.settlement.maxRelationsInPopup) : [], [settlement, snapshot.civilization]);
  const events = useMemo(() => settlement ? snapshot.observations.filter(event =>
    event.settlementId === settlement.id || event.relatedSettlementId === settlement.id)
    .slice(0, WORLD_PRESENTATION.settlement.maxRecentEvents) : [], [settlement, snapshot.observations]);
  return (
    <dialog ref={ref} className="settlement-dialog" aria-labelledby="settlement-title" onCancel={close}>
      {settlement && <>
        <div className="human-trace-heading">
          <h2 id="settlement-title">{settlementLabel(settlement.id)}</h2>
          <button type="button" onClick={close} aria-label="정착지 정보 닫기">닫기</button>
        </div>
        <p className="hint">바닥의 얇은 원은 관찰용 중심 표시입니다. 교역 관계선은 실제 도로를 뜻하지 않습니다.</p>
        <dl className="settlement-facts">
          <dt>인구</dt><dd>{settlement.residentCount}명</dd>
          <dt>정착 기반</dt><dd>{settlement.established ? '확립됨' : '미확립'}</dd>
          <dt>활동</dt><dd>{settlement.active ? '활성' : '비활성'}</dd>
          <dt>시설</dt><dd>{settlement.facilityCount}곳 · 가동 {settlement.operationalFacilityCount}곳 · 계획 {settlement.plannedFacilityCount}곳</dd>
          <dt>저장소</dt><dd>{settlement.storageSiteCount}곳</dd>
        </dl>
        {storage && <section className="focused-life-section">
          <h3>대표 저장소 보관량</h3>
          <p>총 {storage.totalUnits}개</p>
          <div className="focused-life-chips">{stock.map(row =>
            <span key={row.key}>{row.label} <b>{row.quantity}개</b></span>)}</div>
        </section>}
        <section className="focused-life-section">
          <h3>다른 정착지와의 교역</h3>
          {routes.length ? routes.map(route => {
            const other = route.firstSettlement === settlement.id ? route.secondSettlement : route.firstSettlement;
            return <p key={route.id}>{settlementLabel(other)} · {route.active ? '활성' : '비활성'}
              {' · '}교환 {route.exchangeCount}회 · 거래 파트너 {route.partnerCount}쌍</p>;
          }) : <p className="hint">관측된 정착지 간 교역 기록이 없습니다.</p>}
        </section>
        {events.length > 0 && <section className="focused-life-section">
          <h3>최근 관측한 변화</h3>
          {events.map(event => <p key={event.id}>{event.summary}</p>)}
        </section>}
      </>}
    </dialog>
  );
}

