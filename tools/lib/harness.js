// Builds the Tailor and Settings dialogs as plain pages, with a fake google.script.run
// that calls the real Shortlist code on the made-up resume in tests/. For screenshots only.
const fs = require('fs');
const path = require('path');
function buildHarness(root, out) {
  const { number, fictional } = require(path.join(root, 'tests/helpers/lines.js'));
  const src = (f) => fs.readFileSync(path.join(root, 'src', f), 'utf8');
  const styles = src('ui/Styles.html');
  const lines = number(fictional());
  const replies = {};
  ['chatgpt', 'claude', 'gemini'].forEach((n) => { replies[n] = fs.readFileSync(path.join(root, 'tests/fixtures/replies', n + '.txt'), 'utf8'); });
  const pure = ['ResumeParser.js', 'PromptBuilder.js', 'AnswerChecker.js', 'WordMarks.js', 'FileNamer.js', 'EditPlan.js', 'SettingsModel.js', 'Links.js', 'Dialogs.js'].map(src).join('\n');
  const fake = `
  <script>${pure.replace(/<\/script/g, '<\\/script')}</script>
  <script>
    window.LINES = ${JSON.stringify(lines)};
    window.REPLIES = ${JSON.stringify(replies)};
    window.CALLS = [];
    const FAKE = {
      tailorDialogData: () => ({ needsSetup: false, resumeName: 'Jordan Lee Resume', level: 2,
        fileName: { base: 'Jordan Lee Resume', includeCompany: true, includeRole: false, includeDate: false, dateFormat: 'full' },
        model: parseResume(LINES, {}), aiMode: location.search.includes('gemini') ? 'gemini' : 'paste', geminiModel: 'fast', hasGeminiKey: location.search.includes('gemini') }),
      askGeminiFor: (input) => { window.GEMINI_CALLS = (window.GEMINI_CALLS || 0) + 1; window.GEMINI_INPUT = input;
        if (window.GEMINI_FAIL) throw new Error(window.GEMINI_FAIL);
        const reply = window.GEMINI_NEXT || REPLIES.gemini; return Object.assign({ reply }, checkReplyFor(Object.assign({}, input, { reply }))); },
      saveGeminiKey: (k) => { if (!String(k).trim()) throw new Error('Paste your Gemini key first.'); window.KEY = true; return true; },
      forgetGeminiKey: () => { window.KEY = false; return true; },
      promptFor, fixupMessage, checkReplyFor,
      generateTailored: (input) => { const plan = planEdits(parseResume(LINES, {}), input.decisions, input.level);
        window.LAST = { input, plan }; return { name: 'Jordan Lee Resume – ' + input.company, docUrl: '#doc', pdfUrl: '#pdf', folderUrl: '#folder', folderName: 'Tailored resumes' }; },
      settingsDialogData: () => ({ settings: normalizeSettings(location.search.includes('gemini') ? { aiMode: 'gemini', geminiModel: 'thorough' } : null), resumeLink: '', folderLink: '', scan: null, scanError: '', hasGeminiKey: location.search.includes('gemini') }),
      scanForSettings: (link, rows) => { const prefs = rows ? prefsFromChoices(rows) : {}; const m = parseResume(LINES, prefs);
        return { resumeName: 'Jordan Lee Resume', suggestedBase: suggestBaseName(LINES[0].text), jobCount: m.jobs.length,
          bulletCount: m.jobs.reduce((n, j) => n + j.bullets.length, 0),
          rows: m.jobs.map((j) => ({ key: j.key, header: j.header, bullets: j.bullets.length, labels: j.labels.map((l) => l.text), keep: j.locked, notJob: false, auto: j.included }))
            .concat(m.ignored.map((x) => ({ key: x.key, header: x.header, bullets: null, labels: [], keep: false, notJob: true, auto: x.auto }))) }; },
      fileNamePreview, saveSettingsFromDialog: (form) => { window.SAVED = form; return normalizeSettings({}); }, showSettings: () => {},
    };
    function runner(ok, fail) {
      return new Proxy({}, { get(_, name) {
        if (name === 'withSuccessHandler') return (f) => runner(f, fail);
        if (name === 'withFailureHandler') return (f) => runner(ok, f);
        return (...args) => { CALLS.push(name); setTimeout(() => {
          try { const r = FAKE[name](...JSON.parse(JSON.stringify(args))); if (ok) ok(r === undefined ? null : JSON.parse(JSON.stringify(r))); }
          catch (e) { console.error(e); if (fail) fail(e); } }, 120); };
      } });
    }
    window.google = { script: { host: { close() { window.CLOSED = true; } }, get run() { return runner(null, null); } } };
  </script>`;
  ['Tailor', 'Settings'].forEach((name) => {
    let html = src('ui/' + name + '.html').replace("<?!= includeHtml('ui/Styles') ?>", styles);
    html = html.replace('<script>\n  const $', fake + '\n<script>\n  const $');
    fs.writeFileSync(path.join(out, name.toLowerCase() + '.html'), html);
  });
}
module.exports = { buildHarness };
