import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [runtimeDirectory, seed, output] = process.argv.slice(2);
assert(runtimeDirectory && /^\d+$/.test(seed ?? '') && output,
  'Usage: node core-wrap-progression-scan.mjs RUNTIME_DIRECTORY SEED OUTPUT.json');

globalThis.window = globalThis;
globalThis.document = {currentScript: null};
const code = readFileSync(join(runtimeDirectory, 'lifelens_core.js'));
const {default: create} = await import('data:text/javascript;base64,' + code.toString('base64'));
const runtime = await create({
  wasmBinary: readFileSync(join(runtimeDirectory, 'lifelens_core.wasm')),
  locateFile: path => path,
});
const client = new runtime.LifeLensWebClient();
const days = [];
try {
  assert(client.newGame(seed, '', 4));
  for (let day = 0; day <= 40; day++) {
    if (day > 0) client.runMinutes(1440);
    const {minute} = JSON.parse(client.worldOverviewJson());
    const {residents} = JSON.parse(client.residentsJson());
    days.push({
      minute,
      residents: residents.map(resident => {
        const {inventory, techniques, wornGarment} = resident.civilization;
        return {
          id: resident.id,
          alive: resident.alive,
          fiberItems: inventory.filter(item => item.material === 'Fiber'),
          techniques: techniques.filter(entry => ['FiberCordage', 'PrimitiveWrap'].includes(entry.technique))
            .map(({technique, level, successfulUses}) => ({technique, level, successfulUses})),
          wornGarment,
        };
      }),
    });
    writeFileSync(output, JSON.stringify({seed, days}, null, 2) + '\n');
  }
} finally {
  client.delete();
}
