# Phase 1 risk checks — findings

Results of the checks in design §12, run on 2026-12-18 in "Shortlist (dev)".

## S1 Clipboard inside dialogs

- **Method A, the browser clipboard API (`navigator.clipboard`):** not available. The dialog showed "Not available in this window", because Apps Script dialogs run in a sandboxed frame without clipboard access.
- **Method B, select a textarea + `document.execCommand('copy')`:** works. The text pasted correctly.

**Decision for T3.3:** Copy prompt selects the prompt in a textarea and uses `execCommand('copy')`. `execCommand` is deprecated, so if it ever returns `false`, the dialog keeps the text selected and shows "Press Cmd+C (Ctrl+C) to copy". Don't use `navigator.clipboard`.

## S2 Real resume layouts

_Pending._

## S3 Keeping formatting when text is replaced

_Pending._

## S4 Gemini free tier

Docs research (2026-12-18). ai.google.dev now redirects to aistudio.google.com/docs:

- **Models:** `gemini-3.8-flash` is listed as stable and free ("Free of charge" for input and output). `gemini-3.5-flash-lite` is described as the fastest and most cost-effective, but its free-tier status wasn't confirmed.
- **Free-tier data use:** "Content used to improve our products". Paid tier: content not used.
- **Rate limits:** not listed per model on the docs page. They're shown per project at aistudio.google.com/rate-limit and apply per project, not per key. Daily quotas reset at midnight Pacific time.
- **Structured output:** the docs page shows only the newer Interactions API (`response_format`). The `generateContent` format wasn't confirmed, so the live test tries three request shapes.

Live test: _pending._
