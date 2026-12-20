import { OBJECTIVES, DIMENSIONS, REASONS, BASIS, SOURCES, dim, opt, recommended } from './knowledge.js';
import * as E from './engine.js';
import { render, describe, inspect } from './mock.js';

const $ = s => document.querySelector(s), KEY = 'visual-consensus-session';
const stage = $('#stage'), say = $('#say'), strip = $('#strip'), dlg = $('#pick');
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const proof = (spec, o = {}) => `<div class="proof" role="img" aria-label="${esc(describe(spec))}"${o.data || ''}>${render(spec, o)}</div>`;
const number = Object.fromEntries(DIMENSIONS.map((d, i) => [d.id, i + 1]));
const numbers = ids => Object.fromEntries(ids.map(d => [d, number[d]]));
const words = ['no', 'one', 'two', 'three'];

let s, pair, step = 'pairs', built = null;

/* Session state */
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ s, step, pair })); } catch { /* private mode: the session just isn't kept */ } };
function load() {
  try {
    const k = JSON.parse(localStorage.getItem(KEY));
    if (k?.s?.v === 1 && k.s.rounds.length) { s = k.s; step = k.step; pair = k.pair; return true; }
  } catch { /* unreadable: start fresh */ }
  return false;
}
function start(objective) {
  s = E.createSession(objective); step = 'pairs'; built = null; pair = E.nextPair(s);
  say.textContent = ''; draw(); save();
}

/* Hero and objective switch */
$('#three').innerHTML = OBJECTIVES.map(o => {
  const spec = recommended(o.id);
  return `<div class="agency"><button class="cover" data-goal="${o.id}">${o.name}</button><span>${o.who}</span><div class="sheet" aria-hidden="true">${render(spec, { stickers: numbers(['opening', 'type', 'nav', 'listings']) })}</div></div>`;
}).join('');
$('#three').addEventListener('click', e => {
  const b = e.target.closest('[data-goal]'); if (!b) return;
  start(b.dataset.goal); $('#session-h').focus({ preventScroll: true }); go($('#session'));
});
$('#goal').innerHTML = OBJECTIVES.map(o => `<label><input type="radio" name="goal" value="${o.id}"><span>${o.name.toLowerCase()}</span></label>`).join('');
$('#goal').addEventListener('change', e => start(e.target.value));
const go = el => el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

/* Control strip */
function drawStrip() {
  strip.innerHTML = DIMENSIONS.map(d => {
    const st = E.status(s, d.id), w = { open: 'Open', leaning: 'Leaning', agreed: 'Agreed' }[st];
    return `<button class="patch ${st}" data-open="${d.id}" aria-label="${d.name}. ${w}${st === 'open' ? '' : ': ' + opt(d.id, E.best(s, d.id).id).name}. Choose directly."><b>${number[d.id]} ${d.name}</b><span>${st === 'open' ? 'Open' : opt(d.id, E.best(s, d.id).id).name}</span></button>`;
  }).join('');
}

/* Stage 1: compare */
function drawPairs() {
  if (!pair || s.rounds.length >= E.ROUNDS) return toSettle();
  const n = pair.varied.length, side = k => `<div class="side">
    <button class="btn" data-pick="${k}" data-key="pick-${k}">Choose ${k.toUpperCase()}<kbd>${k === 'a' ? '← key' : '→ key'}</kbd></button>
    ${proof(pair[k], { stickers: numbers(pair.varied), data: ` data-pick="${k}"` })}
    <ul class="marks">${pair.varied.map(d => `<li data-hot="${d}"><i class="dot">${number[d]}</i><span><b>${opt(d, pair[k][d]).name}</b><br>${opt(d, pair[k][d]).does}</span><span class="verdict"><button class="small" data-keep="${d}" data-o="${pair[k][d]}" aria-label="Keep ${opt(d, pair[k][d]).name}">Keep</button><button class="small no" data-reject="${d}" data-o="${pair[k][d]}" aria-label="Rule out ${opt(d, pair[k][d]).name}">Not this</button></span></li>`).join('')}</ul></div>`;
  stage.innerHTML = `<p>Look ${s.rounds.length + 1} of ${E.ROUNDS}. These two differ in ${words[n]} ${n === 1 ? 'place' : 'places'}, marked with stickers. Choose a side, or judge a single element. Our guess is already made; you’ll see it after you choose.</p>
    <div class="duo">${side('a')}${side('b')}</div>
    <div class="under"><button class="btn alt" data-pick="none" data-key="pick-none">Neither is right</button><button class="btn alt" data-settle>${s.rounds.length ? 'Finish early' : 'Skip to the list'}</button></div>`;
}
function pick(k) {
  const guess = pair.guess, sure = Math.round(pair.sure * 100), hit = E.choose(s, pair, k), sc = E.score(s), t = E.tasteWords(s);
  say.innerHTML = k === 'none' ? 'Noted. Neither of those will come first again.'
    : `We guessed ${guess.toUpperCase()}${sure < 60 ? ', only just' : `, ${sure}% sure`}. ${hit ? '<strong>Right.</strong>' : '<strong>Wrong,</strong> and that teaches us more.'} ${sc.right} of ${sc.of} so far.${t.length ? ` You seem to like ${t.join(' and ')}.` : ''}`;
  pair = E.nextPair(s); draw(); save();
  if (say.getBoundingClientRect().top < 0) go(say);
}
function element(d, o, keep) {
  if (keep) E.keep(s, d, o);
  else if (!E.reject(s, d, o)) { say.textContent = 'That’s the last option left for this decision, so it has to stay.'; return; }
  const name = opt(d, o).name;
  say.innerHTML = keep ? `<strong>${dim(d).name} is agreed:</strong> ${name.toLowerCase()}.` : `<strong>Ruled out:</strong> ${name.toLowerCase()}. You won’t see it again.`;
  pair = E.narrow(s, pair, d);
  if (!pair.varied.length) { s.rounds.push({ a: pair.a, b: pair.b, varied: [], pick: 'elements', guess: null, sure: 0 }); pair = E.nextPair(s); }
  draw(); save();
}

/* Stage 2: settle */
function toSettle() { step = 'settle'; draw(); save(); }
function drawSettle() {
  const spec = E.currentSpec(s), bad = E.conflicts(s), left = DIMENSIONS.filter(d => !s.agreed[d.id]);
  stage.innerHTML = `<p>This is where your choices lead. Agree to each decision, or change it. Nothing counts as agreed until you say so.</p>
  <div class="settle">${proof(spec, { stickers: number })}
  <div>${bad.map((c, i) => `<div class="clash"><b>${c.kind === 'goal' ? 'Works against the objective' : c.must ? 'These can’t be built together' : 'Two choices disagree'}</b>${esc(c.text)}<div class="under"><button class="small" data-fix="${i}">Change to “${Object.entries(c.fix).map(([d, o]) => opt(d, o).name.toLowerCase()).join(', ')}”</button>${c.must ? '' : `<button class="small" data-over="${i}">Keep mine, and note it</button>`}</div></div>`).join('')}
  <ul class="rows">${DIMENSIONS.map(d => {
    const o = opt(d.id, spec[d.id]), st = E.status(s, d.id), note = s.notes[d.id];
    return `<li data-hot="${d.id}"><i class="dot ${st}">${number[d.id]}</i><span><b>${d.name}: ${o.name.toLowerCase()}</b>${{ open: 'Still open. This is our suggestion.', leaning: 'You’re leaning this way.', agreed: `Agreed, ${s.how[d.id]}.` }[st]} ${note === undefined ? `<button class="linkish" data-note="${d.id}">Add a note</button>` : ''}</span><span class="verdict">${st === 'agreed' ? '' : `<button class="small" data-agree="${d.id}" aria-label="Agree to ${d.name}">Agree</button>`}<button class="small" data-open="${d.id}" aria-label="Change ${d.name}">Change</button></span>${note === undefined ? '' : `<label class="note"><input data-noted="${d.id}" value="${esc(note)}" maxlength="240" placeholder="What the builder should know" aria-label="Note on ${d.name}"></label>`}</li>`;
  }).join('')}</ul>
  <div class="end">${left.length ? `<button class="btn" data-all>${left.length === 8 ? 'Agree to all eight' : left.length === 1 ? 'Agree to the last one' : `Agree to the other ${left.length}`}</button>` : `<button class="btn" data-sign>Sign off</button>`}${s.rounds.length < E.ROUNDS && E.nextPair(structuredClone(s)) ? '<button class="btn alt" data-more>Compare more</button>' : ''}<button class="btn alt" data-again>Start again</button></div></div></div>`;
}

/* Stage 3: signed, export, check */
function drawSigned() {
  const b = E.brief(s);
  stage.innerHTML = `<div class="signed"><div class="paper"><div class="paper-head"><h3>Eight decisions, signed off${b.evidence.comparisons ? ` after ${b.evidence.comparisons} ${b.evidence.comparisons === 1 ? 'look' : 'looks'}` : ''}</h3><div class="stamp" role="img" aria-label="Stamped: good to build">Good<br>to build</div></div><pre tabindex="0" aria-label="The design agreement">${esc(E.toMarkdown(b))}</pre>
    <div class="end"><button class="small" data-copy>Copy for your coding agent</button><button class="small" data-save="md">Download as text</button><button class="small" data-save="json">Download as JSON</button><button class="small" data-reopen>Reopen</button></div></div>
    <div class="checker"><h3>Did the agent build what you agreed?</h3><p>Paste the agreement into a real coding agent, or watch the check work here. The agent below is simulated. The check is real: it reads the finished page and compares what it finds with what you signed.</p>
    <div class="end"><button class="btn" data-build="careless">Let a careless agent build it</button><button class="btn alt" data-build="faithful">Let a careful one try</button></div><div id="built"></div></div></div>`;
  if (built) drawBuilt();
}
function drawBuilt() {
  const box = $('#built'), want = E.currentSpec(s);
  box.innerHTML = `<div id="verdict"></div>${proof(built.spec)}`;
  document.fonts.ready.then(() => {
    const found = inspect(box), miss = DIMENSIONS.filter(d => found[d.id] !== want[d.id]);
    box.querySelector('#verdict').innerHTML = `<p class="say" role="status"><strong>${miss.length ? `${miss.length === 1 ? 'One decision was' : `${words[miss.length] || miss.length} decisions were`.replace(/^./, c => c.toUpperCase())} not followed.` : 'All eight decisions were followed.'}</strong></p>
    <ul class="results">${DIMENSIONS.map(d => {
      const ok = found[d.id] === want[d.id], f = found[d.id] ? opt(d.id, found[d.id]).name.toLowerCase() : 'something we don’t recognise';
      return `<li class="${ok ? '' : 'bad'}"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="${ok ? 'M3 10l4 4 8-10' : 'M4 4l10 10M14 4L4 14'}"/></svg><span>${d.name}: ${ok ? f : `you agreed on ${opt(d.id, want[d.id]).name.toLowerCase()}, the page has ${f}`}</span></li>`;
    }).join('')}</ul>`;
  });
}
function build(kind) {
  const spec = E.currentSpec(s);
  if (kind === 'careless') { // two decisions changed at random, the way a vague brief drifts
    const ids = DIMENSIONS.map(d => d.id).filter(d => d !== 'motion').sort(() => Math.random() - .5).slice(0, 2);
    // A map would also remove the moving picture, a third change, so it only appears when nothing moves.
    for (const d of ids) {
      const others = dim(d).options.filter(o => o.id !== spec[d] && (o.id !== 'map' || spec.motion === 'still'));
      spec[d] = others[Math.random() * others.length | 0].id;
    }
  }
  built = { spec }; drawBuilt();
}

/* Choose one decision directly */
function openPick(d) {
  const spec = E.currentSpec(s), D = dim(d), rec = recommended(s.objective)[d], goal = OBJECTIVES.find(o => o.id === s.objective).name.toLowerCase();
  dlg.innerHTML = `<div class="dlg-head"><h2 id="pick-h">${D.ask}</h2><button class="small" data-close>Close</button></div><div class="opts">${D.options.map(o => `<div class="opt${s.agreed[d] === o.id ? ' on' : ''}">${proof({ ...spec, [d]: o.id })}<button class="cover" data-choose="${d}" data-o="${o.id}" aria-pressed="${s.agreed[d] === o.id}">${o.name}</button><span>${o.does}.</span>${o.id === rec ? `<em>Suggested to ${goal}</em>` : o.fit[s.objective] <= -2 ? `<em class="bad">Works against “${goal}”</em>` : ''}</div>`).join('')}</div>`;
  dlg.showModal();
}
dlg.addEventListener('click', e => {
  const c = e.target.closest('[data-choose]');
  if (c) {
    const d = c.dataset.choose, o = c.dataset.o; E.keep(s, d, o, 'you chose it');
    say.innerHTML = `<strong>${dim(d).name} is agreed:</strong> ${opt(d, o).name.toLowerCase()}.`;
    s.signed = false; built = null; if (step === 'signed') step = 'settle';
    if (step === 'pairs') pair = E.nextPair(s);
    dlg.close(); draw(); save();
  } else if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
});

/* Events */
strip.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openPick(b.dataset.open); });
stage.addEventListener('click', async e => {
  const b = e.target.closest('button, [data-pick]'); if (!b) return;
  const t = b.dataset;
  if (t.pick) return pick(t.pick);
  if (t.keep) return element(t.keep, t.o, true);
  if (t.reject) return element(t.reject, t.o, false);
  if (t.open) return openPick(t.open);
  if (t.build) return build(t.build);
  if ('copy' in t || t.save) return exportBrief(b, t.save);
  if (t.note) { s.notes[t.note] = ''; draw(); stage.querySelector(`[data-noted="${t.note}"]`).focus(); return; }
  if (t.agree) E.keep(s, t.agree, E.best(s, t.agree).id, 'you confirmed it');
  else if (t.fix) { const c = E.conflicts(s)[t.fix]; for (const [d, o] of Object.entries(c.fix)) E.keep(s, d, o, 'changed to settle a conflict'); say.textContent = 'Settled.'; }
  else if (t.over) { E.override(s, E.conflicts(s)[t.over]); say.textContent = 'Your choice stands. The tension goes into the agreement so nobody is surprised later.'; }
  else if ('all' in t) { const spec = E.currentSpec(s); for (const d of DIMENSIONS) if (!s.agreed[d.id]) E.keep(s, d.id, spec[d.id], 'you confirmed it'); say.textContent = E.ready(s) ? 'Everything is agreed. Sign off when you’re happy.' : 'Agreed, but there’s a conflict left to settle.'; }
  else if ('sign' in t) {
    if (!E.ready(s)) { say.textContent = 'There’s a conflict left to settle before you can sign.'; stage.querySelector('.clash button')?.focus(); return; }
    s.signed = true; step = 'signed'; built = null; say.innerHTML = '<strong>Signed.</strong> This is what your coding agent gets.';
  }
  else if ('settle' in t) step = 'settle';
  else if ('more' in t) { step = 'pairs'; pair = E.nextPair(s); }
  else if ('reopen' in t) { s.signed = false; step = 'settle'; say.textContent = 'Reopened.'; }
  else if ('again' in t) return start(s.objective);
  draw(); save();
});
stage.addEventListener('input', e => { const d = e.target.dataset.noted; if (d) { s.notes[d] = e.target.value; save(); } });
for (const on of ['mouseover', 'mouseout']) stage.addEventListener(on, e => {
  const li = e.target.closest('[data-hot]'); if (!li) return;
  (li.closest('.side, .settle')).querySelectorAll(`.stk[data-d="${li.dataset.hot}"]`).forEach(x => x.classList.toggle('hot', on === 'mouseover'));
});
document.addEventListener('keydown', e => {
  if (step !== 'pairs' || dlg.open || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input, select, textarea, [tabindex="0"]')) return;
  const k = { ArrowLeft: 'a', ArrowRight: 'b' }[e.key], r = stage.getBoundingClientRect();
  if (k && r.top < innerHeight * .7 && r.bottom > innerHeight * .3) { e.preventDefault(); pick(k); }
});
async function exportBrief(b, kind) {
  const data = E.brief(s), text = kind === 'json' ? JSON.stringify(data, null, 2) : E.toMarkdown(data), was = b.textContent;
  if (kind) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/markdown' }));
    a.download = `design-agreement.${kind}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); return;
  }
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
  catch { getSelection().selectAllChildren(stage.querySelector('pre')); b.textContent = 'Selected, press Ctrl+C'; }
  setTimeout(() => { b.textContent = was; }, 1800);
}

function draw() {
  const key = document.activeElement?.dataset?.key, inside = stage.contains(document.activeElement);
  $(`#goal [value=${s.objective}]`).checked = true;
  ({ pairs: drawPairs, settle: drawSettle, signed: drawSigned })[step]();
  drawStrip();
  // Redrawing removes the pressed button, so hand focus to its successor.
  if (inside) (stage.querySelector(`[data-key="${key}"]`) || stage.querySelector('.clash button, .btn'))?.focus({ preventScroll: true });
}

/* Knowledge table */
const GLYPH = {
  measured: '<circle cx="8" cy="8" r="7" fill="currentColor"/>',
  advice: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 2a6 6 0 0 1 0 12Z" fill="currentColor"/>',
  observed: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="8" r="2.4" fill="currentColor"/>',
  judgement: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/>'
};
const glyph = b => `<svg class="basis" viewBox="0 0 16 16" aria-hidden="true">${GLYPH[b]}</svg>`;
const recs = Object.fromEntries(OBJECTIVES.map(o => [o.id, recommended(o.id)]));
$('#matrix').innerHTML = `<thead><tr><th scope="col">Decision</th>${OBJECTIVES.map(o => `<th scope="col">${o.name}</th>`).join('')}</tr></thead><tbody>${DIMENSIONS.map(d => `<tr><th scope="row">${d.name}</th>${OBJECTIVES.map(o => `<td><button class="cell" data-c="${o.id}/${d.id}" aria-pressed="false">${opt(d.id, recs[o.id][d.id]).name}${glyph(REASONS[o.id][d.id][1])}</button></td>`).join('')}</tr>`).join('')}</tbody>`;
function showCell(id) {
  const [o, d] = id.split('/'), [text, basis, src] = REASONS[o][d];
  document.querySelectorAll('.cell').forEach(c => c.setAttribute('aria-pressed', c.dataset.c === id));
  $('#why-cell').innerHTML = `<h3>${opt(d, recs[o][d]).name}</h3><p>${text}</p><p class="b">${glyph(basis)}${BASIS[basis]}</p>${src ? `<p><a href="${SOURCES[src].url}">${SOURCES[src].label}</a></p>` : ''}`;
}
$('#matrix').addEventListener('click', e => { const c = e.target.closest('.cell'); if (c) showCell(c.dataset.c); });
showCell('prestige/nav');
const count = Object.keys(BASIS).map(b => [b, OBJECTIVES.flatMap(o => DIMENSIONS.map(d => REASONS[o.id][d.id][1])).filter(x => x === b).length]);
$('#tally').textContent = `Of these 24 recommendations, ${count[0][1]} rest on a published measurement, ${count[1][1]} on published advice, ${count[2][1]} on what we saw on live sites, and ${count[3][1]} on our own judgement. Replacing judgement with evidence is the work ahead.`;

if (load()) { if (step === 'signed' && !s.signed) step = 'settle'; draw(); say.textContent = 'Picked up where you left off.'; }
else start('leads');
