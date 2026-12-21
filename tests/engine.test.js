import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../js/engine.js';

const load = id => JSON.parse(fs.readFileSync(new URL(`../packs/${id}.json`, import.meta.url), 'utf8'));
const PACKS = fs.readdirSync(new URL('../packs/', import.meta.url)).filter(f => f.endsWith('.json') && f !== 'index.json').map(f => load(f.slice(0, -5)));
const estate = PACKS.find(p => p.id === 'estate');
const play = (pack, s, ev) => { const r = E.act(pack, s, ev); assert.equal(r.refused, null, r.refused); return r.state; };
const agreeAll = (pack, s, spec) => { let st; for (const d of pack.dimensions) st = play(pack, s, { t: 'keep', d: d.id, o: spec[d.id] }); return st; };

for (const pack of PACKS) {
  const O = pack.objectives, D = pack.dimensions;

  test(`[${pack.id}] the pack is valid`, () => assert.deepEqual(E.validatePack(pack, { builtin: true }), []));

  test(`[${pack.id}] every objective recommends something different`, () => {
    const specs = O.map(o => E.recommended(pack, o.id));
    for (const [i, a] of specs.entries()) for (const b of specs.slice(i + 1))
      assert.ok(D.filter(d => a[d.id] !== b[d.id]).length >= Math.ceil(D.length / 2));
  });

  test(`[${pack.id}] recommendations never contradict each other or their objective`, () => {
    for (const o of O) assert.deepEqual(E.conflicts(E.replay(pack, E.newSession(pack, o.id, 1))), []);
  });

  test(`[${pack.id}] clash rules and their fixes resolve the clash`, () => {
    for (const c of pack.clashes || []) {
      for (const m of [c.when, c.fix]) for (const [d, o] of Object.entries(m)) assert.ok(E.opt(pack, d, o));
      assert.ok(Object.entries(c.fix).some(([d, o]) => d in c.when && c.when[d] !== o), `${c.id}: the fix must change one side`);
    }
  });

  test(`[${pack.id}] a pair differs exactly where it says it does; discovery covers everything, then one change at a time`, () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = E.newSession(pack, O[seed % O.length].id, seed); let st = E.replay(pack, s), n = 0;
      while (!E.explored(st)) {
        const p = E.nextPair(st);
        assert.equal(p.mode, 'discover');
        assert.deepEqual(D.filter(d => p.a[d.id] !== p.b[d.id]).map(d => d.id), p.varied);
        st = play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: ['a', 'b', 'none', 'unsure'][(seed + n) % 4], guess: p.guess });
        assert.ok(++n <= D.length, 'discovery ends');
      }
      const r = E.nextPair(st);
      assert.equal(r.mode, 'refine'); assert.equal(r.varied.length, 1);
    }
  });

  test(`[${pack.id}] the same seed and events always give the same state and the same next pair`, () => {
    const run = () => {
      const s = E.newSession(pack, O[0].id, 4242); let st = E.replay(pack, s);
      for (let i = 0; i < 7; i++) { const p = E.nextPair(st); st = play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: i % 2 ? 'a' : 'b', guess: p.guess }); }
      return { s, st };
    };
    const one = run(), two = run();
    assert.deepEqual(one.s.events, two.s.events);
    assert.deepEqual(E.nextPair(one.st), E.nextPair(E.replay(pack, JSON.parse(JSON.stringify(two.s)))));
    assert.deepEqual(E.agreement(one.st, { now: 'x' }), E.agreement(two.st, { now: 'x' }));
  });

  test(`[${pack.id}] undo and redo restore exactly`, () => {
    const s = E.newSession(pack, O[0].id, 9); let st = E.replay(pack, s);
    const snap = () => JSON.stringify(E.agreement(E.replay(pack, s), { now: 'x' }));
    const p = E.nextPair(st); play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: 'a', guess: p.guess });
    const afterPick = snap();
    const c = pack.controls?.[0];
    if (c) play(pack, s, { t: 'set', c: c.id, v: c.max });
    play(pack, s, { t: 'reject', d: D[1].id, o: D[1].options[0].id });
    const afterAll = snap();
    E.undo(pack, s); if (c) E.undo(pack, s);
    assert.equal(snap(), afterPick);
    E.redo(pack, s); if (c) E.redo(pack, s);
    assert.equal(snap(), afterAll);
    while (E.canUndo(s)) E.undo(pack, s);
    assert.equal(s.events.length, 1, 'the start cannot be undone');
    E.redo(pack, s); play(pack, s, { t: 'note', d: D[0].id, text: 'hello' });
    assert.equal(E.canRedo(s), false, 'a new action clears redo');
  });

  test(`[${pack.id}] rejected options stay out until restored, and the last one cannot be rejected`, () => {
    const s = E.newSession(pack, O[0].id, 7), d = D[2], out = d.options[0].id;
    let st = play(pack, s, { t: 'reject', d: d.id, o: out });
    for (let r = 0; r < 12; r++) {
      const p = E.nextPair(st); if (!p) break;
      assert.ok(p.a[d.id] !== out && p.b[d.id] !== out);
      st = play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: r % 3 ? 'a' : 'none', guess: p.guess });
      if (r === 5) st = play(pack, s, { t: 'different', dims: [d.id] });
    }
    assert.ok(E.currentSpec(st)[d.id] !== out);
    for (const o of d.options.slice(1, -1)) st = play(pack, s, { t: 'reject', d: d.id, o: o.id });
    const last = E.act(pack, s, { t: 'reject', d: d.id, o: d.options.at(-1).id });
    assert.match(last.refused, /last option/);
    st = play(pack, s, { t: 'restore', d: d.id, o: out });
    assert.ok(E.odds(st, d.id).find(x => x.id === out).p > 0);
  });

  test(`[${pack.id}] a locked decision survives comparisons, fixes, "something different" and a goal change`, () => {
    const s = E.newSession(pack, O[0].id, 3), d = D[0];
    let st = play(pack, s, { t: 'keep', d: d.id, o: d.options[1].id });
    st = play(pack, s, { t: 'lock', d: d.id });
    assert.equal(E.status(st, d.id), 'locked');
    for (let r = 0; r < 6; r++) { const p = E.nextPair(st); if (!p) break; assert.ok(!p.varied.includes(d.id)); st = play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: 'b', guess: p.guess }); }
    st = play(pack, s, { t: 'different', dims: D.map(x => x.id) });
    assert.match(E.act(pack, s, { t: 'keep', d: d.id, o: d.options[0].id }).refused, /locked/);
    assert.match(E.act(pack, s, { t: 'reject', d: d.id, o: d.options[1].id }).refused, /locked/);
    assert.match(E.act(pack, s, { t: 'fix', changes: { [d.id]: d.options[0].id } }).refused, /locked/);
    if (O[1]) st = play(pack, s, { t: 'objective', objective: O[1].id });
    assert.equal(E.currentSpec(st)[d.id], d.options[1].id);
    st = play(pack, s, { t: 'unlock', d: d.id });
    assert.equal(E.status(st, d.id), 'agreed');
  });

  test(`[${pack.id}] changing the goal keeps decisions, rejections, values and taste, and drops the signature`, () => {
    if (O.length < 2) return;
    const s = E.newSession(pack, O[0].id, 11); let st = agreeAll(pack, s, E.recommended(pack, O[0].id));
    st = play(pack, s, { t: 'sign' }); assert.equal(E.agreement(st).status, 'approved');
    const taste = [...st.taste];
    st = play(pack, s, { t: 'objective', objective: O[1].id });
    assert.equal(st.signed, false); assert.deepEqual(st.taste, taste);
    assert.deepEqual(E.currentSpec(st), E.recommended(pack, O[0].id), 'what was agreed stays');
    assert.ok(E.conflicts(st).length > 0, 'and the new goal says what now works against it');
    assert.equal(E.agreement(st).status, 'draft');
  });

  test(`[${pack.id}] conflicts are found, accepted ones reach the agreement, and stale ones drop out`, () => {
    for (const c of (pack.clashes || []).filter(x => !x.must)) {
      const o = O.find(ob => { const r = E.recommended(pack, ob.id); return true; });
      const s = E.newSession(pack, o.id, 3); let st = agreeAll(pack, s, { ...E.recommended(pack, o.id), ...c.when });
      const found = E.conflicts(st);
      assert.ok(found.some(x => x.id === c.id), c.id); assert.ok(!E.ready(st));
      for (const x of found) { if (x.must) st = play(pack, s, { t: 'fix', changes: x.fix }); }
      for (const x of E.conflicts(st)) st = play(pack, s, { t: 'override', id: x.id, text: x.text });
      if (!E.conflicts(st, { all: true }).some(x => x.id === c.id)) continue; // fixing a must-clash removed it
      assert.ok(E.ready(st));
      st = play(pack, s, { t: 'sign' });
      const b = E.agreement(st);
      assert.equal(b.status, 'approved'); assert.ok(b.accepted_tensions.includes(c.text));
      st = play(pack, s, { t: 'fix', changes: c.fix });
      assert.ok(!E.agreement(st).accepted_tensions.includes(c.text), 'a tension that no longer applies is dropped');
      assert.equal(E.agreement(st).status, 'draft', 'and any change removes the signature');
    }
  });

  test(`[${pack.id}] an impossible combination cannot be signed`, () => {
    for (const c of (pack.clashes || []).filter(x => x.must)) {
      const s = E.newSession(pack, O[0].id, 5); let st = agreeAll(pack, s, { ...E.recommended(pack, O[0].id), ...c.when });
      for (const x of E.conflicts(st)) st = play(pack, s, { t: 'override', id: x.id, text: x.text });
      assert.ok(!E.ready(st)); assert.match(E.act(pack, s, { t: 'sign' }).refused, /settle/);
    }
  });

  test(`[${pack.id}] slider values are clamped, scoped, exported, and undone`, () => {
    const c = pack.controls?.[0]; if (!c) return;
    const s = E.newSession(pack, O[0].id, 2);
    let st = play(pack, s, { t: 'set', c: c.id, v: c.max + 5 });
    assert.equal(st.values[c.id], c.max);
    st = play(pack, s, { t: 'set', c: c.id, v: c.min, target: c.targets[0] });
    const v = E.agreement(st).values;
    assert.equal(v.length, 2); assert.equal(v[1].target, c.targets[0]); assert.equal(v[1].value, c.min); assert.equal(v[0].css_var, c.css_var);
    assert.match(E.toMarkdown(E.agreement(st)), /## Adjusted values/);
    st = play(pack, s, { t: 'set', c: c.id, v: c.default });
    assert.equal(c.id in st.values, false, 'back at the default means not adjusted');
    assert.ok(E.act(pack, s, { t: 'set', c: 'nope', v: 1 }).refused);
  });

  test(`[${pack.id}] the agreement keeps recommendation and personal preference apart`, () => {
    const s = E.newSession(pack, O[0].id, 21); let st = E.replay(pack, s);
    assert.ok(E.agreement(st).decisions.every(d => d.preference.strength === 'none' && d.preference.id === null), 'nothing is claimed before anyone has chosen');
    const d = D[0], rec = E.recommended(pack, O[0].id)[d.id], other = d.options.find(o => o.id !== rec).id;
    st = play(pack, s, { t: 'keep', d: d.id, o: other });
    const dec = E.agreement(st).decisions[0];
    assert.equal(dec.choice.id, other); assert.equal(dec.recommendation.id, rec); assert.equal(dec.follows_recommendation, false);
    assert.equal(dec.preference.id, other); assert.match(dec.reason, /own preference/);
    assert.match(E.toMarkdown(E.agreement(st)), /Recommended for this objective instead/);
  });

  test(`[${pack.id}] several changes at once count as partial evidence`, () => {
    const s = E.newSession(pack, O[0].id, 5); let st = E.replay(pack, s);
    const p = E.nextPair(st); assert.ok(p.varied.length > 1);
    st = play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: 'a', guess: p.guess });
    for (const d of p.varied) { assert.ok(st.weight[d] < E_LEANING, 'one mixed comparison is not enough to call it leaning'); assert.equal(E.status(st, d), 'open'); }
    const st2 = play(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: 'unsure', guess: p.guess });
    assert.deepEqual(st2.taste, st.taste, '"not sure" teaches nothing');
  });

  test(`[${pack.id}] a session survives export and import, and refuses the wrong pack or a damaged history`, () => {
    const s = E.newSession(pack, O[0].id, 77); let st = agreeAll(pack, s, E.recommended(pack, O[0].id));
    st = play(pack, s, { t: 'note', d: D[0].id, text: 'Keep the name visible' });
    const file = JSON.parse(JSON.stringify(E.exportSession(pack, s)));
    assert.deepEqual(E.agreement(E.replay(pack, E.importSession(file, pack)), { now: 'x' }), E.agreement(st, { now: 'x' }));
    assert.throws(() => E.importSession({ ...file, pack: { id: 'other' } }, pack), /belongs to the pack/);
    assert.throws(() => E.importSession({ ...file, events: [...file.events, { t: 'keep', d: D[0].id, o: 'no-such-option' }] }, pack), /does not fit/);
    assert.throws(() => E.importSession({ ...file, events: [{ t: 'keep', d: D[0].id, o: D[0].options[0].id }] }, pack), /no valid history/);
    assert.throws(() => E.importSession(file.agreement, pack), /agreement/);
    assert.throws(() => E.importSession({ ...file, version: '9.9' }, pack), /version/);
  });

  test(`[${pack.id}] exports say the same thing as the state`, () => {
    const s = E.newSession(pack, O.at(-1).id, 31); let st = agreeAll(pack, s, E.recommended(pack, O.at(-1).id));
    st = play(pack, s, { t: 'reject', d: D[1].id, o: D[1].options.find(o => o.id !== E.currentSpec(st)[D[1].id]).id });
    const b = E.agreement(st), md = E.toMarkdown(b), dm = E.toDesignMd(b), spec = E.currentSpec(st);
    for (const d of D) {
      const name = E.opt(pack, d.id, spec[d.id]).name;
      assert.equal(b.decisions.find(x => x.id === d.id).choice.id, spec[d.id]);
      assert.ok(md.includes(`${d.name}: ${name}`)); assert.ok(dm.includes(`${name}.`));
    }
    assert.match(md, /Ruled out: /); assert.match(dm, /Don't: /);
  });

  // Simulated people with a hidden, random taste. This tests the algorithm, not human outcomes.
  test(`[${pack.id}] the model learns: it beats the objective alone`, () => {
    let learned = 0, prior = 0, n = 0, hits = 0, asked = 0;
    const N = 600, T = pack.traits.length;
    for (let k = 0; k < N; k++) {
      let x = k * 7919 + 13;
      const R = () => (x = (x * 48271) % 2147483647) / 2147483647;
      for (let i = 0; i < 5; i++) R();
      const taste = Array.from({ length: T }, () => R() * 4 - 2), quirk = {};
      const u = (d, o) => E.opt(pack, d, o).traits.reduce((t, v, i) => t + v * taste[i], 0) + (quirk[d + o] ??= R() * .8 - .4);
      const obj = O[k % O.length].id, s = E.newSession(pack, obj, k); let st = E.replay(pack, s);
      for (let r = 0; r < 6; r++) {
        const p = E.nextPair(st), gap = p.varied.reduce((t, d) => t + u(d, p.a[d]) - u(d, p.b[d]), 0), pick = gap > 0 ? 'a' : 'b';
        hits += pick === p.guess; asked++;
        st = E.act(pack, s, { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick, guess: p.guess }).state;
      }
      const spec = E.currentSpec(st), rec = E.recommended(pack, obj);
      for (const d of D) { const top = d.options.reduce((a, b) => u(d.id, b.id) > u(d.id, a.id) ? b : a).id; n++; learned += spec[d.id] === top; prior += rec[d.id] === top; }
    }
    const pc = v => (100 * v).toFixed(0) + '%';
    console.log(`[${pack.id}] simulated people: objective alone matches ${pc(prior / n)} of their choices, six comparisons match ${pc(learned / n)}; guesses right ${pc(hits / asked)}`);
    assert.ok(learned / n > prior / n + .1);
  });
}
const E_LEANING = .6;

test('colour pairs in the real estate pack are readable (WCAG AA)', () => {
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  for (const c of Object.values(estate.tokens.colour)) { assert.ok(cr(c.ground, c.text) >= 4.5); assert.ok(cr(c.action, c.onAction) >= 4.5); }
});

test('a session saved by version 0.1 is carried over', () => {
  const old = { s: { v: 1, objective: 'prestige', seed: 5, agreed: { type: 'didone', nav: 'quiet' }, how: { type: 'you chose it' }, rejected: { colour: ['signal'] }, notes: { nav: 'Keep it calm' }, overrides: {},
    rounds: [{ a: E.recommended(estate, 'prestige'), b: { ...E.recommended(estate, 'prestige'), colour: 'plaster' }, varied: ['colour'], pick: 'b', guess: 'a' }], signed: false }, step: 'pairs' };
  const s = E.migrate(old, estate), st = E.replay(estate, s);
  assert.equal(st.objective, 'prestige'); assert.equal(st.agreed.type, 'didone'); assert.equal(st.how.type, 'you chose it');
  assert.deepEqual(st.rejected.colour, ['signal']); assert.equal(st.notes.nav, 'Keep it calm'); assert.equal(st.rounds.length, 1);
  assert.equal(E.migrate({ s: { v: 1, objective: 'nope' } }, estate), null, 'an unreadable old session is dropped, not half-loaded');
  assert.equal(E.migrate({ junk: true }, estate), null);
});

test('pack validation explains what is wrong and refuses unsafe shapes', () => {
  const clone = () => JSON.parse(JSON.stringify(estate));
  assert.match(E.validatePack(clone()).join('\n'), /imported packs must use "template"/);
  const cases = [
    [p => { p.format = 'x'; }, /format/], [p => { p.version = '0.1'; }, /version/], [p => { p.id = '../etc'; }, /id/],
    [p => { p.dimensions[0].options[0].fit.leads = 'high'; }, /fit\.leads/], [p => { p.dimensions[0].options[0].traits = [1]; }, /traits must be/],
    [p => { delete p.reasons.leads.nav; }, /reasons\.leads\.nav/], [p => { p.reasons.leads.nav.basis = 'measured'; p.reasons.leads.nav.evidence = []; }, /must cite evidence/],
    [p => { p.clashes[0].when.opening = 'nothing'; }, /does not exist/], [p => { p.controls[0].css_var = 'color;background:url(x)'; }, /css_var/],
    [p => { p.controls[0].min = 5; }, /min < max/], [p => { p.dimensions[1].id = p.dimensions[0].id; }, /used twice/], [p => { p.dimensions = p.dimensions.slice(0, 1); }, /between 2 and 16/]
  ];
  for (const [breakIt, expect] of cases) { const p = clone(); breakIt(p); assert.match(E.validatePack(p, { builtin: true }).join('\n'), expect); }
  assert.deepEqual(E.validatePack(null), ['The file is not a pack object.']);
  const t = clone(); t.renderer = 'template'; assert.match(E.validatePack(t).join('\n'), /template: needs "html" and "css"/);
});
