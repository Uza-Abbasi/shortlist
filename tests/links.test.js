// T3.1 Links: the Doc or folder ID inside a pasted Google link.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

const { idFromLink } = loadSrc('Links.js');
const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-xy';

test('Doc, folder and open links, and a bare ID', () => {
  assert.equal(idFromLink('https://docs.google.com/document/d/' + ID + '/edit?tab=t.0'), ID);
  assert.equal(idFromLink('https://drive.google.com/drive/folders/' + ID + '?usp=sharing'), ID);
  assert.equal(idFromLink('https://drive.google.com/drive/u/1/folders/' + ID), ID);
  assert.equal(idFromLink('https://drive.google.com/open?id=' + ID), ID);
  assert.equal(idFromLink('  ' + ID + '  '), ID);
});

test('anything else gives an empty ID', () => {
  assert.equal(idFromLink(''), '');
  assert.equal(idFromLink('my resume'), '');
  assert.equal(idFromLink('https://example.com/document/d/short/edit'), '');
});
