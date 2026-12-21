// The playground. Three places you can move between freely:
//   Compare: two designs, choose or judge single elements.
//   Shape:   one design, select any part, try alternatives, move sliders, or use it as a visitor.
//   Agree:   confirm every decision, settle conflicts, sign, export, check a build.
import * as E from './engine.js';
import { draw, inspect, describe, pageOf } from './render.js';
import { runCheck } from './verify.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const stage = $('#stage'), sayEl = $('#say'), rail = $('#rail'), dlg = $('#dlg');
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch { /* nothing to remove */ } } };
const words = ['no', 'one', 'two', 'three'], cap = s => s[0].toUpperCase() + s.slice(1);
const STATE = { open: 'Open', leaning: 'Leaning', agreed: 'Agreed', locked: 'Locked' };
const ICON = { undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', lock: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z' };
const svg = (d, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const GLYPH = { measured: '<circle cx="8" cy="8" r="7" fill="currentColor"/>', research: '<circle cx="8" cy="8" r="7" fill="currentColor"/>', standard: '<rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor"/>',
  advice: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 2a6 6 0 0 1 0 12Z" fill="currentColor"/>', observed: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="8" r="2.4" fill="currentColor"/>', judgement: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/>' };

let catalog = [], pack, session, st, step = 'compare', sel = null, mode = 'design', view = 'desktop', before = false, cmode = null, wholePage = true, built = null, atlas = {}, lastSession = null, number = {};

const say = html => { sayEl.innerHTML = html || ''; };
const D = id => E.dim(pack, id), O = (d, o) => E.opt(pack, d, o);
const key = () => `vc2.session.${pack.id}`;
const save = () => { store.set(key(), { session, step, sel }); store.set('vc2.last', pack.id); };

/* ---------- packs ---------- */
async function loadCatalog() {
  const list = await (await fetch(new URL('../packs/index.json', import.meta.url))).json();
  catalog = list.map(p => ({ ...p, builtin: true }));
  for (const id of store.get('vc2.imported') || []) { const p = store.get(`vc2.pack.${id}`); if (p && !E.validatePack(p).length) catalog.push({ id, name: p.name, summary: p.summary, imported: true }); }
}
async function getPack(id) {
  const c = catalog.find(x => x.id === id) || catalog[0];
  if (c.imported) return store.get(`vc2.pack.${c.id}`);
  const p = await (await fetch(new URL(`../packs/${c.file}`, import.meta.url))).json();
  const errors = E.validatePack(p, { builtin: true });
  if (errors.length) throw new Error(`The built-in pack "${c.id}" is not valid: ${errors[0]}`);
  return { ...p, builtin: true };
}
async function openPack(id, goal) {
  pack = await getPack(id);
  number = Object.fromEntries(pack.dimensions.map((d, i) => [d.id, i + 1]));
  const kept = store.get(key());
  session = null; step = 'compare'; sel = null; built = null; cmode = null; before = false; mode = 'design';
  if (kept?.session) { try { E.replay(pack, kept.session); session = kept.session; step = kept.step || 'compare'; sel = kept.sel; } catch { /* does not fit this pack any more: start fresh */ } }
  let note = session ? 'Picked up where you left off.' : '';
  if (!session && pack.id === 'estate') { const old = E.migrate(store.get('visual-consensus-session'), pack); if (old) { session = old; note = 'Carried over the session from the earlier version.'; } }
  if (!session) session = E.newSession(pack, pack.objectives.some(o => o.id === goal) ? goal : pack.objectives[0].id);
  st = E.replay(pack, session);
  if (goal && goal !== st.objective && pack.objectives.some(o => o.id === goal)) st = E.act(pack, session, { t: 'objective', objective: goal }).state;
  $('#proj-name').textContent = pack.name;
  $('#goal').innerHTML = pack.objectives.map(o => `<label><input type="radio" name="goal" value="${o.id}"><span>${esc(o.name)}</span></label>`).join('');
  save(); render(); say(note);
}

/* ---------- drawing helpers ---------- */
const ph = (k, cls = 'proof') => `<div class="${cls}" data-proof="${k}"></div>`;
function fill(k, spec, o = {}, root = stage) {
  const el = $(`[data-proof="${k}"]`, root); if (!el) return null;
  if (!o.live) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', describe(pack, spec)); }
  return draw(el, pack, spec, { values: st.values, ...o });
}
const numbers = ids => Object.fromEntries(ids.map(d => [d, number[d]]));
const evidence = id => { const r = atlas[id] || pack.evidence?.[id]; return r ? `<a href="../atlas/#record=${encodeURIComponent(id)}">${esc(r.title || r.label)}</a>` : esc(id); };
const stateChip = d => { const s = E.status(st, d); return `<span class="state ${s}">${s === 'locked' ? svg(ICON.lock, 'lock') : ''}${STATE[s]}</span>`; };

function describeEvent(ev) {
  switch (ev.t) {
    case 'pick': return ev.pick === 'none' ? 'your “neither” answer' : ev.pick === 'unsure' ? 'your “not sure” answer' : `your choice between two designs (${ev.varied.map(d => D(d).name.toLowerCase()).join(', ')})`;
    case 'keep': return `${D(ev.d).name}: ${O(ev.d, ev.o).name.toLowerCase()}`;
    case 'fix': return `the fix for a conflict (${Object.keys(ev.changes).map(d => D(d).name.toLowerCase()).join(', ')})`;
    case 'reject': return `ruling out ${O(ev.d, ev.o).name.toLowerCase()}`;
    case 'restore': return `bringing back ${O(ev.d, ev.o).name.toLowerCase()}`;
    case 'lock': return `the lock on ${D(ev.d).name.toLowerCase()}`; case 'unlock': return `unlocking ${D(ev.d).name.toLowerCase()}`;
    case 'reopen': return `reopening ${D(ev.d).name.toLowerCase()}`;
    case 'set': return `${pack.controls.find(c => c.id === ev.c).name.toLowerCase()} ${ev.v}${ev.target ? ` on ${D(ev.target).name.toLowerCase()}` : ''}`;
    case 'note': return `the note on ${D(ev.d).name.toLowerCase()}`; case 'objective': return 'the change of goal';
    case 'different': return 'asking for something different'; case 'override': return 'accepting a tension'; case 'sign': return 'the sign-off'; case 'unsign': return 'reopening the agreement';
    default: return 'the last step';
  }
}

// Every change goes through here: it is recorded, saved, drawn, and can be undone.
function act(ev, msg) {
  const was = st.signed, r = E.act(pack, session, ev);
  if (r.refused) { say(esc(r.refused)); return false; }
  st = r.state; built = null; save(); render();
  say(msg ?? ''); if (was && !st.signed && ev.t !== 'unsign') say(`${msg ? msg + ' ' : ''}The agreement is a draft again until you sign.`);
  return true;
}

function render() {
  const focusKey = document.activeElement?.dataset?.key, inside = stage.contains(document.activeElement);
  $(`#goal [value="${st.objective}"]`).checked = true;
  $('#undo').disabled = !E.canUndo(session); $('#redo').disabled = !E.canRedo(session);
  $$('#steps button').forEach(b => b.setAttribute('aria-selected', b.dataset.step === step));
  if (stage.dataset.step !== step) { stage.dataset.step = step; stage.classList.remove('stage'); void stage.offsetWidth; stage.classList.add('stage'); }
  ({ compare: drawCompare, shape: drawShape, agree: drawAgree })[step]();
  drawRail();
  if (inside && focusKey) $(`[data-key="${focusKey}"]`, stage)?.focus({ preventScroll: true });
}

function drawRail() {
  rail.innerHTML = pack.dimensions.map(d => {
    const s = E.status(st, d.id), o = O(d.id, E.best(st, d.id).id);
    return `<button class="chip ${s}" data-sel="${d.id}" aria-current="${step === 'shape' && sel === d.id}" aria-label="${esc(d.name)}. ${STATE[s]}${s === 'open' ? '' : ': ' + esc(o.name)}. Open in Shape."><i class="dot ${s}">${number[d.id]}</i><span><b>${esc(d.name)}</b>${s === 'open' ? 'Open' : esc(o.name)}</span>${s === 'locked' ? svg(ICON.lock, 'lock') : ''}</button>`;
  }).join('');
}

/* ---------- Compare ---------- */
let pair = null;
function drawCompare() {
  pair = E.nextPair(st, cmode || undefined);
  if (!pair) {
    stage.innerHTML = `<p class="intro">Every decision is settled, so there is nothing left to compare. You can still reshape any part, or go and sign.</p><div class="under"><button class="btn" data-go="agree">Go to the agreement</button><button class="btn alt" data-go="shape">Shape the design</button></div>`;
    return;
  }
  const n = pair.varied.length, auto = cmode === null, done = E.explored(st);
  const side = k => `<div class="side">
    <button class="btn" data-pick="${k}" data-key="pick-${k}">Choose ${k.toUpperCase()}<kbd>${k === 'a' ? '←' : '→'}</kbd></button>
    <div class="proof" data-proof="${k}" data-pick="${k}"></div>
    <ul class="marks">${pair.varied.map(d => { const o = O(d, pair[k][d]); return `<li><i class="dot">${number[d]}</i><span><b>${esc(o.name)}</b><small>${esc(D(d).name)}: ${esc(o.does)}</small></span><span class="verdict"><button class="small" data-keep="${d}" data-o="${o.id}" aria-label="Keep ${esc(o.name)}">Keep</button><button class="small no" data-reject="${d}" data-o="${o.id}" aria-label="Rule out ${esc(o.name)}">Rule out</button></span></li>`; }).join('')}</ul></div>`;
  stage.innerHTML = `<div class="tools"><p class="intro" style="margin:0;flex:1 1 30ch">Look ${st.rounds.length + 1}. ${n === 1 ? 'These two differ in <strong>one place</strong>, so your answer can only mean one thing.' : `These two differ in <strong>${words[n]} places</strong>, marked with stickers.`} Choose a side, or judge a single element.${st.rounds.length ? '' : ' We’ve already guessed which side you’ll take.'}</p>
    <div class="seg" role="group" aria-label="How much changes between the two"><button data-cmode="discover" aria-pressed="${pair.mode === 'discover'}">Explore<small>several changes</small></button><button data-cmode="refine" aria-pressed="${pair.mode === 'refine'}">Refine<small>one change</small></button></div></div>
    <div class="duo">${side('a')}${side('b')}</div>
    <div class="under"><button class="btn alt" data-pick="none" data-key="pick-none">Neither is right</button><button class="btn alt" data-pick="unsure" data-key="pick-unsure">Not sure</button><button class="btn alt" data-different data-key="different">Show something different</button><span class="grow"></span>
    <button class="btn ${done && auto ? '' : 'alt'}" data-go="shape" data-key="go-shape">${st.rounds.length ? 'I’ve seen enough: shape it' : 'Skip to shaping'}</button></div>`;
  for (const k of ['a', 'b']) fill(k, pair[k], { stickers: numbers(pair.varied) });
}
function pick(k) {
  const p = pair, ev = { t: 'pick', a: p.a, b: p.b, varied: p.varied, pick: k, guess: p.guess, close: p.close };
  const hit = k === p.guess, wasExplored = E.explored(st);
  if (!act(ev)) return;
  const sc = E.score(st), t = E.tasteWords(st);
  const turn = !wasExplored && E.explored(st) && cmode === null ? ' You have now seen every decision at least once, so the next looks change one thing at a time. Stop whenever you like.' : '';
  say(k === 'none' ? 'Noted: neither of those. They step back.' + turn : k === 'unsure' ? 'Fine. A “not sure” changes nothing we believe about you.' + turn
    : `We guessed ${p.guess.toUpperCase()}${p.close ? ', but it was close' : ''}. ${hit ? '<strong>Right.</strong>' : '<strong>Wrong,</strong> so the model has adjusted.'} ${sc.right} of ${sc.of} so far.${t.length ? ` You seem to like ${esc(t.join(' and '))}.` : ''}${turn}`);
  if (sayEl.getBoundingClientRect().top < 70) sayEl.scrollIntoView({ block: 'center' });
}

/* ---------- Shape ---------- */
let ro = null;
function drawShape() {
  const spec = E.currentSpec(st); sel = D(sel) ? sel : pack.dimensions[0].id;
  const live = mode === 'live';
  stage.innerHTML = `<div class="shape"><div>
    <div class="tools">
      <div class="seg" role="group" aria-label="Mode"><button data-mode="design" aria-pressed="${!live}">Design<small>select and change</small></button><button data-mode="live" aria-pressed="${live}">Experience<small>use it as a visitor</small></button></div>
      <div class="seg" role="group" aria-label="Screen"><button data-view="desktop" aria-pressed="${view === 'desktop'}">Desktop</button><button data-view="phone" aria-pressed="${view === 'phone'}">Phone</button></div>
      <button class="small" data-before aria-pressed="${before}" ${live ? 'disabled' : ''}>Before and after</button>
    </div>
    ${live ? '<p class="live-note" role="status">You are using the page as a visitor. It is a sandbox: nothing is sent, called or bought. Your selections are kept for when you return to Design.</p>' : ''}
    <div class="canvas ${view}${before && !live ? ' split' : ''}" style="margin-top:12px">${before && !live
      ? `<div class="proof"><div class="layer a" data-proof="before" style="position:relative"></div><div class="layer b" data-proof="after"></div><input type="range" min="0" max="100" value="50" aria-label="Slide between where you started and where you are now"><span class="seam"></span><span class="tag a">Where you started</span><span class="tag b">Now</span></div>`
      : `${ph('main')}<div class="hits"></div>`}</div>
    <div class="under"><button class="btn alt" data-go="compare" data-key="go-compare">Compare more</button><span class="grow"></span><button class="btn" data-go="agree" data-key="go-agree">Go to the agreement</button></div>
  </div><aside id="panel" class="sheet panel" aria-live="polite"></aside></div>`;
  ro?.disconnect();
  if (before && !live) {
    fill('before', E.recommended(pack, st.objective), { values: {} }); fill('after', spec);
    const r = $('.split input', stage), box = $('.split .proof', stage);
    r.addEventListener('input', () => box.style.setProperty('--cut', r.value + '%'));
  } else {
    const host = fill('main', spec, { live });
    if (live) host.addEventListener('vc-say', e => say(esc(e.detail)));
    else { buildHits(); ro = new ResizeObserver(() => requestAnimationFrame(buildHits)); ro.observe($('.canvas', stage)); document.fonts?.ready.then(buildHits); }
  }
  drawPanel();
}
// One real button over every selectable part, so it works the same by mouse, touch and keyboard.
function buildHits() {
  const layer = $('.hits', stage), host = $('[data-proof="main"]', stage); if (!layer || !host) return;
  const page = pageOf(host), box = layer.getBoundingClientRect(), area = box.width * box.height, seen = {};
  const parts = [page, ...page.querySelectorAll('[data-vc]')].filter(e => e.dataset.vc && D(e.dataset.vc)).map(e => ({ d: e.dataset.vc, r: e.getBoundingClientRect() }))
    .filter(x => x.r.width > 4 && x.r.height > 4 && (seen[x.d] = (seen[x.d] || 0) + 1) <= 8).sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
  layer.innerHTML = parts.map(({ d, r }) => {
    const whole = r.width * r.height > area * .9, name = `${D(d).name}: ${O(d, E.best(st, d).id).name}`;
    return `<button class="hit${whole ? ' page' : ''}" data-hit="${d}" aria-pressed="${sel === d}" aria-label="${esc(name)}. Select." style="left:${r.left - box.left}px;top:${r.top - box.top}px;width:${r.width}px;height:${r.height}px">${whole ? esc(D(d).name) : `<i>${esc(D(d).name)}</i>`}</button>`;
  }).join('');
}
function drawPanel() {
  const panel = $('#panel'); if (!panel) return;
  const d = D(sel), spec = E.currentSpec(st), cur = spec[sel], s = E.status(st, sel), rejected = st.rejected[sel] || [], r = pack.reasons[st.objective][sel], rec = E.recommended(pack, st.objective)[sel], pref = E.preference(st, sel);
  const controls = (pack.controls || []).filter(c => c.targets?.includes(sel));
  const val = c => st.values[`${c.id}@${sel}`] ?? st.values[c.id] ?? c.default;
  panel.innerHTML = `<div><p>${stateChip(sel)}</p><h3 style="margin-top:8px">${esc(d.name)}</h3><p class="where">${esc(d.ask)} Applies to: ${esc((d.scope || 'whole page').toLowerCase())}.</p></div>
    <div class="alts">${d.options.map(o => { const on = o.id === cur, out = rejected.includes(o.id);
      return `<div class="alt-row${on ? ' on' : ''}${out ? ' out' : ''}"><span><b>${esc(o.name)}</b><small>${esc(o.does)}${o.id === rec ? ' · suggested for this goal' : ''}</small></span><span class="verdict">${on ? (s === 'agreed' || s === 'locked' ? '' : `<button class="small" data-keep="${sel}" data-o="${o.id}" data-key="agree-${o.id}">Agree</button>`)
        : out ? `<button class="small" data-restore="${sel}" data-o="${o.id}" data-key="restore-${o.id}">Bring back</button>`
        : `<button class="small" data-keep="${sel}" data-o="${o.id}" data-how="you chose it" data-key="try-${o.id}" ${s === 'locked' ? 'disabled' : ''}>Use</button><button class="small no" data-reject="${sel}" data-o="${o.id}" data-key="out-${o.id}" aria-label="Rule out ${esc(o.name)}">Rule out</button>`}</span></div>`; }).join('')}</div>
    <div class="verdict" style="justify-content:flex-start">
      <button class="small" data-next data-key="next" ${s === 'locked' ? 'disabled' : ''}>Next alternative</button>
      ${s === 'locked' ? `<button class="small on" data-unlock="${sel}" data-key="lock">Unlock</button>` : `<button class="small" data-lock="${sel}" data-key="lock">Lock this</button>`}
      ${s === 'agreed' ? `<button class="small" data-reopen="${sel}" data-key="reopen">Reopen</button>` : ''}
    </div>
    ${controls.length ? `<div style="display:grid;gap:12px"><div class="seg" role="group" aria-label="Where the sliders apply"><button data-scope="page" aria-pressed="${wholePage}">Whole page</button><button data-scope="part" aria-pressed="${!wholePage}">Only ${esc(d.name.toLowerCase())}</button></div>
      ${controls.map(c => { const v = val(c), pct = (v - c.min) / (c.max - c.min) * 100; return `<div class="slider"><label for="c-${c.id}">${esc(c.name)}<output id="o-${c.id}">${(+v).toFixed(2)}</output></label><input class="r" id="c-${c.id}" type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${v}" data-control="${c.id}" style="--fill:${pct}%"><div class="ends"><span>${esc(c.low || '')}</span><span>${esc(c.high || '')}</span></div></div>`; }).join('')}</div>` : ''}
    <label style="display:grid;gap:4px;font-weight:600;color:var(--ink);font-size:.95rem">Note for the builder<textarea class="note" data-noted="${sel}" placeholder="Anything this choice should respect">${esc(st.notes[sel] || '')}</textarea></label>
    <details class="why"><summary>Why, and on what evidence</summary>
      <p><strong>Suggested for “${esc(pack.objectives.find(o => o.id === st.objective).name.toLowerCase())}”: ${esc(O(sel, rec).name)}.</strong> ${esc(r.text)}</p>
      <p class="basis"><svg viewBox="0 0 16 16" aria-hidden="true">${GLYPH[r.basis] || GLYPH.judgement}</svg>${esc(pack.basis[r.basis])}</p>
      ${r.evidence?.length ? `<p>Supported by:</p><ul>${r.evidence.map(id => `<li>${evidence(id)}</li>`).join('')}</ul>` : ''}
      ${r.challenged_by?.length ? `<p>Evidence that argues against it:</p><ul>${r.challenged_by.map(id => `<li>${evidence(id)}</li>`).join('')}</ul>` : ''}
      <p class="fine">${pref.strength === 'none' ? 'Nothing is known yet about what you prefer here.' : `From your choices you ${pref.strength === 'stated' ? 'chose' : 'seem to prefer'} <strong>${esc(O(sel, pref.id).name.toLowerCase())}</strong>${pref.strength === 'tentative' ? ' (tentative)' : ''}. That is your taste. It says nothing about what performs.`}</p>
    </details>`;
  $$('.hit', stage).forEach(h => h.setAttribute('aria-pressed', h.dataset.hit === sel));
  $$('.chip', rail).forEach(c => c.setAttribute('aria-current', c.dataset.sel === sel));
}
// While a slider moves, only the CSS variable moves. The decision is recorded on release.
function slide(input) {
  const c = pack.controls.find(x => x.id === input.dataset.control), v = +input.value, page = pageOf($('[data-proof="main"], [data-proof="after"]', stage));
  for (const el of wholePage ? [page] : $$(`[data-vc="${sel}"]`, page).concat(page.dataset.vc === sel ? [page] : [])) el.style.setProperty(c.css_var, v);
  $(`#o-${c.id}`).textContent = v.toFixed(2); input.style.setProperty('--fill', (v - c.min) / (c.max - c.min) * 100 + '%');
  requestAnimationFrame(buildHits);
}

/* ---------- Agree ---------- */
function changes() {
  const rec = E.recommended(pack, st.objective), spec = E.currentSpec(st), out = [];
  for (const d of pack.dimensions) if (spec[d.id] !== rec[d.id]) out.push(`${d.name}: ${O(d.id, rec[d.id]).name.toLowerCase()} became ${O(d.id, spec[d.id]).name.toLowerCase()}`);
  for (const v of E.values(st)) out.push(`${v.name}: ${v.default} became ${v.value} (${v.scope.toLowerCase()})`);
  for (const [d, list] of Object.entries(st.rejected)) if (list.length) out.push(`${D(d).name}: ruled out ${list.map(o => O(d, o).name.toLowerCase()).join(', ')}`);
  return out;
}
function drawAgree() {
  const spec = E.currentSpec(st), bad = E.conflicts(st), left = pack.dimensions.filter(d => !st.agreed[d.id]), ch = changes();
  if (st.signed) return drawSigned();
  stage.innerHTML = `<p class="intro">This is where your choices lead. Agree to each decision, or change it. Nothing counts as agreed until you say so.</p>
  <div class="settle"><div>${ph('main')}${ch.length ? `<details class="why" style="margin-top:16px" open><summary>What you changed from the starting point</summary><ul class="changes" style="margin-top:8px;padding:0">${ch.map(c => `<li>${esc(c)}</li>`).join('')}</ul></details>` : ''}</div>
  <div>${bad.map((c, i) => `<div class="clash" role="alert"><b>${c.kind === 'goal' ? 'Works against the goal' : c.must ? 'These can’t be built together' : 'Two choices disagree'}</b>${esc(c.text)}<div class="under">${c.fixable ? `<button class="small" data-fix="${i}" data-key="fix-${i}">Change to “${Object.entries(c.fix).map(([d, o]) => esc(O(d, o).name.toLowerCase())).join(', ')}”</button>` : `<span class="fine">The fix would change a locked decision. Unlock it to use it.</span>`}${c.must ? '' : `<button class="small" data-over="${i}" data-key="over-${i}">Keep mine, and record the tension</button>`}</div></div>`).join('')}
  <ul class="rows">${pack.dimensions.map(d => { const o = O(d.id, spec[d.id]), s = E.status(st, d.id);
    return `<li><i class="dot ${s}">${number[d.id]}</i><span><b>${esc(d.name)}: ${esc(o.name.toLowerCase())}</b><small>${{ open: 'Still open. This is our suggestion for the goal.', leaning: 'You’re leaning this way. Not agreed yet.', agreed: `Agreed, ${esc(st.how[d.id])}.`, locked: 'Agreed and locked.' }[s]}${st.notes[d.id] ? ` Note: “${esc(st.notes[d.id])}”` : ''}</small></span><span class="verdict">${s === 'agreed' || s === 'locked' ? '' : `<button class="small" data-keep="${d.id}" data-o="${o.id}" data-how="you confirmed it" data-key="ok-${d.id}">Agree</button>`}<button class="small" data-sel="${d.id}" data-key="ch-${d.id}">Change</button></span></li>`; }).join('')}</ul>
  <div class="end">${left.length ? `<button class="btn" data-all data-key="all">${left.length === pack.dimensions.length ? `Agree to all ${words[left.length] || left.length}` : left.length === 1 ? 'Agree to the last one' : `Agree to the other ${words[left.length] || left.length}`}</button>` : `<button class="btn" data-sign data-key="sign">Sign off</button>`}<button class="btn alt" data-go="compare" data-key="go-compare">Compare more</button><button class="btn alt" data-again data-key="again">Start over</button></div></div></div>`;
  fill('main', spec, { stickers: number });
}
function drawSigned() {
  const b = E.agreement(st);
  stage.innerHTML = `<div class="signed"><div class="sheet paper"><div class="paper-head"><h3>${cap(words[b.decisions.length] || String(b.decisions.length))} decisions, signed off${b.history.comparisons ? ` after ${b.history.comparisons} ${b.history.comparisons === 1 ? 'look' : 'looks'}` : ''}</h3><div class="stamp" role="img" aria-label="Stamped: good to build">Good<br>to build</div></div>
    <pre tabindex="0" aria-label="The design agreement">${esc(E.toMarkdown(b))}</pre>
    <div class="end"><button class="small" data-copy data-key="copy">Copy for your coding agent</button><button class="small" data-save="md">Text</button><button class="small" data-save="json">JSON</button><button class="small" data-save="design">DESIGN.md</button><button class="small" data-save="session">Session file</button><button class="small" data-unsign data-key="unsign">Reopen</button></div>
    <p class="fine" style="margin-top:12px">The session file reopens this session here or on another computer. It holds your choices and nothing about you.</p></div>
    <div class="checker"><h3>Did the build follow the agreement?</h3><p style="margin-top:6px">The check reads a finished page and compares what it finds with what you signed. Here a script stands in for the coding agent, so you can see a build that follows the agreement and one that doesn’t.</p>
    <div class="end"><button class="btn" data-build="careless" data-key="b-careless">Simulate a careless build</button><button class="btn alt" data-build="faithful" data-key="b-faithful">Simulate a faithful build</button></div><div id="built" style="margin-top:16px"></div></div></div>`;
  if (built) drawBuilt();
}
function build(kind) {
  const spec = E.currentSpec(st);
  if (kind === 'careless') { // two decisions drift, the way they do when a brief is vague
    for (let tries = 0; tries < 40; tries++) {
      const trial = { ...spec }, ids = pack.dimensions.map(d => d.id).sort(() => Math.random() - .5).slice(0, 2);
      for (const d of ids) { const others = D(d).options.filter(o => o.id !== spec[d]); trial[d] = others[Math.random() * others.length | 0].id; }
      const impossible = (pack.clashes || []).some(c => c.must && Object.entries(c.when).every(([d, o]) => trial[d] === o));
      if (!impossible) { Object.assign(spec, trial); break; }
    }
  }
  built = { spec, kind }; drawBuilt();
}
function drawBuilt() {
  const box = $('#built'), want = E.currentSpec(st);
  box.innerHTML = `<div id="verdict"></div>${ph('built')}`;
  const host = fill('built', built.spec, {}, box);
  (document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(() => {
    const found = inspect(host, pack), page = pageOf(host);
    const rows = pack.dimensions.map(d => { const f = found[d.id]; return { name: d.name, state: f === want[d.id] ? 'pass' : f ? 'fail' : 'unknown', text: f === want[d.id] ? O(d.id, f).name.toLowerCase() : f ? `you agreed on ${O(d.id, want[d.id]).name.toLowerCase()}, the page has ${O(d.id, f).name.toLowerCase()}` : `could not tell what the page has; you agreed on ${O(d.id, want[d.id]).name.toLowerCase()}` }; });
    for (const v of E.values(st)) { const r = runCheck(page, { selector: v.target ? `[data-vc="${v.target}"]` : ':root', style: { prop: v.css_var, is: v.value } }); rows.push({ name: v.name, state: r.state, text: r.state === 'pass' ? `${v.value}, ${v.scope.toLowerCase()}` : `you set ${v.value} (${v.scope.toLowerCase()}), the page has ${r.found}` }); }
    const miss = rows.filter(r => r.state === 'fail').length, unk = rows.filter(r => r.state === 'unknown').length;
    const path = { pass: 'M3 10l4 4 8-10', fail: 'M4 4l10 10M14 4L4 14', unknown: 'M9 13v.5M6.5 6.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7' };
    $('#verdict', box).innerHTML = `<p class="say" role="status"><strong>${miss ? `${miss === 1 ? 'One thing was' : `${cap(words[miss] || String(miss))} things were`} not followed.` : unk ? 'Nothing was found wrong.' : 'Everything agreed was followed.'}</strong>${unk ? ` ${unk} could not be checked.` : ''}</p>
    <ul class="results">${rows.map(r => `<li class="${{ fail: 'bad', unknown: 'unk', pass: '' }[r.state]}" data-state="${r.state}"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="${path[r.state]}"/></svg><span>${esc(r.name)}: ${esc(r.text)}</span></li>`).join('')}</ul>`;
  }));
}
async function exportAs(b, kind) {
  const a = E.agreement(st), text = { json: () => JSON.stringify(a, null, 2), design: () => E.toDesignMd(a), session: () => JSON.stringify(E.exportSession(pack, session, { embedPack: !pack.builtin }), null, 2) }[kind]?.() ?? E.toMarkdown(a), was = b.textContent;
  if (kind) {
    const el = document.createElement('a'), name = { md: 'design-agreement.md', json: 'design-agreement.json', design: 'DESIGN.md', session: `visual-consensus-session-${pack.id}.json` }[kind];
    el.href = URL.createObjectURL(new Blob([text], { type: kind === 'md' || kind === 'design' ? 'text/markdown' : 'application/json' })); el.download = name; el.click();
    setTimeout(() => URL.revokeObjectURL(el.href), 1000); return;
  }
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('pre', stage)); b.textContent = 'Selected, press Ctrl+C'; }
  setTimeout(() => { b.textContent = was; }, 1800);
}

/* ---------- projects and import ---------- */
function drawProjects(errors = [], note = '') {
  dlg.innerHTML = `<div class="dlg-head"><h2 id="dlg-h">Projects</h2><button class="small" data-close>Close</button></div>
    <ul class="packs">${catalog.map(c => `<li><button data-open-pack="${esc(c.id)}" aria-current="${c.id === pack.id}"><b>${esc(c.name)}</b><small>${esc(c.summary || '')}${c.imported ? ' Imported, kept in this browser only.' : ''}</small></button>${c.imported ? `<button class="linkish" data-drop-pack="${esc(c.id)}" style="margin:4px 16px">Remove</button>` : ''}</li>`).join('')}</ul>
    <div class="drop"><span><b>Open a project pack or a session file</b><br><span class="fine">A JSON file, made by your coding agent or exported from here. It is read in this browser and sent nowhere.</span></span><label class="btn alt">Choose a file<input type="file" accept=".json,application/json" data-import hidden></label></div>
    ${note ? `<p class="say" role="status">${note}</p>` : ''}${errors.length ? `<ul class="errors" role="alert">${errors.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}${errors.length > 12 ? `<li>and ${errors.length - 12} more</li>` : ''}</ul>` : ''}`;
  if (!dlg.open) dlg.showModal();
}
async function importFile(file) {
  if (file.size > 3_000_000) return drawProjects(['The file is larger than 3 MB.']);
  let data; try { data = JSON.parse(await file.text()); } catch { return drawProjects(['The file is not valid JSON.']); }
  const addPack = p => {
    const errors = E.validatePack(p);
    if (catalog.some(c => c.builtin && c.id === p?.id)) errors.unshift(`The id "${p.id}" belongs to a built-in pack. Give yours another id.`);
    if (errors.length) return errors;
    if (!store.set(`vc2.pack.${p.id}`, p)) return ['This browser would not store the pack (storage is full or blocked).'];
    store.set('vc2.imported', [...new Set([...(store.get('vc2.imported') || []), p.id])]);
    catalog = catalog.filter(c => c.id !== p.id).concat({ id: p.id, name: p.name, summary: p.summary, imported: true });
    return [];
  };
  if (data?.format === E.FORMATS.pack) {
    const errors = addPack(data); if (errors.length) return drawProjects(errors);
    store.del(`vc2.session.${data.id}`); dlg.close(); await openPack(data.id); return say(`Opened “${esc(data.name)}”.`);
  }
  if (data?.format === E.FORMATS.session) {
    try {
      if (data.pack_file) { const errors = addPack(data.pack_file); if (errors.length) return drawProjects(errors); }
      const id = data.pack?.id; if (!catalog.some(c => c.id === id)) throw new Error(`This session needs the pack “${id}”, which is not here. Open that pack first.`);
      const p = await getPack(id), s = E.importSession(data, p);
      store.set(`vc2.session.${id}`, { session: s, step: 'agree' }); dlg.close(); await openPack(id); return say('Session opened. Everything in it was checked against the pack.');
    } catch (e) { return drawProjects([e.message]); }
  }
  drawProjects([data?.format === E.FORMATS.agreement ? 'This is an agreement, the result of a session. To continue working, open the session file instead.' : 'This file is neither a project pack nor a session.']);
}

/* ---------- events ---------- */
stage.addEventListener('click', e => {
  const b = e.target.closest('button, [data-pick]'); if (!b) return;
  const t = b.dataset;
  if (t.pick) return pick(t.pick);
  if (t.hit) { sel = t.hit; save(); return drawPanel(); }
  if (t.go) { step = t.go; save(); render(); return say(''); }
  if (t.sel) { sel = t.sel; step = 'shape'; mode = 'design'; save(); render(); return say(''); }
  if (t.cmode) { cmode = t.cmode; return render(); }
  if (t.mode) { mode = t.mode; render(); return say(mode === 'live' ? 'Experience mode: scroll, search, fill the form.' : ''); }
  if (t.view) { view = t.view; return render(); }
  if ('before' in t) { before = !before; return render(); }
  if (t.scope) { wholePage = t.scope === 'page'; return drawPanel(); }
  if ('different' in t) return act({ t: 'different', dims: pair.varied }, 'Here is another direction for the same decisions. Nothing was ruled out.');
  if (t.keep) return act({ t: 'keep', d: t.keep, o: t.o, how: t.how || 'you kept it' }, `<strong>${esc(D(t.keep).name)} is agreed:</strong> ${esc(O(t.keep, t.o).name.toLowerCase())}.`);
  if (t.reject) return act({ t: 'reject', d: t.reject, o: t.o }, `<strong>Ruled out:</strong> ${esc(O(t.reject, t.o).name.toLowerCase())}. It stays out unless you bring it back.`);
  if (t.restore) return act({ t: 'restore', d: t.restore, o: t.o }, `${esc(O(t.restore, t.o).name)} is back among the options.`);
  if (t.lock) return act({ t: 'lock', d: t.lock }, `<strong>${esc(D(t.lock).name)} is locked.</strong> Comparisons, fixes and new alternatives will leave it alone.`);
  if (t.unlock) return act({ t: 'unlock', d: t.unlock }, `${esc(D(t.unlock).name)} is unlocked, and still agreed.`);
  if (t.reopen) return act({ t: 'reopen', d: t.reopen }, `${esc(D(t.reopen).name)} is open again.`);
  if ('next' in t) { const ok = D(sel).options.filter(o => !(st.rejected[sel] || []).includes(o.id)), i = ok.findIndex(o => o.id === E.currentSpec(st)[sel]), n = ok[(i + 1) % ok.length]; return act({ t: 'keep', d: sel, o: n.id, how: 'you chose it' }, `<strong>${esc(D(sel).name)}:</strong> ${esc(n.name.toLowerCase())}.`); }
  if (t.fix) return act({ t: 'fix', changes: E.conflicts(st)[t.fix].fix }, 'Settled.');
  if (t.over) { const c = E.conflicts(st)[t.over]; return act({ t: 'override', id: c.id, text: c.text }, 'Your choice stands. The tension goes into the agreement so nobody is surprised later.'); }
  if ('all' in t) { const spec = E.currentSpec(st); for (const d of pack.dimensions) if (!st.agreed[d.id]) { const r = E.act(pack, session, { t: 'keep', d: d.id, o: spec[d.id], how: 'you confirmed it' }); st = r.state; } save(); render(); return say(E.ready(st) ? 'Everything is agreed. Sign off when you’re happy.' : 'Agreed, but there’s a conflict left to settle.'); }
  if ('sign' in t) { if (!E.ready(st)) { say('There’s a conflict left to settle before you can sign.'); return $('.clash button', stage)?.focus(); } return act({ t: 'sign' }, '<strong>Signed.</strong> This is what your coding agent gets.'); }
  if ('unsign' in t) return act({ t: 'unsign' }, 'Reopened.');
  if ('again' in t) { lastSession = session; session = E.newSession(pack, st.objective); st = E.replay(pack, session); step = 'compare'; built = null; save(); render(); return say('Started over. <button class="linkish" id="bring-back">Bring the previous session back</button>'); }
  if (t.build) return build(t.build);
  if ('copy' in t || t.save) return exportAs(b, t.save);
});
stage.addEventListener('input', e => { if (e.target.dataset.control) slide(e.target); });
stage.addEventListener('change', e => {
  const t = e.target.dataset;
  if (t.control) { const c = pack.controls.find(x => x.id === t.control); act({ t: 'set', c: c.id, v: +e.target.value, ...(wholePage ? {} : { target: sel }) }, `${esc(c.name)} set to ${(+e.target.value).toFixed(2)} ${wholePage ? 'for the whole page' : `for ${esc(D(sel).name.toLowerCase())} only`}.`); $(`#c-${c.id}`)?.focus({ preventScroll: true }); }
  if (t.noted) act({ t: 'note', d: t.noted, text: e.target.value }, 'Note saved. It goes to the builder with this decision.');
});
rail.addEventListener('click', e => { const b = e.target.closest('[data-sel]'); if (!b) return; sel = b.dataset.sel; step = 'shape'; mode = 'design'; save(); render(); say(''); });
sayEl.addEventListener('click', e => { if (e.target.id === 'bring-back' && lastSession) { session = lastSession; lastSession = null; st = E.replay(pack, session); save(); render(); say('The previous session is back.'); } });
$('#goal').addEventListener('change', e => {
  const name = pack.objectives.find(o => o.id === e.target.value).name.toLowerCase();
  if (act({ t: 'objective', objective: e.target.value })) { const n = E.conflicts(st).length; say(`The goal is now “${esc(name)}”. Everything you decided is kept.${n ? ` ${cap(words[n] || String(n))} of your choices now work against it; see the agreement.` : ''} Undo brings the old goal back.`); }
});
$('#steps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) { step = b.dataset.step; save(); render(); say(''); } });
const undoRedo = redo => { if (redo ? !E.canRedo(session) : !E.canUndo(session)) return; const ev = redo ? session.undone.at(-1) : session.events.at(-1); st = redo ? E.redo(pack, session) : E.undo(pack, session); built = null; save(); render(); say(`${redo ? 'Redone' : 'Undone'}: ${esc(describeEvent(ev))}.`); };
$('#undo').addEventListener('click', () => undoRedo(false)); $('#redo').addEventListener('click', () => undoRedo(true));
$('#proj').addEventListener('click', () => drawProjects());
dlg.addEventListener('click', async e => {
  const o = e.target.closest('[data-open-pack]'), x = e.target.closest('[data-drop-pack]');
  if (o) { dlg.close(); await openPack(o.dataset.openPack); }
  else if (x) { const id = x.dataset.dropPack; store.del(`vc2.pack.${id}`); store.del(`vc2.session.${id}`); store.set('vc2.imported', (store.get('vc2.imported') || []).filter(i => i !== id)); catalog = catalog.filter(c => c.id !== id); if (pack.id === id) await openPack(catalog[0].id); drawProjects([], 'Removed from this browser.'); }
  else if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
});
dlg.addEventListener('change', e => { if ('import' in e.target.dataset && e.target.files[0]) importFile(e.target.files[0]); });
document.addEventListener('keydown', e => {
  if (dlg.open || e.target.matches?.('input, select, textarea, [contenteditable]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undoRedo(e.shiftKey); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); return undoRedo(true); }
  if (step !== 'compare' || e.metaKey || e.ctrlKey || e.altKey || !pair) return;
  const k = { ArrowLeft: 'a', ArrowRight: 'b' }[e.key]; if (k) { e.preventDefault(); pick(k); }
});

/* ---------- start ---------- */
const q = new URLSearchParams(location.search);
try {
  await loadCatalog();
  fetch(new URL('../atlas/data/index.json', import.meta.url)).then(r => r.ok ? r.json() : null).then(j => { for (const r of j?.records || []) atlas[r.id] = r; if (step === 'shape') drawPanel(); }).catch(() => { /* the playground works without the Atlas */ });
  const want = q.get('pack'), id = catalog.some(c => c.id === want) ? want : catalog.some(c => c.id === store.get('vc2.last')) ? store.get('vc2.last') : catalog[0].id;
  await openPack(id, q.get('goal'));
  if (['compare', 'shape', 'agree'].includes(q.get('step'))) { step = q.get('step'); render(); }
} catch (e) { stage.innerHTML = `<p class="intro">The playground could not start: ${esc(e.message)}</p>`; }
// Test hooks: lets the browser tests drive and read the real session without reaching into the page.
window.vc = { E, get pack() { return pack; }, get session() { return session; }, get state() { return st; }, openPack, importFile };
