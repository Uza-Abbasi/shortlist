# Shortlist v1 — Build plan

**Design:** [`docs/superpowers/specs/2026-12-18-shortlist-design.md`](../specs/2026-12-18-shortlist-design.md) (§ numbers below refer to it)
**Date:** 2026-12-18

## How the build runs

- **Order:**
  1. Phase 0: project setup
  2. Phase 1: risk checks, because they can change the design
  3. Phase 2: pure logic, test-first
  4. Phase 3: Google parts and screens
  5. Phase 4: getting ready to publish
- **Pure modules are test-first:**
  1. Write the failing tests.
  2. `npm test` fails.
  3. Write the code.
  4. `npm test` passes.
  5. Commit.
- **Google parts** can't run outside Google. Each one ends with a short check you do in Google Docs; Claude tells you exactly what to click and what you should see.
- **One commit per task**, on the `main` branch, kept local until Phase 4.
- **Who does what:** Claude writes code, tests and docs, and runs commands. **You** do anything that needs your Google account or a browser login: clasp sign-in, creating docs, approving permissions, pasting prompts into chatbots, creating a Gemini key, and the checks in Docs. Claude never handles your passwords or keys. Keys go straight into Shortlist's Settings or a local file that git ignores.
- **Privacy:** your real resume is only ever used locally for checking. It is never saved as a test fixture or committed. Fixtures use the fictional resume from the design discussion.

## Module interfaces (shared by all tasks)

Apps Script files share one global scope, so modules are plain top-level functions. Node tests load the pure files into a sandbox with `vm` (see T0.1).

```js
// ResumeParser.js (pure)
findDateRange(text)                    // → { start, end|null, index, length } or null
normalizeHeader(text)                  // → key for saved choices; ignores case, punctuation and dates
parseResume(lines, prefs)              // → model
//   lines: [{ i, type: 'paragraph'|'listItem', text,
//             heading: 'NORMAL'|'TITLE'|'SUBTITLE'|'HEADING1'…'HEADING6',   // the paragraph style name
//             container: string,      // equal for lines in the same body or table cell, e.g. 'body', 't1.r0.c0'
//             inlineFormatting: bool }]
//   prefs: { locked: string[], ignored: string[], included: string[] }   // header keys; included = marked "is a job"
//   model: { jobs: [{ id, header, key, locked, removable, included,   // included: under Education etc. but saved as a job
//                     headerLines: [i],
//                     labels: [{ i, text, bulletIds }],                     // bulletIds can be [] from the start
//                     bullets: [{ id, text, marker, i, hasInlineFormatting }], // marker: '' or the typed symbol, e.g. '• '
//                     trailingBlank: i|null }],
//            ignored: [{ header, key, auto }] }      // auto: set aside by its section (Education…), not by the user

// PromptBuilder.js (pure)
buildPrompt({ model, jobDescription, company, role, level, notes })  // → string
//   level: 1 | 2, or '1' | '2' as Settings stores it; notes: [{ requirement, note }]
buildFixupMessage()                                                   // → string

// AnswerChecker.js (pure)
checkAnswer(replyText, model, { level, notes })
//   → { ok: false, reason: 'empty' | 'unreadable' }   // 'unreadable' also when the reply mentions none of the bullets
//     or { ok: true,
//          jobs: { J1: { action: 'keep'|'remove', reason } },                              // every job
//          bullets: { 'J1.B1': { action: 'keep'|'rewrite'|'remove', text, reason, flags } }, // every bullet
//          adds: [{ job, text, reason, flags }], gaps: [{ requirement, reason }],           // at most 5 gaps
//          cutFirst: ['J3', 'J2.B4'], warnings: [string] }
//   flags, always in this order: 'new-number', 'number-changed', 'stronger-role', 'longer', 'formatting', 'skipped'

// FileNamer.js (pure)
buildFileName({ base, company, role, includeCompany, includeRole, dateFormat, date })  // date: a Date, read with local getters
//   dateFormat: null | 'year' | 'monthYear' | 'full' | 'sortable'
dedupeName(name, existingNames)        // → 'name', 'name (2)', ...
suggestBaseName(firstLine)             // → 'Jordan Lee Resume'

// WordMarks.js (pure, T3.5)
markAddedWords(source, text)           // → [{ text, added: bool }] covering all of text

// Review decisions (from Review dialog to ResumeWriter)
// { jobs: { J3: 'remove' }, bullets: { 'J1.B2': { action: 'rewrite', text } }, adds: [{ job, text }] }
```

---

## Phase 0 — Project setup

### T0.1 Repo scaffolding
- Move `src/Code.gs` to `legacy/Code.gs`.
- Add `package.json`:
  - no dependencies
  - `"test": "node --test tests/"`
  - `"engines": { "node": ">=20" }`
- Add `tests/helpers/loadSrc.js`: reads the named `src/*.js` files, runs them in one `vm` context, and returns that context.
- Add `tests/smoke.test.js`, which loads an empty `src/ResumeParser.js` to prove the harness works.
- Add `.github/workflows/test.yml`: runs `npm test` on push and pull request with Node 22.
- Add `LICENSE` (MIT, "Uzair Abbasi") and a one-paragraph `README.md` placeholder.
- Add `.clasp.json` to `.gitignore`, and add `.clasp.json.example`.
- **Done when:** `npm test` passes locally.

### T0.2 Connect this folder to Google (needs you)
1. **You:** turn on the Apps Script API at script.google.com/home/usersettings.
2. Claude runs `npm install -g @google/clasp`. **You** run `clasp login` and approve in the browser.
3. Claude runs `clasp create --type docs --title "Shortlist (dev)" --rootDir src`. This creates a new Google Doc with a script attached to it.
4. Add `src/appsscript.json` with V8 and the scopes from the design. Add a minimal `src/Main.js` whose `onOpen` adds a Shortlist menu with one "Hello" item.
5. `clasp push`.
- **Check in Docs:** open "Shortlist (dev)", reload it, and confirm the Shortlist menu appears. Clicking Hello triggers the permission screens.
- **Done when:** the menu appears and the permissions are approved.

---

## Phase 1 — Risk checks (design §12)

Each check answers a question and is recorded in `docs/risk-checks.md`. Any throwaway code is deleted afterwards.

### S1 Clipboard inside dialogs
- A test dialog with a **Copy** button calls `navigator.clipboard.writeText`. A second version uses a pre-selected textarea with `document.execCommand('copy')`.
- **You:** click each one, then paste into any text box.
- **Decides:** how **Copy prompt** works in T3.3. Options: automatic copy, or a pre-selected box plus "Press Ctrl/Cmd+C".

### S2 Reading real resume layouts
- **You:** create three docs from Google Docs' built-in resume templates. Fill each with the fictional resume (Claude provides the text), keeping the template's layout. Also open your own resume.
- A temporary menu item, *Dump lines*, logs the reader's line list as JSON. A rough reader is written here and finished in T3.2.
- Save the template dumps as `tests/fixtures/resumes/*.json`. **Your own resume is checked by eye only and never saved.**
- **Decides:** the parser fixtures for T2.2, and whether any §6 rule needs changing. If one does, the design document is updated first.

### S3 Keeping formatting when text is replaced
- In a copy of one template, replace one bullet's text with `setText` and reapply the first character's attributes. Then insert a copy of the last bullet with new text.
- **You:** compare font, size, color, indent and bullet style with the neighboring bullets.
- **Decides:** the exact method used in T3.6.

### S4 Gemini free tier
- Claude checks Google's Gemini API documentation for the current free model and how structured output (`responseSchema`) works.
- **You:** create a free key at Google AI Studio. Paste it into a temporary prompt box that saves it to your private script settings; it never goes into a file.
- A test call with a tiny schema runs from the script.
- **Decides:** the default model name and the request format for T3.4.

---

## Phase 2 — Pure logic (test-first, Node)

### T2.1 Date detection (`ResumeParser.js` → `findDateRange`)
- **Tests:**
  - `2021 – Present`, `2021 - Current`, `2018–2021`, `2019–21`
  - `Jan 2020 – Mar 2022`, `January 2020 to March 2022`, `01/2020 – 03/2022`
  - `Summer 2017`, `Fall 2016`
  - en dash, em dash and hyphen
  - a date at the start, middle or end of a line
  - **Should not match:** "Increased sales 20% in 2021", "Top 10 of 2019", "Q3 2020 results"
- **Done when:** all pass.

### T2.2 Resume parser (`parseResume`)
- **Tests** use the S2 fixtures plus hand-made line lists:
  - the four template fixtures (`tests/fixtures/resumes/`). Their dates are Google's placeholder "MONTH 20XX", so the test first swaps in real dates
  - company above title; title above company (Coral: date line first); one-line headers; a date on the same line as a location (Swiss)
  - labels inside a job ("Key projects:")
  - section headings ending a job: Heading 1 sections with Heading 2–3 job and date lines, and bold Normal section names from the §6.1 list
  - jobs with no list items: each paragraph is one bullet; a typed "•" or "-" marker is stripped from the text and remembered
  - education and other §6.1 sections start as Not a job; a saved choice wins
  - zero-width characters and soft line breaks cleaned; decoration-only lines ("ㅡ") treated as empty
  - a job split across table cells (`removable: false`)
  - empty lines and `trailingBlank`
  - `locked` and `ignored` from prefs
  - IDs assigned in order
  - `normalizeHeader` stable across spacing and dash variants
- **Done when:** all pass, including on every S2 fixture.

### T2.3 Prompt builder (`buildPrompt`, `buildFixupMessage`)
- **Tests:**
  - the rule text matches design §7, rules 1–9
  - level 1 uses the "do not remove jobs" wording; level 2 uses the job-removal wording
  - locked and non-removable jobs show ALWAYS KEEP; Not a job entries are left out
  - labels appear unnumbered
  - the ADDITIONAL EXPERIENCE section and rule 8 appear only when there are notes
  - company and role appear when given
  - snapshot test against the fictional resume
- **Done when:** all pass.

### T2.4 Answer checker, part 1: reading replies
- **Tests:**
  - clean JSON
  - wrapped in ```` ```json ```` fences
  - "Sure! Here's…" before and text after
  - curly quotes; trailing commas
  - nested braces inside strings
  - empty input
  - prose only, which returns `{ ok: false }`
- `buildFixupMessage` covers the unreadable case.

### T2.5 Answer checker, part 2: validation and rules
- **Tests:**
  - unknown IDs dropped, with a warning
  - duplicates: the first one wins, with a warning
  - missing bullets kept unchanged, with a note
  - job removal dropped at level 1, and for locked or non-removable jobs
  - `cut_first` filtering
  - gaps capped at 5
  - adds pointing at an unknown job dropped
  - adds ignored when there were no notes

### T2.6 Answer checker, part 3: quality checks
- **Number check, both directions:**
  - new number
  - changed format: `$2.1M` → `$2.1 million`
  - dropped number: `8` → `eight`
  - Adds checked against the note plus that job's bullets
- **Verb check:** "Conducted" → "Led" is flagged; "Led" → "Led" is not.
- **Length check:** flagged at more than 30% longer.
- **Period fix:** both directions.
- **Formatting note:** attached when the bullet had inline formatting.

### T2.7 File namer
- **Tests:**
  - every combination of company, role and date
  - all four date formats, including single-digit months and days (01.05.2027)
  - empty company or role while included, which is left out with no stray " – "
  - `dedupeName` with 0, 1 or 3 existing names

### T2.8 Real chatbot replies (needs you)
- Claude generates the real prompt from T2.3 for the fictional resume and job posting.
- **You:** paste it into free ChatGPT, Claude and Gemini, and paste each full reply (including any chat text) back to Claude.
- Save the replies as `tests/fixtures/replies/{chatgpt,claude,gemini}.txt`. Add tests that each one passes the checker with no `ok: false` and no unknown-ID warnings.
- **If a chatbot breaks the format:** tighten the prompt wording in T2.3 and repeat.

---

## Beta — first GitHub release (decided 2026-12-18)

The user asked for a beta on GitHub sooner rather than later. The beta is the **copy-paste flow working end to end in Google Docs**; the rest of Phase 3 and Phase 4 follows after it.

**In the beta, in this order** (Phase 3 tasks, trimmed):
1. Push to Google and check the Shortlist menu loads (the smoke test from T3.0).
2. T3.1 Settings: resume link, default level, file name options with preview, output folder.
3. T3.2 Reader and scan, with Always keep / Not a job.
4. T3.3 Tailor screen, copy-paste only: Copy prompt, paste reply, Check reply, fix-up message.
5. T3.5 Review: job removal, Keep / Rewrite / Remove cards with Accept / Edit / Reject, flags, added-word highlight, warnings, cut-first list. Gaps are shown but read-only.
6. T3.6 + T3.7 Writer and Generate: rewrites, removals, labels, job removals, PDF, links. No adds.
7. Whole-beta review by a separate reviewer agent, then fixes.
8. A short beta README (what works, how to install, known limits). Then, **after asking**: the public "Make a copy" doc (T4.3, needs the user) and the GitHub repo (T4.4).

**After the beta:** Gemini mode (T3.4), gap notes with Update suggestions and Adds, Manual mode, the permission re-check (T3.0), sending Summary, Education and Skills as context (Phase 2 review issue 7: all three chatbots called the degree a gap because the prompt shows only jobs), and Phase 4 polish (setup guide screenshots, demo GIF, manual checklist).

## Phase 3 — Google parts and screens

**Carried over from the Phase 2 review** (known limits, not yet fixed):
- Two unstyled lines with no blank line between jobs (e.g. "Tools: Excel, SQL" right above the next company line) still join the next job's header. A whole-paragraph `bold` flag from the T3.2 reader would let the parser tell them apart.
- With company names in Heading 2 and sections in bold Normal text, Heading 2 can become the section style.
- A missing or unknown level counts as level 2; the level-1 prompt still invites whole jobs in `cut_first` (the checker drops them).
- Rewrite text isn't cleaned of markdown (`**bold**`), and a leading "[J1.B4]" echoed by the AI isn't stripped. (Line breaks are collapsed since the beta review.)
- Warning wording: a non-removable job is called "set to always keep"; a null entry gives a blank ID.
- `suggestBaseName` makes "CPA" into "Cpa" and "Résumé" into "Résumé Resume".
- Curly quotes inside text break a reply whose quotes were all smartened (it then gets the fix-up message); a reply with 20,000 stray "{" takes about a second to scan.

**Carried over from the beta review** (minors, not yet fixed):
- Raw Google errors reach the user when the resume is deleted or unshared during review (`getFileById`), when "Tailored resumes" can't be created next to a resume in someone else's folder (fall back to My Drive), and when trashing the partial copy itself fails (wrap the cleanup in its own try so the first error shows).
- Remove suggestions have Remove / Keep but no Edit (T3.5 asks for Edit on every card).
- Check the 1040×800 Tailor dialog on a 1366×768 laptop or at 125% zoom: the fixed footer with Generate must stay reachable.
- A custom output folder isn't checked for write access (a view-only folder fails at Generate with a raw error), and a file ID pasted as the folder link may not be caught.
- Changing the resume: Scan-then-Save carries saved per-job choices over by header; Save without Scan drops them. Pick one.
- A marker the user types at the start of an edit ("• Led…") is doubled in the Doc; strip it in `planEdits` as the checker does.
- Tests: `removeParagraph_` in the body and for a line that isn't its container's last; `alertBox` messages stack.
- Defence in depth: pass `level` to `generateTailored` so `planEdits` ignores job removals at level 1.
- The edit-by-hand review shows a "KEEP" chip on every card, and a removed keep-bullet shows "KEEP" next to "Will be removed".

### T3.0 Permission check (`Main.js`)
- **First, a smoke test on Google:** `clasp push`, then run a temporary function that calls `parseResume`, `buildPrompt` and `checkAnswer` on the fictional resume and a saved reply. This proves the regexes (lookbehind, `\p{L}`) work on Apps Script's V8. Remove the function afterwards.
- Google's consent screen has a checkbox per permission, so someone can grant only some (confirmed in T0.2).
- Every menu action first confirms all manifest permissions were granted. If any are missing, it asks for them again. Use Apps Script's granular-consent API (`ScriptApp.requireAllScopes`); check its current docs before building on it.
- **Check in Docs:** remove Shortlist (dev)'s access at myaccount.google.com/permissions, click a menu item, grant only some permissions, and confirm Shortlist asks again.

### T3.1 Settings (`Settings.js`, `ui/Settings.html`, `ui/Styles.html`)
- **Stored in `UserProperties`:**
  - resume ID
  - default level
  - AI mode
  - Gemini key (shown masked)
  - per-job choices
  - file name options
  - output folder ID
- **Dialog contents:**
  - every field from design §3.1
  - base name suggested from the resume's first line
  - live file-name preview through `google.script.run` → `buildFileName`
  - **dates in the user's time zone:** the dialog sends its local date as `{ year, month, day }` (`google.script.run` can't pass a Date, and the script's own zone is New York). The server builds `new Date(year, month - 1, day)` for `buildFileName`. T3.7 does the same.
  - folder link field with "Use Tailored resumes"
- **Check in Docs:** save, reopen, confirm the values persist, and confirm the preview updates as checkboxes change.

### T3.2 Reader and scan screen (`ResumeReader.js`)
- Walk the body and table cells, producing `lines` in the shape above.
- Settings gets a **Scan** section:
  - "Found N jobs, M bullets"
  - each job with its bullet count and labels
  - **Always keep** and **Not a job** checkboxes, saved by header key
- Error messages for a bad link and for zero jobs or bullets (design §10).
- **Check in Docs:** scan the three template docs, a resume pasted from a PDF (typed "●" bullets), a bold-Normal resume that uses "Work History", and your own resume with your eyes only.

### T3.3 Tailor screen (`ui/Tailor.html`)
- **Inputs:**
  - company and role, required only if they're in the file name
  - job description
  - level, set to the default
- Re-scans when opened.
- **Copy prompt**, using the S1 method, plus a reply box with a **Check reply** button that calls `checkAnswer`.
- When the reply can't be read: the message plus **Copy fix-up message**.
- With a Gemini key, **Get suggestions** is the main button and Copy prompt stays available.
- **Manual mode** skips straight to Review.

### T3.4 Gemini client (`GeminiClient.js`)
- Sends `UrlFetchApp` POSTs to `models/{model}:generateContent` with the `x-goog-api-key` header, `responseMimeType: "application/json"` and `responseJsonSchema` (S4 format B). Reads `candidates[0].content.parts[].text`, skipping thought parts.
- Model from Settings: Fast `gemini-flash-lite-latest` (default) or Thorough `gemini-flash-latest`. The progress message says it can take up to a minute.
- **Decide the default:** run the real T2.3 prompt for the fictional resume on both models. Keep Fast unless its suggestions break the rules or are clearly weaker. Record the result in `docs/risk-checks.md`.
- Maps errors to the design §10 messages: bad key (400/403), free limit (429), network or timeout.
- **Check in Docs:** a real request; a deliberately wrong key; one quota message, faked by temporarily forcing the 429 branch.

### T3.5 Review screen (`ui/Review.html`)
- **Gaps panel first:** each gap has *Add what you have*, and **Update suggestions** re-runs the AI (copy-paste or Gemini). Approvals on suggestions that didn't change are kept.
- **Per job:** the job-removal suggestion, then bullet cards:
  - Keep, Rewrite (crossed-out original, new text), Remove or Add
  - reason, flags and the formatting note
  - Accept / Edit / Reject
- **Added-word highlight** (design §3, Review): write a pure `markAddedWords(source, text)` in `src/WordMarks.js`, test-first in `tests/wordmarks.test.js`. It returns the text as segments `[{ text, added }]`, comparing words regardless of case and punctuation.
  - Tests include the two real cases from T2.8. ChatGPT J1.B4 marks "and pricing decisions"; Gemini J1.B6 marks "and margin". A rewrite that only reorders words marks nothing.
  - The card highlights added segments on the AI's text only (rewrites and Adds; an Add's source is the note plus that job's bullets). Editing the text removes the highlight.
- **Cut first:** a ranked list with Remove buttons, which update the cards.
- **Manual mode:** all Keep and editable; no gaps, rewrites or cut-first list.
- Output: the decisions object.
- **Check in Docs:** run it with the saved ChatGPT reply, and try every control.

### T3.6 Resume writer (`ResumeWriter.js`)
1. **Output folder:** find it, or create "Tailored resumes" next to the original.
2. **Copy:** `buildFileName` plus `dedupeName` against the folder's Doc and PDF names (without ".pdf"), so the pair always shares one name.
3. **Re-scan the copy:** compare IDs and text with the reviewed model, and stop and trash the copy if they differ.
4. **Apply changes, in design §9 order:**
   1. rewrites: insert the new text, then delete the old (S3 method B), keeping any typed marker
   2. adds: a copy of the job's last bullet (list item or paragraph), then the same text replacement. A job with no bullets has nothing to copy: insert a plain paragraph after its header.
   3. bullet removals, then labels left empty (only labels whose bullets were all removed; a label with `bulletIds: []` from the start stays)
   4. job removals plus `trailingBlank`
   5. clear instead of delete for a container's last paragraph
5. **Save and export:** `saveAndClose`, then export the PDF to the folder.
6. **On any failure:** trash the partial files and throw a friendly error.
- **Check in Docs**, on a template doc:
  - each action
  - a job removal
  - a table-based layout
  - the resume-changed-during-review stop (edit the resume between Review and Generate)
  - the original is unchanged

### T3.7 Generate and the result screen
- **Generate** → writer → links to the Doc and PDF, plus **Tailor another**.
- **Check in Docs:** a full run in copy-paste mode and in Gemini mode.

---

## Phase 4 — Ready to publish

### T4.1 Sample resume and manual checklist
- Create the public sample resume doc from the fictional resume.
- Write `docs/manual-test-checklist.md` from design §11, then run it start to finish and record the results.

### T4.2 README and setup guide
- **Before the README says "works with a free account":** send the real prompt to free (signed-out or free-plan) Claude and Gemini as well, and add those replies to `tests/fixtures/replies/`. T2.8 used paid accounts for both.
- **README:** what Shortlist does, a short demo GIF or screenshots, a "Make a copy" button, setup in four steps, both AI modes, privacy notes (Gemini free tier, key storage), and the tests badge.
- **`docs/setup.md`:** every permission screen with screenshots, plus troubleshooting for work accounts and multiple signed-in accounts.
- **You:** take the screenshots (Claude lists exactly which ones).

### T4.3 Public Shortlist doc (needs you)
1. Create the clean "Shortlist" doc.
2. `clasp push` to it, using a second `.clasp.json` target.
3. Share it as "Anyone with the link can view".
4. Put its `/copy` link in the README.
5. **Test the copy link from a second Google account** (or ask a friend) to confirm a stranger's first run works.

### T4.4 GitHub
- Claude asks before creating anything. When you're ready, it runs `gh repo create Uza-Abbasi/shortlist --public --source . --push`.
- Confirm GitHub Actions passes and the badge shows green.

---

## After v1
- Research the Google Workspace Marketplace add-on route (verification, scopes, cost) and write it up in `docs/research/workspace-addon.md`.
- The "Later" list in design §14.
