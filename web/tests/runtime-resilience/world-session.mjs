// Node 22.13+; exercise the production session and summary without a browser.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '../..');
const temporary = mkdtempSync(join(tmpdir(), 'lifelens-session-'));
try {
  writeFileSync(join(temporary, 'package.json'), '{"type":"module"}');
  for (const name of ['world-session', 'terrain-window-edge', 'resident-continuity', 'primitive-storage-delivery-evidence', 'portable-repair-evidence', 'lifelens-contract', 'generated-core-contract', 'fast-forward']) {
    const folder = name === 'fast-forward' ? 'state' : 'runtime';
    const source = readFileSync(join(root, `src/${folder}/${name}.ts`), 'utf8');
    const output = stripTypeScriptTypes(source, { mode: 'transform' })
      .replace(/from '(\.\/[\w-]+)'/g, "from '$1.js'");
    writeFileSync(join(temporary, `${name}.js`), output);
  }
  const { WorldSession } = await import(pathToFileURL(join(temporary, 'world-session.js')));
  const { readAdjacentTerrainWindow, readContainedTerrainWindow, readExpandedTerrainWindow, readRecenteredTerrainWindow } = await import(pathToFileURL(join(temporary, 'terrain-window-edge.js')));
  const { ResidentContinuity } = await import(pathToFileURL(join(temporary, 'resident-continuity.js')));
  const { OBSERVER_RUNTIME_CONTRACT } = await import(pathToFileURL(join(temporary, 'lifelens-contract.js')));
  const { captureFastForwardState, buildFastForwardSummary } = await import(pathToFileURL(join(temporary, 'fast-forward.js')));

  function fixture(split = false) {
    let minute = 480;
    let seed = 1, wrongWindow = false, wide = false;
    let history = [];
    let unavailable = false;
    let dead = false;
    let deathMinute;
    let compactAvailable = true;
    let detailsEmpty = false;
    let activityUnavailable = false;
    const calls = { detail: 0, terrain: 0, traces: 0, civilization: 0, objects: 0 };
    const resident = () => ({ id: '18446744073709551615', name: '주민', alive: !dead, deathMinute, hasPosition: !dead, gridX: 0, gridY: 0 });
    const core = {
      worldOverview: () => ({ minute, worldSeed: String(seed), totalResidents: 1, livingResidents: dead ? 0 : 1 }),
      residentRuntime: () => ({ available: compactAvailable, residents: compactAvailable ? [resident()] : [] }),
      residents: () => {
        calls.detail++;
        return unavailable ? { available: false, residents: [] } : {
          available: true, residents: detailsEmpty ? [] : [{ ...resident(), lifeHistory: structuredClone(history) }],
        };
      },
      supportsSplitTerrainObservation: () => split,
      createWorld: () => { seed++; },
      createEarthWorld: () => { seed++; return true; },
      restoreSnapshotBase64: () => { seed++; return true; },
      terrainWindow: (x,y,r) => {
        calls.terrain++;
        return { available: true, chunks: Array.from({length:wide?1089:441},()=>({x,y,seed})),
          centerChunkX:x, centerChunkY:y, radiusChunks:r,
          humanTraces: { total: 0, entries: [], minute }, wildlife: { available: true, minute } };
      },
      humanTracesWindow: (x,y,r) => {
        calls.traces++;
        return { available: true, centerChunkX:wrongWindow?x+1:x, centerChunkY:y, radiusChunks:r,
          humanTraces: { total: 0, entries: [], minute }, wildlife: { available: true, minute } };
      },
      dynamicEnvironment: () => ({ available: false }),
      recentSocialEvents: () => ({ available: true, events: [] }),
      civilizationWorldWindow: () => {
        calls.civilization++;
        return { available: !activityUnavailable, facilities: [], resources: [], storages: [], recentDiscoveries: [] };
      },
      worldObjects: () => {
        calls.objects++;
        return { available: true, smartObjects: [], sanitationSites: [] };
      },
      runMinutes: minutes => {
        minute += minutes;
        history = [{ type: 'Married', minute: minute - 60, relatedCharacterIds: ['2'] }];
      },
    };
    return {
      session: new WorldSession(core, new ResidentContinuity()), calls, core,
      setWrongWindow: value => { wrongWindow = value; },
      setWide: value => { wide = value; },
      setUnavailable: value => { unavailable = value; },
      setDetailsEmpty: value => { detailsEmpty = value; },
      setActivityUnavailable: value => { activityUnavailable = value; },
      die: () => { dead = true; deathMinute = minute; history = [{ type: 'Death', minute }]; },
      setCompactAvailable: value => { compactAvailable = value; },

    };
  }
  function capture(snapshot) {
    return captureFastForwardState({ ...snapshot, world: snapshot.overview, residents: snapshot.residentDetails ?? snapshot.residents });
  }

  {
    const { session, calls } = fixture();
    session.refresh();
    for (let i = 1; i < OBSERVER_RUNTIME_CONTRACT.residentDetailRefreshEverySnapshots; i++) session.refresh();
    assert.equal(calls.detail, 1, 'ordinary observation keeps the bounded detail cadence');
    session.refresh();
    assert.equal(calls.detail, 2);
    assert.equal(calls.terrain, 1, 'ordinary refresh reuses static terrain');
  }
  // The exact public 8924 repair m487->488 with its clock shifted
  // to the harness. The full, cached and compact views are distinct.
  const portableInstance = '16209946516319129142';
  const portableDesign = '6205408369013382118';
  const repairSettled = {
    active: true, kind: 'Civilization', phase: 'Interacting', civilizationIntent: 'Craft',
    civilizationTechnique: 'None', civilizationItem: 'RawMaterial', civilizationMaterial: 'Flint',
    civilizationResourceNode: portableInstance, civilizationStorage: '0',
    civilizationQuantity: 0, contextActionToken: '0', durationTicks: 0, issuedMinute: 480,
    facilityId: '0', facilityAction: 'None', hasTargetGrid: false, hasObjectTarget: false,
  };
  const repairPayment = { kind: 4, artifactId: portableInstance, designId: portableDesign,
    otherId: '0', minute: 480, rawUnits: 1, work: 8, effect: .45 };
  function repairFixture() {
    const f = fixture();
    const originalRuntime = f.core.residentRuntime, originalDetails = f.core.residents;
    let presentation, paid = [];
    f.core.residentRuntime = () => ({ available: true,
      residents: originalRuntime().residents.map(resident => ({ ...resident, presentation })) });
    f.core.residents = () => {
      const detailed = originalDetails();
      if (detailed.available === false) return detailed;
      return { ...detailed, residents: detailed.residents.map(resident => ({ ...resident,
        civilization: { inventory: [{ quantity: paid.length ? 0 : 1 }],
          invention: { artifacts: [{ id: portableInstance, designId: portableDesign,
            createdMinute: 475, repairs: paid.length ? 1 : 0 }],
            techniques: [], events: structuredClone(paid), recordCount: 0 } },
      })) };
    };
    function expose(p, events) { presentation = p; paid = events; }
    return { ...f, expose };
  }
  const visibleRepairPayments = state => state.residents[0]?.civilization?.invention?.events;
  for (const withPriorObservation of [true, false]) {
    const { session, calls, expose } = repairFixture();
    // It is safe even when the first post-repair compact observation
    // follows a dropped frame and no pending RepairArtifact was displayed.
    if (withPriorObservation) expose({ ...repairSettled, issuedMinute: 474,
      civilizationIntent: 'Experiment', civilizationExperiment: 'RepairArtifact', contextActionToken: '1' }, []);
    assert.deepEqual(visibleRepairPayments(session.refresh()), []);
    session.runMinutes(1);
    expose(repairSettled, [repairPayment]);
    const atSettlement = session.refresh();
    assert.equal(calls.detail, 2, 'initial cache plus one real settlement detail lookup');
    assert.deepEqual(visibleRepairPayments(atSettlement), [repairPayment]);
    assert.equal(atSettlement.residents[0].civilization.inventory[0].quantity, 1,
      'only the verified invention section received early refresh');
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.equal(calls.detail, 2, 'repeated compact view, no repeated full lookup');
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.equal(calls.detail, 3, 'ordinary detail cadence was not reset');
  }
  {
    const { session, calls, expose } = repairFixture();
    session.refresh(); session.refresh(); session.refresh(); session.refresh();
    session.runMinutes(1);
    expose(repairSettled, [repairPayment]);
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.equal(calls.detail, 2, 'already-due detail refresh subsumes the repair hint');
    assert(session.restoreWorld('fresh snapshot'));
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.equal(calls.detail, 3, 'restore uses its single ordinary fresh detail read');
  }
  for (const [defect, candidate, events] of [
    ['undebited', repairSettled, [{ ...repairPayment, rawUnits: 0 }]],
    ['mismatched instance', repairSettled, [{ ...repairPayment, artifactId: '87' }]],
    ['duplicate receipts', repairSettled, [repairPayment, repairPayment]],
    ['wrong outcome minute', repairSettled, [{ ...repairPayment, minute: 481 }]],
  ]) {
    const { session, calls, expose } = repairFixture();
    session.refresh();session.runMinutes(1);
    expose(candidate, events);
    assert.deepEqual(visibleRepairPayments(session.refresh()), [], defect);
    assert.deepEqual(visibleRepairPayments(session.refresh()), [], defect);
    assert.equal(calls.detail, 2, 'one fail-closed lookup, no retry on an unchanged hint');
  }
  for (const tooBroad of [
    { ...repairSettled, civilizationTechnique: 'PrimitiveStorage' },
    { ...repairSettled, contextActionToken: '19', durationTicks: 1 },
    { ...repairSettled, hasTargetGrid: true },
    { ...repairSettled, civilizationResourceNode: '18446744073709551616' },
    { ...repairSettled, issuedMinute: 481 },
  ]) {
    const { session, calls, expose } = repairFixture();
    session.refresh();session.runMinutes(1);
    expose(tooBroad, [repairPayment]);
    assert.deepEqual(visibleRepairPayments(session.refresh()), []);
    assert.equal(calls.detail, 1, 'ordinary/incomplete lookalike does not spend a targeted lookup');
  }
  {
    const { session, calls, expose } = repairFixture();
    session.runMinutes(5);
    // A corroborated but historical ledger row must not replay a
    // targeted read when a new session first sees only an inactive cue.
    expose({ ...repairSettled, active: false }, [repairPayment]);
    assert(session.restoreWorld('history-only fixture'));
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.deepEqual(visibleRepairPayments(session.refresh()), [repairPayment]);
    assert.equal(calls.detail, 1, 'history uses ordinary detail only, not a new visible settlement');
  }
  {
    const { session, calls, expose, die } = repairFixture();
    session.refresh();session.runMinutes(1);die();
    expose(repairSettled, [repairPayment]);
    assert.deepEqual(session.refresh().residents, []);
    assert.equal(calls.detail, 1, 'dead compact row never issues a targeted repair lookup');
  }
  {
    const { session, core, calls, expose } = repairFixture();
    const initialRuntime = core.residentRuntime, initialDetails = core.residents, initialOverview = core.worldOverview;
    const garment = { item: 'PrimitiveWrap', material: 'Fiber', quantity: 1, quality: .68587, durability: 1 };
    let wrap;
    core.worldOverview = () => ({ ...initialOverview(), totalResidents: 2, livingResidents: 2 });
    core.residentRuntime = () => {
      const payload = initialRuntime(), first = payload.residents[0];
      return { ...payload, residents: [first, { ...first, id: '2', presentation: wrap }] };
    };
    core.residents = () => {
      const payload = initialDetails(), first = payload.residents[0];
      return { ...payload, residents: [first, { ...first, id: '2', civilization: { wornGarment: wrap ? garment : null } }] };
    };
    session.refresh();session.runMinutes(1);
    expose(repairSettled, [repairPayment]);
    wrap = { active: true, phase: 'Interacting', kind: 'Civilization', civilizationIntent: 'Experiment',
      civilizationTechnique: 'PrimitiveWrap', civilizationItem: 'PrimitiveWrap', civilizationMaterial: 'Fiber',
      civilizationQuantity: 1, issuedMinute: 480, contextActionToken: '0', durationTicks: 0 };
    const sameRefresh = session.refresh();
    assert.deepEqual(visibleRepairPayments(sameRefresh), [repairPayment]);
    assert.deepEqual(sameRefresh.residents.find(r => r.id === '2').civilization.wornGarment, garment);
    assert.equal(calls.detail, 2, 'same snapshot repair and wrap share one detail read');
    session.refresh();
    assert.equal(calls.detail, 2, 'no duplicate early read for either observed actor');
  }
  {
    const { session, calls, expose, setUnavailable } = repairFixture();
    session.refresh();session.runMinutes(1);setUnavailable(true);
    expose(repairSettled, [repairPayment]);
    assert.deepEqual(visibleRepairPayments(session.refresh()), []);
    setUnavailable(false);
    assert.deepEqual(visibleRepairPayments(session.refresh()), []);
    assert.equal(calls.detail, 2, 'unavailable targeted detail cannot cause polling or invent payment');
  }
  {
    const { session, calls, die, setCompactAvailable, setUnavailable } = fixture();
    const prepared = session.refresh();
    assert.deepEqual(prepared.confirmedResidentDeaths, []);
    session.runMinutes(1);
    die();
    setCompactAvailable(false);
    setUnavailable(true);
    const missing = session.refresh();
    assert.deepEqual(missing.confirmedResidentDeaths, [], 'a missing observation must not invent death');
    // A delayed first authoritative compact observation must still report the
    // actual prior minute, without spending another resident detail read.
    session.runMinutes(1);
    setCompactAvailable(true);
    setUnavailable(false);
    const detailReads = calls.detail;
    const confirmed = session.refresh();
    assert.deepEqual(confirmed.confirmedResidentDeaths.map(r => [r.id, r.deathMinute]),
      [['18446744073709551615', 481]]);
    assert.equal(calls.detail, detailReads);
    assert.deepEqual(confirmed.residents, []);
    assert.deepEqual(session.refresh().confirmedResidentDeaths, [], 'no duplicate at the same minute');
    assert.equal(session.restoreWorld('fixture'), true);
    assert.deepEqual(session.refresh().confirmedResidentDeaths, [], 'no historical replay after restore');
  }
  {
    // Exact shape of the actual natural seed818188 production receipt,
    // translated to the fixture clock; the compact view has no clothing.
    const { session, core, calls, setUnavailable } = fixture();
    const wrap = { item: 'PrimitiveWrap', material: 'Fiber', quantity: 1, quality: .68587, durability: 1 };
    const production = { active: true, phase: 'Interacting', kind: 'Civilization', civilizationIntent: 'Experiment',
      civilizationTechnique: 'PrimitiveWrap', civilizationItem: 'PrimitiveWrap', civilizationMaterial: 'Fiber',
      civilizationQuantity: 1, issuedMinute: 481, contextActionToken: '0', durationTicks: 0 };
    let action, owned = null, version = 0;
    const originalRuntime = core.residentRuntime, originalDetails = core.residents;
    const subject = (snapshot, id) => snapshot.residents.find(r => r.id === id);
    const id = originalRuntime().residents[0].id;
    core.residentRuntime = () => {
      const first = originalRuntime().residents[0];
      return { available: true, residents: [{ ...first, presentation: action }, { ...first, id: '2' }] };
    };
    core.residents = () => {
      const response = originalDetails();
      if (response.available === false) return response;
      const [first] = response.residents;
      return { available: true, residents: [
        { ...first, civilization: { wornGarment: owned, totalInventoryUnits: version } },
        { ...first, id: '2', civilization: { wornGarment: null, totalInventoryUnits: version } },
      ] };
    };
    assert.equal(subject(session.refresh(), id).civilization.wornGarment, null);
    session.runMinutes(6);
    action = { ...production, contextActionToken: '465' };
    assert.equal(subject(session.refresh(), id).civilization.wornGarment, null, 'pending never exposes a guessed garment');
    assert.equal(calls.detail, 1);
    action = { ...production, civilizationItem: 'RawMaterial', civilizationQuantity: 0 };
    assert.equal(subject(session.refresh(), id).civilization.wornGarment, null, 'failed output never refreshes');
    assert.equal(calls.detail, 1);
    action = production; owned = wrap; version = 7;
    const observed = session.refresh();
    assert.deepEqual(subject(observed, id).civilization.wornGarment, wrap, 'actual paid wrap is not held behind the cache');
    assert.equal(subject(observed, id).civilization.totalInventoryUnits, 0, 'ordinary producer details keep their cadence');
    assert.equal(subject(observed, '2').civilization.totalInventoryUnits, 0, 'other resident keeps the existing cadence');
    assert.equal(calls.detail, 2, 'one extra authoritative read');
    assert.equal(subject(session.refresh(), '2').civilization.totalInventoryUnits, 7, 'regular cadence still refreshes next');
    assert.equal(calls.detail, 3);
    session.refresh();
    assert.equal(calls.detail, 3, 'same receipt after scheduled refresh never triggers a duplicate');
    session.runMinutes(6);
    action = { ...production, issuedMinute: 487 }; owned = null;
    assert.equal(subject(session.refresh(), id).civilization.wornGarment, null, 'explicit null still wins even with output cue');
    assert.equal(calls.detail, 4);
    session.runMinutes(6);
    action = { ...production, issuedMinute: 493 }; setUnavailable(true);
    assert.equal(subject(session.refresh(), id).civilization.wornGarment, null, 'unavailable read retains prior authority');
    assert.equal(calls.detail, 5);
    setUnavailable(false);
    session.refresh(); session.refresh();
    assert.equal(calls.detail, 6, 'read recovers on ordinary cadence without retrying the same production every frame');
  }
  {
    // Core's exact seed874213954 settle shape, using the fixture clock. The
    // runtime does not carry memory; fresh authoritative detail is read once.
    const { session, core, calls } = fixture();
    const originalRuntime = core.residentRuntime, originalDetails = core.residents;
    const id = originalRuntime().residents[0].id;
    const outcome = { active: true, kind: 'Civilization', phase: 'Interacting', civilizationIntent: 'Craft',
      civilizationTechnique: 'PrimitiveStorage', civilizationItem: 'RawMaterial', civilizationMaterial: 'Wood',
      facilityKind: 'PrimitiveStorage', facilityAction: 'None', facilityId: '0', civilizationQuantity: 1,
      civilizationResourceNode: '0', civilizationStorage: '0', sanitationSiteId: '0',
      contextActionToken: '0', durationTicks: 0, issuedMinute: 480,
      hasTargetGrid: true, targetGridX: 1, targetGridY: 0 };
    const witness = { who: id, sourceCharacter: id, source: 'DirectWitness', witnessed: true, minute: 480,
      tags: ['action_experience', 'Civilization:Craft:PrimitiveStorage:DeliverMaterial', 'success'] };
    let action, proof = [], ordinaryValue = 0;
    core.residentRuntime = () => {
      const a = originalRuntime().residents[0];
      return { available: true, residents: [{ ...a, presentation: action }, { ...a, id: '3' }] };
    };
    core.residents = () => {
      const a = originalDetails().residents[0];
      return { available: true, residents: [
        { ...a, civilization: { totalInventoryUnits: ordinaryValue }, memories: proof },
        { ...a, id: '3', civilization: { totalInventoryUnits: ordinaryValue }, memories: [] },
      ] };
    };
    const before = session.refresh();
    assert.deepEqual(before.residents[0].memories, []);
    assert.equal(calls.detail, 1);
    session.runMinutes(1);
    action = { ...outcome, contextActionToken: '41' };
    assert.deepEqual(session.refresh().residents[0].memories, []);
    assert.equal(calls.detail, 1, 'pending does not bypass ordinary detail cadence');
    action = outcome; proof = [witness]; ordinaryValue = 9;
    const paid = session.refresh();
    assert.deepEqual(paid.residents[0].memories, [witness], 'actual same-minute witness survives detail cadence');
    assert.deepEqual(paid.residentDetails[0].memories, [], 'observer did not mutate the ordinary cached detail');
    assert.equal(paid.residents[1].civilization.totalInventoryUnits, 0);
    assert.equal(calls.detail, 2, 'one current Core detail read');
    const repeat = session.refresh();
    assert.deepEqual(repeat.residents[0].memories, [witness]);
    assert.equal(calls.detail, 2, 'same active receipt never costs extra reads');
    action = undefined;
    const idle = session.refresh();
    assert.equal(idle.residents[0].presentation, undefined);
    assert.deepEqual(idle.residents[0].memories, [witness], 'historical memory remains in the ordinary details');
    assert.equal(calls.detail, 3, 'only the ordinary scheduled refresh runs after the receipt');
  }

  {
    const { session, calls } = fixture();
    session.refresh();
    session.forceWorldActivityRefresh();
    const before = capture(session.refresh());
    session.runMinutes(30 * 1440);
    session.forceWorldActivityRefresh();
    const after = capture(session.refresh());
    const summary = buildFastForwardSummary(30, before, after);
    assert.deepEqual(summary.lifeEvents, [{ residentId: '18446744073709551615', residentName: '주민', type: 'Married', minute: after.world.minute - 60 }],
      'same identities after fast-forward must expose new Core life history immediately');
    assert.deepEqual(before.residents[0].lifeHistory, [], 'the before capture remains detached');
    assert.equal(calls.detail, 3, 'each explicit capture reads fresh detail');
    assert.equal(calls.civilization, 3);
    assert.equal(calls.objects, 3);
    assert.equal(calls.terrain, 1, 'forced activity refresh does not rebuild terrain');
    session.refresh();
    assert.equal(calls.detail, 3, 'normal throttling resumes after the forced read');
  }
  {
    const { session, calls, setUnavailable } = fixture();
    session.refresh();
    session.runMinutes(1440);
    setUnavailable(true);
    session.forceWorldActivityRefresh();
    const unavailable = session.refresh();
    assert.deepEqual(unavailable.residents[0].lifeHistory, [], 'unavailable details never fabricate events');
    assert.equal(calls.detail, 2);
    setUnavailable(false);
    const recovered = session.refresh();
    assert.equal(calls.detail, 3, 'an unavailable forced read retries on the next snapshot');
    assert.equal(recovered.residents[0].lifeHistory[0].type, 'Married');
  }
  {
    const { session, setUnavailable } = fixture();
    session.refresh();
    session.runMinutes(1440);
    setUnavailable(true);
    assert.throws(() => session.refresh(true), /주민 상세/,
      'a required capture must reject cached history when fresh details are unavailable');
    setUnavailable(false);
    const recovered = session.refresh(true);
    assert.equal(recovered.residentDetails[0].lifeHistory[0].type, 'Married');
  }
  {
    const { session, setDetailsEmpty } = fixture();
    session.refresh();
    setDetailsEmpty(true);
    assert.throws(() => session.refresh(true), /현재 인구/,
      'an available but incomplete detail response cannot replace a required capture');
    setDetailsEmpty(false);
    assert.equal(session.refresh(true).residentDetails.length, 1);
  }
  {
    const { session, setActivityUnavailable } = fixture();
    session.refresh();
    setActivityUnavailable(true);
    assert.throws(() => session.refresh(true), /문명·시설/,
      'unavailable world activity cannot masquerade as empty authoritative state');
    setActivityUnavailable(false);
    assert.equal(session.refresh(true).civilization.available, true);
  }
  {
    const { session, die, calls } = fixture();
    const before = capture(session.refresh(true));
    session.runMinutes(1440);
    die();
    const snapshot = session.refresh(true);
    assert.deepEqual(snapshot.residents, [], 'dead residents never return to the rendering list');
    const after = capture(snapshot);
    const summary = buildFastForwardSummary(1, before, after);
    assert.deepEqual(summary.newlyDeceased, [{ id: '18446744073709551615', name: '주민' }]);
    assert.equal(summary.lifeEvents[0].type, 'Death', 'extinction must retain exact Core death history');
    assert.equal(calls.terrain, 1);
    const unchanged = buildFastForwardSummary(1, after, capture(session.refresh(true)));
    assert.deepEqual(unchanged.newlyDeceased, [], 'existing deaths must not be reported as new again');
    assert.deepEqual(unchanged.lifeEvents, []);
  }
  {
    const { session, die, setDetailsEmpty } = fixture();
    session.refresh(true);
    die();
    setDetailsEmpty(true);
    assert.throws(() => session.refresh(true), /현재 인구/,
      'zero living residents does not permit missing deceased records');
  }
  {
    const { session, calls, setWrongWindow } = fixture(true);
    const center = session.refresh().terrain;
    session.moveObserver(1,0);
    const next = session.refresh().terrain;
    session.runMinutes(12);
    session.moveObserver(-1,0);
    const revisit = session.refresh().terrain;
    assert.notEqual(center.chunks, next.chunks);
    assert.equal(revisit.chunks, center.chunks, 'returning to the same viewport keeps only the static chunk reference');
    assert.equal(revisit.humanTraces.minute,492);
    assert.equal(revisit.wildlife.minute,492);
    assert.equal(calls.terrain,2);
    setWrongWindow(true);
    session.moveObserver(1,0);
    const fallback = session.refresh().terrain;
    assert.notEqual(fallback.chunks,next.chunks);
    assert.equal(fallback.centerChunkX,1);
    assert.equal(calls.terrain,3,'invalid dynamic payload falls back to the full observation');
  }
  {
    const { session, calls } = fixture(true);
    const start = session.refresh().terrain;
    for(let i=0;i<3;i++){session.moveObserver(1,0);session.refresh();}
    session.moveObserver(-3,0);
    assert.notEqual(session.refresh().terrain.chunks,start.chunks,'fourth window evicts the oldest');
    assert.equal(calls.terrain,5);
  }
  {
    const { session, calls, setWide } = fixture(true);
    setWide(true);
    const start = session.refresh().terrain;
    session.moveObserver(1,0);session.refresh();session.moveObserver(-1,0);
    assert.notEqual(session.refresh().terrain.chunks,start.chunks,'two largely sized windows exceed the chunk budget');
    assert.equal(calls.terrain,3);
  }
  {
    const { session, calls } = fixture(false);
    session.refresh(); session.moveObserver(1,0); session.refresh(); session.moveObserver(-1,0);
    session.refresh();
    assert.equal(calls.terrain,3);
    assert.equal(calls.traces,0,'revisit must not call legacy dynamic fallback before full terrain');
  }
  for (const reset of [
    s=>s.createWorld('7'),s=>s.createEarthWorld('7',0,0),s=>s.restoreWorld('same-seed'),
  ]){
    const { session } = fixture(true);
    const center = session.refresh().terrain;
    session.moveObserver(1,0); session.refresh();
    reset(session);
    const rebuilt=session.refresh().terrain;
    assert.notEqual(rebuilt.chunks,center.chunks,'reset must discard references even for the same coordinates or seed');
    assert.notEqual(rebuilt.chunks[0].seed,center.chunks[0].seed);
  }
  {
    function grid(x,y,r,seed='7'){
      return { available:true, worldSeed:seed, centerChunkX:x, centerChunkY:y, radiusChunks:r,
        chunks:Array.from({length:(2*r+1)**2},(_,i)=>({x:x-r+i%(2*r+1),y:y-r+Math.floor(i/(2*r+1))})) };
    }
    function tail(x,y,r){return {available:true,centerChunkX:x,centerChunkY:y,radiusChunks:r,humanTraces:{total:0,entries:[]},wildlife:{available:true}};}
    for(const r of [10,12,16]) for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const old=grid(-3,2,r),cx=-3+dx,cy=2+dy;
      let dynamicReads=0;const calls=[],keys=[];
      const result=readAdjacentTerrainWindow(old,cx,cy,r,(x,y,size)=>{calls.push(size);keys.push(x+":"+y);return grid(x,y,size);},
        (x,y,size)=>{dynamicReads++;return tail(x,y,size);});
      assert.deepEqual(result,{...grid(cx,cy,r),...tail(cx,cy,r)});
      assert.equal(result.chunks.find(c=>c.x===-3&&c.y===2),old.chunks[r*(2*r+1)+r]);
      assert.equal(dynamicReads,1);
      assert(calls.every(n=>n===0||n===1));
      assert.equal(new Set(keys).size,keys.length,'shared diagonal corner must be read once');
      assert.equal(calls.reduce((sum,n)=>sum+(2*n+1)**2,0),dx&&dy?4*r+1:2*r+1,
        'Core must serialize only truly entering chunks');
    }
    for (const mode of ['split', 'corrupt', 'legacy']) {
      const { session, core }=fixture(mode!=='legacy');
      const staticRadii=[];
      core.terrainWindow=(x,y,r)=>{
        staticRadii.push(r);
        return grid(x,y,r,mode==='corrupt'&&r<=1?'different':'7');
      };
      core.humanTracesWindow=tail;
      session.moveObserver(8,0);
      assert.equal(session.refresh().terrain.radiusChunks,10);
      staticRadii.length=0;
      session.moveObserver(1,0);
      const result=session.refresh().terrain;
      assert.equal(result.radiusChunks,11);
      assert.deepEqual(result.chunks,grid(9,0,11).chunks);
      if(mode==='split') assert.ok(staticRadii.length>1&&staticRadii.every(r=>r<=1));
      else if(mode==='corrupt') assert.deepEqual(staticRadii,[0,11],
        'invalid first singleton must immediately fall back to the exact full window');
      else assert.deepEqual(staticRadii,[11]);
    }
    const old=grid(0,0,10);
    const nope=()=>{throw Error('unsupported move should not query');};
    for (const r of [10,12,15]) for (const dx of [-1,0,1]) for (const dy of [-1,0,1]) {
      const outer=grid(-3,7,r+1);
      let reads=0;
      const cx=outer.centerChunkX+dx,cy=outer.centerChunkY+dy;
      const expected={...grid(cx,cy,r),...tail(cx,cy,r)};
      const at=readContainedTerrainWindow(outer,cx,cy,r,(x,y,size)=>{reads++;return tail(x,y,size);});
      assert.deepEqual(at,expected);
      assert.equal(reads,1);
      assert.strictEqual(at.chunks[0],outer.chunks[(dy+1)*(2*r+3)+dx+1]);
    }
    const outer=grid(0,0,11);
    assert.equal(readContainedTerrainWindow(outer,2,0,10,nope),null);
    assert.equal(readContainedTerrainWindow(outer,0,0,12,nope),null);
    assert.equal(readContainedTerrainWindow(outer,0,0,9,nope),null);
    assert.equal(readContainedTerrainWindow({...outer,chunks:[...outer.chunks].reverse()},0,0,10,nope),null);
    assert.equal(readContainedTerrainWindow(outer,0,0,10,(x,y,r)=>tail(x+1,y,r)),null);
    assert.equal(readContainedTerrainWindow(outer,0,0,10,()=>null),null);
    for (const radius of [9,11,13,16]) {
      const inner=grid(-2,3,radius-1);
      for (const dx of [-1,0,1]) for (const dy of [-1,0,1]) {
        const x=-2+dx, y=3+dy, reads=[];
        const result=readExpandedTerrainWindow(inner,x,y,radius,(cx,cy,r)=>{
          reads.push(r);return grid(cx,cy,r);
        },tail);
        assert.deepEqual(result,{...grid(x,y,radius),...tail(x,y,radius)});
        assert.ok(reads.length > 0 && reads.every(r=>r<=1));
        if (dx===0 && dy===0) {
          assert.equal(reads.reduce((sum,r)=>sum+(2*r+1)**2,0),(2*radius+1)**2-(2*radius-1)**2,
            'one-cell growth strips must not serialize any unused neighboring chunks');
        }
        for (const c of inner.chunks) {
          const index=(c.y-y+radius)*(2*radius+1)+c.x-x+radius;
          assert.equal(result.chunks[index],c,'overlapping cells reuse the same immutable records');
        }
      }
    }
    assert.equal(readExpandedTerrainWindow(old,2,0,11,nope,nope),null);
    assert.equal(readExpandedTerrainWindow(old,0,0,12,nope,nope),null);
    assert.equal(readExpandedTerrainWindow({...old,chunks:[...old.chunks].reverse()},0,0,11,nope,nope),null);
    assert.equal(readExpandedTerrainWindow(old,0,0,11,(x,y,r)=>grid(x,y,r,'other'),tail),null);
    assert.equal(readExpandedTerrainWindow(old,0,0,11,(x,y,r)=>({...grid(x,y,r),chunks:[]}),tail),null);
    assert.equal(readExpandedTerrainWindow(old,0,0,11,()=>null,tail),null);
    assert.equal(readExpandedTerrainWindow(old,0,0,11,grid,()=>null),null);
    assert.equal(readExpandedTerrainWindow(old,0,0,11,grid,(x,y,r)=>tail(x+1,y,r)),null);
    assert.equal(readAdjacentTerrainWindow(old,2,2,10,nope,nope),null);
    let seen=0;
    assert.equal(readAdjacentTerrainWindow(old,1,1,10,(cx,cy,r)=>{
      seen++;return grid(cx,cy,r,seen===20?'wrong-seed':'7');},nope),null);
    assert.equal(seen,20,'stop before combining invalid in-progress diagonal or reading dynamic state');
    assert.equal(readAdjacentTerrainWindow(old,2,0,10,nope,nope),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,11,nope,nope),null);
    const bad={...old,chunks:[...old.chunks].reverse()};
    assert.equal(readAdjacentTerrainWindow(bad,1,0,10,nope,nope),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,10,(x,y,r)=>grid(x,y,r,'other'),tail),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,10,(x,y,r)=>({...grid(x,y,r),chunks:[]}),tail),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,10,(x,y,r)=>({...grid(x,y,r),chunks:null}),tail),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,10,()=>null,tail),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,10,grid,()=>null),null);
    assert.equal(readAdjacentTerrainWindow(old,1,0,10,grid,(x,y,r)=>tail(x+1,y,r)),null);
  }
  {
    // Normal product path: a fast-forward captures the prior viewport, runs
    // actual Core time, then recenters on residents. The fixture isolates the
    // observation contract; the separately measured public seed moved from
    // (31,-31) to (30,-36), i.e. the same (-1,-5) recenter at radius 10.
    const grid=(x,y,r,seed)=>({available:true,worldSeed:seed,centerChunkX:x,centerChunkY:y,radiusChunks:r,
      chunks:Array.from({length:(2*r+1)**2},(_,i)=>({x:x-r+i%(2*r+1),y:y-r+Math.floor(i/(2*r+1)),seed}))});
    const tail=(x,y,r,minute)=>({available:true,centerChunkX:x,centerChunkY:y,radiusChunks:r,
      humanTraces:{total:0,entries:[],minute},wildlife:{available:true,minute}});
    for(const mode of ['recenter','ordinary','legacy','corruptStatic','corruptDynamic','large','budget']){
      const {session,core}=fixture(mode!=='legacy');
      const staticReads=[],dynamicReads=[];
      let fault=false;
      const observation=(x,y,r,seed=core.worldOverview().worldSeed)=>({
        ...grid(x,y,r,seed),...tail(x,y,r,core.worldOverview().minute),
      });
      core.terrainWindow=(x,y,r)=>{
        staticReads.push({x,y,r});
        return observation(x,y,r,fault&&mode==='corruptStatic'&&r===0?'other':core.worldOverview().worldSeed);
      };
      core.humanTracesWindow=(x,y,r)=>{
        dynamicReads.push({x,y,r});
        return tail(fault&&mode==='corruptDynamic'?x+1:x,y,r,core.worldOverview().minute);
      };
      session.refresh(true);
      // Three new windows evict the starting (0,0) window from the existing
      // three-window cache, so this is an actual recenter miss, not a revisit.
      const steps=mode==='large'?[[0,3],[1,1],[0,2]]:
        mode==='budget'?[[0,3],[2,1],[3,1]]:[[0,2],[1,1],[0,2]];
      for(const [dx,dy] of steps){session.moveObserver(dx,dy);session.refresh(true);}
      const old=session.refresh(true).terrain;
      assert.equal(old.radiusChunks,10);
      const ox=mode==='budget'?5:1,oy=mode==='large'?6:5;
      assert.deepEqual([old.centerChunkX,old.centerChunkY],[ox,oy]);
      session.runMinutes(1440);
      fault=true;staticReads.length=0;dynamicReads.length=0;
      if(mode==='ordinary')session.moveObserver(-ox,-oy);
      else session.recenterToResidents();
      const current=session.refresh(true).terrain;
      assert.deepEqual(current,observation(0,0,10));
      assert.equal(current.humanTraces.minute,1920);
      assert.equal(current.wildlife.minute,1920);
      const radii=staticReads.map(c=>c.r);
      if(mode==='recenter'){
        assert.deepEqual(radii,Array(121).fill(0),'actual recenter reuses exactly the immutable overlap, not the full 441');
        assert.equal(new Set(staticReads.map(c=>c.x+':'+c.y)).size,121);
        assert.deepEqual(dynamicReads,[{x:0,y:0,r:10}]);
        for(const chunk of current.chunks){
          const sx=chunk.x-ox+10,sy=chunk.y-oy+10;
          if(sx>=0&&sy>=0&&sx<21&&sy<21)assert.equal(chunk,old.chunks[sy*21+sx]);
        }
        fault=false;staticReads.length=0;dynamicReads.length=0;
        session.createWorld('8');
        const replacement=session.refresh(true).terrain;
        assert.deepEqual(staticReads,[{x:0,y:0,r:10}]);
        assert.equal(dynamicReads.length,0,'new world must not reuse old static records');
        assert.notEqual(replacement.worldSeed,current.worldSeed);
        assert.notEqual(replacement.chunks,current.chunks);
      }else if(mode==='corruptStatic'){
        assert.deepEqual(radii,[0,10],'wrong first entering seed must fall back to full read');
        assert.equal(dynamicReads.length,0);
      }else if(mode==='corruptDynamic'){
        assert.deepEqual(radii,[...Array(121).fill(0),10],'failed final dynamic read must reject partial window');
        assert.deepEqual(dynamicReads,[{x:0,y:0,r:10}]);
      }else{
        assert.deepEqual(radii,[10],mode+' keeps full fallback');
        assert.equal(dynamicReads.length,0);
      }
    }
    for(const [r,dx,dy] of [[8,2,0],[10,-1,-5],[12,-2,2],[16,0,2]]){
      const old=grid(-3,2,r,'7'),cx=-3+dx,cy=2+dy,n=2*r+1,seen=[];
      let dynamic=0;
      const result=readRecenteredTerrainWindow(old,cx,cy,r,(x,y,rr)=>{
        assert.equal(rr,0);seen.push(x+':'+y);return grid(x,y,rr,'7');
      },(x,y,rr)=>{dynamic++;return tail(x,y,rr,1920);});
      assert.deepEqual(result,{...grid(cx,cy,r,'7'),...tail(cx,cy,r,1920)});
      assert.equal(seen.length,n*n-(n-Math.abs(dx))*(n-Math.abs(dy)));
      assert.equal(new Set(seen).size,seen.length);
      assert.equal(dynamic,1);
    }
    const old=grid(0,0,10,'7'),nope=()=>{throw Error('ineligible recenter should not query');};
    for(const [x,y,r] of [[0,0,10],[1,0,10],[6,0,10],[5,5,10],[2,0,11],[3.5,0,10],[2**31-1,0,10]]){
      assert.equal(readRecenteredTerrainWindow(old,x,y,r,nope,nope),null);
    }
    const unsafe=grid(2**31-2,0,10,'7');
    assert.equal(readRecenteredTerrainWindow(unsafe,2**31-4,0,10,nope,nope),null);
    const small=grid(0,0,8,'7');
    assert.equal(readRecenteredTerrainWindow(small,4,4,8,nope,nope),null,'bounded proportion');
    assert.equal(readRecenteredTerrainWindow({...old,chunks:[...old.chunks].reverse()},2,0,10,nope,nope),null);
    assert.equal(readRecenteredTerrainWindow({...old,worldSeed:''},2,0,10,nope,nope),null);
    for(const broken of [
      (x,y,r)=>null,(x,y,r)=>grid(x+1,y,r,'7'),(x,y,r)=>grid(x,y,r,'other'),
      (x,y,r)=>({...grid(x,y,r,'7'),chunks:[]}), (x,y,r)=>grid(x,y,r+1,'7'),
    ])assert.equal(readRecenteredTerrainWindow(old,2,0,10,broken,nope),null);
    assert.equal(readRecenteredTerrainWindow(old,2,0,10,(x,y,r)=>grid(x,y,r,'7'),()=>null),null);
  }
  console.log('PASS world session: bounded cadence, fresh history, death summary, terrain reuse, unavailable rejection/retry');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
