import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { resolve } from 'node:path';

// Mobile world settings ("새 세계 · 시드로 다시 시작") regression.
// The desktop ObserverPanel guards createWorld/createWorldFromSeed with
// controlsDisabled (runtime loading/error or a day-skip fast-forward running)
// before asking for confirmation. The mobile sheet is rendered from App.tsx
// with the same handlers, so it must apply the same guard: while controls are
// disabled, Enter in the seed field and both button handlers must not open the
// reset confirmation, request observerActions.createWorld, close the sheet or
// touch the seed error state.

const app = readFileSync(resolve(import.meta.dirname, '../../src/App.tsx'), 'utf8');

const modalBegin = app.indexOf('function MobileObserverModal(');
assert(modalBegin >= 0, 'App.tsx keeps the mobile observer sheet');
const modalEnd = app.indexOf('\nfunction ', modalBegin + 1) >= 0
  ? app.indexOf('\nfunction ', modalBegin + 1)
  : app.indexOf('\nexport default function App(', modalBegin);
assert(modalEnd > modalBegin, 'mobile observer sheet ends before the next top-level function');
const modal = app.slice(modalBegin, modalEnd);

// The mobile sheet's Enter path: the seed field and both reset buttons call the
// same handler pair that the desktop panel owns.
assert(modal.includes("if (event.key === 'Enter') createWorldFromSeed();"));
assert(modal.includes('onClick={createWorld}'));
assert(modal.includes('onClick={createWorldFromSeed}'));
assert(modal.includes('placeholder="재현할 시드 입력"'));
assert(modal.includes("const controlsDisabled = snapshot.runtime.status !== 'ready'\n    || snapshot.fastForward.status === 'running';"),
  'mobile controls are disabled while the runtime is not ready or a day-skip runs');

const handlersBegin = modal.indexOf('  const createWorld =');
const handlersEnd = modal.indexOf('\n  const replayCurrentSeed =', handlersBegin);
assert(handlersBegin >= 0 && handlersEnd > handlersBegin, 'mobile reset handlers are present');

const buildHandlers = new Function(
  'observerActions', 'window', 'seed', 'setSeedError', 'controlsDisabled', 'onClose',
  stripTypeScriptTypes(modal.slice(handlersBegin, handlersEnd), { mode: 'transform' })
    + '\nreturn { createWorld, createWorldFromSeed };',
);

function mobileRequest({ action, seed = '', approve = true, controlsDisabled = false, repeat = 1 }) {
  const confirmation = [];
  const errors = [];
  const created = [];
  const closed = [];
  const handlers = buildHandlers(
    { createWorld: (value) => created.push(value) },
    { confirm: (message) => { confirmation.push(message); return approve; } },
    seed,
    (value) => errors.push(value),
    controlsDisabled,
    () => closed.push(true),
  );
  for (let n = 0; n < repeat; ++n) handlers[action]();
  return { confirmation, errors, created, closed };
}

// 1. While controls are disabled (runtime loading/error or a day-skip running),
//    the mobile sheet must behave like the disabled desktop controls: no
//    confirmation dialog, no world creation request, no close, no error change.
for (const action of ['createWorld', 'createWorldFromSeed']) {
  assert.deepEqual(
    mobileRequest({ action, seed: '777', approve: true, controlsDisabled: true, repeat: 2 }),
    { confirmation: [], errors: [], created: [], closed: [] },
    `${action} must stay inert while mobile controls are disabled`,
  );
}
// A blank seed still reports the existing missing-seed error (as the desktop
// panel does), but it never reaches the confirmation or the world request.
assert.deepEqual(
  mobileRequest({ action: 'createWorldFromSeed', seed: '  ', approve: true, controlsDisabled: true }),
  { confirmation: [], errors: [true], created: [], closed: [] },
);

// 2. Ready and idle: Enter/button path still confirms once with the trimmed seed,
//    requests that seed and closes the sheet.
assert.deepEqual(
  mobileRequest({ action: 'createWorldFromSeed', seed: '  777 ', approve: true }),
  {
    confirmation: ['현재 세계를 종료하고 시드 #777로 다시 시작할까요?'],
    errors: [false],
    created: ['777'],
    closed: [true],
  },
);

// 3. Ready and idle with an empty seed: only the missing-seed error is set.
assert.deepEqual(
  mobileRequest({ action: 'createWorldFromSeed', seed: '   ', approve: true }),
  { confirmation: [], errors: [true], created: [], closed: [] },
);

// 4. Ready and idle: declining the confirmation neither resets nor closes.
assert.deepEqual(
  mobileRequest({ action: 'createWorldFromSeed', seed: '777', approve: false }),
  {
    confirmation: ['현재 세계를 종료하고 시드 #777로 다시 시작할까요?'],
    errors: [],
    created: [],
    closed: [],
  },
);

// 5. Ready and idle "새 월드": confirms and requests an automatic seed.
assert.deepEqual(
  mobileRequest({ action: 'createWorld', approve: true }),
  {
    confirmation: ['현재 세계를 종료하고 새 월드를 생성할까요?'],
    errors: [false],
    created: [''],
    closed: [true],
  },
);

// 6. The rendered mobile buttons keep their disabled binding for the same state.
assert.match(modal, /onClick=\{createWorld\}\s+disabled=\{controlsDisabled\}/);
assert.match(modal, /onClick=\{createWorldFromSeed\}\s+disabled=\{controlsDisabled\}/);

// 7. The desktop panel keeps its own guard so both surfaces stay aligned.
const desktopPanel = app.slice(app.indexOf('function ObserverPanel('), modalBegin);
assert(desktopPanel.includes("if (controlsDisabled || !window.confirm('현재 세계를 종료하고 새 월드를 생성할까요?')) return;"));
assert(desktopPanel.includes("if (controlsDisabled || !window.confirm(`현재 세계를 종료하고 시드 #${trimmed}로 다시 시작할까요?`)) return;"));

console.log('PASS mobile world reset handlers respect the disabled guard of desktop world settings');
