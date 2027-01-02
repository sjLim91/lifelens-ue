import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Core EmotionState always serializes every channel, all 0.0 for a neutral
// founder until real pressure or an event exists (EmotionRuntime.h). The
// observation readout must present that neutral state as calm (평온), never
// label an arbitrary zero channel (joy) as the strongest emotion.
const outputDir = mkdtempSync(new URL('./readout-review-', import.meta.url));
try {
  const output = join(outputDir, 'readout.mjs');
  await build({
    entryPoints: ['src/ui/observer-readout.tsx'],
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'esm',
    jsx: 'automatic',
    external: ['react', 'react-dom'],
    loader: { '.css': 'empty' },
  });
  const { SelectedResidentReadout } = await import(pathToFileURL(output));
  const coreChannels = (values = {}) => ({
    joy: 0, sadness: 0, anger: 0, fear: 0, embarrassment: 0, pride: 0,
    jealousy: 0, affection: 0, anxiety: 0, relief: 0, grief: 0,
    valence: 0, arousal: 0, intensity: 0,
    ...values,
  });
  const renderEmotion = (emotion) => {
    const resident = {
      id: '1', name: '가람', alive: true, lifeStage: 'Adult',
      needs: { hunger: 0.2 }, emotion,
    };
    return renderToStaticMarkup(createElement(SelectedResidentReadout, {
      resident, residents: [resident], minute: 10, onClear() {},
    }));
  };

  const neutral = renderEmotion(coreChannels());
  assert.match(neutral, /중심 감정 <b>평온<\/b>/);
  assert.match(neutral, /강도 <b>0%<\/b>/);
  assert.doesNotMatch(neutral, /중심 감정 <b>기쁨<\/b>/);

  const afraid = renderEmotion(coreChannels({ joy: 0.12, fear: 0.46, intensity: 0.46 }));
  assert.match(afraid, /중심 감정 <b>두려움<\/b>/);
  assert.match(afraid, /강도 <b>46%<\/b>/);

  // Only the eleven emotion channels may be chosen; summary channels stay out.
  const summaryOnly = renderEmotion(coreChannels({ joy: 0.2, valence: 1, arousal: 0.9, intensity: 0.9 }));
  assert.match(summaryOnly, /중심 감정 <b>기쁨<\/b>/);

  assert.match(renderEmotion(undefined), /중심 감정 <b>평온<\/b>/);
  console.log('PASS neutral Core emotion readout shows 평온 instead of a zero-valued joy channel');
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
