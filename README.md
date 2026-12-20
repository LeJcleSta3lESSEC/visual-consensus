# Visual Consensus

**Design by agreement, not assumption.**

AI coding agents build websites quickly and make design decisions nobody approved. Visual Consensus settles those decisions first. You compare working designs, it learns what you prefer, and your coding agent gets a signed, checkable agreement to build from.

**Try a session:** https://lejclesta3lessec.github.io/visual-consensus/

## What it does

**Agree.** Adaptive paired comparisons, verdicts and notes on single elements, and warnings when choices conflict with each other or with the business goal. The result exports as text or JSON.

**Know.** Recommendations that depend on the goal. The real estate layer covers 3 goals, 8 decisions and 28 options, and every recommendation states its reason and what that reason rests on.

**Fix.** A check that reads a rendered page (elements, computed styles, layout) and names each decision that wasn't followed. Automated correction is the direction for this layer.

## The agreement

Each decision records what was chosen, why, what was ruled out, any note, and how to check it:

```json
{
  "id": "nav",
  "choice": "full",
  "label": "Every link visible",
  "state": "agreed",
  "reason": "Visible links get used more. …",
  "basis": "Measured in a published study",
  "rejected": ["Name and a menu"],
  "note": null,
  "check": "At least five links are visible in the bar on desktop."
}
```

The full file also carries the objective, exact fonts and colours, tensions the client accepted, and what must keep working.

## Technical scope

- The session is a static site: a small preference model and hand-written rules in the browser. It makes no AI model calls and has no dependencies, build step or tracking.
- Knowledge is hand-written for one industry. Alternatives come from 28 prepared options.
- The coding agent in the final check is simulated by a script. The inspection is real, but reads only pages the demo generates. Inspecting other websites and automated correction aren't implemented.
- The effect on design outcomes hasn't been measured. A pilot will compare it with plain prompting.

## Code

- `js/knowledge.js`: decisions, options, goals, the reason and basis for each recommendation, and conflict rules.
- `js/engine.js`: the preference model, pair selection, conflicts and the exported agreement.
- `js/mock.js`: draws a website from any set of decisions, and reads the decisions back from a rendered page.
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
