# The AI coach

Status: approved by Eli on 2026-12-24 ("Build the AI coach").

## Intent

Help a student who is stuck on their robot think it through, the way a good coach
would: ask what they see, explain one idea, suggest one test, point to a worksheet.

## Rules it has to keep

- VEX's Student-Centered Policy lets AI explain and teach. AI may not write a
  team's code or their engineering notebook, and ideas from it must be credited.
- Readers are mostly Grades 5 to 8. It says it is an AI, asks for no names, and
  stays on robots and teams.
- The site saves no chats. The browser tab holds the chat until it is closed.
- Worksheet answers are never sent to it.
- It is not given the book's chapters, only the titles and intros already on the site.

## Design

- `/guide/ask/coach` is the chat. `/guide/ask` links to it and stays free and
  open to everyone, with no AI.
- **Off** until `ANTHROPIC_API_KEY` and `COACH_CODE` are both set and there is
  somewhere to count questions. Off means the link is hidden and the page is a 404.
- **Locked** until someone types the coach's code. A right answer earns a signed
  cookie for 30 days. Changing the code cancels them all.
- One request to Claude per question (`claude-opus-5-6`, medium effort, streamed),
  carrying the chat so far as text. No tools, no web access.
- The answer is shown as plain text. "Worksheet C" and "Chapter 7" become links by
  matching the site's own lists, so the AI can never put a web address on the page.
- A refused answer is taken off the screen, and the student is sent to their coach.

## Cost limits

- `COACH_DAILY_LIMIT` questions a day for the whole site, 50 when unset, counted in
  Postgres (`0008_coach_usage.sql`: a date and a number, nothing about who asked).
  If the count cannot be read, the question is not sent.
- At most 1,500 characters a question, 20 questions a chat, 6,000 tokens an answer.
- A monthly spend limit in the Claude Console is the hard stop.

## Not included

Accounts, saved chats, photos, a teacher's view of chats, more than one code.

## Approaches

- **One Messages API request per question. Chosen:** nothing kept on our side.
- **Managed Agents.** Keeps session history until deleted, which breaks "no saved chats".
- **Open to everyone.** Strangers and bots could spend the credit, and no adult is involved.
