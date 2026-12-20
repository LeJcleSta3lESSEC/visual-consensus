// The consensus engine. No network, no AI model: a small preference model that
// starts from the objective and is corrected by every choice you make.
import { DIMENSIONS, TRAITS, TRAIT_WORDS, OBJECTIVES, REASONS, BASIS, SOURCES, CLASHES, CRITICAL, MUST_WORK, dim, opt, recommended } from './knowledge.js';

export const ROUNDS = 6;
const PER_ROUND = 3;
const FIT = .55, TEMP = .75, LEARN = .9;

function rng(state) { // mulberry32, so a session can be replayed from its seed
  let t = state.seed = (state.seed + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ t >>> 15, 1 | t);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

export function createSession(objective, seed = Date.now() | 0) {
  return { v: 1, objective, seed, taste: TRAITS.map(() => 0),
    lean: Object.fromEntries(DIMENSIONS.map(d => [d.id, Object.fromEntries(d.options.map(o => [o.id, 0]))])),
    agreed: {}, how: {}, rejected: {}, tested: {}, notes: {}, overrides: {}, rounds: [], signed: false };
}

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const allowed = (s, D) => {
  const a = D.options.filter(o => !(s.rejected[D.id] || []).includes(o.id));
  return a.length ? a : D.options;
};
export const utility = (s, d, o) => FIT * opt(d, o).fit[s.objective] + dot(s.taste, opt(d, o).traits) + s.lean[d][o];

export function odds(s, d) {
  const D = dim(d);
  if (s.agreed[d]) return D.options.map(o => ({ id: o.id, p: o.id === s.agreed[d] ? 1 : 0 }));
  const ok = allowed(s, D), e = ok.map(o => Math.exp(utility(s, d, o.id) / TEMP)), sum = e.reduce((a, b) => a + b, 0);
  return D.options.map(o => { const i = ok.indexOf(o); return { id: o.id, p: i < 0 ? 0 : e[i] / sum }; });
}
export const best = (s, d) => odds(s, d).reduce((a, b) => b.p > a.p ? b : a);
export const currentSpec = s => Object.fromEntries(DIMENSIONS.map(d => [d.id, best(s, d.id).id]));

export function status(s, d) {
  if (s.agreed[d]) return 'agreed';
  return s.tested[d] && best(s, d).p >= .5 ? 'leaning' : 'open';
}

// Ask about what is least settled, and favour what has not been shown yet.
export function nextPair(s) {
  const free = DIMENSIONS.filter(d => !s.agreed[d.id] && allowed(s, d).length > 1);
  if (!free.length) return null;
  const entropy = d => -odds(s, d.id).reduce((t, o) => t + (o.p ? o.p * Math.log(o.p) : 0), 0);
  const order = s.rounds.length === 0
    ? ['opening', 'type', 'colour'].map(dim).filter(d => free.includes(d)).concat(free.filter(d => !['opening', 'type', 'colour'].includes(d.id)))
    : free.map(d => ({ d, w: entropy(d) - 1.2 * (s.tested[d.id] || 0) + rng(s) * .2 })).sort((a, b) => b.w - a.w).map(x => x.d);
  const varied = order.slice(0, PER_ROUND).map(d => d.id);
  const quick = currentSpec(s), slow = { ...quick };
  for (const d of varied) {
    const live = odds(s, d).filter(o => o.p > 0).sort((a, b) => b.p - a.p);
    // Now and then a third option comes in, so nothing is ruled out unseen.
    const rival = live.length > 2 && rng(s) < .3 ? live[2] : live[1];
    const [a, b] = [live[0].id, rival.id].sort((x, y) => opt(d, y).traits[0] - opt(d, x).traits[0]);
    quick[d] = a; slow[d] = b;
  }
  const flip = rng(s) < .5;
  const pair = { a: flip ? slow : quick, b: flip ? quick : slow, varied: DIMENSIONS.filter(d => varied.includes(d.id)).map(d => d.id) };
  return weigh(s, pair);
}

// How sure the model is about this pair, and which side it expects you to take.
export function weigh(s, pair) {
  const total = side => pair.varied.reduce((t, d) => t + utility(s, d, pair[side][d]), 0);
  const p = 1 / (1 + Math.exp(-(total('a') - total('b'))));
  return { ...pair, pA: p, guess: p >= .5 ? 'a' : 'b', sure: Math.max(p, 1 - p) };
}

// A verdict on one element settles it on both sides, so the pair gets simpler.
export function narrow(s, pair, d) {
  const o = best(s, d).id;
  return weigh(s, { a: { ...pair.a, [d]: o }, b: { ...pair.b, [d]: o }, varied: pair.varied.filter(x => x !== d) });
}

export function choose(s, pair, pick) { // pick: 'a' | 'b' | 'none'
  if (pick === 'none') {
    for (const d of pair.varied) for (const side of ['a', 'b']) s.lean[d][pair[side][d]] -= .5;
  } else {
    const win = pair[pick], lose = pair[pick === 'a' ? 'b' : 'a'], miss = 1 - (pick === 'a' ? pair.pA : 1 - pair.pA);
    for (const d of pair.varied) {
      if (s.agreed[d]) continue;
      const w = opt(d, win[d]).traits, l = opt(d, lose[d]).traits;
      TRAITS.forEach((_, i) => { s.taste[i] += LEARN * miss * (w[i] - l[i]) / pair.varied.length; });
      s.lean[d][win[d]] += .3 + .5 * miss;
      s.lean[d][lose[d]] -= .3 + .5 * miss;
    }
  }
  for (const d of pair.varied) s.tested[d] = (s.tested[d] || 0) + 1;
  s.rounds.push({ a: pair.a, b: pair.b, varied: pair.varied, pick, guess: pair.guess, sure: +pair.sure.toFixed(2) });
  return pick !== 'none' && pick === pair.guess;
}

export function keep(s, d, o, how = 'you kept it') {
  if (s.agreed[d] !== o) {
    const others = dim(d).options.filter(x => x.id !== o);
    TRAITS.forEach((_, i) => { s.taste[i] += .25 * (opt(d, o).traits[i] - others.reduce((t, x) => t + x.traits[i], 0) / others.length); });
  }
  s.agreed[d] = o; s.how[d] = how; s.tested[d] = s.tested[d] || 1;
  s.rejected[d] = (s.rejected[d] || []).filter(x => x !== o);
}
export function reject(s, d, o) {
  if (s.agreed[d] === o) reopen(s, d);
  const r = s.rejected[d] = s.rejected[d] || [];
  if (r.includes(o)) return true;
  if (r.length >= dim(d).options.length - 1) return false; // something has to be left
  r.push(o);
  TRAITS.forEach((_, i) => { s.taste[i] -= .2 * opt(d, o).traits[i]; });
  s.tested[d] = s.tested[d] || 1;
  return true;
}
export const unreject = (s, d, o) => { s.rejected[d] = (s.rejected[d] || []).filter(x => x !== o); };
export const reopen = (s, d) => { delete s.agreed[d]; delete s.how[d]; };

export function conflicts(s) {
  const spec = currentSpec(s), rec = recommended(s.objective), out = [];
  const goal = OBJECTIVES.find(o => o.id === s.objective).name.toLowerCase();
  for (const d of DIMENSIONS) {
    const f = opt(d.id, spec[d.id]).fit[s.objective];
    if (f <= -2 || (f <= -1 && CRITICAL[s.objective].includes(d.id)))
      out.push({ id: `goal-${d.id}-${spec[d.id]}`, kind: 'goal', dims: [d.id],
        text: `“${opt(d.id, spec[d.id]).name}” works against “${goal}”. The case for “${opt(d.id, rec[d.id]).name}”: ${REASONS[s.objective][d.id][0]}`, fix: { [d.id]: rec[d.id] } });
  }
  for (const c of CLASHES)
    if (Object.entries(c.when).every(([d, o]) => spec[d] === o)) out.push({ ...c, kind: 'clash', dims: Object.keys(c.when) });
  return out.filter(c => c.must || !s.overrides[c.id]);
}
export const override = (s, c) => { s.overrides[c.id] = c.text; };
// An accepted tension only counts while the choices behind it still stand.
function liveOverrides(s) {
  const bare = { ...s, overrides: {} };
  return conflicts(bare).filter(c => !c.must && s.overrides[c.id]).map(c => c.text);
}

export const ready = s => DIMENSIONS.every(d => s.agreed[d.id]) && conflicts(s).length === 0;
export const score = s => {
  const r = s.rounds.filter(x => x.pick === 'a' || x.pick === 'b');
  return { right: r.filter(x => x.pick === x.guess).length, of: r.length };
};

export function tasteWords(s) {
  return TRAITS.map((t, i) => ({ t, v: s.taste[i] })).filter(x => Math.abs(x.v) > .25)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 2).map(x => TRAIT_WORDS[x.t][x.v > 0 ? 1 : 0]);
}

export const TOKENS = {
  type: {
    didone: { display: 'Bodoni Moda', text: 'Hanken Grotesk' },
    grotesk: { display: 'Hanken Grotesk', text: 'Hanken Grotesk' },
    condensed: { display: 'Sofia Sans Extra Condensed', text: 'Hanken Grotesk' }
  },
  colour: {
    gallery: { ground: '#FFFFFF', text: '#111111', action: '#111111', onAction: '#FFFFFF' },
    plaster: { ground: '#EBCFC3', text: '#3A1712', action: '#7A2A1D', onAction: '#FFFFFF' },
    night: { ground: '#10302A', text: '#EAF0E4', action: '#E7C98B', onAction: '#10302A' },
    signal: { ground: '#FFFFFF', text: '#10203F', action: '#0B46D9', onAction: '#FFFFFF' }
  }
};

const CHECKS = {
  opening: { search: 'The first screen contains a working search field.', portrait: 'The first screen shows one picture and one name, with no form and no button.', pitch: 'The first screen has one sentence of promise and exactly one button.', map: 'The first screen shows a map with more than one home on it.' },
  type: { didone: 'Headings are set in Bodoni Moda. Text under 16px is not.', grotesk: 'Headings and text are set in Hanken Grotesk.', condensed: 'Headings are set in Sofia Sans Extra Condensed.' },
  colour: { gallery: 'Page ground is #FFFFFF; strong colour comes only from pictures.', plaster: 'Page ground is #EBCFC3.', night: 'Page ground is #10302A.', signal: '#0B46D9 appears only on things you can press.' },
  nav: { quiet: 'Only the name and a labelled menu button show in the bar.', full: 'At least five links are visible in the bar on desktop.', call: 'A telephone link is visible in the bar on every screen size.' },
  listings: { single: 'Each home takes the full width.', pairs: 'Two homes share a row at clearly different sizes.', grid: 'All homes have the same size, two or more per row.', rows: 'One home per row, with figures aligned in columns.' },
  facts: { name: 'A home shows its name and place, and no figures.', essentials: 'Every home shows price, bedrooms and area, in that order.', full: 'Every home shows price, bedrooms, area, price per m², energy rating and days listed.' },
  contact: { quiet: 'One written invitation at the end of the page, no form.', qualify: 'The form asks three questions and no more before contact details.', bar: 'A bar with call, message and book stays at the bottom of the screen.', alert: 'A search can be saved with an email address alone.' },
  motion: { still: 'No animation runs without being asked for.', drift: 'The main picture moves slowly, and stops when reduced motion is requested.', fade: 'Pictures change by fading, and hold still when reduced motion is requested.' }
};

export function brief(s) {
  const spec = currentSpec(s), o = OBJECTIVES.find(x => x.id === s.objective), rec = recommended(s.objective);
  return {
    format: 'visual-consensus/agreement', version: '0.1',
    objective: { id: o.id, name: o.name, audience: o.who },
    status: ready(s) && s.signed ? 'agreed' : 'draft',
    decisions: DIMENSIONS.map(d => {
      const r = REASONS[s.objective][d.id], follows = spec[d.id] === rec[d.id];
      return {
        id: d.id, name: d.name, choice: spec[d.id], label: opt(d.id, spec[d.id]).name, means: opt(d.id, spec[d.id]).does,
        state: status(s, d.id), settled_by: s.how[d.id] || null, follows_recommendation: follows,
        reason: follows ? r[0] : 'The client’s own preference, chosen over the recommendation for this objective.',
        basis: follows ? BASIS[r[1]] : null, source: follows && r[2] ? SOURCES[r[2]].url : null,
        rejected: (s.rejected[d.id] || []).map(x => opt(d.id, x).name), note: s.notes[d.id] || null, check: CHECKS[d.id][spec[d.id]]
      };
    }),
    tokens: { type: TOKENS.type[spec.type], colour: TOKENS.colour[spec.colour] },
    accepted_tensions: liveOverrides(s), must_keep_working: MUST_WORK[s.objective],
    evidence: { comparisons: s.rounds.length, guessed_right: score(s).right, guessed_of: score(s).of }
  };
}

export function toMarkdown(b) {
  const L = ['# Design agreement', '', `Objective: ${b.objective.name}. ${b.objective.audience}.`,
    `Status: ${b.status === 'agreed' ? 'agreed, good to build' : 'draft, do not build yet'}.`, '',
    'Build exactly what is decided here. If something is missing or unclear, ask before you fill the gap.', '', '## Decisions'];
  b.decisions.forEach((d, i) => {
    L.push('', `### ${i + 1}. ${d.name}: ${d.label}`, `${d.means}.`, `Why: ${d.reason}${d.basis ? ` (${d.basis}.)` : ''}`, `Check: ${d.check}`);
    if (d.source) L.push(`Source: ${d.source}`);
    if (d.rejected.length) L.push(`Ruled out: ${d.rejected.join(', ')}.`);
    if (d.note) L.push(`Client note: ${d.note}`);
  });
  const c = b.tokens.colour;
  L.push('', '## Values', `Display type: ${b.tokens.type.display}. Text type: ${b.tokens.type.text}.`,
    `Ground ${c.ground}, text ${c.text}, action ${c.action}, text on action ${c.onAction}.`);
  if (b.accepted_tensions.length) L.push('', '## Tensions the client accepted', ...b.accepted_tensions.map(t => `- ${t}`));
  L.push('', '## Must keep working', ...b.must_keep_working.map(t => `- ${t}`));
  return L.join('\n') + '\n';
}
