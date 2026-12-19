// T3.0: every menu action first checks that all of Shortlist's permissions
// were granted (Google's consent screen lets people untick some). ScriptApp,
// DocumentApp and HtmlService are small fakes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

const g = loadSrc('Main.js');

let events;
function fakes(missingConsent) {
  events = [];
  global.ScriptApp = {
    AuthMode: { FULL: 'FULL' },
    requireAllScopes: (mode) => {
      events.push('check:' + mode);
      if (missingConsent) throw new Error('Authorization is required to perform that action.');
    },
  };
  const page = { setWidth: () => page, setHeight: () => page };
  global.HtmlService = { createTemplateFromFile: (f) => ({ evaluate: () => { events.push('open:' + f); return page; } }) };
  global.DocumentApp = { getUi: () => ({ showModalDialog: () => events.push('shown') }) };
}

test('Tailor resume and Settings check every permission before opening', () => {
  fakes(false);
  g.showTailor();
  assert.deepEqual(events, ['check:FULL', 'open:ui/Tailor', 'shown']);
  fakes(false);
  g.showSettings();
  assert.deepEqual(events, ['check:FULL', 'open:ui/Settings', 'shown']);
});

test('with a permission missing, no dialog opens (Google asks for it again instead)', () => {
  fakes(true);
  assert.throws(() => g.showTailor());
  assert.deepEqual(events, ['check:FULL']);
});
