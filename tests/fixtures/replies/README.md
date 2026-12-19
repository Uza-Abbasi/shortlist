# Real chatbot replies

Each file is a real reply to `../prompts/fictional-level2.txt`: the prompt Shortlist builds for the fictional resume (`../fictional-resume.md`) and job posting (`../job-posting.txt`) at level 2, with no notes. They were captured on 2026-12-18. Each was copied with the chat app's own Copy button and saved exactly as copied.

| File | Chatbot | Account and model | How it was copied |
|---|---|---|---|
| `chatgpt.txt` | ChatGPT (chatgpt.com) | Not signed in (free) | "Copy response" button. The text comes out as one line, with the lines joined by spaces. |
| `claude.txt` | Claude (claude.ai) | Paid account, Opus 5.5 | "Copy" button under the reply |
| `gemini.txt` | Gemini (gemini.google.com) | Paid account, Chat mode | "Copy" button under the reply. This keeps the ```` ```json ```` fence. |

All three followed the reply format: every bullet ID appeared exactly once, with no extra text around the JSON apart from Gemini's fence.

After these replies were copied, the place names in the fictional resume and the job posting were changed, and the prompt fingerprint was updated to match. Nothing else in the prompt changed, and no reply mentions a place, so the replies were kept.

Later, a BACKGROUND block (the resume's summary, education and skills, for context) was added to the prompt and the fingerprint was updated again. These replies answered the prompt without it. They still test reading and checking, and will be captured again.

`../../replies.test.js` checks that the checker reads each reply with no warnings. If the prompt changes, the test's prompt fingerprint no longer matches. Send the new prompt to all three chatbots again and replace these files.
