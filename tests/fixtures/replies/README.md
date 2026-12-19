# Real chatbot replies

Each file is a real reply to `../prompts/fictional-level2.txt`: the prompt Shortlist builds for the fictional resume (`../fictional-resume.md`) and job posting (`../job-posting.txt`) at level 2, with no notes. They were captured on 2026-12-19. Each was copied with the chat app's own Copy button and saved exactly as copied.

| File | Chatbot | Account and model | How it was copied |
|---|---|---|---|
| `chatgpt.txt` | ChatGPT (chatgpt.com) | Not signed in (free) | "Copy response" button. The text comes out as one line, with the lines joined by spaces. |
| `claude.txt` | Claude (claude.ai) | Paid account, Opus 5.5 | "Copy" button under the reply. The pasted prompt became a "Pasted" attachment, as any long paste does there. |
| `gemini.txt` | Gemini (gemini.google.com) | Paid account, Chat mode | "Copy" button under the reply. This time there was no ```` ```json ```` fence (the checker's own tests cover fences). |

All three followed the reply format: every bullet ID appeared exactly once, with no extra text around the JSON. ChatGPT marked three bullets as rewrites but repeated them word for word; the checker counts those as keeps. With the BACKGROUND block in the prompt, none of them called the degree a gap.

`../../replies.test.js` checks that the checker reads each reply with no warnings. If the prompt changes, the test's prompt fingerprint no longer matches. Send the new prompt to all three chatbots again and replace these files.
