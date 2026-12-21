// The consensus engine. No network, no AI model: a small preference model that starts
// from the objective and is corrected by every choice. It knows nothing about any
// industry: everything it reasons about comes from a pack (see packs/ and docs).
//
// A session is a seed and a list of events. State is always rebuilt by replaying the
// events, which is what makes undo, redo, resume, export and import the same thing.

export const VERSION = '0.2';
export const FORMATS = { pack: 'visual-consensus/pack', session: 'visual-consensus/session', agreement: 'visual-consensus/agreement' };
const PER_ROUND = 3, FIT = .55, TEMP = .75, LEARN = .9, LEANING_AT = .6;

/* ---------- packs ---------- */

export const dim = (pack, id) => pack.dimensions.find(d => d.id === id);
export const opt = (pack, d, o) => dim(pack, d)?.options.find(x => x.id === o);
export const recommended = (pack, objective) => Object.fromEntries(pack.dimensions.map(d =>
  [d.id, d.options.reduce((a, b) => b.fit[objective] > a.fit[objective] ? b : a).id]));

const isStr = (v, max = 400) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isId = v => typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(v);
const isNum = v => typeof v === 'number' && Number.isFinite(v);

// Returns a list of plain-language problems. An empty list means the pack can be used.
export function validatePack(p, { builtin = false } = {}) {
  const e = [], bad = (path, msg) => e.push(`${path}: ${msg}`);
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['The file is not a pack object.'];
  if (p.format !== FORMATS.pack) bad('format', `must be "${FORMATS.pack}"`);
  if (p.version !== VERSION) bad('version', `this playground reads version ${VERSION}`);
  if (!isId(p.id)) bad('id', 'needs a short id made of letters, digits, - or _');
  if (!isStr(p.name, 80)) bad('name', 'is required (80 characters at most)');
  if (!['estate', 'template'].includes(p.renderer)) bad('renderer', 'must be "template"');
  else if (p.renderer !== 'template' && !builtin) bad('renderer', 'imported packs must use "template"; built-in renderers are not available to them');
  const objs = Array.isArray(p.objectives) ? p.objectives : [];
  if (objs.length < 1 || objs.length > 6) bad('objectives', 'needs between 1 and 6 objectives');
  objs.forEach((o, i) => { if (!isId(o?.id) || !isStr(o?.name, 60)) bad(`objectives[${i}]`, 'needs an id and a name'); });
  const traits = Array.isArray(p.traits) ? p.traits : [];
  if (traits.length < 1 || traits.length > 8 || !traits.every(t => isId(t))) bad('traits', 'needs 1 to 8 trait ids');
  for (const t of traits) if (!Array.isArray(p.trait_words?.[t]) || p.trait_words[t].length !== 2) bad(`trait_words.${t}`, 'needs two phrases: [low, high]');
  const dims = Array.isArray(p.dimensions) ? p.dimensions : [];
  if (dims.length < 2 || dims.length > 16) bad('dimensions', 'needs between 2 and 16 decisions');
  const seen = new Set();
  dims.forEach((d, i) => {
    const at = `dimensions[${i}]`;
    if (!isId(d?.id)) return bad(at, 'needs an id');
    if (seen.has(d.id)) bad(at, `the id "${d.id}" is used twice`); seen.add(d.id);
    if (!isStr(d.name, 60) || !isStr(d.ask, 160)) bad(at, 'needs a name and a question ("ask")');
    const os = Array.isArray(d.options) ? d.options : [];
    if (os.length < 2 || os.length > 8) bad(at, 'needs between 2 and 8 options');
    const ids = new Set();
    os.forEach((o, j) => {
      const ao = `${at}.options[${j}]`;
      if (!isId(o?.id)) return bad(ao, 'needs an id');
      if (ids.has(o.id)) bad(ao, `the id "${o.id}" is used twice`); ids.add(o.id);
      if (!isStr(o.name, 60) || !isStr(o.does, 200)) bad(ao, 'needs a name and a description ("does")');
      if (!Array.isArray(o.traits) || o.traits.length !== traits.length || !o.traits.every(v => isNum(v) && Math.abs(v) <= 1)) bad(ao, `traits must be ${traits.length} numbers between -1 and 1`);
      for (const ob of objs) if (!isNum(o.fit?.[ob.id]) || Math.abs(o.fit[ob.id]) > 2) bad(ao, `fit.${ob.id} must be a number between -2 and 2`);
      if (!isStr(o.check, 300)) bad(ao, 'needs a "check": one sentence a reviewer can test');
    });
  });
  for (const ob of objs) for (const d of dims) {
    const r = p.reasons?.[ob.id]?.[d.id], at = `reasons.${ob.id}.${d.id}`;
    if (!r || !isStr(r.text, 500)) { bad(at, 'every objective needs a reason for every decision'); continue; }
    if (!p.basis?.[r.basis]) bad(at, `basis "${r.basis}" is not defined in "basis"`);
    for (const k of ['evidence', 'challenged_by']) if (r[k] && !(Array.isArray(r[k]) && r[k].every(x => isStr(x, 80)))) bad(`${at}.${k}`, 'must be a list of evidence ids');
    if (r.basis !== 'judgement' && !(r.evidence || []).length) bad(at, 'anything stronger than judgement must cite evidence');
  }
  const known = (d, o) => dims.find(x => x.id === d)?.options?.some(x => x.id === o);
  (p.clashes || []).forEach((c, i) => {
    if (!isId(c?.id) || !isStr(c?.text, 300)) return bad(`clashes[${i}]`, 'needs an id and a text');
    for (const k of ['when', 'fix']) for (const [d, o] of Object.entries(c[k] || {})) if (!known(d, o)) bad(`clashes[${i}].${k}`, `"${d}: ${o}" does not exist`);
    if (Object.keys(c.when || {}).length < 2) bad(`clashes[${i}].when`, 'names at least two choices');
  });
  (p.controls || []).forEach((c, i) => {
    const at = `controls[${i}]`;
    if (!isId(c?.id) || !isStr(c?.name, 40)) return bad(at, 'needs an id and a name');
    if (!/^--[a-z][a-z0-9-]{0,30}$/.test(c.css_var || '')) bad(at, 'css_var must look like --name');
    if (![c.min, c.max, c.step, c.default].every(isNum) || c.min >= c.max || c.default < c.min || c.default > c.max || c.step <= 0) bad(at, 'needs min < max, a positive step and a default inside the range');
    for (const t of c.targets || []) if (!dims.some(d => d.id === t)) bad(at, `target "${t}" is not a decision`);
  });
  for (const ob of objs) {
    for (const d of p.critical?.[ob.id] || []) if (!dims.some(x => x.id === d)) bad(`critical.${ob.id}`, `"${d}" is not a decision`);
    if (p.must_work?.[ob.id] && !p.must_work[ob.id].every(x => isStr(x, 200))) bad(`must_work.${ob.id}`, 'must be a list of sentences');
  }
  if (p.renderer === 'template') {
    const t = p.template;
    if (!t || typeof t.html !== 'string' || typeof t.css !== 'string') bad('template', 'needs "html" and "css" strings');
    else if (JSON.stringify(t).length > 400_000) bad('template', 'is larger than 400 KB');
    else {
      const m = cssProblem(t.css); if (m) bad('template.css', `may not load or run anything (found "${m}")`);
      for (const [k, v] of Object.entries(t.slots || {})) if (!isId(k) || typeof v !== 'string') bad(`template.slots.${k}`, 'must be a named piece of HTML');
    }
    dims.forEach((d, i) => (d.options || []).forEach((o, j) => {
      const at = `dimensions[${i}].options[${j}]`, a = o.apply || {};
      for (const [k, v] of Object.entries(a.attrs || {})) if (!/^data-[a-z0-9-]{1,40}$/.test(k) || typeof v !== 'string' || v.length > 80) bad(`${at}.apply.attrs`, `"${k}" must be a short data- attribute`);
      for (const [k, v] of Object.entries(a.vars || {})) if (!/^--[a-z][a-z0-9-]{0,30}$/.test(k) || typeof v !== 'string' || v.length > 120 || /[;{}<>]/.test(v) || cssProblem(v)) bad(`${at}.apply.vars`, `"${k}" must be a plain CSS value`);
      for (const [k, v] of Object.entries(a.slots || {})) if (!isId(k) || typeof v !== 'string') bad(`${at}.apply.slots`, `"${k}" must be a named piece of HTML`);
      if (!Array.isArray(o.tests) || !o.tests.length || !o.tests.every(c => c && typeof c === 'object' && isStr(c.selector, 200))) bad(at, 'needs "tests": at least one machine check with a selector, so the build can be verified');
    }));
  }
  if (JSON.stringify(p).length > 2_000_000) bad('pack', 'is larger than 2 MB');
  return e;
}

// Pack CSS may style its own sketch and nothing else: no loading, no escapes that could hide a load.
export const cssProblem = css => (/@import|@font-face|@namespace|url\s*\(|image-set\s*\(|expression\s*\(|javascript:|behavior\s*:|-moz-binding|<\s*\/?\s*style|\\/i.exec(String(css)) || [null])[0];

/* ---------- sessions ---------- */

export function newSession(pack, objective, seed = Date.now() | 0) {
  return { format: FORMATS.session, version: VERSION, pack: { id: pack.id, revision: pack.revision || 1 }, seed: seed | 0,
    events: [{ t: 'start', objective }], undone: [] };
}

// A stateless random number: the same session at the same point always gets the same draw.
function rnd(st, k = 0) {
  let t = (st.seed + Math.imul(st.n + 1, 0x9E3779B1) + Math.imul(k + 1, 0x85EBCA6B)) | 0;
  t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const allowed = (st, D) => D.options.filter(o => !(st.rejected[D.id] || []).includes(o.id));

function blank(pack, seed, objective) {
  return { pack, seed, objective, n: 0, taste: pack.traits.map(() => 0),
    lean: Object.fromEntries(pack.dimensions.map(d => [d.id, Object.fromEntries(d.options.map(o => [o.id, 0]))])),
    weight: {}, shown: {}, agreed: {}, how: {}, locked: {}, rejected: {}, notes: {}, overrides: {}, values: {}, rounds: [], signed: false, refused: null };
}

// Applies one event. Events that no longer make sense (an unknown option, a change to a
// locked decision) are refused and reported, never half-applied.
function step(st, ev) {
  const P = st.pack, D = ev.d && dim(P, ev.d), O = D && ev.o && opt(P, ev.d, ev.o), no = why => { st.refused = why; };
  st.refused = null;
  const settle = (d, o, how) => {
    if (st.locked[d] && st.locked[d] !== o) return no(`${dim(P, d).name} is locked.`);
    if (st.agreed[d] !== o) {
      const others = dim(P, d).options.filter(x => x.id !== o), me = opt(P, d, o).traits;
      P.traits.forEach((_, i) => { st.taste[i] += .25 * (me[i] - others.reduce((t, x) => t + x.traits[i], 0) / others.length); });
    }
    st.agreed[d] = o; st.how[d] = how; st.weight[d] = Math.max(st.weight[d] || 0, 1);
    st.rejected[d] = (st.rejected[d] || []).filter(x => x !== o);
  };
  switch (ev.t) {
    case 'start': case 'objective':
      if (!P.objectives.some(o => o.id === ev.objective)) return no('Unknown objective.');
      // Changing the goal keeps what the person decided and what was learned about their
      // taste. Accepted tensions and the signature belonged to the old goal, so they go.
      st.objective = ev.objective; st.overrides = {}; st.signed = false; break;
    case 'pick': {
      const { a, b, varied, pick } = ev;
      if (!Array.isArray(varied) || !varied.every(d => dim(P, d) && opt(P, d, a?.[d]) && opt(P, d, b?.[d]))) return no('That comparison does not match this pack.');
      const n = varied.length || 1, share = .4 + .6 / n; // several changes at once: each gets partial credit
      if (pick === 'none') {
        for (const d of varied) if (!st.agreed[d]) for (const side of [a, b]) st.lean[d][side[d]] -= .5 * share;
      } else if (pick === 'a' || pick === 'b') {
        const win = pick === 'a' ? a : b, lose = pick === 'a' ? b : a, pA = weigh(st, ev).pA, miss = 1 - (pick === 'a' ? pA : 1 - pA);
        for (const d of varied) {
          if (st.agreed[d]) continue;
          const w = opt(P, d, win[d]).traits, l = opt(P, d, lose[d]).traits;
          P.traits.forEach((_, i) => { st.taste[i] += LEARN * miss * (w[i] - l[i]) / n; });
          st.lean[d][win[d]] += (.3 + .5 * miss) * share; st.lean[d][lose[d]] -= (.3 + .5 * miss) * share;
        }
      } else if (pick !== 'unsure') return no('Unknown answer.');
      for (const d of varied) {
        st.shown[d] = (st.shown[d] || 0) + 1;
        if (pick === 'a' || pick === 'b') st.weight[d] = (st.weight[d] || 0) + 1 / n;
      }
      st.rounds.push({ varied, pick, guess: ev.guess ?? null, close: !!ev.close, single: varied.length === 1 });
      break;
    }
    case 'keep': if (!O) return no('Unknown choice.'); settle(ev.d, ev.o, ev.how || 'you kept it'); break;
    case 'fix':
      for (const [d, o] of Object.entries(ev.changes || {})) { if (!opt(P, d, o)) return no('Unknown choice.'); if (st.locked[d] && st.locked[d] !== o) return no(`${dim(P, d).name} is locked.`); }
      for (const [d, o] of Object.entries(ev.changes)) settle(d, o, 'changed to settle a conflict'); break;
    case 'reject': {
      if (!O) return no('Unknown choice.');
      if (st.locked[ev.d] === ev.o) return no(`${D.name} is locked.`);
      const r = st.rejected[ev.d] = st.rejected[ev.d] || [];
      if (r.includes(ev.o)) break;
      if (r.length >= D.options.length - 1) return no('That’s the last option left for this decision, so it has to stay.');
      if (st.agreed[ev.d] === ev.o) { delete st.agreed[ev.d]; delete st.how[ev.d]; }
      r.push(ev.o); P.traits.forEach((_, i) => { st.taste[i] -= .2 * O.traits[i]; });
      st.shown[ev.d] = st.shown[ev.d] || 1; break;
    }
    case 'restore': if (!O) return no('Unknown choice.'); st.rejected[ev.d] = (st.rejected[ev.d] || []).filter(x => x !== ev.o); break;
    case 'reopen': if (!D) return no('Unknown decision.'); if (st.locked[ev.d]) return no(`${D.name} is locked.`); delete st.agreed[ev.d]; delete st.how[ev.d]; break;
    case 'lock': if (!D) return no('Unknown decision.'); { const o = best(st, ev.d).id; settle(ev.d, o, st.how[ev.d] || 'you locked it'); st.locked[ev.d] = o; } break;
    case 'unlock': if (!D) return no('Unknown decision.'); delete st.locked[ev.d]; break;
    case 'different': // "show me something else": the current front-runners step back without being ruled out
      for (const d of ev.dims || []) { if (!dim(P, d)) return no('Unknown decision.'); if (!st.agreed[d]) st.lean[d][best(st, d).id] -= .8; }
      break;
    case 'set': {
      const c = (P.controls || []).find(x => x.id === ev.c);
      if (!c || !isNum(ev.v)) return no('Unknown control.');
      if (ev.target && !c.targets?.includes(ev.target)) return no('That control does not apply there.');
      const v = Math.min(c.max, Math.max(c.min, Math.round(ev.v / c.step) * c.step)), key = ev.target ? `${c.id}@${ev.target}` : c.id;
      if (Math.abs(v - c.default) < c.step / 2 && !ev.target) delete st.values[key]; else st.values[key] = +v.toFixed(4);
      break;
    }
    case 'note': if (!D) return no('Unknown decision.'); if (String(ev.text || '').trim()) st.notes[ev.d] = String(ev.text).slice(0, 600); else delete st.notes[ev.d]; break;
    case 'override': if (!isStr(ev.id, 80)) return no('Unknown conflict.'); st.overrides[ev.id] = String(ev.text || '').slice(0, 400); break;
    case 'sign': if (!ready(st)) return no('There is still something to settle.'); st.signed = true; break;
    case 'unsign': st.signed = false; break;
    default: return no(`Unknown event "${ev.t}".`);
  }
  if (!['sign', 'unsign', 'note', 'start'].includes(ev.t)) st.signed = ev.t === 'sign' ? st.signed : false;
}

// Rebuilds the state. Throws on a session that does not belong to this pack.
export function replay(pack, session) {
  if (session?.format !== FORMATS.session) throw new Error('This is not a Visual Consensus session.');
  if (session.version !== VERSION) throw new Error(`This session is version ${session.version}; this playground reads ${VERSION}.`);
  if (session.pack?.id !== pack.id) throw new Error(`This session belongs to the pack "${session.pack?.id}", not "${pack.id}".`);
  if (!Array.isArray(session.events) || session.events[0]?.t !== 'start' || session.events.length > 5000) throw new Error('The session has no valid history.');
  const st = blank(pack, session.seed | 0, null);
  for (const ev of session.events) {
    if (!ev || typeof ev !== 'object') throw new Error('The session history is damaged.');
    step(st, ev);
    if (st.refused) throw new Error(`The session history does not fit this pack: ${st.refused}`);
    st.n++;
  }
  return st;
}

// Adds an event if it is accepted. Returns { state, refused }.
export function act(pack, session, ev) {
  const before = replay(pack, session), trial = replay(pack, session);
  step(trial, ev);
  if (trial.refused) return { state: before, refused: trial.refused };
  session.events.push(ev); session.undone = [];
  return { state: replay(pack, session), refused: null };
}
export const canUndo = s => s.events.length > 1;
export const canRedo = s => s.undone.length > 0;
export function undo(pack, session) { if (canUndo(session)) session.undone.push(session.events.pop()); return replay(pack, session); }
export function redo(pack, session) { if (canRedo(session)) session.events.push(session.undone.pop()); return replay(pack, session); }

// Sessions saved by the first public version (v0.1, real estate only) are carried over.
export function migrate(old, pack) {
  if (old?.format === FORMATS.session) return old;
  const s = old?.s || old;
  if (!s || s.v !== 1 || pack.id !== 'estate' || !s.objective) return null;
  const out = newSession(pack, s.objective, s.seed), ev = out.events;
  for (const r of s.rounds || []) if (r.varied?.length && ['a', 'b', 'none'].includes(r.pick)) ev.push({ t: 'pick', a: r.a, b: r.b, varied: r.varied, pick: r.pick, guess: r.guess });
  for (const [d, list] of Object.entries(s.rejected || {})) for (const o of list) ev.push({ t: 'reject', d, o });
  for (const [d, o] of Object.entries(s.agreed || {})) ev.push({ t: 'keep', d, o, how: s.how?.[d] || 'you kept it' });
  for (const [d, text] of Object.entries(s.notes || {})) if (text) ev.push({ t: 'note', d, text });
  for (const [id, text] of Object.entries(s.overrides || {})) ev.push({ t: 'override', id, text });
  try { const st = replay(pack, out); if (s.signed && ready(st)) ev.push({ t: 'sign' }); return out; } catch { return null; }
}

/* ---------- what the model believes ---------- */

export const utility = (st, d, o) => FIT * opt(st.pack, d, o).fit[st.objective] + dot(st.taste, opt(st.pack, d, o).traits) + st.lean[d][o];

export function odds(st, d) {
  const D = dim(st.pack, d);
  if (st.agreed[d]) return D.options.map(o => ({ id: o.id, p: o.id === st.agreed[d] ? 1 : 0 }));
  const ok = allowed(st, D), e = ok.map(o => Math.exp(utility(st, d, o.id) / TEMP)), sum = e.reduce((a, b) => a + b, 0);
  return D.options.map(o => { const i = ok.indexOf(o); return { id: o.id, p: i < 0 ? 0 : e[i] / sum }; });
}
export const best = (st, d) => odds(st, d).reduce((a, b) => b.p > a.p ? b : a);
export const currentSpec = st => Object.fromEntries(st.pack.dimensions.map(d => [d.id, best(st, d.id).id]));

// open: nothing known. leaning: inferred from comparisons. agreed: the person said so. locked: agreed and protected.
export function status(st, d) {
  if (st.locked[d]) return 'locked';
  if (st.agreed[d]) return 'agreed';
  return (st.weight[d] || 0) >= LEANING_AT && best(st, d).p >= .5 ? 'leaning' : 'open';
}

// What the person seems to like, with the objective left out. This is taste, not a
// business recommendation, and the agreement keeps the two apart.
export function preference(st, d) {
  const D = dim(st.pack, d), ok = allowed(st, D);
  if (st.agreed[d]) return { id: st.agreed[d], strength: 'stated', evidence: +(st.weight[d] || 0).toFixed(2) };
  const sc = ok.map(o => ({ id: o.id, v: dot(st.taste, o.traits) + st.lean[d][o.id] })).sort((a, b) => b.v - a.v);
  const w = st.weight[d] || 0, gap = sc.length > 1 ? sc[0].v - sc[1].v : 1;
  return { id: w > 0 ? sc[0].id : null, strength: w <= 0 ? 'none' : w >= 1 && gap > .5 ? 'clear' : 'tentative', evidence: +w.toFixed(2) };
}

export function weigh(st, pair) {
  const total = side => pair.varied.reduce((t, d) => t + utility(st, d, pair[side][d]), 0);
  const pA = 1 / (1 + Math.exp(-(total('a') - total('b'))));
  return { ...pair, pA, guess: pA >= .5 ? 'a' : 'b', close: Math.max(pA, 1 - pA) < .6 };
}

const entropy = (st, d) => -odds(st, d).reduce((t, o) => t + (o.p ? o.p * Math.log(o.p) : 0), 0);
export const free = st => st.pack.dimensions.filter(d => !st.agreed[d.id] && allowed(st, d).length > 1);
export const explored = st => free(st).every(d => st.shown[d.id]);

// The next comparison. "discover" changes up to three decisions to cover ground quickly;
// "refine" changes exactly one, so the answer can only mean one thing.
export function nextPair(st, mode = explored(st) ? 'refine' : 'discover') {
  const open = free(st);
  if (!open.length) return null;
  let order;
  if (mode === 'refine') {
    order = open.map(d => ({ d, w: entropy(st, d.id) - .5 * (st.weight[d.id] || 0) + rnd(st, d.id.length) * .1 })).sort((a, b) => b.w - a.w).map(x => x.d).slice(0, 1);
  } else if (st.rounds.length === 0) {
    order = open.slice(0, PER_ROUND); // the first look follows the pack's own order: the most visible decisions come first
  } else {
    order = open.map((d, i) => ({ d, w: entropy(st, d.id) - 1.2 * (st.shown[d.id] || 0) + rnd(st, i) * .2 })).sort((a, b) => b.w - a.w).map(x => x.d).slice(0, PER_ROUND);
  }
  const varied = order.map(d => d.id), one = currentSpec(st), two = { ...one };
  varied.forEach((d, i) => {
    const live = odds(st, d).filter(o => o.p > 0).sort((a, b) => b.p - a.p);
    // Now and then a third option comes in, so nothing is ruled out unseen.
    const rival = live.length > 2 && rnd(st, 40 + i) < .3 ? live[2] : live[1];
    const [x, y] = [live[0].id, rival.id].sort((m, n) => opt(st.pack, d, n).traits[0] - opt(st.pack, d, m).traits[0]);
    one[d] = x; two[d] = y;
  });
  const flip = rnd(st, 99) < .5;
  return { mode, ...weigh(st, { a: flip ? two : one, b: flip ? one : two, varied: st.pack.dimensions.filter(d => varied.includes(d.id)).map(d => d.id) }) };
}

// A verdict on one element settles it on both sides, so the comparison gets simpler.
export function narrow(st, pair, d) {
  const o = best(st, d).id;
  return { mode: pair.mode, ...weigh(st, { a: { ...pair.a, [d]: o }, b: { ...pair.b, [d]: o }, varied: pair.varied.filter(x => x !== d) }) };
}

export function conflicts(st, { all = false } = {}) {
  const P = st.pack, spec = currentSpec(st), rec = recommended(P, st.objective), out = [];
  const goal = P.objectives.find(o => o.id === st.objective).name.toLowerCase();
  const fixable = fix => !Object.entries(fix).some(([d, o]) => st.locked[d] && st.locked[d] !== o);
  for (const d of P.dimensions) {
    const f = opt(P, d.id, spec[d.id]).fit[st.objective];
    if (f <= -2 || (f <= -1 && (P.critical?.[st.objective] || []).includes(d.id)))
      out.push({ id: `goal-${d.id}-${spec[d.id]}`, kind: 'goal', dims: [d.id], fix: { [d.id]: rec[d.id] },
        text: `“${opt(P, d.id, spec[d.id]).name}” works against “${goal}”. The case for “${opt(P, d.id, rec[d.id]).name}”: ${P.reasons[st.objective][d.id].text}` });
  }
  for (const c of P.clashes || [])
    if (Object.entries(c.when).every(([d, o]) => spec[d] === o)) out.push({ ...c, kind: 'clash', dims: Object.keys(c.when) });
  return out.map(c => ({ ...c, fixable: fixable(c.fix) })).filter(c => all || c.must || !(c.id in st.overrides));
}
const liveOverrides = st => conflicts(st, { all: true }).filter(c => !c.must && c.id in st.overrides).map(c => c.text);

export const ready = st => st.pack.dimensions.every(d => st.agreed[d.id]) && conflicts(st).length === 0;
export const score = st => {
  const r = st.rounds.filter(x => (x.pick === 'a' || x.pick === 'b') && x.guess);
  return { right: r.filter(x => x.pick === x.guess).length, of: r.length };
};
export function tasteWords(st) {
  return st.pack.traits.map((t, i) => ({ t, v: st.taste[i] })).filter(x => Math.abs(x.v) > .25)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 2).map(x => st.pack.trait_words[x.t][x.v > 0 ? 1 : 0]);
}
export function values(st) {
  return Object.entries(st.values).map(([key, value]) => {
    const [id, target] = key.split('@'), c = st.pack.controls.find(x => x.id === id);
    return { control: id, name: c.name, value, default: c.default, css_var: c.css_var, target: target || null,
      scope: target ? dim(st.pack, target).scope || dim(st.pack, target).name : 'Whole page', source: 'set by the client' };
  });
}

/* ---------- the agreement ---------- */

export function agreement(st, { now = new Date().toISOString() } = {}) {
  const P = st.pack, spec = currentSpec(st), o = P.objectives.find(x => x.id === st.objective), rec = recommended(P, st.objective);
  const approved = ready(st) && st.signed, tok = P.tokens || {};
  return {
    format: FORMATS.agreement, version: VERSION, created: now, revision: st.n,
    project: { pack: P.id, pack_revision: P.revision || 1, name: P.name, brand: P.brand || null },
    objective: { id: o.id, name: o.name, audience: o.who || null },
    status: approved ? 'approved' : 'draft',
    decisions: P.dimensions.map(d => {
      const r = P.reasons[st.objective][d.id], c = opt(P, d.id, spec[d.id]), follows = spec[d.id] === rec[d.id], pref = preference(st, d.id), state = status(st, d.id);
      return {
        id: d.id, name: d.name, scope: d.scope || 'Whole page',
        choice: { id: c.id, label: c.name, means: c.does },
        state, settled_by: st.how[d.id] || null,
        // Two separate things: what serves the objective, and what this person seems to like.
        recommendation: { id: rec[d.id], label: opt(P, d.id, rec[d.id]).name, reason: r.text, basis: r.basis, basis_label: P.basis[r.basis], evidence: r.evidence || [], challenged_by: r.challenged_by || [] },
        follows_recommendation: follows,
        preference: { id: pref.id, label: pref.id ? opt(P, d.id, pref.id).name : null, strength: pref.strength, comparisons: pref.evidence },
        reason: follows ? r.text : 'The client’s own preference, chosen over the recommendation for this objective.',
        alternatives: d.options.filter(x => x.id !== c.id).map(x => ({ id: x.id, label: x.name, status: (st.rejected[d.id] || []).includes(x.id) ? 'rejected' : 'not chosen' })),
        note: st.notes[d.id] || null,
        tests: [{ id: `${d.id}.${c.id}`, describe: c.check, checks: c.tests || null, state: 'untested' }]
      };
    }),
    values: values(st),
    tokens: Object.fromEntries(Object.entries(tok).filter(([k]) => spec[k] && tok[k][spec[k]]).map(([k]) => [k, tok[k][spec[k]]])),
    accepted_tensions: liveOverrides(st),
    protected: P.must_work?.[st.objective] || [],
    history: { events: st.n, comparisons: st.rounds.length, single_change_comparisons: st.rounds.filter(r => r.single).length, guessed_right: score(st).right, guessed_of: score(st).of },
    consent: { share_with_atlas: false }
  };
}

const title = s => s[0].toUpperCase() + s.slice(1);
export function toMarkdown(b) {
  const L = ['# Design agreement', '', `Project: ${b.project.name}${b.project.brand ? `, ${b.project.brand}` : ''}.`,
    `Objective: ${b.objective.name}.${b.objective.audience ? ` ${b.objective.audience}.` : ''}`,
    `Status: ${b.status === 'approved' ? 'approved, good to build' : 'draft, do not build yet'}.`, '',
    'Build exactly what is decided here. If something is missing or unclear, ask before you fill the gap.', '', '## Decisions'];
  b.decisions.forEach((d, i) => {
    L.push('', `### ${i + 1}. ${d.name}: ${d.choice.label}`, `${d.choice.means}.`, `Applies to: ${d.scope}.`, `State: ${d.state}${d.state === 'locked' ? ' (do not change without asking)' : ''}.`,
      `Why: ${d.reason}${d.follows_recommendation ? ` (${d.recommendation.basis_label}.)` : ''}`);
    if (!d.follows_recommendation) L.push(`Recommended for this objective instead: ${d.recommendation.label}. ${d.recommendation.reason}`);
    if (d.follows_recommendation && d.recommendation.evidence.length) L.push(`Evidence: ${d.recommendation.evidence.join(', ')}`);
    L.push(`Check: ${d.tests[0].describe}`);
    const out = d.alternatives.filter(a => a.status === 'rejected').map(a => a.label);
    if (out.length) L.push(`Ruled out: ${out.join(', ')}.`);
    if (d.note) L.push(`Client note: ${d.note}`);
  });
  if (b.values.length) L.push('', '## Adjusted values', ...b.values.map(v => `- ${v.name}, ${v.scope.toLowerCase()}: ${v.value} (default ${v.default}; CSS variable ${v.css_var})`));
  const t = b.tokens;
  if (t.type || t.colour) {
    L.push('', '## Values');
    if (t.type) L.push(`Display type: ${t.type.display}. Text type: ${t.type.text}.`);
    if (t.colour) L.push(`Ground ${t.colour.ground}, text ${t.colour.text}, action ${t.colour.action}, text on action ${t.colour.onAction}.`);
  }
  if (b.accepted_tensions.length) L.push('', '## Tensions the client accepted', ...b.accepted_tensions.map(x => `- ${x}`));
  if (b.protected.length) L.push('', '## Must keep working', ...b.protected.map(x => `- ${x}`));
  return L.join('\n') + '\n';
}

// A DESIGN.md-style summary for tools that read that format. It carries the visual
// values and rules only; the agreement JSON remains the full record.
export function toDesignMd(b) {
  const t = b.tokens, L = ['---', `name: ${JSON.stringify(b.project.name)}`];
  if (t.colour) L.push('colors:', `  background: "${t.colour.ground}"`, `  text: "${t.colour.text}"`, `  primary: "${t.colour.action}"`, `  on-primary: "${t.colour.onAction}"`);
  if (t.type) L.push('typography:', `  display: { fontFamily: ${JSON.stringify(t.type.display)} }`, `  body: { fontFamily: ${JSON.stringify(t.type.text)} }`);
  L.push('---', '', '# Design', '', '## Overview', `${b.objective.name}.${b.objective.audience ? ` ${b.objective.audience}.` : ''} Exported from a Visual Consensus agreement (${b.status}).`, '', '## Decisions');
  for (const d of b.decisions) L.push(`- **${d.name}** (${d.scope.toLowerCase()}): ${d.choice.label}. ${title(d.choice.means)}.`);
  L.push('', "## Do's and Don'ts", ...b.decisions.map(d => `- Do: ${d.tests[0].describe}`));
  for (const d of b.decisions) for (const a of d.alternatives) if (a.status === 'rejected') L.push(`- Don't: use “${a.label}” for ${d.name.toLowerCase()}; the client ruled it out.`);
  return L.join('\n') + '\n';
}

/* ---------- portable session files ---------- */

// Everything needed to reopen a session elsewhere. Imported packs travel with it.
export function exportSession(pack, session, { embedPack = false } = {}) {
  const st = replay(pack, session);
  return { format: FORMATS.session, version: VERSION, exported: new Date().toISOString(), pack: session.pack, seed: session.seed,
    events: session.events, ...(embedPack ? { pack_file: pack } : {}), agreement: agreement(st) };
}
// Accepts a session file or an agreement-free session. Returns { session } or throws with a plain reason.
export function importSession(data, pack) {
  if (!data || typeof data !== 'object') throw new Error('The file is not a session.');
  if (data.format === FORMATS.agreement) throw new Error('This is an agreement, which is the result of a session. Import the session file to continue working.');
  const session = { format: data.format, version: data.version, pack: data.pack, seed: data.seed | 0, events: data.events, undone: [] };
  replay(pack, session); // throws if it does not fit
  return session;
}
