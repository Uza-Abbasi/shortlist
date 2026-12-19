# Shortlist

[![Tests](https://github.com/Uza-Abbasi/shortlist/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Uza-Abbasi/shortlist/actions/workflows/test.yml)

Tailor your Google Docs resume to a job posting. An AI chatbot suggests which jobs and bullets to keep, rewrite or remove; you approve every change. Shortlist then writes a tailored copy (a Google Doc and a PDF). Your original resume is never changed.

![Demo: Shortlist opens from the resume, the job posting is pasted, a chatbot suggests changes, each one is accepted or rejected, a gap note becomes a new bullet, and Shortlist writes the tailored Doc](docs/images/demo.gif)

<sub>A made-up resume, start to finish (also as a [video](docs/demo.mp4)). The dialogs are Shortlist's own; the document and chatbot windows are simplified stand-ins.</sub>

It works by copy and paste with an AI chatbot like ChatGPT, Claude or Gemini (tested with free ChatGPT, even signed out). No API key, no code editor. If you'd rather click once, add a free Gemini key and Shortlist asks Gemini for you.

> **Beta.** The copy-paste flow is tested end to end. Gemini mode is new, and Google is refusing some new keys right now: see [Troubleshooting](#troubleshooting). Please [open an issue](../../issues) if something goes wrong.

## Install

1. **[Make a copy of the Shortlist doc](https://docs.google.com/document/d/1xf9xKEhUfWrHXQ-kYU48MFnSO1lN80l9q_Qe668oW-E/copy)** and click **Make a copy**. Google notes that the attached Apps Script is copied too: that's Shortlist, and the copy (script included) is yours, in your own Google Drive.
2. Open your copy. A **Shortlist** menu appears next to *Help* after a few seconds.
3. The first time you click a Shortlist menu item, Google asks for permission (once):
   - *Authorization required* → choose your Google account.
   - *Google hasn't verified this app* → **Advanced** → **Go to Shortlist (unsafe)**. The warning names your own email address, because your copy of the script belongs to you. Nobody else can run it or see your files.
   - Tick **Select all** → **Continue**.
     If you leave a box unticked, Shortlist asks again the next time you use its menu.

### What the permissions are for

| Google calls it | Shortlist uses it to |
|---|---|
| See, edit, create, and delete all your Google Docs documents | read your resume and write the tailored copy |
| See, edit, create, and delete all of your Google Drive files | make the copy, save the PDF and create the "Tailored resumes" folder |
| Display and run third-party web content in prompts and sidebars inside Google applications | show Shortlist's own pop-up windows |
| Connect to an external service | only in Gemini mode, to send the prompt to Gemini. Google asks for every permission at once, so it's asked even if you never use Gemini. |

Shortlist never edits your original resume, and in copy-paste mode it sends nothing anywhere. The only text that leaves Google is the prompt you paste into a chatbot yourself. The prompt holds your jobs and bullets, plus your other sections (like Summary, Education and Skills) for context. It leaves out your name and contact lines (including a Contact section), any line with an email, phone number, link, @handle or street address, and anything you marked **Not a job**.

## Set up (once)

**Shortlist → Settings:**

![Shortlist settings: the link to your resume, the jobs the scan found with Always keep and Not a job boxes, and the default level](docs/images/settings.png)

1. **Your resume:** paste the link to your resume (a Google Doc you can edit) and click **Scan resume**. Check the list of jobs it found:
   - **Always keep:** the AI won't suggest removing this job, but its bullets can still change.
   - **Not a job:** Shortlist ignores it and never changes it. Education entries with dates are set aside automatically; untick to include one.
2. **Default level:**
   - *Bullets and whole jobs*: the AI may also suggest removing jobs that don't fit the posting.
   - *Bullets only*: every job stays; only bullets are rewritten or removed.

   You can change it for each application.
3. **File name:** a base name (e.g. "Jordan Lee Resume"), plus the company, role and date if you want them. A preview shows the result.
4. **Output folder:** a "Tailored resumes" folder next to your resume, or any folder you paste a link to.

   ![File name options with a preview, and where to save](docs/images/settings-file-name.png)
5. **AI:** copy-paste with any chatbot (the default), or one click with a free Gemini key. For Gemini, create a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey), paste it, and click **Save key**. The key is kept in your own private script settings, and Shortlist never shows it again. Pick **Fast** (a few seconds) or **Thorough** (can take a minute or more on the free tier). On Google's free tier, Google may use what you send to improve its products.

   ![The AI setting: copy-paste with any chatbot, or one click with a saved Gemini key, Fast or Thorough](docs/images/settings-ai.png)

## Tailor your resume (each application)

**Shortlist → Tailor resume.** The screenshots below use a made-up resume.

1. **The job.** Fill in the company and job title (for the file name), paste the job description, and pick what the AI may suggest: bullets and whole jobs, or bullets only.

   ![Step 1: company, job title, the job description and what the AI may suggest](docs/images/tailor-1-job.png)
2. **Ask your AI.** Click **Copy prompt**, paste it into any chatbot, then copy its whole reply back into Shortlist and click **Check reply**.

   ![Step 2: copy the prompt, paste it into a chatbot, paste its reply back](docs/images/tailor-2-ask.png)

   If the reply can't be read, Shortlist gives you a short message to send the chatbot so it can fix it:

   ![A reply Shortlist couldn't read, with a fix-up message to copy back to the chatbot](docs/images/tailor-fix-up.png)

   In Gemini mode, click **Get suggestions from Gemini** instead and Shortlist goes straight to the review. **Copy prompt instead** is still there, for example when Gemini's free limit is used up.

   Prefer to skip the AI? **Skip the AI and edit by hand** takes you straight to the review screen with every bullet as it is.
3. **Review.** Every suggestion is a card: **Accept**, **Edit** or **Reject** each rewrite; **Remove** or **Keep** each bullet. Nothing changes unless you accept it.

   ![Step 3: suggestions for one job, each with a reason and buttons to accept, edit or reject](docs/images/tailor-3-review.png)

   - **Every rewrite is checked.** Words the AI added are highlighted. A rewrite that adds, changes or drops a number, or makes your role sound bigger, gets a warning to check it's still true.

     ![A rewrite where the AI changed 10 hours to 15 hours, with two warnings about the number](docs/images/review-rewrite.png)
   - **Whole jobs.** With *Bullets and whole jobs*, the AI can suggest removing a job that doesn't fit the posting. Choose **Remove job** or **Keep job**.

     ![The AI suggests removing an old internship, with Remove job and Keep job buttons](docs/images/review-job-removal.png)
   - **Need it shorter?** The AI ranks what to cut first for this posting, with a **Remove** button for each.

     ![A ranked list of bullets to cut first, each with a Remove button](docs/images/review-cut-first.png)
   - **Missing something the posting asks for?** Shortlist lists what the posting wants that your resume doesn't show. If you have that experience, click **Add a note** under it, write a rough note ("I wrote dbt models for our usage report") and click **Update suggestions**. Paste the new prompt into your chatbot (in Gemini mode, Shortlist asks Gemini again for you). The AI suggests new bullets from your notes, under the job that fits best.

     ![Gaps between the posting and the resume, with a note typed under dbt experience](docs/images/review-gap-notes.png)

     You accept, edit or reject each new bullet, like any other suggestion. Your own edits and anything you removed by hand stay, and your choices on the AI's suggestions stay when the same suggestion comes back. Notes are for this application only.

     ![A suggested new bullet written from the note, with Accept, Edit and Reject](docs/images/review-add.png)
4. **Generate Doc and PDF.** Shortlist makes a tailored copy and a PDF in your output folder. Links open the Doc, the PDF and the folder, each in a new tab.

   ![Step 4: the tailored resume is ready, with links to the Google Doc, the PDF and the folder](docs/images/tailor-4-done.png)

**Check the Doc before you send it.** Removing bullets can shift page breaks and spacing.

**Bold and italic text in rewritten bullets.** A rewritten bullet takes the look of most of the original bullet, but bold, italic or links on *part* of the bullet are lost. The review screen tells you when this happens. Add the emphasis back in the tailored Doc by hand, or ask your chatbot which words to bold.

## What's in the beta

Works now:
- Settings with resume scan, Always keep / Not a job, default level, file name options and output folder.
- The copy-paste flow with any chatbot, with a fix-up message for unreadable replies, or one click with a free Gemini key.
- The review screen: rewrites, bullet and job removals, flags for numbers and stronger claims, added-word highlights, warnings and the cut-first list.
- Gap notes, with new bullets suggested from your notes.
- Edit by hand, without an AI.
- A tailored Google Doc and PDF, with duplicate names numbered "(2)", "(3)"…

## Known limits

- **Table-based resumes:** when Shortlist removes lines from a table (many Google templates use one for layout), rows lose any minimum height the template set, so they shrink to fit what's left.
- **A line right under a job's last bullet,** like "Tools: Excel, SQL", stays with that job and is removed with it. With no blank line before the next job, Shortlist keeps it with the job above when it looks like "Tools: …" or is plain text above a bold company line. Otherwise it's read as part of the next job's title, which you'll see in Settings and on the review screen. A blank line between jobs avoids this.
- **Headings and sub-bullets stay.** Removing every job under a heading leaves the heading; removing a bullet leaves any sub-bullets under it. Remove those in the Doc.
- **A summary with no heading above it** is treated like your name and contact lines and isn't sent. Give it a heading like "Summary" if you want the AI to see it.

## If the scan finds nothing

Shortlist finds a job by a line with a **date range**, with bullets or short paragraphs under it. If a job is missing:

- **Use a date range,** not a single year: "2021 – Present", "Jan 2021 - Mar 2023", "06/2019 – 08/2020", "Summer 2022" all work. "2021" alone doesn't.
- **Put the dates on the job's line,** or on the line just above or below the company and title.
- **Replace template placeholders** like "MONTH 20XX" with real dates.
- **Text boxes, headers and footers aren't read.** Shortlist reads the main page and tables.
- **Something that isn't a job was picked up?** Tick **Not a job** for it in Settings.

## Troubleshooting

- **Work or school Google account:** some admins block unverified scripts. Use a personal Gmail account instead.
- **Several Google accounts signed in to one browser:** Apps Script pop-ups sometimes fail to open. Use a browser profile or a private window signed in to just one account.
- **"Your resume changed while you were reviewing":** you edited the original resume after starting. Nothing was created; start Tailor resume again.
- **Gemini key refused:** new keys from AI Studio start with "AQ.", and in December 2026 Google often refuses them with the error `ACCESS_TOKEN_TYPE_UNSUPPORTED`. Many developers have reported this, and it isn't something Shortlist can fix. Until Google does, use **Copy prompt**: you can still paste it into Gemini at gemini.google.com. Older keys that start with "AIza" still work.

## Development

Shortlist is plain Google Apps Script. The pure logic (parser, prompt, reply checker, file names, edit plan) is tested in Node:

```bash
npm test
```

Tests need Node 20 or later and no other dependencies. To push changes to your own copy, use [clasp](https://github.com/google/clasp) with `rootDir` set to `src`.

The screenshots in `docs/images` come from the made-up resume in `tests/`. After changing a dialog, run `npm run check-dialogs` (it clicks through the Tailor and Settings dialogs and checks what they show), then retake the screenshots with `npm run screenshots`. Both need Google Chrome and Node 22 or later; set `CHROME` to Chrome's path if it isn't in the usual macOS place. `npm run demo` re-records the demo GIF and video the same way; it also needs macOS with Xcode's command line tools, which encode the video. The design is in [`docs/superpowers/specs/2026-12-18-shortlist-design.md`](docs/superpowers/specs/2026-12-18-shortlist-design.md).

## License

[MIT](LICENSE)
