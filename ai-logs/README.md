# AI session logs

These are the Claude Code session logs from building Club in One, one JSON object per line (`.jsonl`). They record the conversations, the commands Claude ran, and the files it read and changed. Long sessions are split into numbered parts (`.part01`, `.part02`).

## Cleaned before publication

The logs were cleaned before they were published. Each removed item was replaced with a short placeholder in square brackets that says what was there, such as `[API key removed]` or `[name removed]`. Nothing else in the text was changed, and every line is still valid JSON.

Removed:

- API keys, access tokens, and course access tokens
- Values from `.env` files (Firebase project settings)
- The home folder path, computer username, and repository id in file paths and command output, shown as `[home folder]`, `[username]`, and `[repo id]`
- Account and session identifiers
- Email addresses (made-up `@example.com` test addresses and public service addresses were kept)
- Phone numbers
- The names of real people other than the author, including the caddies used as sample data while testing
- A listing of personal files
- The text of CS 124 course lessons, and a pasted homework problem from another course
- Screenshots and photos that showed real names, email addresses, real rating or pay cards, or course pages, each replaced with `[image removed: …]` and a short description. Photos of the golf course and the club's scorecard were kept.

One session that was not about this project was removed.
