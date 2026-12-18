// T2.2 Resume parser: parseResume groups the reader's lines into jobs, labels
// and bullets (design §6.1), and normalizeHeader makes the key that saved
// per-job choices are matched by.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSrc } = require('./helpers/loadSrc');

const { parseResume, normalizeHeader } = loadSrc('ResumeParser.js');

// ---------- helpers ----------

// Hand-made lines: P('text') plain paragraph, LI('text') list item,
// H('HEADING2', 'text') styled paragraph. Options set container/formatting.
function P(text, opts) { return Object.assign({ type: 'paragraph', heading: 'NORMAL', text }, opts); }
function LI(text, opts) { return Object.assign({ type: 'listItem', heading: 'NORMAL', text }, opts); }
function H(heading, text, opts) { return Object.assign({ type: 'paragraph', heading, text }, opts); }

function number(lines) {
  return lines.map((l, i) => Object.assign({ i, container: 'body', inlineFormatting: false }, l));
}

function parse(lines, prefs) {
  return parseResume(number(lines), prefs);
}

// The S2 template dumps use Google's placeholder dates ("MONTH 20XX"), which
// aren't date ranges, so swap in real ones first.
function template(name) {
  const file = path.join(__dirname, 'fixtures', 'resumes', name + '.json');
  const fixture = JSON.parse(fs.readFileSync(file, 'utf8'));
  return fixture.lines.map((l, i) => ({
    i,
    type: l.type,
    heading: l.heading,
    container: l.container,
    text: l.text.replace('MONTH 20XX - PRESENT', 'Jan 2021 - Present')
      .replace('MONTH 20XX - MONTH 20XX', 'Mar 2018 - Dec 2020'),
    inlineFormatting: l.bold === 'some' || l.italic === 'some',
  }));
}

function shape(model) {
  return model.jobs.map((j) => ({ id: j.id, bullets: j.bullets.length }));
}

// The fictional resume (tests/fixtures/fictional-resume.md) as a plain doc:
// section names are bold Normal text, not heading styles.
function fictional() {
  return [
    P('JORDAN LEE'),
    P('Hoboken, NJ · jordan.lee@example.com · (555) 010-0199'),
    P(''),
    P('SUMMARY'),
    P('Strategy and operations analyst with 8 years in homebuilding and consumer foods, focused on pricing, financial modeling and process improvement.'),
    P(''),
    P('EXPERIENCE'),
    P(''),
    P('Northwind Homes — Strategy & Operations Analyst'),
    P('Red Bank, NJ · 2021 – Present'),
    LI('Built weekly operating reviews for the regional leadership team'),
    LI('Coordinated cross-department planning for 12 new communities'),
    LI('Supported the rollout of a new construction scheduling system'),
    P('Key projects:'),
    LI('Conducted consumer research with 1,200 homebuyers to guide product design for 3 new communities'),
    LI('Supported due diligence for a $45M land acquisition, building the financial model used by executives', { inlineFormatting: true }),
    LI('Built product cost models that identified $2.1M in savings across 8 floor plans'),
    LI('Developed pricing and sales pace models used to set base prices in 12 communities'),
    LI('Automated weekly sales reporting in Excel and Power BI, saving 10 hours per week'),
    LI('Led quality improvement initiative that cut warranty claims 20%'),
    P(''),
    P('Fabrikam Foods — Financial Analyst'),
    P('Parsippany, NJ · Jun 2018 – Mar 2021'),
    LI('Built monthly forecasts for a $300M product line'),
    LI('Partnered with supply chain on inventory reduction, freeing $4M in working capital'),
    LI('Created variance analysis dashboards for 5 business units'),
    LI('Coordinated the annual budget process across 14 cost centers'),
    P(''),
    P('Contoso Bank — Analyst Intern'),
    P('New York, NY · Summer 2017'),
    LI('Researched competitor deposit pricing across 20 regional banks'),
    LI('Organized team files and meeting notes'),
    P(''),
    P('EDUCATION'),
    P(''),
    P('State University — B.S. Finance'),
    P('2014 – 2018'),
    LI("Dean's List, 6 semesters"),
    P(''),
    P('SKILLS'),
    P('Excel, Power BI, financial modeling, pricing analysis, Smartsheet'),
  ];
}

// ---------- the fictional resume ----------

test('fictional resume: three jobs, bold Normal section names, education set aside', () => {
  const model = parse(fictional());
  assert.deepEqual(shape(model), [
    { id: 'J1', bullets: 9 },
    { id: 'J2', bullets: 4 },
    { id: 'J3', bullets: 2 },
  ]);
  assert.equal(model.jobs[0].header, 'Northwind Homes — Strategy & Operations Analyst · Red Bank, NJ · 2021 – Present');
  assert.equal(model.jobs[2].header, 'Contoso Bank — Analyst Intern · New York, NY · Summer 2017');
  assert.deepEqual(model.ignored, [
    { header: 'State University — B.S. Finance · 2014 – 2018', key: 'state university b s finance', auto: true },
  ]);
});

test('IDs, text, line numbers and formatting of bullets', () => {
  const job = parse(fictional()).jobs[0];
  assert.deepEqual(job.bullets.map((b) => b.id), [
    'J1.B1', 'J1.B2', 'J1.B3', 'J1.B4', 'J1.B5', 'J1.B6', 'J1.B7', 'J1.B8', 'J1.B9',
  ]);
  assert.deepEqual(job.bullets[4], {
    id: 'J1.B5',
    text: 'Supported due diligence for a $45M land acquisition, building the financial model used by executives',
    marker: '',
    i: 15,
    hasInlineFormatting: true,
  });
  assert.deepEqual(job.headerLines, [8, 9]);
});

test('labels inside a job hold the bullets under them', () => {
  const job = parse(fictional()).jobs[0];
  assert.deepEqual(job.labels, [
    { i: 13, text: 'Key projects:', bulletIds: ['J1.B4', 'J1.B5', 'J1.B6', 'J1.B7', 'J1.B8', 'J1.B9'] },
  ]);
  assert.deepEqual(parse(fictional()).jobs[1].labels, []);
});

test('empty lines are skipped, and the one after a job is its trailingBlank', () => {
  const model = parse(fictional());
  assert.deepEqual(model.jobs.map((j) => j.trailingBlank), [20, 27, 32]);
  const noBlank = parse([P('Acme — Analyst'), P('2020 – 2022'), LI('Built models'), P('SKILLS')]);
  assert.equal(noBlank.jobs[0].trailingBlank, null);
});

test('a decoration line after a job is not its trailingBlank', () => {
  const model = parse([P('Acme — Analyst'), P('2020 – 2022'), LI('Built models'), P('ㅡ')]);
  assert.equal(model.jobs[0].trailingBlank, null);
});

// ---------- header layouts ----------

test('company above title above dates', () => {
  const model = parse([
    P('Acme Corp'), P('Senior Analyst'), P('2020 – 2022'), LI('Built pricing models'),
  ]);
  assert.equal(model.jobs[0].header, 'Acme Corp · Senior Analyst · 2020 – 2022');
  assert.deepEqual(model.jobs[0].headerLines, [0, 1, 2]);
});

test('title above company, with the date on the company line', () => {
  const model = parse([P('Senior Analyst'), P('Acme Corp, Boston · 2020 – 2022'), LI('Built pricing models')]);
  assert.equal(model.jobs[0].header, 'Senior Analyst · Acme Corp, Boston · 2020 – 2022');
});

test('one-line header', () => {
  const model = parse([P('Acme Corp — Analyst — 2020–2022'), LI('Built pricing models'), LI('Ran reviews')]);
  assert.equal(model.jobs[0].header, 'Acme Corp — Analyst — 2020–2022');
  assert.equal(model.jobs[0].bullets.length, 2);
});

test('date line first, company line after it (Coral layout)', () => {
  const model = parse([
    H('HEADING1', 'Experience'),
    H('HEADING2', 'Jan 2021 - Present'), H('HEADING3', 'Acme, Boston - Analyst'), LI('Built models'), LI('Ran reviews'),
    H('HEADING2', 'Mar 2018 - Dec 2020'), H('HEADING3', 'Globex, Austin - Intern'), LI('Wrote reports'),
    H('HEADING1', 'Awards'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), [
    'Jan 2021 - Present · Acme, Boston - Analyst',
    'Mar 2018 - Dec 2020 · Globex, Austin - Intern',
  ]);
  assert.deepEqual(shape(model), [{ id: 'J1', bullets: 2 }, { id: 'J2', bullets: 1 }]);
});

test('every non-list line between the date and the first bullet is header', () => {
  const model = parse([
    P('Acme Corp'), P('2020 – 2022'), P('A regional homebuilder with 40 communities across the Northeast.'), LI('Built models'),
  ]);
  assert.deepEqual(model.jobs[0].headerLines, [0, 1, 2]);
});

test('a long paragraph mentioning a date range does not start a job', () => {
  const model = parse([
    P('Acme Corp — Analyst'), P('2020 – 2022'),
    P('Led the 2019–2021 rollout of a new forecasting process across six regional teams, cutting close time by half.'),
  ]);
  assert.equal(model.jobs.length, 1);
  assert.equal(model.jobs[0].bullets.length, 1);
});

// ---------- section headings ----------

test('heading-styled job and date lines are not sections (Heading 1 is the section style)', () => {
  const model = parse([
    H('HEADING1', 'Experience'),
    H('HEADING2', 'Acme — Analyst'), P('2020 – 2022'), LI('Built models'),
    H('HEADING2', 'Globex — Intern'), P('Summer 2019'), LI('Wrote reports'),
    H('HEADING1', 'Awards'),
    P('Lorem ipsum dolor sit amet.'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), ['Acme — Analyst · 2020 – 2022', 'Globex — Intern · Summer 2019']);
});

test('a section heading ends the job before it', () => {
  const model = parse([
    P('Acme — Analyst'), P('2020 – 2022'), LI('Built models'),
    P('Projects:'),
    LI('Side project bullet'),
  ]);
  assert.equal(model.jobs[0].bullets.length, 1);
  assert.deepEqual(model.jobs[0].labels, []);
});

test('Title and Subtitle lines are never part of a job', () => {
  const model = parse([H('TITLE', 'Jordan Lee'), H('SUBTITLE', 'Analyst'), P('2020 – 2022'), LI('Built models')]);
  assert.deepEqual(model.jobs[0].headerLines, [2]);
});

// ---------- jobs without list items ----------

test('jobs with no list items: each paragraph is one bullet', () => {
  const model = parse([
    H('HEADING2', 'Acme / Analyst'), H('HEADING3', 'Jan 2021 - Present, Boston'),
    P('Built pricing models for 12 communities and presented them to the leadership team.'),
    P('Ran the weekly operating review.'),
    H('HEADING2', 'Globex / Intern'), H('HEADING3', 'Summer 2019'),
    P('Wrote market reports.'),
  ]);
  assert.deepEqual(shape(model), [{ id: 'J1', bullets: 2 }, { id: 'J2', bullets: 1 }]);
  assert.equal(model.jobs[0].bullets[1].text, 'Ran the weekly operating review.');
  // Heading 2 is used twice here, but only for company lines next to a date
  // line, so it isn't the section style.
  assert.deepEqual(model.jobs.map((j) => j.header), [
    'Acme / Analyst · Jan 2021 - Present, Boston',
    'Globex / Intern · Summer 2019',
  ]);
});

test('typed markers are stripped from the text and remembered', () => {
  const model = parse([
    P('Acme — Analyst'), P('2020 – 2022'),
    P('• Built pricing models'), P('- Ran weekly reviews'), P('–  Cut costs 10%'), P('* Wrote reports'), P('▪ Hired 3 analysts'),
  ]);
  assert.deepEqual(model.jobs[0].bullets.map((b) => [b.marker, b.text]), [
    ['• ', 'Built pricing models'],
    ['- ', 'Ran weekly reviews'],
    ['–  ', 'Cut costs 10%'],
    ['* ', 'Wrote reports'],
    ['▪ ', 'Hired 3 analysts'],
  ]);
});

test('short plain lines after the header are bullets when the header already has a company line', () => {
  const model = parse([P('Acme — Analyst'), P('2020 – 2022'), P('Managed pricing'), P('Ran reviews')]);
  assert.deepEqual(model.jobs[0].headerLines, [0, 1]);
  assert.deepEqual(model.jobs[0].bullets.map((b) => b.text), ['Managed pricing', 'Ran reviews']);
});

test('one short line after a date-only header is the company line', () => {
  const model = parse([P('2020 – 2022'), P('Acme — Analyst'), P('Managed pricing for the region.')]);
  assert.deepEqual(model.jobs[0].headerLines, [0, 1]);
  assert.deepEqual(model.jobs[0].bullets.map((b) => b.text), ['Managed pricing for the region.']);
});

// ---------- Not a job, Always keep ----------

test('education and similar sections start as Not a job', () => {
  for (const section of ['Education', 'CERTIFICATIONS', 'Licenses & Certifications:', 'Honors and Awards', 'Languages', 'Technical Skills']) {
    const model = parse([P(section), P('State University — B.S.'), P('2014 – 2018'), LI('Graduated with honors')]);
    assert.equal(model.jobs.length, 0, section);
    assert.equal(model.ignored.length, 1, section);
    assert.equal(model.ignored[0].auto, true, section);
  }
});

test('a saved "this is a job" choice wins over the section default', () => {
  const model = parse(fictional(), { included: ['state university b s finance'] });
  assert.equal(model.jobs.length, 4);
  assert.equal(model.jobs[3].id, 'J4');
  assert.deepEqual(model.ignored, []);
});

test('locked and ignored come from saved choices, matched by header key', () => {
  const model = parse(fictional(), {
    locked: ['northwind homes strategy operations analyst red bank nj'],
    ignored: ['contoso bank analyst intern new york ny'],
  });
  assert.deepEqual(model.jobs.map((j) => [j.id, j.locked]), [['J1', true], ['J2', false]]);
  assert.deepEqual(model.ignored.map((j) => [j.key, j.auto]), [
    ['contoso bank analyst intern new york ny', false],
    ['state university b s finance', true],
  ]);
});

// ---------- tables ----------

test('a job whose lines span table cells is not removable', () => {
  const model = parse([
    P('Acme — Analyst', { container: 'body>t0.r0.c0' }), P('2020 – 2022', { container: 'body>t0.r0.c0' }),
    LI('Built models', { container: 'body>t0.r0.c1' }),
  ]);
  assert.equal(model.jobs[0].removable, false);
  assert.equal(parse(fictional()).jobs[0].removable, true);
});

// ---------- text cleanup ----------

test('zero-width characters and soft line breaks are cleaned; decoration lines count as empty', () => {
  const model = parse([
    P('Ac\u200bme\u200c — Analyst'), P('2020\u200b – 2022'), P('ㅡ'),
    LI('Built\rpricing\u2060 models'),
  ]);
  assert.equal(model.jobs[0].header, 'Acme — Analyst · 2020 – 2022');
  assert.equal(model.jobs[0].bullets[0].text, 'Built pricing models');
});

// ---------- the S2 template fixtures ----------

test('template: Spearmint (single column, real bullets)', () => {
  const model = parseResume(template('spearmint'));
  assert.deepEqual(shape(model), [{ id: 'J1', bullets: 2 }, { id: 'J2', bullets: 2 }, { id: 'J3', bullets: 2 }]);
  assert.equal(model.jobs[0].header, 'Company Name, Location - Job Title · Jan 2021 - Present');
  assert.deepEqual(model.ignored.map((j) => j.auto), [true]);
});

test('template: Coral (date line before the company line)', () => {
  const model = parseResume(template('coral'));
  assert.deepEqual(shape(model), [{ id: 'J1', bullets: 3 }, { id: 'J2', bullets: 2 }, { id: 'J3', bullets: 3 }]);
  assert.equal(model.jobs[0].header, 'Jan 2021 - Present · Company Name, Location - Job Title');
  assert.equal(model.ignored.length, 1);
});

test('template: Swiss (table, paragraphs instead of bullets)', () => {
  const model = parseResume(template('swiss'));
  assert.deepEqual(shape(model), [{ id: 'J1', bullets: 1 }, { id: 'J2', bullets: 1 }, { id: 'J3', bullets: 1 }]);
  assert.equal(model.jobs[0].header, 'Company Name / Job Title · Jan 2021 - Present, LOCATION');
  assert.ok(model.jobs.every((j) => j.removable));
  assert.equal(model.ignored.length, 2);
});

test('template: Serif (table, paragraphs, italic role in the header)', () => {
  const model = parseResume(template('serif'));
  assert.deepEqual(shape(model), [{ id: 'J1', bullets: 1 }, { id: 'J2', bullets: 1 }, { id: 'J3', bullets: 1 }]);
  assert.equal(model.jobs[0].header, 'Company, Location — Job Title · Jan 2021 - Present');
  assert.ok(model.jobs.every((j) => j.removable));
  assert.equal(model.ignored.length, 2);
});

// ---------- normalizeHeader ----------

test('normalizeHeader is stable across spacing, dashes, punctuation, case and dates', () => {
  const key = 'northwind homes strategy operations analyst red bank nj';
  assert.equal(normalizeHeader('Northwind Homes — Strategy & Operations Analyst · Red Bank, NJ · 2021 – Present'), key);
  assert.equal(normalizeHeader('Northwind Homes - Strategy &  Operations Analyst · Red Bank, NJ · 2021 - 2026'), key);
  assert.equal(normalizeHeader('NORTHWIND HOMES – Strategy & Operations Analyst | Red Bank NJ | Jun 2021 – Present'), key);
  assert.equal(normalizeHeader('Northwind\u200b Homes — Strategy & Operations Analyst · Red Bank, NJ'), key);
});
