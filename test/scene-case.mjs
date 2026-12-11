import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lastTrainSample as sample } from '../src/app/last-train.js';
import { adversaryRecordOf, applyChoice, choicesFor, createRun, currentEncounter, replayToStep, sceneFor } from '../src/play-engine.mjs';

const start = createRun(sample, { adversary: true });
assert.equal(sceneFor(start).altered, false);
assert.match(sceneFor(start).notice, /^不要/);
assert.equal(currentEncounter(start).voice, undefined);
assert.equal(sceneFor(createRun({ ...sample, sceneCase: 'unknown' })), null);
assert.equal(sceneFor(createRun({ ...sample, rules: ['编辑过的规则'] })), null);
const after = applyChoice(start, 'observe');
assert.equal(start.turn, 0);
assert.equal(after.clue, start.clue + 1);
assert.equal(sceneFor(after).altered, true);
assert.match(sceneFor(after).reflection, /白灯/);
assert.match(currentEncounter(after).voice.line, /可以走进倒影中有两盏灯/);
assert.equal(after.adversary.log[0].source, 'rule');
assert.ok(choicesFor(after).some((o) => o.id === 'expose'));
const exposed = applyChoice(after, 'expose');
assert.ok(exposed.adversary.exposed);
assert.ok(exposed.log.some((entry) => entry.kind === 'expose'));
assert.equal(applyChoice(after, 'sceneExit'), after);
assert.ok(choicesFor(exposed).some((o) => o.id === 'sceneExit'));
const exited = applyChoice(exposed, 'sceneExit');
assert.equal(exited.status, 'ended');
assert.equal(exited.ending.title, '勘验完成');
assert.deepEqual(replayToStep(sample, exited.choicesMade, 3, adversaryRecordOf(exited)), exited);
const classic = createRun({ ...sample, sceneCase: null }, { adversary: true });
assert.equal(applyChoice(classic, 'sceneExit'), classic);
const misled = applyChoice(after, 'follow');
assert.ok(misled.log.some((entry) => entry.kind === 'lie'));
assert.equal(adversaryRecordOf(after).intents[0], null);
assert.deepEqual(replayToStep(sample, ['observe'], 1, adversaryRecordOf(after)), after);

let end = exposed;
while (end.status === 'playing' && end.turn < 30) end = applyChoice(end, 'observe');
assert.equal(end.status, 'ended');
assert.ok(end.reveal.exposed);
assert.deepEqual(replayToStep(sample, end.choicesMade, end.choicesMade.length, adversaryRecordOf(end)), end);
for (const run of [start, after]) {
  const img = await readFile(new URL('../dist' + sceneFor(run).image, import.meta.url));
  assert.equal(img.subarray(8, 12).toString(), 'WEBP');
}
const bundle = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
assert.ok(bundle.includes('data-scene-action="observe"') && bundle.includes('CASE-LAST-TRAIN-01'));
console.log('结果：28 通过 / 0 失败');
