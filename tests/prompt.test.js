// T2.3 Prompt builder: buildPrompt turns the resume model, posting, level
// and gap notes into the prompt text of design §7.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSrc } = require('./helpers/loadSrc');
const { P, LI, number, fictional } = require('./helpers/lines');

const { parseResume, buildPrompt, buildFixupMessage } = loadSrc('ResumeParser.js', 'PromptBuilder.js');

const FIXTURES = path.join(__dirname, 'fixtures');
const posting = fs.readFileSync(path.join(FIXTURES, 'job-posting.txt'), 'utf8');

function model(prefs) {
  return parseResume(number(fictional()), prefs);
}

function prompt(overrides) {
  return buildPrompt(Object.assign({
    model: model(),
    jobDescription: posting,
    company: 'Adventure Works Communities',
    role: 'Senior Pricing Analyst',
    level: 2,
    notes: [],
  }, overrides));
}

test('snapshot: fictional resume, level 2, no notes', () => {
  const expected = fs.readFileSync(path.join(FIXTURES, 'prompts', 'fictional-level2.txt'), 'utf8');
  assert.equal(prompt(), expected);
});

test('level 1 forbids job removal and leaves the jobs list empty', () => {
  const text = prompt({ level: 1 });
  assert.ok(text.includes('\n4. Do not suggest removing any job.\n'));
  assert.ok(!text.includes('You may suggest removing a whole job'));
  assert.ok(text.includes('\n{"jobs":[],\n'));
});

test('level 2 allows job removal except ALWAYS KEEP', () => {
  const text = prompt({ level: 2 });
  assert.ok(text.includes('\n4. You may suggest removing a whole job, except jobs marked ALWAYS KEEP.\n'));
  assert.ok(text.includes('\n{"jobs":[{"id":"J#","action":"remove","reason":"..."}],\n'));
});

test('locked and non-removable jobs show ALWAYS KEEP', () => {
  const m = model({ locked: ['fabrikam foods financial analyst boulder co'] });
  m.jobs[2].removable = false;
  const text = prompt({ model: m });
  assert.ok(text.includes('\n[J1] Northwind Homes — Strategy & Operations Analyst · Denver, CO · 2021 – Present\n'));
  assert.ok(text.includes('\n[J2] Fabrikam Foods — Financial Analyst · Boulder, CO · Jun 2018 – Mar 2021  (ALWAYS KEEP)\n'));
  assert.ok(text.includes('\n[J3] Contoso Bank — Analyst Intern · New York, NY · Summer 2017  (ALWAYS KEEP)\n'));
});

test('Not a job entries are not jobs in the prompt: education is background only, and one the user marked is left out', () => {
  const text = prompt({ model: model({ ignored: ['contoso bank analyst intern new york ny'] }) });
  const jobs = text.slice(text.indexOf('RESUME'), text.indexOf('BACKGROUND'));
  assert.ok(!jobs.includes('State University'));
  assert.ok(text.slice(text.indexOf('BACKGROUND')).includes('State University'));
  assert.ok(!text.includes('Contoso'));
  assert.ok(!text.includes('[J3]'));
});

test('labels appear unnumbered before their bullets', () => {
  const text = prompt();
  assert.ok(text.includes('\n  [J1.B3] Supported the rollout of a new construction scheduling system\n  Key projects:\n  [J1.B4] '));
});

test('typed markers are not shown to the AI', () => {
  const m = parseResume(number([P('Acme — Analyst'), P('2020 – 2022'), P('• Built pricing models')]));
  const text = prompt({ model: m });
  assert.ok(text.includes('\n  [J1.B1] Built pricing models\n'));
});

test('notes add the ADDITIONAL EXPERIENCE section, rule 8 and the add format', () => {
  const notes = [
    { requirement: 'SQL experience', note: 'Wrote SQL queries for the monthly sales report at Northwind' },
    { requirement: 'Team leadership', note: '   ' },
  ];
  const text = prompt({ notes });
  assert.ok(text.includes(
    '\n8. Use the ADDITIONAL EXPERIENCE notes to write new bullets under\n' +
    '   the best-fitting job in "add". Use only facts from the notes.\n' +
    '9. Reply with ONLY the JSON below. No other text.\n'));
  assert.ok(text.includes('\n "add":[{"job":"J#","text":"...","reason":"..."}],\n'));
  assert.ok(text.endsWith(
    '\nADDITIONAL EXPERIENCE\n' +
    '- For gap "SQL experience": Wrote SQL queries for the monthly sales report at Northwind\n'));
  assert.ok(!text.includes('Team leadership'), 'blank notes are left out');
});

test('without notes there is no ADDITIONAL EXPERIENCE section or rule 9', () => {
  const text = prompt({ notes: [{ requirement: 'SQL', note: '' }] });
  assert.ok(!text.includes('ADDITIONAL EXPERIENCE'));
  assert.ok(!text.includes('\n9. '));
  assert.ok(text.includes('\n "add":[],\n'));
});

test('company and role appear only when given', () => {
  const both = prompt();
  assert.ok(both.includes('\nJOB POSTING\nCompany: Adventure Works Communities\nRole: Senior Pricing Analyst\n\n'));
  const roleOnly = prompt({ company: '  ', role: 'Senior Pricing Analyst' });
  assert.ok(roleOnly.includes('\nJOB POSTING\nRole: Senior Pricing Analyst\n\n'));
  const neither = prompt({ company: '', role: undefined });
  assert.ok(neither.includes('\nJOB POSTING\nAdventure Works Communities — Senior Pricing Analyst'));
});

test('the fix-up message asks again for only the JSON', () => {
  const text = buildFixupMessage();
  assert.ok(text.includes('ONLY the JSON'));
  assert.ok(text.includes('REPLY FORMAT'));
});

test('a level saved as text ("1", as Settings stores it) still gives the bullets-only prompt', () => {
  assert.equal(prompt({ level: '1' }), prompt({ level: 1 }));
  assert.equal(prompt({ level: '2' }), prompt({ level: 2 }));
});

test('level 1 asks for bullets only in cut_first; a missing level is level 1', () => {
  const one = prompt({ level: 1 });
  assert.ok(one.includes('\n6. In "cut_first", list up to 6 kept bullets to cut if the person needs space,\n'));
  assert.ok(one.includes(' "cut_first":["J#.B#"]}'));
  const two = prompt({ level: 2 });
  assert.ok(two.includes('\n6. In "cut_first", list up to 6 kept jobs or bullets to cut if the person needs space,\n'));
  assert.ok(two.includes(' "cut_first":["J#.B#","J#"]}'));
  assert.equal(prompt({ level: undefined }), one);
});

// ---------- Issue 7: the rest of the resume as background ----------

test('the rest of the resume goes after the jobs as BACKGROUND, by section, without IDs', () => {
  const text = prompt();
  const bg = text.slice(text.indexOf('BACKGROUND'), text.indexOf('JOB POSTING'));
  assert.ok(text.indexOf('RESUME') < text.indexOf('BACKGROUND'));
  assert.match(bg, /^BACKGROUND \(the rest of the resume: use it for context and gaps, but don't suggest changes to it\)\n/);
  assert.ok(bg.includes('SUMMARY\nStrategy and operations analyst with 8 years'));
  assert.ok(bg.includes("EDUCATION\nState University — B.S. Finance\n2014 – 2018\n- Dean's List, 6 semesters"));
  assert.ok(bg.includes('SKILLS\nExcel, Power BI'));
  assert.ok(!/\[J\d/.test(bg));
  assert.ok(!bg.includes('jordan.lee@example.com'));
});

test('no BACKGROUND block when the resume has nothing outside its jobs', () => {
  const m = parseResume(number([P('Acme Corp — Analyst — 2020–2022'), LI('Built pricing models')]), {});
  assert.ok(!prompt({ model: m }).includes('BACKGROUND'));
});
