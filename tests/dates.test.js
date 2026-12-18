// T2.1 Date detection: findDateRange finds the date range that marks a job
// line (design §6.1). Single years inside achievements must not match.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

const { findDateRange } = loadSrc('ResumeParser.js');

function found(text) {
  const m = findDateRange(text);
  assert.ok(m, `expected a date range in "${text}"`);
  return m;
}

test('year to Present or Current', () => {
  assert.deepEqual(pick(found('2021 – Present')), { start: '2021', end: 'Present' });
  assert.deepEqual(pick(found('2021 - Current')), { start: '2021', end: 'Current' });
  assert.deepEqual(pick(found('MONTH 2020 - PRESENT'.replace('MONTH ', ''))), { start: '2020', end: 'PRESENT' });
});

test('year to year, including a two-digit end year', () => {
  assert.deepEqual(pick(found('2018–2021')), { start: '2018', end: '2021' });
  assert.deepEqual(pick(found('2019–21')), { start: '2019', end: '21' });
});

test('month and year on both sides', () => {
  assert.deepEqual(pick(found('Jan 2020 – Mar 2022')), { start: 'Jan 2020', end: 'Mar 2022' });
  assert.deepEqual(pick(found('Sept. 2019 – Present')), { start: 'Sept. 2019', end: 'Present' });
  assert.deepEqual(pick(found('Jun 2018 – Mar 2021')), { start: 'Jun 2018', end: 'Mar 2021' });
});

test('"to" as the separator', () => {
  assert.deepEqual(pick(found('January 2020 to March 2022')), { start: 'January 2020', end: 'March 2022' });
});

test('numeric month/year', () => {
  assert.deepEqual(pick(found('01/2020 – 03/2022')), { start: '01/2020', end: '03/2022' });
});

test('a single season counts (internships)', () => {
  assert.deepEqual(pick(found('Summer 2017')), { start: 'Summer 2017', end: null });
  assert.deepEqual(pick(found('Fall 2016')), { start: 'Fall 2016', end: null });
});

test('en dash, em dash and hyphen, with or without spaces', () => {
  for (const dash of ['–', '—', '-']) {
    assert.deepEqual(pick(found(`2015 ${dash} 2017`)), { start: '2015', end: '2017' }, dash);
    assert.deepEqual(pick(found(`2015${dash}2017`)), { start: '2015', end: '2017' }, dash + ' (no spaces)');
  }
});

test('a date at the start, middle or end of a line, with its position', () => {
  const end = found('Red Bank, NJ · 2021 – Present');
  assert.equal(end.index, 'Red Bank, NJ · '.length);
  assert.equal(end.length, '2021 – Present'.length);

  const start = found('Jun 2021 – Present, Red Bank, NJ');
  assert.equal(start.index, 0);
  assert.equal(start.length, 'Jun 2021 – Present'.length);

  const middle = found('Northwind Homes | 2019 - 2021 | Analyst');
  assert.equal(middle.index, 'Northwind Homes | '.length);
});

test('month names ignore case', () => {
  assert.deepEqual(pick(found('JUNE 2021 - PRESENT')), { start: 'JUNE 2021', end: 'PRESENT' });
});

test('single years and other numbers are not date ranges', () => {
  for (const text of [
    'Increased sales 20% in 2021',
    'Top 10 of 2019',
    'Q3 2020 results',
    'Grew revenue in 2019 - 20% above plan',
    'B.S. Finance, May 2018',
    'Managed $300M across 2,021 accounts',
    'Call 2015-2017-555',
    '',
  ]) {
    assert.equal(findDateRange(text), null, text);
  }
});

function pick(m) {
  return { start: m.start, end: m.end };
}
