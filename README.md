# Braille Buddy

> Raise the dots, see the letter. A small, accessible way to learn the braille alphabet in English and Greek.

**[Try it live →](https://braille-buddy.krispytech.workers.dev/)**

## What it does

**Braille Buddy teaches the dot patterns of braille. Reading by touch takes practice with real embossed braille, ideally with a braille teacher or a local blindness organisation.**

Home shows your next card, your daily streak and points, with one button to press new cards. From there:

- **Explore:** a six-dot braille cell you can click or type on. Raise dots and the matching English and Greek letters appear straight away.
- **Cards:** a deck of every card in the course (letters, numbers and punctuation, in English or Greek) to flick through with the buttons, arrow keys or a swipe, or jump to from the index. Tap the big card on Home to open it.
- **Lessons:** pick a course (English or Greek) in Settings and work through its lessons, a handful of letters at a time. Each lesson starts by showing its new letters as cards. Then either the game names a letter and you raise its dots, or it shows a cell (and says which dots are raised) and you pick the letter from four choices. Get every letter in a lesson right twice in a row and the next lesson opens. Right answers earn points, playing each day keeps a daily streak, and letters you miss come up more often. No timers, and your progress is saved in your browser.

- **English:** all 26 letters
- **Greek:** the 24 letters, plus 8 common letter pairs (ου, αι, ει, οι, ευ, αυ, υι, ηυ)

## Accessibility

Built to work with a keyboard and a screen reader, not just a mouse:

- **Keyboard:** keys <kbd>1</kbd>–<kbd>6</kbd> toggle the dots, <kbd>Escape</kbd> or <kbd>Backspace</kbd> clears the cell, <kbd>Enter</kbd> checks a practice answer and moves on to the next question
- **Chord typing:** hold <kbd>F</kbd> <kbd>D</kbd> <kbd>S</kbd> (dots 1 2 3) and <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> (dots 4 5 6) together, like a Perkins brailler, and let go to write a whole letter. It works anywhere on a screen with a braille cell, except in a text field. Focus the braille keyboard first if your screen reader takes letter keys for quick navigation: it is a web application, so they reach the page. The Keyboard shortcuts switch in Settings turns the letter and number keys off, for voice control or a clash with your screen reader. On touch-only phones the braille keyboard is tucked behind "Typing on a keyboard?"
- **Phones:** works from 320px wide, with large touch targets, and copes with large text
- **Dots are toggle buttons** that expose their pressed state
- **Results are announced:** after an answer, focus moves to the result, which is read as it arrives, with the next step one Tab away. Hints such as "Raise at least one dot" go to a status region while focus stays put. Greek letters are announced by name ("epsilon iota"), so they make sense even when no Greek voice is installed
- **Announcements are worded** so screen readers pause between sentences instead of running them together
- **Settings** (the gear on Home): enter dots by tapping one big cell or on six brailler keys, three themes (Paper, Ink and High vis, following your system's colour scheme and contrast setting until you choose), and comfort switches for key letters, less motion (following your system's reduced motion setting) and bigger text
- **Keyboard shortcuts can be turned off** in Settings (WCAG 2.1.4), for screen reader and voice control users whom single-character keys clash with
- **Greek text is marked up** with its language
- **An Accessibility page** (Settings, or the link at the foot of Home) states the WCAG 2.2 AA goal, what is built in, known gaps, and a screen reader test table, which is honestly all "Not tested yet" for now. Its content lives in `src/components/Accessibility/content.ts`

## Install it and play offline

Braille Buddy can be installed from the browser (Install app, or Add to Home Screen on iOS) and works fully offline once it has been opened online once. A hand-written service worker (`src/pwa/sw.js`), generated at build time with the exact file list, caches each deploy as one version. An update is picked up the next time the app is opened online, and an open page is never reloaded.

## Player accounts (optional)

Playing never needs an account. Players who want their progress safe, or on more than one device, can sign in from the person button on Home with an emailed 6-digit code (or the link in the same email, which is awkward for screen reader users and in installed apps, hence the code). Progress stays local-first: the game only reads localStorage, and when signed in it is merged with the account's copy and synced through [Supabase](https://supabase.com) (`src/account/`; the merge rules are documented in `src/account/merge.ts`). Settings, theme and course stay on each device. The Supabase code is a separate chunk, loaded only when the Account screen is opened or a session already exists, so other players never download it. A Privacy page says what is stored, and players can delete their account themselves.

The Supabase URL and publishable key are in `.env` (both public by design); without them, accounts are hidden. The database table, row level security and the delete function are in `supabase/migrations/`, with a test to paste into the SQL editor in `supabase/tests/rls_test.sql`. Setting up the Supabase project is described in [docs/supabase-setup.md](docs/supabase-setup.md).

## Adding a language

Each language is one file in `src/courses/`: its letters with their dots, an optional spoken name for screen readers, and its lessons. Copy `english.json`, change it, and the new course appears in Explore and Practice with no code changes. `npm test` checks every course file. The sources the current tables were checked against are in [docs/braille-sources.md](docs/braille-sources.md).

## Tech

React 19 · TypeScript · Vite · Vitest and Testing Library · static assets on Cloudflare Workers

## Run it locally

Needs Node 26 (see `.nvmrc`).

```
nvm use
npm install
npm start
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Other commands

- `npm test` runs the tests
- `npm run lint` checks the code with ESLint
- `npm run build` creates a production build in `build/`

### Editing the daily puzzle words

The daily puzzle's word lists live in `src/daily/words.en.dat` and `words.el.dat`, lightly scrambled (XOR plus base64) so the answers aren't spoiled by reading the repo or the built JavaScript. This is only a guard against casual spoilers, not security; a leaderboard would need the server to hand out the words. Order matters, since it decides each day's word, so only append to the end of a list.

```sh
npm run words:show -- en > /tmp/en.txt      # print the list, one word per line (en or el)
# edit /tmp/en.txt, then:
npm run words:encode -- en /tmp/en.txt      # rewrite src/daily/words.en.dat
```

Keep the plain text file out of the repo, and update the length and fingerprint in `src/daily/wordCodec.test.ts` when you change a list on purpose.

## Deploying

The production build in `build/` is served as static assets by Cloudflare Workers (see `wrangler.jsonc`), e.g. `npm run build && npx wrangler deploy`.

## Feedback

Spotted a wrong letter or an accessibility problem? Please open an issue.
