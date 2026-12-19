# Shortlist — Design (v1)

**Date:** 2026-12-18
**Status:** Draft for review
**Replaces:** Resume Generator Dual v1.1 (`src/Code.gs`, notes in `docs/HANDOFF.md`)

> **Shortlist** — an open-source Google Docs tool that tailors any resume to a job posting. AI suggests which jobs and bullets to keep, rewrite or remove, and what the resume is missing; the user approves every change. Works with any free AI chatbot, or one-click with a free Gemini key.

## 1. Goals and non-goals

**Goals**

- Works on **any resume** in Google Docs, across **every job** on it (not a fixed list of projects).
- AI suggests **keep / rewrite / remove** for each bullet and can suggest **removing whole jobs**. Nothing changes without the user's approval.
- **Truthful by design:** rewrites may not invent facts or numbers, or make the person's role sound bigger. The tool checks for both.
- Shows **gaps** (what the posting asks for that the resume doesn't show) and lets the user add experience they have for that application.
- **Works with a free account of any AI:** copy-paste mode needs nothing but a chatbot login. A free Gemini key is an optional one-click mode, and the user can switch between the two at any time.
- **Frictionless setup:** "Make a copy" of a Shortlist doc, paste the resume link, done. No code editor.
- Outputs a tailored **Google Doc + PDF** in a "Tailored resumes" folder, with a file name the user controls. **The original resume is never changed.**
- Portfolio-quality GitHub repo: clear README, automated tests, MIT license.

**Not in v1** (see §12 for the later list)

- Enforcing a page limit. Instead the AI ranks what to **cut first** and the user decides.
- Rewriting summary or skills sections ("level 3").
- Reading job postings from URLs. The user pastes the text instead, because job sites block scripts.
- Publishing as a Google Workspace Marketplace add-on.
- Keeping bold/italic *inside* a rewritten bullet.

## 2. Users

- **People applying to jobs** who want a tailored resume in minutes without copying text in and out of a chatbot and fixing formatting by hand. They are not assumed to be technical.
- **Hiring managers and recruiters viewing the repo** (portfolio audience). They should be able to try it on their own resume in a few minutes.

## 3. User experience

### 3.1 One-time setup

1. **Make a copy.** The README links to a public Shortlist doc's `/copy` URL. Copying the doc copies its script.
2. **Settings** (Shortlist menu → Settings):
   - Link to your resume (a Google Doc the user can edit).
   - Default level: *Bullets and whole jobs* (default) or *Bullets only*.
   - AI mode: *Copy-paste with any chatbot* (default) or *Gemini key*. With a key, the dialog shows a short note that Google may use free-tier requests to improve its products, plus a link to create a key, and a **Fast / Thorough** model choice (§7).
   - File name:
     - a **base name**, suggested from the resume's first line (usually the person's name) plus " Resume", e.g. "Jordan Lee Resume"
     - checkboxes to add **Company** (on by default), **Role** and **Date**, joined with " – "
     - when Date is checked, a format choice, using the date the resume is generated:

       | Option | Example |
       |---|---|
       | Year | 2026 |
       | Month and year | 12.2026 |
       | Full date (default) | 12.18.2026 |
       | Sortable full date | 2026-12-18 |

       "Sortable" is the only format that keeps files in date order when Drive sorts them by name.
     - a live preview, e.g. *"Jordan Lee Resume – Acme Corp"*
   - Output folder: defaults to a **"Tailored resumes"** folder, created next to the original on first use. It can be changed to another folder by pasting its link.
3. **Allow access (one time).** Nothing has to be turned on beforehand, and the code editor never opens. The Shortlist menu appears as soon as the copied doc opens. The first time the user clicks a menu item, Google asks for permission:
   - *Authorization required* → choose your Google account
   - *Google hasn't verified this app* → *Advanced* → *Go to Shortlist (unsafe)*
   - The permission list → tick **Select all** → *Continue*. Each permission has its own checkbox, all unticked to start (confirmed on 2026-12-18). The list covers:
     - viewing and editing Google Docs
     - Drive files, to make the copy and the PDF
     - "Display and run third-party web content in prompts and sidebars", which is Shortlist's own pop-up windows
     - connecting to an external service, which is used only in Gemini mode but is asked for up front, because Google requests all permissions at once
   - The "unverified" warning names the script's developer. For people who copy Shortlist, that's their own email address, because the copied script belongs to them.
   - If someone skips a checkbox, every Shortlist menu action first checks that all permissions were granted. If any are missing, it asks for them again instead of failing partway through.

   The README shows a screenshot of each screen and explains each permission in plain words. Its troubleshooting section covers two known blockers:
   - **Work or school Google accounts** whose admin blocks unverified scripts. Fix: use a personal Gmail account.
   - **Several Google accounts signed in to one browser**, which can stop Apps Script pop-ups from opening. Fix: use a browser profile or private window with just one account.
4. **Check the scan.** Shortlist lists the jobs and bullets it found, e.g. *"Found 4 jobs, 19 bullets"*. For each job the user can tick:
   - **Always keep:** the job can never be removed, but its bullets can still change.
   - **Not a job:** never changed and never a job in the prompt (e.g. an education entry with dates). Entries Shortlist set aside on its own, under Education and similar sections, go to the AI as background text (§7); an entry the user marked Not a job isn't sent at all.

   These choices are saved and apply to every application.

Settings can be reopened at any time: change the resume, the default level, the file name or the output folder, or add/remove the Gemini key.

### 3.2 Each application

1. **Tailor resume** (Shortlist menu → Tailor resume). Enter:
   - Company name and job title. Each is required only if it's part of the file name; otherwise it's optional, and when given it's passed to the AI as context.
   - Job description (pasted text)
   - Level for this application (pre-set to the default)

   Shortlist re-scans the resume each time it starts.
2. **Get suggestions.**
   - *Copy-paste:* **Copy prompt** → paste into ChatGPT, Claude, Gemini, etc. → paste the reply back.
   - *Gemini mode:* **Get suggestions** is the main button; **Copy prompt** stays available as a fallback (e.g. when the free limit is reached).
3. **Review** (a large modal dialog, not the narrow sidebar):
   - **Gaps first.** Requirements the resume doesn't show, each with *Add what you have*. The user writes rough notes, then clicks **Update suggestions**. This runs the AI again, with one more paste in copy-paste mode or one click in Gemini mode, and the AI returns **Add** suggestions for new bullets under the job that fits best. Gaps come first so notes are added before any approvals; approvals made before an update are kept for suggestions that didn't change, and the user's own work (edited text, a bullet or job removed by hand) is always kept.
   - **Per job:** a suggested whole-job removal (if any), then each bullet with its suggestion:
     - **Keep**
     - **Rewrite:** original crossed out, new text below with added words highlighted, reason
     - **Remove:** with reason
     - **Add:** from gap notes

     Each has **Accept / Edit / Reject**.
   - **Added words are highlighted.** In the AI's new text, every word that isn't in the source is highlighted (ignoring case and punctuation). The source is the original bullet, or for an Add, the user's note plus that job's bullets. This shows small additions the flags can't catch, such as "guide product design" becoming "guide product and pricing decisions". Once the user edits the text, the highlight goes away, since the words are now theirs.
   - **Flags** on suggestions:
     - *Check: new number:* a number in the new text that isn't in the source (the original bullet, or the user's note plus that job's bullets for an Add).
     - *Check: number changed or dropped:* a number from the original is missing or written differently (e.g. "$2.1M" → "$2.1 million").
     - *Check: stronger role:* the rewrite starts with a stronger verb than the original (e.g. "Conducted" → "Led"), or drops a modest word like "Supported" or "Assisted with".
     - *Check: longer than original:* the rewrite is more than 30% longer.
     - *Formatting note:* the original bullet had bold or italic text. The new wording will be plain, so the user can add the emphasis back in the doc after generating, or ask their AI which words to bold.
     - *Note:* the AI skipped a bullet, so it is kept unchanged.
4. **Cut first if you need space.** A ranked list from the AI of kept jobs and bullets that are least important for this posting. Each item has a **Remove** button. This is how the user chooses between a tight one-page version and a fuller one.
5. **Generate.** Creates the Google Doc and the matching PDF in the output folder, both named from the Settings file name (e.g. *"Jordan Lee Resume – Acme Corp"* and *"… Acme Corp.pdf"*). If that name already exists in the folder, " (2)" etc. is added. Links are shown. The original is untouched.

**Manual mode:** the same review screen with no AI step. Every bullet and job starts as Keep, and the user removes what they don't want, within the chosen level and protections. The user can edit bullet text by hand. No gaps, suggested rewrites or cut-first list.

## 4. Levels and protections

| Level | AI may suggest |
|---|---|
| 1. Bullets only | keep / rewrite / remove bullets; add bullets from gap notes |
| 2. Bullets and whole jobs | everything in level 1, plus removing whole jobs |
| 3. Full resume (later) | everything in level 2, plus summary and skills |

- The level is chosen **per application** (with a saved default).
- **Always keep** is set **per job** and overrides the level for that job.
- Enforcement happens in two places: the prompt tells the AI the rules, and the **answer checker discards** anything not allowed (with a warning), whatever the AI says.

## 5. Architecture

Shortlist is a Google Apps Script project bound to the Shortlist doc. It reads and writes the user's resume by its link.

### 5.1 The shared resume model

Every part passes around one plain-data model:

```js
{
  jobs: [{
    id: "J1",
    header: "Proseware · Senior Product Analyst · 2021 – Present",
    locked: true,                 // Always keep
    removable: true,              // false if the job's lines span containers (see 6.3)
    bullets: [{ id: "J1.B1", text: "...", hasInlineFormatting: false }],
  }]
}
```

IDs are positional (J1, J1.B1…) and assigned on each scan. Saved per-job settings (Always keep / Not a job) are matched by the job's normalized header text (ignoring case, punctuation and dates), so they survive edits elsewhere in the resume and changes like "Present" → "2026".

### 5.2 Components

| Component | Responsibility | Google services? |
|---|---|---|
| **Main** | Menu (Settings, Tailor resume) and entry points for the dialogs | Yes |
| **Settings** | Save and load settings in the user's private `UserProperties`: resume ID, default level, AI mode, Gemini key and model, per-job choices, file name options, output folder | Yes |
| **File namer** | Base name + chosen parts (company, role, date in the chosen format) → file name; adds " (2)" etc. against the names already in the folder | No (pure) |
| **Resume reader** | Walks the resume (body and table cells) and produces a flat list of lines: type (paragraph / list item), text, heading style, container, inline-formatting flag | Yes |
| **Resume parser** | Groups lines into jobs, labels and bullets (rules in §6) and produces the model | No (pure) |
| **Prompt builder** | Model + job description + level + gap notes → prompt text (§7) | No (pure) |
| **Gemini client** | Sends the prompt and returns the reply text; maps errors to friendly messages | Yes (`UrlFetchApp`) |
| **Answer checker** | Reply text + model + level → validated suggestions + warnings (§8) | No (pure) |
| **Review dialog** | The approval UI, gap notes, cut-first list, Manual mode | HTML |
| **Resume writer** | Copy resume → re-scan copy → verify → apply approved changes → export PDF (§9) | Yes |

**Why this split:** the parser, prompt builder and answer checker hold most of the logic and touch no Google services, so they run under automated tests on any machine. The Google-facing parts stay thin and are covered by the manual checklist.

## 6. Reading the resume

### 6.1 Rules

These rules were revised after checking four of Google Docs' resume templates (risk check S2, `docs/risk-checks.md`).

- **Clean text first.** Zero-width characters are removed (Google's templates contain them) and soft line breaks become spaces. A line with no letters or digits (blank, or a decoration such as "ㅡ") counts as empty.
- **Section heading:** a non-list line without a date range that is either:
  - in the document's **section style**: the shallowest heading level (Heading 1–6) used on two or more lines, not counting date lines or the lines right next to one (those are job headers). All four templates use Heading 1 for sections and Heading 2–3 for job and date lines, so those deeper levels are ordinary lines; or
  - a short line (four words or fewer) made only of common section words, ignoring case, "and", "&" and a final colon. At least one word must be a section name (Experience, Employment, History, Education, Training, Skills, Competencies, Qualifications, Projects, Summary, Profile, Awards, Honors, Achievements, Accomplishments, Certifications, Certificates, Licenses, Coursework, Languages, Volunteer, Volunteering, Leadership, Activities, Publications, Research, Teaching, Internships, Affiliations, Interests); the others may be Work, Professional, Relevant, Technical, Career, Additional, Key, Core, Selected or Other. So "Work History", "Key Skills" and "Honors and Awards" all count. A line like this that ends in a colon and sits between two list items is a label instead ("Key projects:"), unless it names a Not-a-job section ("Skills:"). This catches resumes that use bold Normal text instead of heading styles.

  Title and Subtitle lines count as section headings too. A section heading ends the current job and never belongs to one.
- **Job anchor:** a non-list line containing a **date range** anywhere in the line (templates put dates with a location: "Jun 2021 – Present, Austin, TX"). Heading-styled lines count. A Normal-text line counts only if it has 12 words or fewer, so a sentence that mentions years ("Led the 2019–2021 rollout of…") doesn't start a job. Numbers in amounts and percentages ("$2,021", "20% in 2021") are not dates. The date detector handles, e.g.:
  - `2021 – Present`, `2021 - Current`, `2018–2021`, `2019–21`
  - `Jan 2020 – Mar 2022`, `January 2020 to March 2022`, `01/2020 – 03/2022`
  - `Summer 2017`, `Fall 2016`
- **Job header:** the anchor line, plus the non-list lines next to it that look like header lines: heading-styled, or short (eight words or fewer, no final period). Above the anchor, at most three such lines count, and a blank line ends the header, so the last lines of the job before stay with it. In a job with list items, every non-list line between the anchor and the first list item is a header line. In a job with no list items, the heading-styled lines after the anchor are header lines, plus one short plain line when there are no header lines before the anchor (the company line, when the date comes first). This covers the date line coming before or after the company line (both occur in the templates).
- **Bullets:** the lines Shortlist reviews and rewrites.
  - In a job with **list items**, its bullets are its list items (real Google Docs bullets).
  - In a job with **no list items**, each plain paragraph after the header is one bullet. Two of the four templates (Swiss, Serif) describe each job in a paragraph, and resumes pasted from Word or a PDF often use typed "•" or "-" characters. A typed marker at the start ("•", "-", "–", "*", "·", "▪", or a glyph Word and PDFs produce such as "●", "■", "➢" or "✓", then a space) stays in the document and is never sent to the AI.
- **Label:** a non-list, non-date line between a job's list items (e.g. "Key projects:"). Labels belong to their job, are never sent to the AI for changes, and are removed only when every bullet under them is removed, or the whole job is.
- **Starts as Not a job:** a job under a section whose name includes Education, Training, Coursework, Certifications, Certificates, Licenses, Awards, Honors, Qualifications, Competencies, Affiliations, Languages or Skills (so "Technical Skills" and "Education and Training" count). All four templates format education entries exactly like jobs. The user can untick Not a job on the scan screen, and a saved choice wins.
- Lines that fit none of these rules are left as they are and never removed.
- Empty lines are ignored for grouping. When a whole job is removed, one empty line that follows it is removed too, so spacing stays even.

### 6.2 The scan screen is the safety net

Resume layouts vary too much for any rule set to be perfect. The scan screen shows the grouping, and **Not a job** and **Always keep** let the user correct it without touching the document. Parser rules are tuned against the sample resumes in `tests/fixtures/` (see §11).

### 6.3 Tables

Many templates lay out resumes with tables. Two of the four checked put the whole resume in a 2-column table: Swiss puts section names in the left cell and content in the right, one row per section; Serif puts the main column in the left cell and a sidebar in the right. The reader walks cells row by row, left to right, which gives the right reading order for both. If a job's lines all sit in one container (the body or a single cell), whole-job removal works normally. If they span containers (e.g. header in one cell, bullets in another), the job is marked `removable: false`: its bullets can still change, but whole-job removal is never offered.

## 7. Prompt

Built by the prompt builder; the same text is used for copy-paste and Gemini.

```
You are helping tailor a resume to a job posting. Suggest changes; the person will approve each one.

RULES
1. Never invent facts. Keep every number, tool and result exactly as in the original.
   Never make the person's role sound bigger: keep words like "supported", "assisted",
   "conducted" or "contributed" unless the original says they led or owned it.
   You may reword and use the posting's language when it accurately describes the same work.
2. Match the person's writing style as shown in their bullets: same tense, similar length,
   same way of starting bullets, same punctuation and number style ("$2.1M" stays "$2.1M").
   Prefer plain, specific wording. New words are fine when they describe the work more
   precisely or match the posting.
3. For every bullet, choose keep, rewrite or remove. Mention every bullet ID exactly once.
4. [Level 2] You may suggest removing a whole job, except jobs marked ALWAYS KEEP.
   [Level 1] Do not suggest removing any job.
5. Give a reason for each choice in under 15 words.
6. In "cut_first", list up to 6 kept jobs or bullets to cut if the person needs space,
   least important first.
7. In "gaps", list up to 5 requirements from the posting that the resume doesn't show,
   each under 15 words.
8. [Only when notes exist] Use the ADDITIONAL EXPERIENCE notes to write new bullets under
   the best-fitting job in "add". Use only facts from the notes.
9. Reply with ONLY the JSON below. No other text.

REPLY FORMAT
{"jobs":[{"id":"J#","action":"remove","reason":"..."}],
 "bullets":[{"id":"J#.B#","action":"keep|rewrite|remove","text":"(rewrite only)","reason":"..."}],
 "add":[{"job":"J#","text":"...","reason":"..."}],
 "gaps":[{"requirement":"...","reason":"..."}],
 "cut_first":["J#.B#","J#"]}

RESUME
[J1] <header>  (ALWAYS KEEP)
  <label lines shown for context, unnumbered>
  [J1.B1] <bullet text>
  ...

BACKGROUND (the rest of the resume: use it for context and gaps, but don't suggest changes to it)
<section heading>                (only when there is background)
<its lines; list items start with "- ">

JOB POSTING
<pasted text>

ADDITIONAL EXPERIENCE            (only when notes exist)
- For gap "<requirement>": <user's note>
```

Jobs that can't be removed (Always keep, or `removable: false`) are marked ALWAYS KEEP. Jobs marked Not a job are left out of the jobs.

**Background** (Phase 2 review issue 7: without it, all three chatbots called the degree a gap): every section's lines that aren't part of a job, under the section's heading, with no IDs. Left out: lines before the first section heading (the name and contact details), Title-styled sections, a section headed with the name (the first line) or with Contact / Personal details, lines with an email, a phone number, a link or bare domain, an @handle or a street address, and entries the user marked Not a job. Lines right under a job's last bullet ("Tools: dbt") are shown under that job, without an ID, with the same contact filter. The Tailor screen names the sections it sends.

**Gemini mode** sends the same text to `generateContent` with `responseMimeType: "application/json"` and a matching `responseJsonSchema`, so replies always parse. Settings offers two models, both as `-latest` aliases so Shortlist keeps working when Google retires a version: **Fast**, `gemini-flash-lite-latest` (the default; 1–5 seconds in risk check S4), and **Thorough**, `gemini-flash-latest` (about a minute or more on the free tier). T3.4 confirms the default with the real prompt.

## 8. Answer checker

Input: the reply text, the model and the level. Output: normalized suggestions and a list of warnings for the review screen.

1. **Extract:**
   - Strip code fences and any text before the first `{` and after its matching `}`.
   - Replace curly quotes with straight quotes, and remove trailing commas before `}` or `]`.
   - Parse the JSON.
2. **Unreadable reply:** return a "not in the expected format" result. The review dialog then offers **Copy fix-up message** (a short message asking the chatbot to resend only the JSON in the required format).
3. **Validate IDs:**
   - Unknown job or bullet IDs are dropped, with a warning.
   - A bullet mentioned twice uses its first mention, with a warning.
   - Bullets the AI didn't mention are kept unchanged, with a note.
4. **Enforce level and protections:**
   - Job removals at level 1 are dropped.
   - Removals of locked or non-removable jobs are dropped, with a warning.
   - `cut_first` entries that are unknown, locked jobs, or already removed are dropped.
5. **Number check (both directions).** Numbers are compared as written tokens, qualifiers included: an optional `~` and `$`, digits with `,` or `.`, an optional `%`, `K`, `M`, `B` or `x`, and an optional `+` (e.g. `$2.1M`, `15%`, `1,200`, `500+`, `~20%`, `2x`).
   - Every number in a rewrite must appear in the original bullet. For an Add, it must appear in the user's note or that job's bullets. Otherwise flag *Check: new number*.
   - Every number in the original must still appear in the rewrite, written the same way. Otherwise flag *Check: number changed or dropped*. This catches "$2.1M" → "$2.1 million" and "8" → "eight".
6. **Verb check:** flag *Check: stronger role* when either:
   - the rewrite's first word (or any part of a hyphenated first word, like "Co-led") is a strong-role verb and the original's isn't. The verbs are led, owned, managed, directed, headed, spearheaded, drove, ran, oversaw, championed, architected, orchestrated, pioneered, supervised and founded, in past, present and -ing form; or
   - the original has a modest word from prompt rule 1 (supported, assisted, conducted, contributed, helped, participated, or a "co-" prefix, in any form) and the rewrite drops it. This catches "Supported the rollout…" → "Implemented…".
7. **Formatting note:** for a rewrite of a bullet with `hasInlineFormatting`, attach the formatting note.
8. **Length check:** flag *Check: longer than original* when a rewrite is more than 30% longer (in characters) than the original.
9. **Period fix (automatic):** make the rewrite's ending match the original's by adding or removing a final period.

## 9. Writing the tailored copy

1. Find the output folder, creating "Tailored resumes" next to the original if needed. Copy the resume into it with the file name from the file namer.
2. Re-scan the copy with the same reader and parser. If its jobs and bullets don't match the model that was reviewed (IDs and text), **stop**, trash the copy, and tell the user their resume changed during review.
3. Apply in this order:
   1. **Rewrites:** insert the new text inside the longest run of same-format text that isn't a link (after a typed marker, if any), then delete the old text around it, and drop any link from the new text. The new text takes on the look of most of the old text, and list style, nesting and spacing are unchanged. Risk check S3 chose insert-then-delete: `setText` plus reapplying the first character's attributes changed the size and color on one template and made the text italic on another. Inserting at the start was tried first, but Google's Swiss template sets its first word smaller, so the whole rewrite came out small (found in beta testing, 2026-12-18). Line breaks and runs of spaces in a rewrite become single spaces.
   2. **Adds:** insert a copy of the job's last bullet right after it, then replace its text the same way. A list item keeps its list, glyph and indent; a paragraph keeps its paragraph style. Added bullets go in the order the user approved them.
   3. **Bullet removals.** Then remove any label left with no bullets under it.
   4. **Job removals:** header lines, labels, bullets and one following empty line.
   5. A container's last paragraph can't be deleted in Google Docs, so it is cleared instead.
4. `saveAndClose`, export the PDF into the same folder, and return the links.
5. **Any failure in steps 2–4:** trash the copy (and the PDF if one was created) and show the error. Errors are never swallowed silently.

## 10. Errors

| Problem | What the user sees |
|---|---|
| Resume link wrong / no access | "Can't open that resume. Check the link, and make sure you can edit it." |
| Output folder link wrong / no access | "Can't open that folder. Check the link, or switch back to Tailored resumes." |
| Scan finds no jobs or no bullets | What Shortlist looks for (dated lines, real bullets) + link to the README section |
| Pasted reply unreadable | "That reply wasn't in the expected format." + **Copy fix-up message** |
| Gemini key rejected | "Gemini didn't accept that key." + link to create one |
| Gemini free limit reached | "Gemini's free limit is used up for now. Use Copy prompt instead." |
| Gemini network error | "Couldn't reach Gemini. Try again, or use Copy prompt." |
| Gemini timeout | "Gemini took too long to answer. Try again, or use Copy prompt." (on Thorough, it also suggests choosing Fast in Settings) |
| Resume changed during review | Stop before writing; trash the copy; ask to start again |
| Failure while generating | Trash partial files; show what failed |

## 11. Testing

- **Automated tests** (Node's built-in test runner, no Google account needed) for the parser, prompt builder and answer checker. Apps Script files share one global scope, so the pure files are plain function files that tests load with Node's `vm` module.
  - **Parser:** fixtures of line lists from varied layouts (company-above-title, title-above-company, tables, labels inside jobs, education with dates, section headings), plus all the date formats in §6.1.
  - **Answer checker:** clean JSON, code fences, leading and trailing chat text, curly quotes, trailing commas, unknown, duplicate or missing IDs, level violations, locked-job removals, the number check (new, changed and dropped numbers), the verb check, the length check, the period fix, the formatting note, Add suggestions, and an unreadable reply.
  - **File namer:** each combination of company, role and date; each date format, including single-digit months and days (e.g. 01.05.2027); empty fields; " (2)" numbering.
  - **Real replies:** actual responses to the test prompt from free ChatGPT, Claude and Gemini, saved under `tests/fixtures/replies/`, must pass the checker.
- **GitHub Actions** runs the tests on every push, with a status badge in the README.
- **Manual checklist** on a fictional sample resume in Google Docs (also the public demo):
  - scan grouping is correct
  - each action applies (keep, rewrite, remove, add, job removal)
  - fonts, spacing and list style are preserved
  - the PDF is created
  - the original is unchanged
  - Always keep and Not a job are respected
  - the resume-changed-during-review stop works
  - Gemini mode works, and so does copy-paste

## 12. Risks to check first

These come before building the full UI, since each one could change part of the design:

1. **Clipboard inside Apps Script dialogs.** The browser may block automatic copying in the dialog's sandbox. Fallback: show the prompt in a pre-selected text box with "Press Ctrl/Cmd+C".
2. **Reply format across chatbots.** Confirm free ChatGPT, Claude and Gemini all return parseable JSON for the real prompt.
3. **Parser rules on real templates.** Check Google Docs' built-in resume templates and the user's own resume.
4. **`setText` formatting behavior.** Confirm the attribute-reapply approach keeps fonts, sizes and colors.
5. **Gemini free tier.** Confirm the current free model and structured-output support.

## 13. Repository layout

```
src/                     Apps Script project (pushed with clasp)
  appsscript.json
  Main.js  Settings.js  ResumeReader.js  ResumeWriter.js  GeminiClient.js
  ResumeParser.js  PromptBuilder.js  AnswerChecker.js  FileNamer.js     (pure)
  ui/  Settings.html  Tailor.html  Review.html  Styles.html
tests/
  parser.test.js  prompt.test.js  checker.test.js  namer.test.js
  fixtures/  resumes/  replies/
docs/
  superpowers/specs/     this design
  setup.md               setup guide with screenshots
  HANDOFF.md             notes on the previous version
legacy/Code.gs           Dual v1.1, kept for history
README.md  LICENSE (MIT)  package.json (test script only)  .github/workflows/test.yml
```

**Owner's one-time publishing step:**
1. Turn on the Apps Script API at script.google.com/home/usersettings. clasp needs this, and only the owner does this step; people who copy Shortlist never do.
2. Create the public Shortlist doc and push the script to it with clasp.
3. Share it as "Anyone with the link can view", and put its `/copy` link in the README.

## 14. Later (not v1)

- **Level 3:** summary and skills, with sections marked by the user during setup. Skills may only be reordered or removed, never added.
- **Page-limit auto-fit** (count PDF pages and trim by the cut-first ranking), or show the generated PDF's page count with a "Back to review" button.
- **Google Workspace Marketplace add-on:** one-click install, no unverified warning. Needs Google's verification process; research pending.
- **Experience bank:** save gap notes for reuse in future applications.
- **Smarter cutting in Gemini mode:** loop with the AI to shorten wording instead of deleting.
- Keeping bold/italic inside rewritten bullets.
- Batch generation for several postings at once.
