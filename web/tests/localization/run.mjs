import assert from 'node:assert/strict';
import { source } from '../procedural-environment/compile.mjs';

const { KOREAN_MATERIAL_LABELS, formatBelief, formatLocationText, formatMemoryText } = await source('localization/korean.ts');
const { CORE_MATERIAL_NAMES } = await source('runtime/generated-core-contract.ts');
const { summarizeResidentMemories } = await source('ui/resident-memory.ts');
assert.deepEqual(Object.keys(KOREAN_MATERIAL_LABELS), Object.values(CORE_MATERIAL_NAMES),
  'Korean exchange material order must match the generated Core ordinal contract');

const missing = [];
const originalError = console.error;
console.error = message => missing.push(message);
try {
  // Core SocietyEconomy.h uses two MaterialKind ordinals, not resident IDs.
  for (const [token, label] of [
    ['exchange:2:3', '물자 교환: 부싯돌 ↔ 나무'],
    ['exchange:5:3', '물자 교환: 점토 ↔ 나무'],
    [' exchange:15:16 ', '물자 교환: 주석 ↔ 청동'],
  ]) {
    assert.equal(formatMemoryText(token), label);
    assert.equal(formatBelief(token), label);
  }

  const exchangeMemory = what => ({ what, who: '1', where: 'settlement-exchange', source: 'DirectWitness' });
  assert.deepEqual(summarizeResidentMemories([
    exchangeMemory('exchange:2:3'), exchangeMemory('exchange:5:3'), exchangeMemory('exchange:2:3'),
  ]).map(({ memory, repeatCount }) => [memory.what, repeatCount]),
  [['exchange:2:3', 2], ['exchange:5:3', 1]], 'different exchanged materials cannot collapse into one memory');

  assert.equal(formatLocationText('settlement-exchange'), '정착지 물자 교환');
  assert.equal(formatLocationText('simulation'), '시뮬레이션');
  assert.equal(formatLocationText(' personal social experience '), '직접 겪은 사회적 경험');
  assert.equal(formatLocationText('grid:-21,5'), '좌표 -21, 5');
  assert.equal(formatLocationText('거주지'), '거주지');
  assert.deepEqual(missing, [], 'known Core metadata must not produce an unregistered-token diagnostic');

  // Do not silently treat malformed payloads or a different event as an exchange.
  for (const token of ['exchange:0:3', 'exchange:2:2', 'exchange:02:3', 'exchange:17:3',
    'exchange:2:3:1', 'exchange:2:', 'exchange:9007199254740993:3', 'intersettlement-exchange:2:3']) {
    assert.equal(formatMemoryText(token), `미등록 기억(${token})`);
    assert.equal(formatBelief(token), `미등록 믿음(${token})`);
  }
  assert.equal(formatLocationText('simulation:3'), '장소 정보 확인 중');
  assert.equal(missing.length, 17);
} finally {
  console.error = originalError;
}
console.log('PASS official Core exchange and social provenance render in Korean without exposing ordinal pairs');
