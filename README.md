# Club in One

Club in One is a phone-friendly web app for a country club's members, caddies, and staff. After a round, golfers rate their caddie on a card drawn like the club's paper one. A leaderboard in the caddie shack then shows every caddie's weekly and season points, replacing paper cards, a spreadsheet, and printouts on a bulletin board. Any club can use it; Butterfield Country Club is the first.

<img src="docs/screenshots/rating-card.png" alt="The rating card on a phone: the Butterfield header, then a mint card titled Confidential Caddy Rating with date and caddy number boxes and the four ratings" width="300">

## Try it

The live app is at https://bcc-rating-system.web.app. It needs a Google account that the club has approved.

To look around without an account, run it from the code (below) without Firebase settings. It opens signed in as a test caddie master, uses a made-up sample roster, and keeps everything in that browser.

## Run it from the code

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

To use a shared database, copy `.env.example` to `.env.local` and fill in your Firebase web app's settings (Firebase console → Project settings → Your apps). `.env.local` stays out of git. The rules in `firestore.rules` decide who can read and write what.

Tests:

```bash
npm test
```

```bash
npm run test:rules
```

```bash
npm run test:e2e
```

`npm test` runs the unit and screen tests. `test:rules` runs the database rule tests and needs Java 11 or newer. `test:e2e` runs browser tests against Firebase's local emulators and needs Java and Google Chrome.

To publish your own copy to Firebase Hosting:

```bash
npm run build && npx firebase deploy
```

A new club's first Club manager is set by hand: they sign in, then in the Firebase console you change their `role` in the `users` collection to `manager`. From then on, everyone else is approved in the app. Club details (name, colors, photos) live in `src/club.ts`.

## Built with

TypeScript, React, and Vite, with Firebase for the database (Firestore), Google sign-in, and hosting. Tests use Vitest, Testing Library, Playwright, and the Firebase emulators.

## How it was built

I built Club in One by directing [Claude Code](https://claude.com/claude-code). I decided what the app should do and checked the results, and Claude Code wrote the code. The [`ai-logs`](ai-logs/) folder holds the session logs as the record of how it was built. They were cleaned before publication; see [`ai-logs/README.md`](ai-logs/README.md).

## License

MIT. See [LICENSE](LICENSE).
