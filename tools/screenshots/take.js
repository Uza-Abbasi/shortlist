// Retakes the README screenshots in docs/images from the made-up resume in tests/.
// Needs Google Chrome and Node 22 or later (see tools/lib/browser.js). Run: npm run screenshots
const fs = require('fs');
const path = require('path');
const { startBrowser, sleep } = require('../lib/browser');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'docs/images');
const posting = fs.readFileSync(path.join(root, 'tests/fixtures/job-posting.txt'), 'utf8');

async function main() {
  const { base, send, js, until, close } = await startBrowser(root, [path.join(__dirname, 'frame.html')]);
  let dims;
  const viewport = (height) => send('Emulation.setDeviceMetricsOverride', { width: dims.w + 40, height, deviceScaleFactor: 2, mobile: false });
  const open = async (src, title, w, h) => {
    dims = { w, h };
    await viewport(h + 92);
    await send('Page.navigate', { url: base + 'frame.html?src=' + encodeURIComponent(src) + '&title=' + encodeURIComponent(title) + '&w=' + w + '&h=' + h });
    await sleep(300);
  };
  const save = (name, data) => { fs.writeFileSync(path.join(out, name), Buffer.from(data, 'base64')); console.log('saved docs/images/' + name); };
  // The whole dialog, as it is on screen.
  const full = async (name) => { await sleep(250); save(name, (await send('Page.captureScreenshot', { format: 'png' })).data); };
  // Part of the dialog: pick is code giving an element, or [first, last] elements.
  const crop = async (name, pick, pad = 10) => {
    await js('f.style.height = "2600px"; F.scrollTo(0, 0);');
    await viewport(2700);
    await sleep(300);
    const box = await js('const p = ' + pick + '; const a = Array.isArray(p) ? p : [p, p]; const fr = f.getBoundingClientRect();' +
      'const r1 = a[0].getBoundingClientRect(), r2 = a[1].getBoundingClientRect();' +
      'return { x: fr.left + Math.min(r1.left, r2.left), y: fr.top + r1.top, w: Math.max(r1.right, r2.right) - Math.min(r1.left, r2.left), h: r2.bottom - r1.top };');
    const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.w + 2 * pad, height: box.h + 2 * pad, scale: 1 };
    save(name, (await send('Page.captureScreenshot', { format: 'png', clip })).data);
    await js('f.style.height = "' + dims.h + 'px";');
    await viewport(dims.h + 92);
    await sleep(200);
  };
  const type = (id, value) => js('const e = $("' + id + '"); e.value = ' + JSON.stringify(value) + '; e.dispatchEvent(new F.Event("input", { bubbles: true })); e.scrollTop = 0;');
  const shown = (id) => '$("' + id + '") && !$("' + id + '").classList.contains("hidden") && $("busy").classList.contains("hidden")';
  const pasteReply = (code) => js('const t = F.REPLIES.gemini; const r = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); ' + code +
    ' const e = $("reply"); e.value = JSON.stringify(r); e.dispatchEvent(new F.Event("input", { bubbles: true }));');

  // ---------- Tailor resume ----------
  await open('tailor.html', 'Tailor resume', 1040, 744);
  await until(shown('stepJob'), 'the job step');
  await type('company', 'Trey Research');
  await type('role', 'Senior Product Analyst');
  await type('jd', posting);
  await full('tailor-1-job.png');

  await js('$("toAsk").click();');
  await until(shown('stepAsk'), 'the ask step');
  await js('$("prompt").scrollTop = 0;');
  await type('reply', '{"jobs": [], "bullets": [{"id": "J1.B1", "action": "rewrite", "text": "Built the');
  await js('$("checkBtn").click();');
  await until('!$("replyError").classList.contains("hidden") && $("busy").classList.contains("hidden")', 'the fix-up message');
  await crop('tailor-fix-up.png', '$("replyError")');
  await type('reply', '');
  await js('$("replyError").classList.add("hidden");');
  await full('tailor-2-ask.png');

  // Gemini's real reply from tests/fixtures, with one number changed to show the number check.
  await pasteReply('const b = r.bullets.find((x) => x.action === "rewrite" && /\\b10 hours\\b/.test(x.text));' +
    'if (!b) throw new Error("The reply has no rewrite with 10 hours"); b.text = b.text.replace(/\\b10 hours\\b/, "15 hours");');
  await js('$("checkBtn").click();');
  await until(shown('stepReview'), 'the review step');
  await js('const card = [...D.querySelectorAll("#job-J1 .card")].find((c) => c.querySelector(".kind.rewrite"));' +
    '[...card.querySelectorAll("button")].find((b) => b.textContent === "Accept").click();');
  await sleep(150);
  await js('$("jobsList").scrollIntoView(); F.scrollBy(0, -12);');
  await full('tailor-3-review.png');
  await crop('review-rewrite.png', '[...D.querySelectorAll(".card")].find((c) => c.querySelector(".kind.rewrite") && c.querySelector(".flag"))');
  await crop('review-job-removal.png', '$("job-J3")');
  await crop('review-cut-first.png', '$("cutPanel")');
  await js('[...D.querySelectorAll("#reviewTop button")].find((b) => b.textContent === "Add a note").click();');
  await sleep(100);
  await js('const n = D.querySelector(".gapnote"); n.value = "I wrote dbt models for our weekly product usage report, replacing hand-run SQL queries"; n.dispatchEvent(new F.Event("input", { bubbles: true }));');
  await crop('review-gap-notes.png', 'D.querySelector(".gapnote").closest(".panel")');

  await js('[...D.querySelectorAll("button")].find((b) => b.textContent === "Update suggestions").click();');
  await until(shown('stepAsk') + ' && !$("askNotes").classList.contains("hidden")', 'the ask step with notes');
  await pasteReply('r.add = [{ job: "J1", text: "Built dbt models for the weekly product usage report, replacing hand-run SQL queries", reason: "From your note: the posting requires dbt" }];');
  await js('$("checkBtn").click();');
  await until(shown('stepReview') + ' && D.querySelector(".kind.add")', 'an Add card');
  await crop('review-add.png', 'D.querySelector(".kind.add").closest(".card")');

  await js('$("generateBtn").click();');
  await until(shown('stepDone'), 'the done step');
  await js('f.style.height = "400px";');
  await viewport(492);
  await full('tailor-4-done.png');

  // ---------- Settings ----------
  await open('settings.html', 'Shortlist settings', 760, 724);
  await until('$("busy").classList.contains("hidden") && $("resumeLink")', 'Settings');
  await type('resumeLink', 'https://docs.google.com/document/d/1ExampleExampleExampleExampleExample0000/edit');
  await js('$("scanBtn").click();');
  await until('!$("scan").classList.contains("hidden") && $("busy").classList.contains("hidden")', 'the scan');
  await js('F.scrollTo(0, 0);');
  await full('settings.png');
  await crop('settings-file-name.png', '(() => { const h = [...D.querySelectorAll("h2")]; return [h.find((x) => x.textContent === "File name"), h.find((x) => x.textContent === "AI").previousElementSibling]; })()', 14);

  await open('settings.html?gemini', 'Shortlist settings', 760, 724);
  await until('$("busy").classList.contains("hidden") && !$("geminiBlock").classList.contains("hidden")', 'Settings in Gemini mode');
  await crop('settings-ai.png', '[[...D.querySelectorAll("h2")].find((x) => x.textContent === "AI"), $("geminiBlock")]', 14);

  await close();
}

main().catch((e) => { console.error(e.message); process.exit(1); });
