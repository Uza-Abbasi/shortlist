const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC_DIR = path.join(__dirname, '..', '..', 'src');

// Apps Script runs every file in one shared global scope, with no modules.
// We mirror that by running the files as plain scripts in this realm. That's
// safe because `node --test` runs each test file in its own process, and it
// keeps returned arrays/objects comparable with assert.deepStrictEqual.
function loadFiles(dir, files) {
  for (const file of files) {
    const code = fs.readFileSync(path.join(dir, file), 'utf8');
    vm.runInThisContext(code, { filename: path.join(dir, file) });
  }
  return globalThis;
}

function loadSrc(...files) {
  return loadFiles(SRC_DIR, files);
}

module.exports = { loadFiles, loadSrc };
