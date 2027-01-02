import assert from 'node:assert/strict';
import { source } from '../procedural-environment/compile.mjs';

// The Core resident/goal identity contract is an unsigned 64-bit decimal ID
// (0 is the "no target" sentinel). Every other Core JSON parser on Web rejects
// 20-digit values above 18446744073709551615; a bounded read-only goal preview
// must fail closed on the same out-of-contract identifier instead of exposing
// a preview that names an impossible resident.
const { parseAutonomousGoalPreview } = await source('cognition/autonomous-goal-preview.ts');

const condition = {
  metric: 'RelationshipTrust', need: 'Hunger', materialCode: 0,
  targetResident: '0', operator: 'AtLeast', threshold: 0.5,
};
const preview = {
  available: true, actor: '9', minute: 140,
  source: 'CoreLocalGoalComposer', affectsSimulation: false,
  candidates: [{
    priority: 0.73, expiresMinute: 1580,
    conditions: [condition],
    evidence: [{ kind: 'Related', index: 0 }],
  }],
};
const withActor = (actor) => ({ ...preview, actor });
const withTarget = (targetResident) => ({
  ...preview,
  candidates: [{
    ...preview.candidates[0],
    conditions: [{ ...condition, targetResident }],
  }],
});

// Valid boundary values stay accepted: max u64 ID and the 0 sentinel.
assert.deepEqual(parseAutonomousGoalPreview(preview), preview);
assert.equal(
  parseAutonomousGoalPreview(withActor('18446744073709551615')).actor,
  '18446744073709551615',
);
assert.equal(
  parseAutonomousGoalPreview(withTarget('18446744073709551615')).candidates[0]
    .conditions[0].targetResident,
  '18446744073709551615',
);
assert.equal(
  parseAutonomousGoalPreview(withTarget('0')).candidates[0].conditions[0].targetResident,
  '0',
);

// One past the u64 maximum and larger 20-digit values are invalid identities.
for (const invalid of ['18446744073709551616', '99999999999999999999']) {
  assert.throws(
    () => parseAutonomousGoalPreview(withActor(invalid)),
    /identifier/,
    `goal preview actor ${invalid} is beyond unsigned 64-bit range`,
  );
  assert.throws(
    () => parseAutonomousGoalPreview(withTarget(invalid)),
    /identifier/,
    `goal preview targetResident ${invalid} is beyond unsigned 64-bit range`,
  );
}
for (const malformed of ['not-an-id', '01', '-1', '']) {
  assert.throws(
    () => parseAutonomousGoalPreview(withActor(malformed)),
    /identifier/,
    `goal preview actor ${JSON.stringify(malformed)} is not a decimal ID`,
  );
}

console.log('PASS autonomous goal preview rejects identifiers beyond unsigned 64-bit range');
