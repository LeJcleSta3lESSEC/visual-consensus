# Visual Consensus

**Show your AI what you mean.** Design by agreement, not assumption.

AI coding agents build websites quickly and make design decisions nobody approved. Visual Consensus settles those decisions first: you choose between real designs, it writes down what you agreed, and a check tells you whether the build followed it.

Live demo: https://lejclesta3lessec.github.io/visual-consensus/

## What is here

| Page | What it is |
|---|---|
| `index.html` | Landing page with a live proof and the Atlas teaser |
| `play/` | The playground: Compare, Shape (design and experience modes), Agree |
| `atlas/` | The Living Atlas: the sources behind the suggestions, drawn from `atlas/data/index.json` |
| `method/` | The method, the Avanlieu origin, the offer, technical scope |
| `agent/` | Using it with a coding agent: skill file, worked example, file formats |

Static files, vanilla ES modules, no build step, no dependencies, no network calls from the pages except to their own JSON.

## Run and test

```
npm start                              # serves on http://localhost:4173
npm test                               # engine and Atlas pipeline tests (Node 20+)
```

Browser tests need a real layout engine. With the server running, open `/play/` and run in the console:

```js
(await import('/tests/browser.js')).run()
```

## Main pieces

- `js/engine.js`: pure logic. Packs are validated, sessions are lists of events, state is a replay of them. Agreements, Markdown, DESIGN.md and session files are produced here.
- `packs/`: built-in project packs (`estate`, `shop`) and their catalogue.
- `js/render.js`, `js/render-estate.js`: draw a design from a pack. Imported packs go through an allow-list sanitiser and a shadow root; they cannot run scripts or load outside resources.
- `js/verify.js`: checks a rendered page against an agreement. Pass, fail or unknown; a missing element never passes.
- `tools/vc.mjs`: command-line companion for agents (`validate`, `agreement`, `diff`).
- `tools/atlas/`: the Atlas ingestion pipeline. `node tools/atlas/ingest.mjs` refreshes `atlas/data/`. See its README for sources, terms and the prepared (not enabled) schedule.

## Honest scope

The preference model is a small statistical model with hand-written rules. Options are prepared per pack, not generated. The Atlas pipeline is run by hand; its first reviews were written with an AI agent and await a human reading. The effect on design outcomes has not been measured. The example businesses are fictional.

Fonts are under the SIL Open Font License (see `assets/fonts`).
