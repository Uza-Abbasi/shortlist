// T2.4–T2.6 Answer checker: checkAnswer reads the AI's reply, enforces the
// level and protections, and flags risky rewrites (design §8).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');
const { P, number, fictional } = require('./helpers/lines');

const { parseResume, checkAnswer } = loadSrc('ResumeParser.js', 'AnswerChecker.js');

function model(prefs) {
  return parseResume(number(fictional()), prefs);
}

// A reply must mention at least one bullet to be usable, so by default it
// keeps J1.B1.
function reply(parts) {
  const base = { jobs: [], bullets: [{ id: 'J1.B1', action: 'keep', reason: '' }], add: [], gaps: [], cut_first: [] };
  return JSON.stringify(Object.assign(base, parts));
}

function check(text, opts, prefs) {
  return checkAnswer(text, model(prefs), Object.assign({ level: 2, notes: [] }, opts));
}

const KEEP_B1 = { bullets: [{ id: 'J1.B1', action: 'rewrite', text: 'Built weekly product health reviews for engineering leaders', reason: 'Shorter' }] };

// ---------- T2.4 reading replies ----------

test('reads clean JSON', () => {
  const result = check(reply(KEEP_B1));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
  assert.equal(result.bullets['J1.B1'].text, 'Built weekly product health reviews for engineering leaders');
  assert.equal(result.bullets['J1.B1'].reason, 'Shorter');
});

test('reads JSON inside ```json fences', () => {
  const result = check('```json\n' + reply(KEEP_B1) + '\n```');
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
});

test('ignores chat text before and after the JSON', () => {
  const result = check("Sure! Here's my review of your resume:\n\n" + reply(KEEP_B1) +
    '\n\nLet me know if you want changes. Good luck :}');
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
});

test('reads JSON written with curly quotes', () => {
  const curly = reply(KEEP_B1).replace(/"([^"]*)"/g, '\u201c$1\u201d');
  const result = check(curly);
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].reason, 'Shorter');
});

test('keeps curly quotes inside text when the JSON itself is fine', () => {
  const result = check(reply({ bullets: [{ id: 'J1.B1', action: 'keep', reason: 'Matches \u201cleadership\u201d in the posting' }] }));
  assert.equal(result.bullets['J1.B1'].reason, 'Matches \u201cleadership\u201d in the posting');
});

test('a reply whose quotes were all made curly still reads, keeping curly quotes inside its text', () => {
  const text = reply({ bullets: [{ id: 'J1.B1', action: 'keep', reason: 'Matches \u201cleadership\u201d in the posting' }] });
  const smartened = text.replace(/"([^"]*)"/g, '\u201c$1\u201d');
  const result = check(smartened);
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].reason, 'Matches \u201cleadership\u201d in the posting');
});

test('removes trailing commas', () => {
  const text = '{"jobs":[],"bullets":[{"id":"J1.B1","action":"remove","reason":"Not relevant",},],"gaps":[],}';
  const result = check(text);
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'remove');
});

test('braces and commas inside strings are not mistaken for JSON', () => {
  const result = check(reply({ bullets: [{ id: 'J1.B1', action: 'keep', reason: 'Shows {scope}, ] and ,} fine' }] }));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].reason, 'Shows {scope}, ] and ,} fine');
});

test('a stray { in the chat text before the JSON is skipped', () => {
  const result = check('Here is the {updated review: ' + reply(KEEP_B1));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
});

test('empty input is not readable', () => {
  assert.deepEqual(check(''), { ok: false, reason: 'empty' });
  assert.deepEqual(check('   \n  '), { ok: false, reason: 'empty' });
});

test('prose only, cut-off JSON or the wrong JSON is not readable', () => {
  assert.deepEqual(check('I think your resume looks great! Keep everything.'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(check('{"bullets":[{"id":"J1.B1","action":"keep"'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(check('{"answer":"yes"}'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(check('[1, 2, 3]'), { ok: false, reason: 'unreadable' });
});

// ---------- T2.5 validation and rules ----------

const PROSEWARE = 'proseware senior product analyst austin tx';
const NOTES = [{ requirement: 'dbt experience', note: 'Wrote dbt models for the monthly usage report at Proseware' }];

function warned(result, fragment) {
  return result.warnings.some((w) => w.includes(fragment));
}

test('unknown job and bullet IDs are dropped, with a warning', () => {
  const result = check(reply({
    jobs: [{ id: 'J9', action: 'remove', reason: 'x' }],
    bullets: [{ id: 'J1.B99', action: 'remove', reason: 'x' }, { id: 'J1.B2', action: 'remove', reason: 'Not relevant' }],
  }));
  assert.equal(result.jobs.J9, undefined);
  assert.equal(result.bullets['J1.B99'], undefined);
  assert.equal(result.bullets['J1.B2'].action, 'remove');
  assert.ok(warned(result, 'J9'));
  assert.ok(warned(result, 'J1.B99'));
});

test('a bullet mentioned twice uses the first mention, with a warning', () => {
  const result = check(reply({
    bullets: [{ id: 'J1.B2', action: 'remove', reason: 'first' }, { id: 'J1.B2', action: 'keep', reason: 'second' }],
  }));
  assert.equal(result.bullets['J1.B2'].action, 'remove');
  assert.equal(result.bullets['J1.B2'].reason, 'first');
  assert.ok(warned(result, 'J1.B2'));
});

test('bullets the AI skipped are kept unchanged, with a note', () => {
  const result = check(reply({ bullets: [{ id: 'J1.B1', action: 'keep', reason: 'Relevant' }] }));
  assert.deepEqual(result.bullets['J1.B1'], { action: 'keep', text: '', reason: 'Relevant', flags: [] });
  assert.deepEqual(result.bullets['J3.B2'], { action: 'keep', text: '', reason: '', flags: ['skipped'] });
});

test('every job is listed, as keep unless a removal is allowed', () => {
  const result = check(reply({ jobs: [{ id: 'J3', action: 'remove', reason: 'Internship, least relevant' }] }));
  assert.deepEqual(result.jobs, {
    J1: { action: 'keep', reason: '' },
    J2: { action: 'keep', reason: '' },
    J3: { action: 'remove', reason: 'Internship, least relevant' },
  });
});

test('job removals are dropped at level 1, with a warning', () => {
  const result = check(reply({ jobs: [{ id: 'J3', action: 'remove', reason: 'x' }] }), { level: 1 });
  assert.equal(result.jobs.J3.action, 'keep');
  assert.ok(warned(result, 'J3'));
});

test('removals of locked or non-removable jobs are dropped, with a warning', () => {
  const m = model({ locked: [PROSEWARE] });
  m.jobs[1].removable = false;
  const result = checkAnswer(reply({
    jobs: [{ id: 'J1', action: 'remove', reason: 'x' }, { id: 'J2', action: 'remove', reason: 'x' }],
  }), m, { level: 2, notes: [] });
  assert.equal(result.jobs.J1.action, 'keep');
  assert.equal(result.jobs.J2.action, 'keep');
  assert.ok(warned(result, 'J1'));
  assert.ok(warned(result, 'J2'));
});

test('an unknown action, or a rewrite with no new text, keeps the bullet', () => {
  const result = check(reply({
    bullets: [
      { id: 'J1.B1', action: 'shorten', reason: 'x' },
      { id: 'J1.B2', action: 'rewrite', text: '  ', reason: 'x' },
      { id: 'J1.B3', action: 'REWRITE', text: 'Supported the rollout of a new feature flag system', reason: 'same' },
    ],
  }));
  assert.equal(result.bullets['J1.B1'].action, 'keep');
  assert.equal(result.bullets['J1.B2'].action, 'keep');
  assert.equal(result.bullets['J1.B3'].action, 'keep', 'a rewrite identical to the original is a keep');
  assert.ok(warned(result, 'J1.B1'));
  assert.ok(warned(result, 'J1.B2'));
});

test('cut_first drops unknown, protected and already removed items, and duplicates', () => {
  const result = checkAnswer(reply({
    jobs: [{ id: 'J3', action: 'remove', reason: 'x' }],
    bullets: [{ id: 'J2.B4', action: 'remove', reason: 'x' }],
    cut_first: ['J3.B2', 'J2.B3', 'J9', 'J1', 'J2.B4', 'J3', 'J1.B3', 'J2.B3', 7],
  }), model({ locked: [PROSEWARE] }), { level: 2, notes: [] });
  assert.deepEqual(result.cutFirst, ['J2.B3', 'J1.B3']);
});

test('cut_first never lists whole jobs at level 1', () => {
  const result = check(reply({ cut_first: ['J3', 'J3.B2', 'J2'] }), { level: 1 });
  assert.deepEqual(result.cutFirst, ['J3.B2']);
});

test('gaps are capped at 5 and need a requirement', () => {
  const gaps = [1, 2, 3, 4, 5, 6].map((n) => ({ requirement: 'Req ' + n, reason: 'Not shown' }));
  gaps.splice(1, 0, { requirement: '  ', reason: 'empty' });
  const result = check(reply({ gaps }));
  assert.deepEqual(result.gaps.map((g) => g.requirement), ['Req 1', 'Req 2', 'Req 3', 'Req 4', 'Req 5']);
  assert.deepEqual(result.gaps[0], { requirement: 'Req 1', reason: 'Not shown' });
});

test('adds need notes, a known job and some text', () => {
  const add = [
    { job: 'J1', text: 'Wrote SQL queries for the monthly sales report', reason: 'Shows SQL' },
    { job: 'J7', text: 'Something', reason: 'x' },
    { job: 'J2', text: ' ', reason: 'x' },
  ];
  const withNotes = check(reply({ add }), { notes: NOTES });
  assert.deepEqual(withNotes.adds.map((a) => [a.job, a.text, a.reason]), [
    ['J1', 'Wrote SQL queries for the monthly sales report', 'Shows SQL'],
  ]);
  assert.ok(warned(withNotes, 'J7'));

  const noNotes = check(reply({ add }));
  assert.deepEqual(noNotes.adds, []);
});

// ---------- T2.6 quality checks ----------

function rewrite(id, text, opts, m) {
  const r = reply({ bullets: [{ id, action: 'rewrite', text, reason: 'Matches posting' }] });
  return (m ? checkAnswer(r, m, Object.assign({ level: 2, notes: [] }, opts)) : check(r, opts)).bullets[id];
}

// J1.B6: "Built cloud cost models that identified $2.1M in savings across 8 services"
test('number check: a new number is flagged', () => {
  const b = rewrite('J1.B6', 'Built cloud cost models that identified $2.1M in savings across 8 services for 500 homes');
  assert.deepEqual(b.flags, ['new-number']);
});

test('number check: a number written differently is flagged ($2.1M → $2.1 million)', () => {
  const b = rewrite('J1.B6', 'Built cloud cost models that found $2.1 million in savings across 8 services');
  assert.ok(b.flags.includes('number-changed'));
});

test('number check: a dropped number is flagged (8 → eight)', () => {
  const b = rewrite('J1.B6', 'Built cloud cost models that identified $2.1M in savings across eight services');
  assert.deepEqual(b.flags, ['number-changed']);
});

test('number check: numbers kept exactly are not flagged (1,200, 3, 20%)', () => {
  assert.deepEqual(rewrite('J1.B4', 'Conducted research with 1,200 customers to shape the redesign of 3 onboarding flows').flags, []);
  assert.deepEqual(rewrite('J1.B9', 'Led a reliability push that cut support tickets 20%').flags, []);
});

test('number check for adds: numbers must come from the notes or that job\'s bullets', () => {
  const add = [
    { job: 'J1', text: 'Wrote SQL queries for the weekly sales report, saving 10 hours per week', reason: 'x' },
    { job: 'J1', text: 'Wrote 40 SQL queries for the monthly sales report', reason: 'x' },
    { job: 'J2', text: 'Wrote SQL queries for the sales report, saving 10 hours per week', reason: 'x' },
  ];
  const result = check(reply({ add }), { notes: NOTES });
  assert.deepEqual(result.adds.map((a) => a.flags), [[], ['new-number'], ['new-number']]);
});

test('verb check: a stronger role verb is flagged, the same verb is not', () => {
  assert.deepEqual(
    rewrite('J1.B4', 'Led user research with 1,200 customers to guide the redesign of 3 onboarding flows').flags,
    ['stronger-role']);
  assert.deepEqual(rewrite('J1.B9', 'Led a reliability initiative that cut support tickets 20%').flags, []);
  assert.deepEqual(
    rewrite('J1.B3', 'Spearheaded the rollout of a new feature flag system').flags,
    ['stronger-role']);
  assert.deepEqual(
    rewrite('J1.B3', '"Managed" the rollout of a new feature flag system').flags,
    ['stronger-role'], 'punctuation and case are ignored');
});

// J2.B1: "Built monthly revenue forecasts for a $300M subscription business"
test('length check: flagged only when more than 30% longer', () => {
  const original = 'Built monthly revenue forecasts for a $300M subscription business';
  const limit = Math.floor(original.length * 1.3);
  const pad = (len) => original + ' ' + 'x'.repeat(len - original.length - 1);
  assert.deepEqual(rewrite('J2.B1', pad(limit)).flags, []);
  assert.deepEqual(rewrite('J2.B1', pad(limit + 1)).flags, ['longer']);
});

test('period fix: the rewrite ends like the original', () => {
  assert.equal(rewrite('J2.B1', 'Built monthly forecasts for a $300M line.').text, 'Built monthly forecasts for a $300M line');
  const withPeriod = parseResume(number([P('Acme — Analyst'), P('2020 – 2022'), P('Built pricing models for 12 markets.')]));
  assert.equal(rewrite('J1.B1', 'Built pricing models used in 12 markets', {}, withPeriod).text,
    'Built pricing models used in 12 markets.');
});

test('period fix for adds: new bullets end like that job\'s bullets', () => {
  const result = check(reply({ add: [{ job: 'J1', text: 'Wrote SQL queries for the monthly sales report.', reason: 'x' }] }),
    { notes: NOTES });
  assert.equal(result.adds[0].text, 'Wrote SQL queries for the monthly sales report');
});

test('formatting note: attached to rewrites of bullets that had bold or italic text', () => {
  // J1.B5 has inline formatting in the fictional resume.
  const b = rewrite('J1.B5', 'Supported due diligence for a $45M land deal, building the model used by executives');
  assert.deepEqual(b.flags, ['formatting']);
  const removed = check(reply({ bullets: [{ id: 'J1.B5', action: 'remove', reason: 'x' }] })).bullets['J1.B5'];
  assert.deepEqual(removed.flags, []);
});

test('several flags come in a fixed order', () => {
  const b = rewrite('J1.B5', 'Led due diligence for a $45 million acquisition, building the revenue model used by executives and the board');
  assert.deepEqual(b.flags, ['new-number', 'number-changed', 'stronger-role', 'formatting']);
});

test('a rewrite that only adds a final period is a keep', () => {
  const b = rewrite('J2.B1', 'Built monthly revenue forecasts for a $300M subscription business.');
  assert.deepEqual(b, { action: 'keep', text: '', reason: 'Matches posting', flags: [] });
});

test('a level saved as text ("1", as Settings stores it) still blocks job removals', () => {
  const r = reply({ jobs: [{ id: 'J3', action: 'remove', reason: 'x' }], cut_first: ['J3'] });
  const result = check(r, { level: '1' });
  assert.equal(result.jobs.J3.action, 'keep');
  assert.deepEqual(result.cutFirst, []);
  assert.equal(check(r, { level: '2' }).jobs.J3.action, 'remove');
});

// ---------- Phase 2 review fixes: reply shapes ----------

test('IDs written the way the prompt shows them, or with odd case and spacing, are understood', () => {
  const result = check(reply({
    jobs: [{ id: '[J3]', action: 'remove', reason: 'x' }],
    bullets: [
      { id: '[J1.B1]', action: 'remove', reason: 'x' },
      { id: 'j1.b2', action: 'remove', reason: 'x' },
      { id: 'J1. B3', action: 'remove', reason: 'x' },
      { id: 'J1 B4', action: 'remove', reason: 'x' },
    ],
  }));
  assert.deepEqual(result.warnings, []);
  assert.equal(result.jobs.J3.action, 'remove');
  ['J1.B1', 'J1.B2', 'J1.B3', 'J1.B4'].forEach((id) => assert.equal(result.bullets[id].action, 'remove', id));
});

test('bullets and jobs given as objects keyed by ID are understood', () => {
  const result = check(JSON.stringify({
    jobs: { J3: { action: 'remove', reason: 'Old internship' } },
    bullets: { 'J1.B1': { action: 'rewrite', text: 'Built weekly product health reviews for engineering leaders', reason: 'x' }, 'J1.B2': 'remove' },
  }));
  assert.equal(result.ok, true);
  assert.equal(result.jobs.J3.action, 'remove');
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
  assert.equal(result.bullets['J1.B2'].action, 'remove');
});

test('when a reply has more than one JSON block, the one about this resume is used', () => {
  const template = '{"jobs":[{"id":"J#","action":"remove","reason":"..."}],"bullets":[{"id":"J#.B#","action":"keep|rewrite|remove","reason":"..."}]}';
  const result = check('Using this format:\n' + template + '\n\nHere is my answer:\n' + reply({ bullets: [{ id: 'J1.B2', action: 'remove', reason: 'x' }] }));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B2'].action, 'remove');
  assert.deepEqual(result.warnings, []);
});

test('cut_first entries given as objects are understood', () => {
  const result = check(reply({ cut_first: [{ id: 'J2.B3', reason: 'x' }, { id: '[J1.B3]' }] }));
  assert.deepEqual(result.cutFirst, ['J2.B3', 'J1.B3']);
});

test('a reply that mentions none of the bullets is not usable, so the fix-up message is offered', () => {
  const r = reply({ bullets: [], add: [{ job: 'J1', text: 'Wrote SQL queries', reason: 'x' }], gaps: [{ requirement: 'SQL', reason: 'x' }] });
  assert.deepEqual(check(r, { notes: NOTES }), { ok: false, reason: 'unreadable' });
});

// ---------- Phase 2 review fixes: truthfulness flags ----------

const HEDGED = parseResume(number([
  P('Acme — Analyst'), P('2020 – 2022'),
  P('Assisted with month-end close for 3 entities'),
  P('Contributed to pricing for 12 markets'),
  P('Helped plan the annual budget'),
  P('Co-led the vendor review with the finance team'),
  P('Participated in quarterly planning'),
  P('Cut costs ~20% across 5 plants'),
  P('Grew sales 2x in one year'),
]), {});

test('dropping a hedge word from rule 1 ("Supported", "Assisted", "Co-"…) is flagged as a stronger role', () => {
  assert.deepEqual(rewrite('J1.B3', 'Implemented a new feature flag system').flags, ['stronger-role']);
  assert.deepEqual(rewrite('J1.B3', 'Supported the rollout of a new system for feature flags').flags, []);
  assert.deepEqual(rewrite('J1.B1', 'Orchestrated month-end close for 3 entities', {}, HEDGED).flags, ['stronger-role']);
  assert.deepEqual(rewrite('J1.B1', 'Assisted in month-end close for 3 entities', {}, HEDGED).flags, []);
  assert.deepEqual(rewrite('J1.B2', 'Pricing lead for 12 markets', {}, HEDGED).flags, ['stronger-role']);
  assert.deepEqual(rewrite('J1.B3', 'Planned the annual budget', {}, HEDGED).flags, ['stronger-role']);
  assert.deepEqual(rewrite('J1.B4', 'Led the vendor review with the finance team', {}, HEDGED).flags, ['stronger-role']);
  assert.deepEqual(rewrite('J1.B5', 'Drove quarterly planning', {}, HEDGED).flags, ['stronger-role']);
});

test('a stronger verb in a hyphenated or -ing first word, or a new inflating verb, is flagged', () => {
  // J2.B4: "Coordinated the quarterly planning process across 14 engineering teams"
  for (const verb of ['Co-led', 'Leading', 'Architected', 'Orchestrated', 'Spearheading', 'Supervised']) {
    assert.deepEqual(rewrite('J2.B4', verb + ' the quarterly planning process across 14 engineering teams').flags, ['stronger-role'], verb);
  }
});

test('number qualifiers count as part of the number ("1,200" → "1,200+", "~20%" → "20%", "2x")', () => {
  assert.deepEqual(rewrite('J1.B4', 'Conducted consumer research with 1,200+ customers to guide the redesign of 3 onboarding flows').flags,
    ['new-number', 'number-changed']);
  assert.deepEqual(rewrite('J1.B6', 'Cut costs 20% across 5 plants', {}, HEDGED).flags, ['new-number', 'number-changed']);
  assert.deepEqual(rewrite('J1.B7', 'Doubled sales in one year', {}, HEDGED).flags, ['number-changed']);
  assert.deepEqual(rewrite('J1.B7', 'Grew sales 2x within one year', {}, HEDGED).flags, []);
});

// ---------- Carried-over fixes (post-beta) ----------

test('rewrite and add text loses markdown emphasis and an ID the AI echoed at the start', () => {
  const plain = 'Built weekly product health reviews for engineering leaders';
  assert.equal(rewrite('J1.B1', '**Built** weekly product health reviews for *engineering* leaders').text, plain);
  assert.equal(rewrite('J1.B1', '__Built__ weekly product health reviews for engineering leaders').text, plain);
  assert.equal(rewrite('J1.B1', '[J1.B1] Built weekly product health reviews for engineering leaders').text, plain);
  assert.equal(rewrite('J1.B1', 'J1.B1: Built weekly product health reviews for engineering leaders').text, plain);
  assert.equal(rewrite('J1.B1', 'Built reviews of the sales_pace model for 5 * 3 teams').text, 'Built reviews of the sales_pace model for 5 * 3 teams');
  const add = check(reply({ add: [{ job: 'J1', text: '[J1] Wrote **SQL** queries for the monthly sales report', reason: 'x' }] }), { notes: NOTES });
  assert.equal(add.adds[0].text, 'Wrote SQL queries for the monthly sales report');
});

test('a job Shortlist can\'t remove is not called "always keep"', () => {
  const m = model();
  m.jobs[2].removable = false;
  const result = checkAnswer(reply({ jobs: [{ id: 'J3', action: 'remove', reason: 'x' }] }), m, { level: 2, notes: [] });
  assert.equal(result.jobs.J3.action, 'keep');
  assert.deepEqual(result.warnings, ['The AI suggested removing job J3, which Shortlist can\'t remove from this layout, so it is kept.']);
});

test('an entry without an ID gets a clear warning, not a blank ID', () => {
  const result = check(reply({ jobs: [null], bullets: [{ id: 'J1.B1', action: 'keep', reason: '' }, { action: 'remove' }] }));
  assert.deepEqual(result.warnings, [
    'The AI listed a job without an ID, so it was ignored.',
    'The AI listed a bullet without an ID, so it was ignored.',
  ]);
});

test('a missing or unknown level is treated as level 1 (bullets only)', () => {
  const r = reply({ jobs: [{ id: 'J3', action: 'remove', reason: 'x' }] });
  assert.equal(check(r, { level: undefined }).jobs.J3.action, 'keep');
  assert.equal(check(r, { level: 'three' }).jobs.J3.action, 'keep');
  assert.equal(check(r, { level: 2 }).jobs.J3.action, 'remove');
});

test('an add for a job with no bullets is left out with a note: there is no bullet to copy the look from', () => {
  const m = model();
  m.jobs[1].bullets = [];
  const r = checkAnswer(reply({ add: [{ job: 'J2', text: 'Wrote dbt models for the usage report', reason: 'Shows dbt' }] }), m,
    { level: 2, notes: NOTES });
  assert.deepEqual(r.adds, []);
  assert.ok(warned(r, 'Litware — Data Analyst'));
});
