// T2.2 Resume parser: parseResume groups the reader's lines into jobs, labels
// and bullets (design §6.1), and normalizeHeader makes the key that saved
// per-job choices are matched by.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSrc } = require('./helpers/loadSrc');
const { P, LI, H, number, fictional } = require('./helpers/lines');

const { parseResume, normalizeHeader } = loadSrc('ResumeParser.js');

// ---------- helpers ----------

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
    bold: l.bold,
  }));
}

function shape(model) {
  return model.jobs.map((j) => ({ id: j.id, bullets: j.bullets.length }));
}

// ---------- the fictional resume ----------

test('fictional resume: three jobs, bold Normal section names, education set aside', () => {
  const model = parse(fictional());
  assert.deepEqual(shape(model), [
    { id: 'J1', bullets: 9 },
    { id: 'J2', bullets: 4 },
    { id: 'J3', bullets: 2 },
  ]);
  assert.equal(model.jobs[0].header, 'Proseware — Senior Product Analyst · Austin, TX · 2021 – Present');
  assert.equal(model.jobs[2].header, 'Relecloud — Software Engineering Intern · San Jose, CA · Summer 2017');
  assert.deepEqual(model.ignored, [
    { header: 'State University — B.S. Information Systems · 2014 – 2018', key: 'state university b s information systems', auto: true },
  ]);
});

test('IDs, text, line numbers and formatting of bullets', () => {
  const job = parse(fictional()).jobs[0];
  assert.deepEqual(job.bullets.map((b) => b.id), [
    'J1.B1', 'J1.B2', 'J1.B3', 'J1.B4', 'J1.B5', 'J1.B6', 'J1.B7', 'J1.B8', 'J1.B9',
  ]);
  assert.deepEqual(job.bullets[4], {
    id: 'J1.B5',
    text: 'Supported due diligence for a $45M acquisition, building the revenue model used by executives',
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
    P('Acme Corp'), P('2020 – 2022'), P('A software company with 40 products used across North America.'), LI('Built models'),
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

test('a section heading ends the job before it, even between bullets when it names a section like Skills', () => {
  const model = parse([
    P('Acme — Analyst'), P('2020 – 2022'), LI('Built models'),
    P('Skills:'),
    LI('Excel, SQL'),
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
    P('Built pricing models for 12 markets and presented them to the leadership team.'),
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
  const model = parse(fictional(), { included: ['state university b s information systems'] });
  assert.equal(model.jobs.length, 4);
  assert.equal(model.jobs[3].id, 'J4');
  assert.deepEqual(model.ignored, []);
});

test('a job kept only by a saved "this is a job" choice says so, so the scan screen can save it again', () => {
  const model = parse(fictional(), { included: ['state university b s information systems', 'proseware senior product analyst austin tx'] });
  assert.deepEqual(model.jobs.map((j) => [j.id, j.included]), [['J1', false], ['J2', false], ['J3', false], ['J4', true]]);
});

test('locked and ignored come from saved choices, matched by header key', () => {
  const model = parse(fictional(), {
    locked: ['proseware senior product analyst austin tx'],
    ignored: ['relecloud software engineering intern san jose ca'],
  });
  assert.deepEqual(model.jobs.map((j) => [j.id, j.locked]), [['J1', true], ['J2', false]]);
  assert.deepEqual(model.ignored.map((j) => [j.key, j.auto]), [
    ['relecloud software engineering intern san jose ca', false],
    ['state university b s information systems', true],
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
  const key = 'proseware senior product analyst austin tx';
  assert.equal(normalizeHeader('Proseware — Senior Product Analyst · Austin, TX · 2021 – Present'), key);
  assert.equal(normalizeHeader('Proseware - Senior  Product Analyst · Austin, TX · 2021 - 2026'), key);
  assert.equal(normalizeHeader('PROSEWARE – Senior Product Analyst | Austin TX | Jun 2021 – Present'), key);
  assert.equal(normalizeHeader('Proseware\u200b — Senior Product Analyst · Austin, TX'), key);
});

// ---------- Phase 2 review fixes: section names ----------

function withSection(name) {
  return parseResume(number([
    P('Acme Corp — Analyst'), P('2020 – 2022'), LI('Built the monthly report'),
    P(name),
    P('Beta Co — Associate'), P('2018 – 2020'), LI('Ran the weekly audit'),
  ]), {});
}

test('more common section names end the job before them and never join a header', () => {
  for (const name of ['Work History', 'Career History', 'Key Skills', 'Core Competencies', 'Education and Training',
    'Certifications & Training', 'Qualifications', 'Achievements', 'Research/Teaching Experience', 'Internships',
    'Leadership & Activities', 'Relevant Coursework', 'Affiliations', 'Professional Summary']) {
    const model = withSection(name);
    const headers = model.jobs.map((j) => j.header).concat(model.ignored.map((x) => x.header));
    assert.ok(headers.every((h) => !h.includes(name)), name + ' joined a header: ' + JSON.stringify(headers));
    assert.equal(model.jobs[0].bullets.length, 1, name);
  }
});

test('training, coursework and similar sections start as Not a job; internships and research are jobs', () => {
  for (const name of ['Education and Training', 'Certifications & Training', 'Relevant Coursework', 'Qualifications', 'Affiliations']) {
    assert.deepEqual(withSection(name).ignored.map((x) => x.header), ['Beta Co — Associate · 2018 – 2020'], name);
  }
  for (const name of ['Work History', 'Internships', 'Research/Teaching Experience', 'Leadership & Activities']) {
    assert.equal(withSection(name).jobs.length, 2, name);
  }
});

test('a section-like line ending in a colon between two bullets is a label ("Projects:", "Key achievements:")', () => {
  const model = parseResume(number([
    P('Acme Corp — Analyst'), P('2020 – 2022'), LI('Built the monthly report'),
    P('Projects:'), LI('Ran the pricing study'), LI('Led the vendor review'),
    P('Key achievements:'), LI('Cut costs 10%'),
    P('SKILLS'), LI('Excel'), LI('SQL'),
  ]), {});
  assert.equal(model.jobs.length, 1);
  assert.equal(model.jobs[0].bullets.length, 4);
  assert.deepEqual(model.jobs[0].labels.map((l) => l.text), ['Projects:', 'Key achievements:']);
});

// ---------- Phase 2 review fixes: header lines above the date ----------

test('"●" and other typed bullet glyphs from pasted resumes are bullets, not header lines', () => {
  const model = parse([
    P('Acme Corp — Analyst'), P('2020 – 2022'),
    P('● Built weekly product health reviews'), P('● Coordinated planning for 12 launches'),
    P('Beta Co — Associate'), P('2018 – 2020'),
    P('➢ Ran the weekly audit'), P('\uF0B7 Reconciled 4 accounts'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), ['Acme Corp — Analyst · 2020 – 2022', 'Beta Co — Associate · 2018 – 2020']);
  assert.deepEqual(model.jobs[0].bullets.map((b) => [b.marker, b.text]),
    [['● ', 'Built weekly product health reviews'], ['● ', 'Coordinated planning for 12 launches']]);
  assert.deepEqual(model.jobs[1].bullets.map((b) => b.marker), ['➢ ', '\uF0B7 ']);
});

test('a blank line ends the header above a date, so short bullets of the job before stay with it', () => {
  const model = parse([
    P('Acme Corp — Analyst'), P('2020 – 2022'), P('Built weekly reviews'), P('Ran planning'),
    P(''),
    P('Beta Co — Associate'), P('2018 – 2020'), P('Ran the audit'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), ['Acme Corp — Analyst · 2020 – 2022', 'Beta Co — Associate · 2018 – 2020']);
  assert.equal(model.jobs[0].bullets.length, 2);
});

test('the name and an unrecognised heading above the first job are not part of its header', () => {
  const model = parse([
    P('JORDAN LEE'), P('Austin, TX'), P(''), P('Professional Background'), P(''),
    P('Proseware — Analyst'), P('2021 – Present'), LI('Built weekly reviews'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), ['Proseware — Analyst · 2021 – Present']);
});

test('at most three lines above the date count as header', () => {
  const model = parse([P('Line A'), P('Proseware'), P('Strategy Analyst'), P('Austin, TX'), P('2021 – Present'), LI('Built reviews')]);
  assert.equal(model.jobs[0].header, 'Proseware · Strategy Analyst · Austin, TX · 2021 – Present');
});

// ---------- Carried-over fixes (post-beta): lines between jobs, Heading 2 companies ----------

test('a "Tools:" line right under the last bullet stays with the job above, with no blank line before the next job', () => {
  const model = parse([
    P('Acme Corp'), P('Analyst · 2020 – 2022'), LI('Built pricing models'), P('Tools: Excel, SQL'),
    P('Beta Co'), P('Associate · 2018 – 2020'), LI('Ran the audit'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), ['Acme Corp · Analyst · 2020 – 2022', 'Beta Co · Associate · 2018 – 2020']);
  assert.deepEqual(model.jobs[0].extraLines, [3]);
  assert.deepEqual(model.jobs[1].extraLines, []);
});

test('a plain line right under the last bullet, above a bold company line, stays with the job above', () => {
  const model = parse([
    P('Acme Corp', { bold: 'all' }), P('Analyst · 2020 – 2022'), LI('Built pricing models'),
    P('Excel and SQL every day', { bold: 'none' }),
    P('Beta Co', { bold: 'all' }), P('Associate · 2018 – 2020'), LI('Ran the audit'),
  ]);
  assert.equal(model.jobs[1].header, 'Beta Co · Associate · 2018 – 2020');
  assert.deepEqual(model.jobs[0].extraLines, [3]);
});

test('a bold title line above the company is still part of the next header', () => {
  const model = parse([
    P('Acme Corp'), P('2020 – 2022'), LI('Built pricing models'),
    P('Associate', { bold: 'all' }), P('Beta Co', { bold: 'all' }), P('2018 – 2020'), LI('Ran the audit'),
  ]);
  assert.equal(model.jobs[1].header, 'Associate · Beta Co · 2018 – 2020');
  assert.deepEqual(model.jobs[0].extraLines, []);
});

test('company names in Heading 2 above a title line do not become sections when sections are bold Normal text', () => {
  const model = parse([
    P('EXPERIENCE'),
    H('HEADING2', 'Acme Corp'), P('Senior Analyst'), P('2020 – 2022'), LI('Built pricing models'),
    H('HEADING2', 'Beta Co'), P('Associate'), P('2018 – 2020'), LI('Ran the audit'),
    P('SKILLS'), P('Excel, SQL'),
  ]);
  assert.deepEqual(model.jobs.map((j) => j.header), ['Acme Corp · Senior Analyst · 2020 – 2022', 'Beta Co · Associate · 2018 – 2020']);
});

// Final review, item 4, and the Swiss template on Google: contact details stay out of BACKGROUND.
test('a name styled like the section headings is not sent, nor the address, phone and links under it', () => {
  const model = parse([
    H('HEADING1', 'Jordan Lee'), P('123 Main Street'), P('Austin, TX 78701'), P('linkedin.com/in/jordanlee'), P('+44 20 7946 0958'),
    H('HEADING1', 'Experience'), P('Acme Corp · Analyst · 2020 – 2022'), LI('Built pricing models'),
    H('HEADING1', 'Skills'), P('SQL, Python, ASP.NET, Node.js'),
  ]);
  assert.deepEqual(model.background, [{ heading: 'Skills', lines: ['SQL, Python, ASP.NET, Node.js'] }]);
});

test('a name split over two lines at the top still matches its heading further down (Swiss template)', () => {
  const model = parse([
    P('Your\rName', { heading: 'TITLE' }), P('Creative Director'),
    H('HEADING1', 'Your Name'), P('123 Your Street'), P('Your City, ST 12345'),
    H('HEADING1', 'Experience'), P('Acme Corp · Analyst · 2020 – 2022'), LI('Built pricing models'),
    H('HEADING1', 'Awards'), P('Analyst of the Year'),
  ]);
  assert.deepEqual(model.background.map((sec) => sec.heading), ['Awards']);
});

test('a Contact section is not sent, and phone numbers, bare links and handles are left out of other sections', () => {
  const model = parse([
    H('HEADING1', 'Contact'), P('Reach me any time'),
    H('HEADING1', 'Summary'),
    P('Call 5125550100'), P('github.com/jordan'), P('jordanlee.dev'), P('+91 98765 43210'), P('+33 6 12 34 56 78'),
    P('512–555–0199'), P('Or 555-0199'), P('@jordanlee on most sites'), P('Product analyst since 2014; led 3 launches in 2021 and 12 in 2022'),
    H('HEADING1', 'Experience'), P('Acme Corp · Analyst · 2020 – 2022'), LI('Built pricing models'),
  ]);
  assert.deepEqual(model.background, [{ heading: 'Summary', lines: ['Product analyst since 2014; led 3 launches in 2021 and 12 in 2022'] }]);
});

// Final review, items 1 and 2.
test('a plain company line right above a bold title-and-date line stays in the next header', () => {
  const model = parse([
    P('Acme Corp', { bold: 'none' }), P('Analyst, 2020 – 2022', { bold: 'all' }), LI('Built pricing models'),
    P('Fabrikam, Seattle WA', { bold: 'none' }), P('Data Analyst, 2018 – 2020', { bold: 'all' }), LI('Ran the audit'),
  ]);
  assert.equal(model.jobs[1].header, 'Fabrikam, Seattle WA · Data Analyst, 2018 – 2020');
  assert.deepEqual(model.jobs[0].extraLines, []);
});

test('after a "Tools:" line moves up, a plain company line above the bold date line stays in the next header', () => {
  const model = parse([
    P('Acme Corp', { bold: 'none' }), P('Analyst, 2020 – 2022', { bold: 'all' }), LI('Built pricing models'),
    P('Tools: Excel, SQL', { bold: 'none' }), P('Fabrikam, Seattle WA', { bold: 'none' }), P('Data Analyst, 2018 – 2020', { bold: 'all' }),
    LI('Ran the audit'),
  ]);
  assert.equal(model.jobs[1].header, 'Fabrikam, Seattle WA · Data Analyst, 2018 – 2020');
  assert.deepEqual(model.jobs[0].extraLines, [3]);
});

test('lines in the next table cell are not taken as lines under the last bullet', () => {
  const lines = [
    P('Acme Corp'), P('Analyst · 2020 – 2022'), LI('Built pricing models'), P('Austin, TX'), P('Python, SQL'),
  ].map((l, k) => Object.assign(l, { container: k < 3 ? 'c0' : 'c1' }));
  const model = parse(lines);
  assert.deepEqual(model.jobs[0].extraLines, []);
  assert.equal(model.jobs[0].removable, true);
});

// ---------- Issue 7: background for the AI ----------

test('fictional resume: Summary, Education and Skills are background; the name and contact lines are not', () => {
  const model = parse(fictional());
  assert.deepEqual(model.background, [
    { heading: 'SUMMARY', lines: [fictional()[4].text] },
    { heading: 'EDUCATION', lines: ['State University — B.S. Information Systems', '2014 – 2018', "- Dean's List, 6 semesters"] },
    { heading: 'SKILLS', lines: ['SQL, Python, Looker, A/B testing, Amplitude'] },
  ]);
});

test('background leaves out lines with an email, a phone number or a link', () => {
  const model = parse([
    P('SUMMARY'), P('Analyst who builds models.'), P('Reach me at jo@example.com'), P('Call (555) 010-0199'),
    P('Portfolio: https://example.com/jo'), P('www.example.com'),
    P('EXPERIENCE'), P('Acme Corp — Analyst — 2020–2022'), LI('Built pricing models'),
  ]);
  assert.deepEqual(model.background, [{ heading: 'SUMMARY', lines: ['Analyst who builds models.'] }]);
});

test('background leaves out an entry the user marked Not a job, and a Title-styled name', () => {
  const model = parse([
    H('TITLE', 'Jordan Lee'), P('Austin, TX'),
    P('EXPERIENCE'), P('Acme Corp — Analyst — 2020–2022'), LI('Built pricing models'),
    P('Side Project — Builder — 2019–2020'), LI('Built a game'),
  ], { ignored: ['side project builder'] });
  assert.deepEqual(model.background, []);
});
