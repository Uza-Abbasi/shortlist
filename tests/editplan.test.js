// T3.6 Edit plan: turns the approved decisions into the exact lines the writer
// rewrites or deletes, and checks the copy still matches the reviewed resume.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');
const { P, LI, number, fictional } = require('./helpers/lines');

const { parseResume, planEdits, sameResume } = loadSrc('ResumeParser.js', 'EditPlan.js');

const model = parseResume(number(fictional()), {});
const job = (id) => model.jobs.find((j) => j.id === id);
const line = (bulletId) => model.jobs.flatMap((j) => j.bullets).find((b) => b.id === bulletId).i;
const desc = (list) => list.slice().sort((a, b) => b - a);

test('an accepted rewrite becomes a rewrite of that line', () => {
  const plan = planEdits(model, { bullets: { 'J1.B2': { action: 'rewrite', text: 'Led cross-team planning' } } });
  assert.deepEqual(plan.rewrites, [{ i: line('J1.B2'), text: 'Led cross-team planning', marker: '' }]);
  assert.deepEqual(plan.removals, []);
});

test('bullet removals come back from the bottom up', () => {
  const plan = planEdits(model, { bullets: { 'J1.B1': { action: 'remove' }, 'J2.B3': { action: 'remove' } } });
  assert.deepEqual(plan.removals, [line('J2.B3'), line('J1.B1')]);
});

test('a label goes only when every bullet under it is removed', () => {
  const label = job('J1').labels[0];
  const some = planEdits(model, { bullets: { 'J1.B4': { action: 'remove' } } });
  assert.ok(!some.removals.includes(label.i));
  const all = {};
  label.bulletIds.forEach((id) => { all[id] = { action: 'remove' }; });
  assert.ok(planEdits(model, { bullets: all }).removals.includes(label.i));
});

test('a removed job takes its header, labels, bullets and one blank line after it, and its bullet decisions are ignored', () => {
  const j3 = job('J3');
  const plan = planEdits(model, { jobs: { J3: 'remove' }, bullets: { 'J3.B1': { action: 'rewrite', text: 'x' } } }, 2);
  assert.deepEqual(plan.rewrites, []);
  assert.deepEqual(plan.removals, desc(j3.headerLines.concat(j3.bullets.map((b) => b.i), [j3.trailingBlank])));
});

test('typed markers are passed to the writer, and unknown IDs or blank rewrites are ignored', () => {
  const m = parseResume(number([P('Acme — Analyst'), P('2020 – 2022'), P('• Built models'), P('• Ran audits')]), {});
  const plan = planEdits(m, { jobs: { J9: 'remove' }, bullets: { 'J1.B1': { action: 'rewrite', text: 'Built pricing models' }, 'J1.B2': { action: 'rewrite', text: ' ' }, 'J7.B1': { action: 'remove' } } });
  assert.deepEqual(plan.rewrites, [{ i: 2, text: 'Built pricing models', marker: '• ' }]);
  assert.deepEqual(plan.removals, []);
});

test('sameResume: true for the same jobs and bullets, false when anything changed', () => {
  const again = parseResume(number(fictional()), {});
  assert.equal(sameResume(model, again), true);
  const edited = number(fictional());
  edited[11] = Object.assign({}, edited[11], { text: 'Coordinated planning for 13 product launches' });
  assert.equal(sameResume(model, parseResume(edited, {})), false);
  const longer = number(fictional().concat([]));
  longer.splice(12, 0, Object.assign({}, longer[12], { text: 'A new bullet' }));
  assert.equal(sameResume(model, parseResume(number(longer.map(({ i, ...rest }) => rest)), {})), false);
});

test('textStartAfterMarker: where the bullet text starts in the paragraph, after a typed marker', () => {
  const { textStartAfterMarker } = globalThis;
  assert.equal(textStartAfterMarker('Built models', ''), 0);
  assert.equal(textStartAfterMarker('• Built models', '• '), 2);
  assert.equal(textStartAfterMarker('\u200B●  Built models', '● '), 4);
  assert.equal(textStartAfterMarker('Built models', '• '), 0); // marker no longer there
});

test('rewriteInsertAt: inside the longest same-format run, so the new text looks like most of the old', () => {
  const { rewriteInsertAt } = globalThis;
  // Google's templates: a small "Lorem" (0-4), then the normal-size rest (5-99).
  assert.equal(rewriteInsertAt([0, 5], 100, 0), 6);
  // One run: just after its first character.
  assert.equal(rewriteInsertAt([0], 40, 0), 1);
  // Bold "$45M" in the middle: the longest plain run wins.
  assert.equal(rewriteInsertAt([0, 30, 34], 90, 0), 35);
  // After a typed marker "• " (text starts at 2): runs before it are ignored.
  assert.equal(rewriteInsertAt([0, 1], 20, 2), 3);
  // Empty text, or a one-character run: at the start.
  assert.equal(rewriteInsertAt([], 0, 0), 0);
  assert.equal(rewriteInsertAt([0], 1, 0), 0);
});

test('a rewrite is written on one line: line breaks and runs of spaces become single spaces', () => {
  const plan = planEdits(model, { bullets: { 'J1.B2': { action: 'rewrite', text: ' Led planning\nacross  teams\t ' } } });
  assert.equal(plan.rewrites[0].text, 'Led planning across teams');
});

test('rewriteInsertAt: a linked run is never the one copied, unless the whole text is linked', () => {
  const { rewriteInsertAt } = globalThis;
  // "Wrote " (0-5), a long linked title (6-60), " for the blog" (61-70).
  assert.equal(rewriteInsertAt([0, 6, 61], 71, 0, [6]), 62);
  // The whole bullet is one link: nothing else to copy.
  assert.equal(rewriteInsertAt([0], 30, 0, [0]), 1);
});

test('a marker typed at the start of an edit is not doubled', () => {
  const plan = planEdits(model, { bullets: {
    'J1.B2': { action: 'rewrite', text: '• Led cross-team planning' },
    'J1.B3': { action: 'rewrite', text: '- Supported the rollout' },
  } });
  assert.deepEqual(plan.rewrites.map((r) => r.text), ['Led cross-team planning', 'Supported the rollout']);
});

test('at level 1, job removals are ignored even if they reach the writer', () => {
  const decisions = { jobs: { J3: 'remove' } };
  assert.deepEqual(planEdits(model, decisions, 1).removals, []);
  assert.deepEqual(planEdits(model, decisions, '1').removals, []);
  assert.ok(planEdits(model, decisions, 2).removals.length > 0);
});

test('removing a job removes the lines kept with it under its last bullet', () => {
  const model = {
    jobs: [{ id: 'J1', locked: false, removable: true, headerLines: [0, 1], labels: [], extraLines: [3],
      bullets: [{ id: 'J1.B1', i: 2, text: 'Built models', marker: '' }], trailingBlank: 4 }],
  };
  assert.deepEqual(planEdits(model, { jobs: { J1: 'remove' } }, 2).removals, [4, 3, 2, 1, 0]);
});

// ---------- Gap notes: Adds (design §9) ----------

test('approved adds go after their job\'s last bullet, in the order given, with its typed marker', () => {
  const m = { jobs: [{ id: 'J1', locked: false, removable: true, headerLines: [0], labels: [], extraLines: [], trailingBlank: null,
    bullets: [{ id: 'J1.B1', i: 1, text: 'Built models', marker: '• ' }, { id: 'J1.B2', i: 2, text: 'Ran reviews', marker: '• ' }] }] };
  const plan = planEdits(m, { adds: [{ job: 'J1', text: '  Wrote dbt   models\n for reporting ' }, { job: 'J1', text: '• Mentored 2 analysts' }] }, 2);
  assert.deepEqual(plan.adds, [
    { job: 'J1', after: 2, text: 'Wrote dbt models for reporting', marker: '• ' },
    { job: 'J1', after: 2, text: 'Mentored 2 analysts', marker: '• ' },
  ]);
});

test('adds for a removed job, an unknown job, a job with no bullets, or with no words are dropped', () => {
  const m = { jobs: [
    { id: 'J1', locked: false, removable: true, headerLines: [0], labels: [], extraLines: [], trailingBlank: null, bullets: [{ id: 'J1.B1', i: 1, text: 'Built models', marker: '' }] },
    { id: 'J2', locked: false, removable: true, headerLines: [2], labels: [], extraLines: [], trailingBlank: null, bullets: [] },
  ] };
  const adds = [{ job: 'J1', text: 'Wrote dbt models' }, { job: 'J2', text: 'x y' }, { job: 'J9', text: 'Led things' }, { job: 'J1', text: ' – ' }];
  assert.deepEqual(planEdits(m, { jobs: { J1: 'remove' }, adds }, 2).adds, []);
  assert.deepEqual(planEdits(m, { jobs: { J1: 'remove' }, adds }, 1).adds.map((a) => a.text), ['Wrote dbt models']);
});
