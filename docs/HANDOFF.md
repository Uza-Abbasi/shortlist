# Handoff: Google Docs Resume Generator (Dual v1.1)

Condensed from the ChatGPT handoff, 2026-10-23. The baseline code is `src/Code.gs`, copied from the live Apps Script project.

## Purpose

Google Apps Script bound to a Google Docs resume template. It makes a tailored copy that keeps the template's formatting and swaps the 10 "Key projects" bullets from one job for the 6 most relevant ones.

- **Auto:** takes a job URL or pasted description and picks 6 by keyword scoring (heuristic, no AI).
- **Manual:** shows a checklist of the 10, and the user picks exactly 6.

Both modes produce a Google Doc and a PDF named `Your Name Resume 2025 (Company Name)` in the template's Drive folder. Bullet text is never rewritten. The user asked for this explicitly, and the original 10 bullets stay the source of truth.

## Files

- `Code.gs`: everything. The sidebar HTML/JS is a template string inside `showSidebar()`, with no separate `.html` file.
- `appsscript.json`: no custom manifest was confirmed. ChatGPT proposed this one (not yet tested):

```json
{
  "timeZone": "America/New_York",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/documents",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/script.container.ui",
    "https://www.googleapis.com/auth/script.external_request"
  ]
}
```

## Setup and use

1. In the template doc, open Extensions → Apps Script, paste the code into `Code.gs` and save. Reload the doc.
2. Select the 10 project bullets (not the "Key projects:" heading) and choose **Set Key Projects Range (one-time)**. This saves the named range `KEY_PROJECTS`.
3. Choose **Create Resume (Auto / Manual)**, enter the company and the job URL or description (Auto) or tick 6 bullets (Manual), then authorize when prompted.

Only the simple `onOpen()` trigger is used. Each template needs its own copy of the script and its own `KEY_PROJECTS` range.

## Services

`DocumentApp` (editing, named range, menu/sidebar), `DriveApp` (copy, placement, PDF), `UrlFetchApp` (job URL fetch). No AI API or API key.

## Known issues

- **Scoring bug:** `jt.includes(k) || n.includes(k)` means the job text adds the same points to every bullet, so Auto mode effectively ignores the job. It should be `&&`.
- **URL fetching:** JavaScript-rendered or bot-protected job boards return little useful text. If the fetch throws, the URL string itself is used as the "job text".
- **Swallowed errors:** exceptions are silently ignored when deleting the original bullets and when moving files.
- **No one-page check:** this was discussed and deferred, so the output can spill past one page.
- **Single template only:** the script works on the active bound doc, with no template URL/ID input.
- **Download problems:** some browsers had trouble downloading the output files in the past. Drive generation itself works.
- **Past problems, fixed in v1.1:** `Child index (-1)` errors and bullets landing at the end of the doc (fixed by detecting the label and using an anchor paragraph), duplicate or extra bullets (fixed by deleting the originals by reference), invalid regex flags, and `getUi()` failing outside the bound-doc context.

## Ideas not yet implemented

1. Support several templates via a template URL/ID field.
2. Better job-text extraction, and optionally an LLM to rank (not rewrite) bullets.
3. Pre-check the Auto top 6 in Manual mode.
4. Batch generation for several job postings.
5. Spacing safeguards and a one-page check.
6. GitHub publication: separate `Sidebar.html`, documented manifest/scopes, setup docs, and regression tests for bullet placement, count, order, formatting and duplicates.
7. Validation, logging, better error reporting, and a check that exactly 6 unique bullets exist before export.

**ChatGPT's recommended next step:** compare against the live Apps Script project, then set up a test copy of the template and confirm the 10→6 replacement works before refactoring.
