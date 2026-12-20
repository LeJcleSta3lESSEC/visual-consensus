# Visual Consensus

Design by agreement, not assumption. Compare real alternatives, settle what you want, sign it off, then let a coding agent build it.

**Try it:** https://lejclesta3lessec.github.io/visual-consensus/

This repository holds the public demo: a working session for one example, a real estate website with three possible objectives. It is a static site with no build step, no dependencies and no tracking.

## What is real and what isn't

| | |
|---|---|
| Works | Adaptive comparisons, a guess before every pick, verdicts and notes on single elements, conflict warnings, a design agreement exported as text or JSON, and a check that reads a rendered page back |
| Simulated | The coding agent in the final check. It changes two decisions at random |
| Not built | Alternatives for your own project, a large reference library, reading or fixing an existing website |

No AI model runs in the demo. The rules in `js/knowledge.js` are written by hand, and each one states its basis. Most are our own judgement and have not been tested.

## How it fits together

- `js/knowledge.js`: 8 decisions, 28 options, 3 objectives, the reason and basis for each recommendation, and the rules for choices that clash.
- `js/engine.js`: the preference model, pair selection, conflicts, and the exported agreement.
- `js/mock.js`: draws a small website from any set of decisions, and reads the decisions back from a rendered page.
- `js/app.js`: the session interface.

## Run and test

```
npm start        # serves http://localhost:4173 (needs Python)
npm test         # engine tests (needs Node 20 or later)
```

Two browser tests run from the console of the served page:

```js
(await import('/tests/run-session.js')).default()      // plays whole sessions by clicking
(await import('/tests/inspect-browser.js')).default()  // draws random designs and reads them back
```

## Deploy

Every push to `main` is published by GitHub Pages from the root of the repository. Any static host works the same way: serve this folder as it is.

## Credits

Fonts are under the SIL Open Font License (see `assets/fonts`): Anek Latin, Bodoni Moda, Hanken Grotesk and Sofia Sans Extra Condensed. The pictures are computer-generated and belong to Avanlieu; they aren't licensed for reuse. The agency and homes in the demo are fictional.
