// T2.7 File namer: the name of the tailored Doc and PDF (design §3.1).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

const { buildFileName, dedupeName, suggestBaseName } = loadSrc('FileNamer.js');

const DEC_18 = new Date(2026, 11, 18);
const JAN_5 = new Date(2027, 0, 5);

function name(overrides) {
  return buildFileName(Object.assign({
    base: 'Jordan Lee Resume',
    company: 'Adventure Works',
    role: 'Senior Pricing Analyst',
    includeCompany: true,
    includeRole: false,
    dateFormat: null,
    date: DEC_18,
  }, overrides));
}

test('every combination of company, role and date', () => {
  const cases = [
    [false, false, null, 'Jordan Lee Resume'],
    [true, false, null, 'Jordan Lee Resume – Adventure Works'],
    [false, true, null, 'Jordan Lee Resume – Senior Pricing Analyst'],
    [true, true, null, 'Jordan Lee Resume – Adventure Works – Senior Pricing Analyst'],
    [false, false, 'full', 'Jordan Lee Resume – 12.18.2026'],
    [true, false, 'full', 'Jordan Lee Resume – Adventure Works – 12.18.2026'],
    [false, true, 'full', 'Jordan Lee Resume – Senior Pricing Analyst – 12.18.2026'],
    [true, true, 'full', 'Jordan Lee Resume – Adventure Works – Senior Pricing Analyst – 12.18.2026'],
  ];
  for (const [includeCompany, includeRole, dateFormat, expected] of cases) {
    assert.equal(name({ includeCompany, includeRole, dateFormat }), expected);
  }
});

test('all four date formats, with zero-padded months and days', () => {
  assert.equal(name({ includeCompany: false, dateFormat: 'year', date: JAN_5 }), 'Jordan Lee Resume – 2027');
  assert.equal(name({ includeCompany: false, dateFormat: 'monthYear', date: JAN_5 }), 'Jordan Lee Resume – 01.2027');
  assert.equal(name({ includeCompany: false, dateFormat: 'full', date: JAN_5 }), 'Jordan Lee Resume – 01.05.2027');
  assert.equal(name({ includeCompany: false, dateFormat: 'sortable', date: JAN_5 }), 'Jordan Lee Resume – 2027-01-05');
});

test('an empty company or role is left out, with no stray dash', () => {
  assert.equal(name({ company: '  ', includeRole: true }), 'Jordan Lee Resume – Senior Pricing Analyst');
  assert.equal(name({ company: '', role: undefined, includeRole: true, dateFormat: 'year' }), 'Jordan Lee Resume – 2026');
});

test('extra spaces and line breaks in the parts are tidied', () => {
  assert.equal(name({ base: '  Jordan  Lee Resume ', company: 'Adventure\n Works  ' }), 'Jordan Lee Resume – Adventure Works');
});

test('an empty base name falls back to "Resume"', () => {
  assert.equal(name({ base: ' ' }), 'Resume – Adventure Works');
});

test('dedupeName adds (2), (3)… against names already in the folder', () => {
  const n = 'Jordan Lee Resume – Adventure Works';
  assert.equal(dedupeName(n, []), n);
  assert.equal(dedupeName(n, [n]), n + ' (2)');
  assert.equal(dedupeName(n, [n, n + ' (2)', n + ' (3)']), n + ' (4)');
  assert.equal(dedupeName(n, [n, n + ' (3)']), n + ' (2)');
  assert.equal(dedupeName(n, ['Other']), n);
});

test('suggestBaseName uses the resume\'s first line', () => {
  assert.equal(suggestBaseName('Jordan Lee'), 'Jordan Lee Resume');
  assert.equal(suggestBaseName('JORDAN LEE'), 'Jordan Lee Resume');
  assert.equal(suggestBaseName('  Jordan\rLee\u200b '), 'Jordan Lee Resume');
  assert.equal(suggestBaseName('Jordan Lee Resume'), 'Jordan Lee Resume');
  assert.equal(suggestBaseName(''), 'Resume');
});

test('suggestBaseName keeps credentials after a comma in capitals, and knows "Résumé"', () => {
  assert.equal(suggestBaseName('JORDAN LEE, CPA'), 'Jordan Lee, CPA Resume');
  assert.equal(suggestBaseName('JORDAN LEE, MBA, PMP'), 'Jordan Lee, MBA, PMP Resume');
  assert.equal(suggestBaseName('Résumé'), 'Résumé');
  assert.equal(suggestBaseName('Jordan Lee Résumé'), 'Jordan Lee Résumé');
});
