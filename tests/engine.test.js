import test from 'node:test';
import assert from 'node:assert/strict';
import { DIMENSIONS, OBJECTIVES, REASONS, BASIS, SOURCES, CLASHES, recommended, opt } from '../js/knowledge.js';
import * as E from '../js/engine.js';

test('every objective recommends something different', () => {
  const specs = OBJECTIVES.map(o => recommended(o.id));
  for (const [i, a] of specs.entries()) for (const b of specs.slice(i + 1))
    assert.ok(DIMENSIONS.filter(d => a[d.id] !== b[d.id]).length >= 5);
});

test('recommendations never contradict each other or their objective', () => {
  for (const o of OBJECTIVES) assert.deepEqual(E.conflicts(E.createSession(o.id, 1)), []);
});

test('every recommendation has a reason, a basis and, unless it is our judgement, a source', () => {
  for (const o of OBJECTIVES) for (const d of DIMENSIONS) {
    const r = REASONS[o.id][d.id];
    assert.ok(r && BASIS[r[1]], `${o.id}/${d.id}`);
    if (r[2]) assert.ok(SOURCES[r[2]]);
    if (r[1] !== 'judgement') assert.ok(r[2], `${o.id}/${d.id} needs a source`);
  }
});

test('clash rules and their fixes point at options that exist', () => {
  for (const c of CLASHES) for (const m of [c.when, c.fix]) for (const [d, o] of Object.entries(m)) assert.ok(opt(d, o));
});

test('a pair differs exactly where it says it does, and six rounds cover everything', () => {
  for (let seed = 0; seed < 60; seed++) {
    const s = E.createSession(OBJECTIVES[seed % 3].id, seed);
    for (let r = 0; r < E.ROUNDS; r++) {
      const p = E.nextPair(s);
      assert.deepEqual(DIMENSIONS.filter(d => p.a[d.id] !== p.b[d.id]).map(d => d.id), p.varied);
      E.choose(s, p, ['a', 'b', 'none'][(seed + r) % 3]);
    }
    assert.ok(DIMENSIONS.every(d => s.tested[d.id]));
  }
});

test('kept choices stay and rejected ones never come back', () => {
  const s = E.createSession('leads', 7);
  E.keep(s, 'type', 'didone'); E.reject(s, 'colour', 'signal');
  for (let r = 0; r < 6; r++) {
    const p = E.nextPair(s);
    assert.equal(p.a.type, 'didone'); assert.equal(p.b.type, 'didone');
    assert.ok(p.a.colour !== 'signal' && p.b.colour !== 'signal');
    E.choose(s, p, 'a');
  }
  assert.ok(E.reject(s, 'motion', 'still') && E.reject(s, 'motion', 'drift'));
  assert.equal(E.reject(s, 'motion', 'fade'), false, 'the last option cannot be rejected');
});

test('conflicts are found, can be accepted, and reach the brief', () => {
  const s = E.createSession('discovery', 3), rec = recommended('discovery');
  for (const d of DIMENSIONS) E.keep(s, d.id, rec[d.id]);
  assert.ok(E.ready(s));
  E.keep(s, 'facts', 'name');
  const c = E.conflicts(s);
  assert.equal(c.length, 2); assert.ok(!E.ready(s));
  c.forEach(x => E.override(s, x));
  assert.ok(E.ready(s)); assert.equal(E.brief(s).status, 'draft');
  s.signed = true;
  assert.equal(E.brief(s).status, 'agreed'); assert.equal(E.brief(s).accepted_tensions.length, 2);
  assert.match(E.toMarkdown(E.brief(s)), /Facts shown: Name and place/);
  E.keep(s, 'facts', 'full');
  assert.equal(E.brief(s).accepted_tensions.length, 0, 'a tension that no longer applies is dropped');
});

test('an impossible combination cannot be kept', () => {
  const s = E.createSession('leads', 5);
  for (const d of DIMENSIONS) E.keep(s, d.id, recommended('leads')[d.id]);
  E.keep(s, 'opening', 'map'); E.keep(s, 'motion', 'fade');
  E.conflicts(s).forEach(c => E.override(s, c));
  assert.ok(!E.ready(s));
  E.keep(s, 'motion', 'still');
  assert.ok(E.ready(s));
});

test('colour pairs are readable (WCAG AA)', () => {
  const lum = h => {
    const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  for (const c of Object.values(E.TOKENS.colour)) {
    assert.ok(cr(c.ground, c.text) >= 4.5); assert.ok(cr(c.action, c.onAction) >= 4.5);
  }
});

// Simulated people with a hidden, random taste. This tests the algorithm, not human outcomes.
test('the model learns: it beats the objective alone', () => {
  let learned = 0, prior = 0, n = 0, hits = 0;
  const N = 900;
  for (let k = 0; k < N; k++) {
    let x = k * 7919 + 13;
    const R = () => (x = (x * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) R();
    const taste = [0, 1, 2, 3].map(() => R() * 4 - 2), quirk = {};
    const u = (d, o) => opt(d, o).traits.reduce((t, v, i) => t + v * taste[i], 0) + (quirk[d + o] ??= R() * .8 - .4);
    const obj = OBJECTIVES[k % 3].id, s = E.createSession(obj, k);
    for (let r = 0; r < E.ROUNDS; r++) {
      const p = E.nextPair(s), gap = p.varied.reduce((t, d) => t + u(d, p.a[d]) - u(d, p.b[d]), 0);
      hits += E.choose(s, p, gap > 0 ? 'a' : 'b');
    }
    const spec = E.currentSpec(s), rec = recommended(obj);
    for (const d of DIMENSIONS) {
      const top = d.options.reduce((a, b) => u(d.id, b.id) > u(d.id, a.id) ? b : a).id;
      n++; learned += spec[d.id] === top; prior += rec[d.id] === top;
    }
  }
  const pc = v => (100 * v).toFixed(0) + '%';
  console.log(`simulated people: objective alone matches ${pc(prior / n)} of their choices, six rounds match ${pc(learned / n)}; guesses right ${pc(hits / N / E.ROUNDS)}`);
  assert.ok(learned / n > prior / n + .1);
});
