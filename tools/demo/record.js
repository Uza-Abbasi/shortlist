// Records the demo in docs/images/demo.gif and docs/demo.mp4: one application from start
// to finish, on the made-up resume in tests/, with the real dialogs. The document and the
// chatbot window around them are simple stand-ins (stage.html).
// Needs Google Chrome, Node 22 or later and macOS (the video is encoded with Swift).
// Run: npm run demo
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startBrowser, sleep } = require('../lib/browser');

const root = path.resolve(__dirname, '../..');
const posting = fs.readFileSync(path.join(root, 'tests/fixtures/job-posting.txt'), 'utf8');
const NOTE = 'I wrote dbt models for our weekly product usage report, replacing hand-run SQL queries';
const ADD = 'Built dbt models for the weekly product usage report, replacing hand-run SQL queries';

async function main() {
  const frameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shortlist-demo-'));
  const { base, send, js, until, close } = await startBrowser(root, [path.join(__dirname, 'stage.html')]);
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 720, deviceScaleFactor: 1.5, mobile: false });
  await send('Page.navigate', { url: base + 'stage.html' });
  await until('F && F.LINES && $("stepJob") && !$("stepJob").classList.contains("hidden")', 'the stage');

  // ---- recording helpers ----
  const frames = [];
  const shot = async (ms) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const file = 'f' + String(frames.length).padStart(4, '0') + '.png';
    fs.writeFileSync(path.join(frameDir, file), Buffer.from(r.data, 'base64'));
    frames.push({ file, ms });
  };
  const stage = (code) => js('const S = (id) => document.getElementById(id); ' + code);
  const show = (id, on) => stage('S("' + id + '").classList.' + (on ? 'remove' : 'add') + '("hidden");');
  const caption = (text, where) => stage(text
    ? 'const c = S("caption"); c.textContent = ' + JSON.stringify(text) + '; c.className = "' + where + '";'
    : 'S("caption").className = "hidden";');
  let cur = { x: 560, y: 430 };
  const placeCursor = (p) => stage('const c = S("cursor"); c.style.left = (' + p.x + ' - 4) + "px"; c.style.top = (' + p.y + ' - 2) + "px";');
  // Centre of a stage element (sel) or of a dialog element (code giving the element).
  const atStage = (sel) => stage('const r = document.querySelector(' + JSON.stringify(sel) + ').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };');
  // top: aim near the top of a tall box. The point stays above the dialog's footer.
  const atDialog = (pick, top) => js('const e = ' + pick + '; const fr = f.getBoundingClientRect(); const r = e.getBoundingClientRect();' +
    'const y = Math.max(12, Math.min(' + (top ? 'r.top + 28' : 'r.top + r.height / 2') + ', F.innerHeight - 80));' +
    'return { x: fr.left + r.left + r.width / 2, y: fr.top + y };');
  const moveTo = async (p, steps = 4) => {
    const from = cur;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps; const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      await placeCursor({ x: Math.round(from.x + (p.x - from.x) * e), y: Math.round(from.y + (p.y - from.y) * e) });
      await shot(i === steps ? 120 : 45);
    }
    cur = p;
  };
  const click = async () => {
    await stage('const r = S("ripple"); r.style.left = "' + cur.x + 'px"; r.style.top = "' + cur.y + 'px"; r.classList.remove("hidden");');
    await shot(110);
    await show('ripple', false);
  };
  const btn = (scope, text) => '[...' + scope + '.querySelectorAll("button")].find((b) => b.textContent === ' + JSON.stringify(text) + ')';
  const clickDialog = async (pick, ms = 0, top = false) => { await moveTo(await atDialog(pick, top)); await click(); await js(pick + '.click();'); if (ms) { await sleep(60); await shot(ms); } };
  const type = async (id, text, chunks = 3) => {
    for (let i = 1; i <= chunks; i++) {
      await js('const e = $("' + id + '"); e.value = ' + JSON.stringify(text.slice(0, Math.ceil(text.length * i / chunks))) + '; e.dispatchEvent(new F.Event("input", { bubbles: true }));');
      await shot(i === chunks ? 300 : 110);
    }
  };
  // Scrolls the dialog so the element sits a third of the way down, if it isn't already in view.
  const reveal = async (pick, steps = 4) => {
    const to = await js('const e = ' + pick + '; const r = e.getBoundingClientRect(); const h = F.innerHeight - 70;' +
      'if (r.top >= 10 && r.bottom <= h) return null; return Math.max(0, F.scrollY + r.top - h / 3);');
    if (to === null) return;
    const from = await js('return F.scrollY;');
    for (let i = 1; i <= steps; i++) { await js('F.scrollTo(0, ' + Math.round(from + (to - from) * i / steps) + ');'); await shot(60); }
  };
  const card = (html) => stage('const c = S("card"); c.innerHTML = ' + JSON.stringify(html) + '; c.classList.remove("hidden"); S("cursor").style.display = "none";');
  const replyWith = (code) => js('const t = F.REPLIES.gemini; const r = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); ' + code +
    ' const e = $("reply"); e.value = JSON.stringify(r, null, 2); e.dispatchEvent(new F.Event("input", { bubbles: true })); e.scrollTop = 0;');

  // ---- the story ----
  await stage('renderDoc(F.LINES);');
  await card('<h1>Shortlist</h1><p>Tailor your Google Docs resume to any job posting.</p><p>An AI suggests the changes. You approve every one.</p><p class="small">Free and open source · works with any AI chatbot</p>');
  await shot(3200);

  await show('card', false);
  await stage('S("cursor").style.display = "";');
  await placeCursor(cur);
  await caption('Open Shortlist in your resume', 'bottom');
  await shot(1300);
  await moveTo(await atStage('#mShortlist'));
  await click();
  await stage('S("mShortlist").classList.add("on"); S("dropdown").style.left = (S("mShortlist").getBoundingClientRect().left) + "px";');
  await show('dropdown', true);
  await shot(450);
  await moveTo(await atStage('#mTailor'), 3);
  await stage('S("mTailor").classList.add("on");');
  await shot(200);
  await click();
  await show('dropdown', false);
  await stage('S("mShortlist").classList.remove("on");');
  await show('dim', true);
  await show('dlg', true);
  await caption('1. Paste the job posting', 'top');
  await shot(900);

  await clickDialog('$("company")');
  await type('company', 'Trey Research');
  await clickDialog('$("role")');
  await type('role', 'Senior Product Analyst');
  await clickDialog('$("jd")', 0, true);
  await js('const e = $("jd"); e.value = ' + JSON.stringify(posting) + '; e.dispatchEvent(new F.Event("input", { bubbles: true })); e.scrollTop = 0;');
  await shot(1300);
  await clickDialog('$("toAsk")');
  await until('!$("stepAsk").classList.contains("hidden") && $("busy").classList.contains("hidden")', 'the ask step');
  await js('$("prompt").scrollTop = 0;');
  await caption('2. Copy the prompt into any AI chatbot', 'top');
  await shot(900);
  await moveTo(await atDialog('$("copyPrompt")'));
  await click();
  await js('$("copyStatus").textContent = "Copied. Now paste it into your chatbot.";');
  await shot(800);

  await show('dlg', false);
  await show('chat', true);
  await caption('ChatGPT, Claude, Gemini or any other', 'top');
  await shot(1100);
  const aiText = '{\n  "jobs": [{ "id": "J3", "action": "remove", "reason": "Outdated 2017 internship…" }],\n  "bullets": [\n    { "id": "J1.B1", "action": "rewrite", "text": "Built weekly product health metrics reviews…" },\n    { "id": "J1.B2", "action": "keep", … },\n  …';
  await show('aiMsg', true);
  for (let i = 1; i <= 3; i++) { await stage('S("aiText").textContent = ' + JSON.stringify(aiText.slice(0, Math.ceil(aiText.length * i / 3))) + ';'); await shot(i === 3 ? 700 : 160); }
  await moveTo(await atStage('#chatCopy'));
  await click();
  await stage('S("chatCopy").textContent = "✓ Copied";');
  await shot(600);

  await show('chat', false);
  await show('dlg', true);
  await caption('3. Paste its reply back', 'top');
  await moveTo(await atDialog('$("reply")', true));
  await click();
  // Gemini's real reply from tests/fixtures, with one number changed to show the number check.
  await replyWith('const b = r.bullets.find((x) => x.action === "rewrite" && /\\b10 hours\\b/.test(x.text)); b.text = b.text.replace(/\\b10 hours\\b/, "15 hours");');
  await shot(1000);
  await clickDialog('$("checkBtn")');
  await until('!$("stepReview").classList.contains("hidden") && $("busy").classList.contains("hidden")', 'the review');
  await caption('4. Review every suggestion', 'top');
  await shot(1700);

  const rewriteCard = (k) => '[...D.querySelectorAll("#job-J1 .card")].filter((c) => c.querySelector(".kind.rewrite"))[' + k + ']';
  await reveal(rewriteCard(0));
  await shot(500);
  await clickDialog(btn(rewriteCard(0), 'Accept'), 700);
  await reveal(rewriteCard(1));
  await clickDialog(btn(rewriteCard(1), 'Accept'), 700);
  const flagged = '[...D.querySelectorAll(".card")].find((c) => c.querySelector(".flag"))';
  await reveal(flagged);
  await caption('The AI changed a number? Shortlist flags it', 'top');
  await shot(2200);
  await clickDialog(btn(flagged, 'Reject'), 900);

  await reveal('$("job-J3")');
  await caption('Remove a job that doesn\'t fit', 'top');
  await shot(1000);
  await clickDialog(btn('$("job-J3").querySelector(".jobnote")', 'Remove job'), 1100);

  await caption('Missing a skill? Add a note, and the AI writes the bullet', 'top');
  for (let i = 1; i <= 4; i++) { await js('F.scrollTo(0, F.scrollY * ' + (1 - i / 4) + ');'); await shot(60); }
  await shot(700);
  await clickDialog(btn('D.querySelector("#reviewTop")', 'Add a note'));
  await js('const e = D.querySelector(".gapnote"); e.id = "demoNote";');
  await type('demoNote', NOTE, 3);
  await clickDialog(btn('D.querySelector("#reviewTop")', 'Update suggestions'));
  await until('!$("stepAsk").classList.contains("hidden") && !$("askNotes").classList.contains("hidden") && $("busy").classList.contains("hidden")', 'the ask step with notes');
  await caption('Same chat: send the new prompt, paste the reply', 'top');
  await shot(1300);
  await replyWith('r.bullets.forEach((b) => { if (b.id === "J1.B8") b.text = b.text.replace(/\\b10 hours\\b/, "15 hours"); });' +
    'r.add = [{ job: "J1", text: ' + JSON.stringify(ADD) + ', reason: "From your note: the posting requires dbt" }];');
  await shot(800);
  await clickDialog('$("checkBtn")');
  await until('!$("stepReview").classList.contains("hidden") && D.querySelector(".kind.add") && $("busy").classList.contains("hidden")', 'the Add card');
  const addCard = 'D.querySelector(".kind.add").closest(".card")';
  await caption('A new bullet from your note. Your choices stay.', 'top');
  await reveal(addCard);
  await shot(1600);
  await clickDialog(btn(addCard, 'Accept'), 1000);

  await caption('5. Generate a tailored Doc and PDF', 'top');
  await moveTo(await atDialog('$("generateBtn")'));
  await shot(900);
  await click();
  await js('F.busy("Creating your tailored Doc and PDF… this can take 20 seconds");');
  await shot(1100);
  await js('F.busy(""); $("generateBtn").click();');
  await until('!$("stepDone").classList.contains("hidden") && $("busy").classList.contains("hidden")', 'the done step');
  await shot(1300);
  await moveTo(await atDialog('$("docLink")'));
  await click();

  const name = await js('return $("doneName").textContent;');
  await show('dlg', false);
  await show('dim', false);
  await stage('S("docTitle").textContent = ' + JSON.stringify(name) + '; renderDoc(F.LINES, F.LAST.plan); S("page").style.marginTop = "-150px"; S("cursor").style.display = "none";');
  await caption('Your tailored copy, with a PDF. The original is never changed.', 'bottom');
  await shot(3800);

  await caption('', '');
  await card('<h1>Shortlist</h1><p>Tailor every application. Approve every change.</p><p class="small">Free and open source · Google Docs · any AI chatbot</p>');
  await shot(3200);
  await close();

  fs.writeFileSync(path.join(frameDir, 'frames.json'), JSON.stringify(frames));
  const total = frames.reduce((n, f) => n + f.ms, 0);
  console.log(frames.length + ' frames, ' + (total / 1000).toFixed(1) + ' s');
  const bin = path.join(frameDir, 'encode');
  execFileSync('swiftc', ['-O', '-o', bin, path.join(__dirname, 'encode.swift')], { stdio: 'inherit' });
  execFileSync(bin, [frameDir, path.join(root, 'docs/demo.mp4'), path.join(root, 'docs/images/demo.gif'), '880'], { stdio: 'inherit' });
  fs.rmSync(frameDir, { recursive: true, force: true });
}

main().catch((e) => { console.error(e.message); process.exit(1); });
