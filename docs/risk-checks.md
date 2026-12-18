# Phase 1 risk checks — findings

Results of the checks in design §12, run on 2026-12-18 in "Shortlist (dev)".

## S1 Clipboard inside dialogs

- **Method A, the browser clipboard API (`navigator.clipboard`):** not available. The dialog showed "Not available in this window", because Apps Script dialogs run in a sandboxed frame without clipboard access.
- **Method B, select a textarea + `document.execCommand('copy')`:** works. The text pasted correctly.

**Decision for T3.3:** Copy prompt selects the prompt in a textarea and uses `execCommand('copy')`. `execCommand` is deprecated, so if it ever returns `false`, the dialog keeps the text selected and shows "Press Cmd+C (Ctrl+C) to copy". Don't use `navigator.clipboard`.

## S2 Real resume layouts

Four docs were created from the Google Docs template gallery (Resume: Spearmint, Coral, Swiss, Serif) and read with the dev reader. They were left with Google's placeholder text, because the layout is what the parser depends on. The line lists are saved in `tests/fixtures/resumes/`.

| Template | Layout | Job descriptions | Job lines |
|---|---|---|---|
| Spearmint | single column | real bullets | Heading 2 "Company, Location - Title", then a Normal date line |
| Coral | single column | real bullets | Heading 2 date line **first**, then Heading 3 "Company, Location - Title" |
| Swiss | 2-column table, one row per section (name left, content right) | **one plain paragraph** | Heading 2 "Company / Title", then Heading 3 "dates, LOCATION" |
| Serif | 2-column table (main column left, sidebar right) | **one plain paragraph** | Heading 2 "Company, Location — Title", then a Heading 3 date line |

What this changed in design §6.1:

1. **Not every resume has bullets.** Two of the four templates describe each job in a plain paragraph. New rule: in a job with no list items, each paragraph after the header is one bullet. Typed "•" or "-" markers are kept in the document and never sent to the AI.
2. **Heading styles are used below section level.** Every template uses Heading 2–3 for job and date lines, so the old rule ("any heading style is a section heading") would have broken every job. New rule: the section style is the shallowest heading level used on two or more lines, plus a list of common section names for resumes that use bold Normal text.
3. **Education looks exactly like a job** in all four templates. Jobs under Education and similar sections now start as Not a job.
4. **Messy text:** templates contain zero-width characters (Serif), soft line breaks inside the title (Swiss "Your⏎Name", Coral "Hello⏎I'm Your Name") and decorative lines ("ㅡ" in Swiss). The parser cleans these first.
5. Dates share a line with a location (Swiss), and the date line comes before the company line in Coral. Existing rules already cover both, and the T2.2 tests now include them.
6. In the 2-column tables, reading cells row by row, left to right gives the right order. Each job sits in a single cell, so whole-job removal works.

## S3 Keeping formatting when text is replaced

Run on copies of the Spearmint and Coral template docs. Each copy has a bullet rewritten two ways and one added bullet. The copies are "Shortlist formatting test – Resume" in Drive.

| Method | Spearmint | Coral |
|---|---|---|
| A: `setText`, then reapply the first character's attributes | **Wrong:** smaller and grey (fixed size 10, #666666 applied) | **Wrong:** turned italic |
| B: `insertText(0, new)`, then delete the old text | Matches its neighbors | Matches its neighbors |
| Added: `insertListItem(i + 1, last.copy())`, then new text | Matches its neighbors | Matches its neighbors |

Method A reads attributes that don't reflect what's shown, then fixes them in place. Method B lets the new text take on the old text's formatting, including styles that come from the template's named styles.

**Decision for T3.6:** rewrites use method B. Added bullets are a copy of the job's last bullet, with the text replaced by method B.

## S4 Gemini free tier

Docs research (2026-12-18). ai.google.dev now redirects to aistudio.google.com/docs:

- **Models:** `gemini-3.8-flash` is listed as stable and free ("Free of charge" for input and output). `gemini-3.5-flash-lite` is described as the fastest and most cost-effective, but its free-tier status wasn't confirmed.
- **Free-tier data use:** "Content used to improve our products". Paid tier: content not used.
- **Rate limits:** not listed per model on the docs page. They're shown per project at aistudio.google.com/rate-limit and apply per project, not per key. Daily quotas reset at midnight Pacific time.
- **Structured output:** the docs page shows only the newer Interactions API (`response_format`). The `generateContent` format wasn't confirmed, so the live test tries three request shapes.

Live test from Apps Script (`UrlFetchApp`, `x-goog-api-key` header), with a free key and a 16-token prompt asking for `{greeting, number}`. Each was run once, around 4:30 pm ET, so the timings are single samples:

| Request | Model | Result | Time |
|---|---|---|---|
| List models (`GET models`) | — | 200. `gemini-3.8-flash` is listed, plus the aliases `gemini-flash-latest` and `gemini-flash-lite-latest` | fast |
| A: `generateContent` + `responseMimeType` + `responseSchema` (OpenAPI types) | gemini-3.8-flash | 200, clean JSON | **59.6 s** |
| B: `generateContent` + `responseMimeType` + `responseJsonSchema` (JSON Schema) | gemini-3.8-flash, thinking "low" | 200, clean JSON, 0 thinking tokens | **50.9 s** |
| B | gemini-flash-latest | still waiting after 2 minutes; abandoned | > 120 s |
| B | gemini-flash-lite-latest | 200, clean JSON | **4.5 s** |
| C: `interactions` + `response_format`, `Api-Revision: 2026-05-20` | gemini-flash-lite-latest (reported as gemini-3.5-flash-lite) | 200, clean JSON in `steps[].content[].text` | **1.2 s** |

Findings:

- **All three request shapes work** and return valid JSON matching the schema.
- **Flash is slow on the free tier.** A 27-token answer took about a minute with no thinking tokens, so the delay is queueing, not the model working. Flash-Lite answered in 1–5 seconds.
- The `-latest` aliases work. Using them keeps Shortlist from breaking when Google retires a model version, which matters because users won't update their copy.

**Decisions for T3.4:**

- **Request format B:** `generateContent` with `responseMimeType: "application/json"` and `responseJsonSchema`. It is the long-standing endpoint, it takes standard JSON Schema, and the reply is simple to read (`candidates[0].content.parts[].text`, skipping thought parts). Format C works too but needs a dated revision header.
- **Default model `gemini-flash-lite-latest`.** Settings offers **Fast** (Flash-Lite, default) or **Thorough** (`gemini-flash-latest`, "can take a minute or more on the free tier").
- T3.4 re-runs both models with the real prompt. If Flash-Lite's suggestions are clearly worse (broken rules, weak rewrites), the default switches to Thorough, and the progress message says it can take a minute.
- While waiting, the dialog says "Asking Gemini… this can take up to a minute". Apps Script can't set a fetch timeout, but a server call is cut off at 6 minutes, which maps to the "Couldn't reach Gemini" message.
