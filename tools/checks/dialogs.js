// Checks the Tailor and Settings dialogs in headless Chrome, on the made-up resume in
// tests/, for things the Node tests can't reach (what the dialog shows after a few
// steps). Needs Google Chrome and Node 22 or later (see tools/lib/browser.js).
// Run: npm run check-dialogs
const fs = require('fs');
const path = require('path');
const { startBrowser, sleep } = require('../lib/browser');

const root = path.resolve(__dirname, '../..');
const posting = fs.readFileSync(path.join(root, 'tests/fixtures/job-posting.txt'), 'utf8');
const NOTE = 'Wrote dbt models for the monthly usage report at Proseware';
const FAKE_DOC = 'https://docs.google.com/document/d/1ExampleExampleExampleExampleExample0000/edit';

async function main() {
  const { base, send, js, until, close } = await startBrowser(root, [path.join(root, 'tools/screenshots/frame.html')]);
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  const results = [];
  const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' — ' + detail)); };

  // Page helpers, defined in the top page on each load: a visible button by its text, typing, cards by their text.
  const HELP = 'const vis = (e) => !!e && e.offsetParent !== null && !e.closest(".hidden");' +
    'const btn = (t, w) => [...(w || D).querySelectorAll("button")].find((b) => b.textContent.trim() === t && vis(b));' +
    'const typeIn = (e, v) => { e.value = v; e.dispatchEvent(new F.Event("input", { bubbles: true })); };' +
    'const cards = () => [...D.querySelectorAll("#jobsList .card")];';
  const run = (code) => js(HELP + code);
  const shown = (id) => '$("' + id + '") && !$("' + id + '").classList.contains("hidden") && $("busy").classList.contains("hidden")';
  const open = async (page, title) => {
    await send('Page.navigate', { url: base + 'frame.html?src=' + encodeURIComponent(page) + '&title=' + encodeURIComponent(title) + '&w=1040&h=800' });
    await sleep(300);
  };
  const startTailor = async (gemini) => {
    await open('tailor.html' + (gemini ? '?gemini' : ''), 'Tailor resume');
    await until(shown('stepJob'), 'the job step');
    await run('typeIn($("company"), "Trey Research"); typeIn($("role"), "Senior Product Analyst"); typeIn($("jd"), ' + JSON.stringify(posting) + ');');
  };
  // A reply: the Gemini fixture, changed by code that edits r.
  const paste = (code) => run('const t = F.REPLIES.gemini; const r = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); ' + (code || '') +
    ' typeIn($("reply"), JSON.stringify(r));');
  const checkReply = async () => { await run('$("checkBtn").click();'); await until(shown('stepReview'), 'the review'); };
  const toReview = async () => {
    await run('$("toAsk").click();');
    await until(shown('stepAsk'), 'the ask step');
    await paste();
    await checkReply();
  };
  // Opens the first gap's note, writes the note, and clicks Update suggestions.
  const noteAndUpdate = async (alreadyOpen) => {
    if (!alreadyOpen) { await run('btn("Add a note").click();'); await sleep(100); await run('typeIn(D.activeElement, ' + JSON.stringify(NOTE) + ');'); }
    await run('btn("Update suggestions").click();');
  };
  const removedCount = () => run('return cards().filter((c) => /Will be removed/.test(c.textContent)).length;');

  try {

    // 1. Paste mode: Update suggestions goes to the Ask step, which offers a way back to the review.
    await startTailor(false);
    await toReview();
    await noteAndUpdate(false);
    await until(shown('stepAsk'), 'the ask step after Update');
    const back = await run('return !!btn("Back to review");');
    check('after Update suggestions, the Ask step has Back to review', back);
    if (back) {
      await run('btn("Back to review").click();');
      await until(shown('stepReview'), 'the review again');
      check('Back to review returns to the review, note kept', await run('return [...D.querySelectorAll("textarea")].some((t) => t.value === ' + JSON.stringify(NOTE) + ');'));
    }

    // 2. A bullet removed by hand, then Update, Back, Back, Skip the AI: edit-by-hand starts fresh.
    await startTailor(false);
    await toReview();
    await run('btn("Remove", cards().find((c) => btn("Remove", c))).click();');
    check('a bullet removed by hand shows as removed', (await removedCount()) === 1);
    await noteAndUpdate(false);
    await until(shown('stepAsk'), 'the ask step after Update');
    await run('$("askBack").click();');
    await until(shown('stepJob'), 'the job step');
    await run('$("manualBtn").click();');
    await until(shown('stepReview'), 'the edit-by-hand review');
    const leftover = await removedCount();
    check('edit-by-hand after an unfinished Update starts with nothing removed', leftover === 0, leftover + ' removed');
    check('edit-by-hand shows no Keep labels', (await run('return D.querySelectorAll("#jobsList .kind.keep").length;')) === 0);

    // 3. Your own edit of a new bullet stays when the AI rewords that bullet.
    await startTailor(false);
    await toReview();
    await noteAndUpdate(false);
    await until(shown('stepAsk'), 'the ask step after Update');
    await paste('r.add = [{ job: "J1", text: "Wrote dbt models for the monthly usage report", reason: "Shows dbt" }];');
    await checkReply();
    const MINE = 'Built the dbt models behind the monthly usage report';
    await run('btn("Edit", cards().find((c) => c.querySelector(".kind.add"))).click();');
    await sleep(100);
    await run('typeIn(D.activeElement, ' + JSON.stringify(MINE) + '); btn("Done").click();');
    await noteAndUpdate(true);
    await until(shown('stepAsk'), 'the ask step after the second Update');
    await paste('r.add = [{ job: "J1", text: "Created dbt models for the monthly usage report", reason: "Shows dbt" }];');
    await checkReply();
    const adds = await run('return cards().filter((c) => c.querySelector(".kind.add")).map((c) => c.textContent);');
    check('an edited new bullet stays when the AI rewords it', adds.some((t) => t.includes(MINE) && t.includes('Will be added')), JSON.stringify(adds));
    check('the reworded suggestion is shown too', adds.some((t) => t.includes('Created dbt models')), JSON.stringify(adds));
    // The AI then suggests your own wording: one card, still approved.
    await noteAndUpdate(true);
    await until(shown('stepAsk'), 'the ask step after the third Update');
    await paste('r.add = [{ job: "J1", text: ' + JSON.stringify(MINE) + ', reason: "Shows dbt" }];');
    await checkReply();
    const same = await run('return cards().filter((c) => c.querySelector(".kind.add") && c.textContent.includes(' + JSON.stringify(MINE) + ')).map((c) => c.textContent);');
    check('when the AI suggests your own wording, it shows once, still approved', same.length === 1 && same[0].includes('Will be added'), JSON.stringify(same));

    // 4. Gemini: a failed Update, then Copy prompt instead: the reply box starts empty.
    await startTailor(true);
    await run('$("toAsk").click();');
    await until(shown('stepReview'), 'the Gemini review');
    await run('F.GEMINI_FAIL = "Gemini is busy. Try again in a minute.";');
    await noteAndUpdate(false);
    await until('D.getElementById("alertBox") && $("busy").classList.contains("hidden")', 'the Gemini error');
    await run('btn("Copy prompt instead", $("alertBox")).click();');
    await until(shown('stepAsk'), 'the ask step');
    const left = await run('return $("reply").value;');
    check('Copy prompt instead after a failed Gemini Update starts with an empty reply box', left === '', left.slice(0, 40) + '…');
    check('…and offers Back to review', await run('return !!btn("Back to review");'));

    // 4b. Gemini: back on the job step after a Gemini review, Copy prompt instead also starts empty.
    await startTailor(true);
    await run('$("toAsk").click();');
    await until(shown('stepReview'), 'the Gemini review');
    await run('$("reviewBack").click();');
    await until(shown('stepJob'), 'the job step');
    await run('$("copyInstead").click();');
    await until(shown('stepAsk'), 'the ask step');
    const left2 = await run('return $("reply").value;');
    check('Copy prompt instead on the job step after a Gemini review starts with an empty reply box', left2 === '', left2.slice(0, 40) + '…');

    // 5. Settings: Replace key, then Save with nothing pasted, keeps the saved key and says so.
    await open('settings.html?gemini', 'Shortlist settings');
    await until('$("replaceKeyBtn") && !$("keySaved").classList.contains("hidden")', 'Settings with a saved key');
    await run('typeIn($("resumeLink"), ' + JSON.stringify(FAKE_DOC) + '); $("replaceKeyBtn").click(); $("saveBtn").click();');
    await until('$("saveStatus").textContent && $("saveStatus").textContent !== "Saving…"', 'the save message');
    const said = await run('return $("saveStatus").textContent;');
    check('after Replace key with nothing pasted, Save doesn\'t ask for a key', !/Add your Gemini key/.test(said), said);
    check('…and shows the key as still saved', await run('return !$("keySaved").classList.contains("hidden");'));

  } finally {
    await close(); // even when a step fails, so no headless Chrome is left running
  }
  const failed = results.filter((ok) => !ok).length;
  console.log(failed ? failed + ' of ' + results.length + ' checks failed' : 'All ' + results.length + ' checks passed');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
