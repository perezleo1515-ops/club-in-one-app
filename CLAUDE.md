# Club in One

An "all-in-one" country club app, built so any club can use it. Butterfield Country Club is the first club.

## Project

- **Vision:** It started by digitizing the caddie rating system from the owner's summer caddie job. Golfers rate their caddie on their phone after a round (Excellent +3, Good +2, Fair −2, Poor −5, plus improvement checkboxes), and a leaderboard in the caddie shack shows weekly and year-to-date points. This replaces paper cards, manual Excel entry, and printed bulletin-board sheets. Caddies can view the leaderboard but must never be able to influence their own ratings.
- **Bigger picture (2026-11-23, in the owner's words):** "I want this app to be an "all-in-one" Butterfield experience." "I didn't realize that adding these high-level features would affect the foundation of how the app is structured. Caddie ratings is just one "tab" with a "tab" I want my app to have." "I want to make sure I have the foundation for an app done right that can add lots of different features, even if they have nothing to do with golf. For example, a feature could be setting a dinner reservation."
- **Name and reach (2026-11-30):** the app is called **Club in One** (from "all-in-one" and "hole-in-one"). "Remember, butterfield is just one version of this app. I want other country clubs to be able to use it too." Build every feature so another club could use it: club-specific details (name, colors, photos, course, rules, rates) belong in that club's settings or data, never written into the features themselves. Butterfield is the first club.
- **Platform:** Web app (TypeScript + React + Vite), so golfers' phones and a screen in the caddie shack can all open it from a link. Data, sign-in, and hosting are on Firebase (Firestore, Google sign-in, Firebase Hosting); who can read and write what is enforced in `firestore.rules`.
- **Current milestone:** Milestone 3 (accounts and roles). Google sign-in, caddie master approval, and per-role screens are live at https://bcc-rating-system.web.app; member and caddie accounts checked with real accounts; rating edits and roster editing done; caddie requests with in-app notifications done; Course tab with the three nines and today's official done (hole descriptions still need real text); returning caddies' numbers at sign-up published but not yet tried; still to do: last year's list. After that, the app grows past caddie ratings (see Next in PLAN.md). Milestones 1 and 2 are done.

## Commands

See `README.md` for setup, Firebase settings (`.env.local`, git-ignored), and deploying.

- `npm run dev`: run locally at http://localhost:5173
- `npm run build`: type-check and build
- `npm run lint`: ESLint
- `npm test`: unit and screen tests (Vitest)
- `npm run test:rules`: database rule tests against the Firestore emulator (needs Java 11+)
- `npm run test:e2e`: browser tests (Playwright) with made-up people against the local auth and Firestore emulators (needs Java and Chrome)
- `npm run test:mutation`: mutation check of the rule code (Stryker, about half an hour)
- `npm run build && npx firebase deploy`: publish the app and the database rules

## Keeping PLAN.md

`PLAN.md` is the project's running plan and history, and Claude keeps it. Read it at the start of every session. Update it whenever something below changes, and before committing, so a reader who never saw the conversation can follow the project from it.

- **The app:** what it does, who it is for, and why.
- **Done:** features that work, newest last, one line each.
- **Next:** what to build next, in order.
- **Decisions:** each significant choice with the reason and the alternatives considered. Record the owner's reasoning in their terms, not only Claude's.
- **Problems:** bugs or obstacles that took real effort, what caused them, and how they were resolved.

Keep entries short and dated. Do not invent progress or reasons the owner did not give; if a reason is unclear, ask.

## Working Preferences

- **Collaboration style:** Conversational. Claude does most of the coding; the owner guides direction and reviews results.
- **Standing corrections:**
  - "I want you to tell me when a big change is made that could have great affects down the line, not have me double check every change you make." (2026-11-23) Claude tests every change itself (automated tests, the rule tests, and looking at the screens in a browser) and says what it checked. Claude asks the owner to try a change only when it changes who can see or do what, changes how stored data is shaped, changes how people use the app day to day, or is hard to undo once published.
  - "One general thing about the app that I get the sense you aren't understanding: every Rat should have an account." (2026-11-28) Like every caddie, every Rat signs up and is approved; Rats on the roster without an account are only test data. Features never need a path for Rats (or caddies) without accounts.
  - "I am not the caddie master. I have needed to sign in as 'a caddie master' for testing purposes, but that is not my job." (2026-11-23) The club's own caddie master and golf pro run the app; nothing routine should need the owner.
  - "The caddie master shouldn't be the one controling the rest of the staff at the club. Their job is to take care of the caddies." (2026-12-06) The caddie master manages caddies and Rats only. Members are approved by the membership office; club staff, golf pros, and caddie masters are managed by the Club manager. New features must not route non-caddie decisions through the caddie master.
- **Explaining:** Explain higher-level topics, like how the database stops a seating from being overbooked or the logic behind the rules, when it helps understanding. Don't explain everything that gets built. Very occasionally, ask a follow-up question about something explained.
- **Before building a feature,** agree on how we'll know it works: what to do in the app and what should appear.
- **When something is reported broken,** ask what was seen (what was done, what was expected, what happened) and test the diagnosis against that.
- **When Claude makes a choice nobody asked for,** say so in a sentence so it can be overruled.

## Git

- Commit when something works (builds and passes its tests), then push so the remote always has the latest working version.
- Each commit is one logical change, with a message that explains why.
- Update `PLAN.md` and save (commit and push) at the end of a session, even if something is unfinished; say what is unfinished in the commit message and under Next.
- Never force-push, rewrite history, or delete branches. Never commit secrets (`.env*` files, keys, tokens) or build output.

## Code Quality

- Follow standard TypeScript/React style and the project's Prettier and ESLint settings. Treat warnings as bugs; fix the cause rather than suppressing them.
- Descriptive names (`RecipeDetail`, not `Screen2`). Remove dead code and unused imports; no `TODO`s that won't get done.
- Extract a helper when the same five or more lines repeat; don't over-abstract.

## Testing

- Build and run the tests before committing; check that existing features still work, not only the new one.
- Test user-facing behavior, and add a regression test with each bug fix.
- Changes to who can read or write data get rule tests (`rules/`); full flows get browser tests (`e2e/`).

## Usability

- Every screen handles loading, empty, populated, and error states.
- Every action gives visible feedback; errors say what went wrong and what to try.
- Keep navigation consistent, text readable, and controls easy to tap on a phone; check the shack screen at TV size.
- A first-time user should be able to use each screen without being told how.

## Security

- No secrets in source code; Firebase settings live in `.env.local`.
- Validate input; use HTTPS; don't log personal data.
- The database rules, not the screens, are what protect the data.
