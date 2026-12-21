// The Atlas exhibit. Everything shown is read from atlas/data/index.json and manifest.json.
// Record text comes from outside sources, so it is only ever written as text, never as markup.
import { mount } from './atlas-view.js';
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = u => /^https:\/\//.test(u || '') ? u : null;
const day = t => t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'unknown';
const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const BASIS = { measured: 'Measured in a published study', research: 'Published research', standard: 'Published standard', advice: 'Published expert advice', observed: 'Seen on a live site we looked at' };
const READ = { full: 'the full text', page: 'the public page', abstract: 'the abstract', metadata: 'publication details only' };

let index, manifest, sky, byId = {}, f = { q: '', status: '', cat: '' }, selected = null;
const match = r => (!f.status || r.status === f.status) && (!f.cat || r.categories?.includes(f.cat)) &&
  (!f.q || [r.title, r.publisher, ...(r.authors || []), r.concept, r.id].join(' ').toLowerCase().includes(f.q));
const usedBy = id => index.rules.filter(r => r.supports.includes(id) || r.challenges.includes(id));

function card() {
  const el = $('#card'), r = byId[selected];
  if (!r) { el.innerHTML = `<h2>Select a light</h2><p>Hover or tap any point in the sky, or choose a record from the list, to see what it is, where it came from and how far it can be trusted.</p>`; return; }
  const url = safeUrl(r.url), rules = usedBy(r.id), cats = (r.categories || []).map(c => index.categories.find(x => x.id === c)?.name || c);
  el.innerHTML = `<p><span class="pill ${esc(r.status)}">${r.status === 'reviewed' ? 'Reviewed' : 'Candidate'}</span> <span class="pill">${esc(r.kind)}</span></p>
    <h2 tabindex="-1">${esc(r.title)}</h2>
    <p class="fine">${esc([(r.authors || []).slice(0, 4).join(', ') + ((r.authors || []).length > 4 ? ' and others' : ''), r.publisher, r.published && day(r.published)].filter(Boolean).join('. '))}</p>
    ${r.status === 'reviewed' ? `<div><h3>What it supports</h3><p>${esc(r.concept)}</p></div><div><h3>Where it stops applying</h3><p>${esc(r.limitations)}</p></div>
      <dl><dt>Kind of evidence</dt><dd>${esc(BASIS[r.basis] || r.basis)}</dd><dt>What was read</dt><dd>${esc(READ[r.read] || r.read)}</dd><dt>Reviewed</dt><dd>${esc(r.reviewed_at)}, ${esc(r.reviewer)}</dd></dl>`
      : `<p>The pipeline found this and recorded its publication details. Nobody has read it yet, so the Atlas makes no claim about what it says and nothing in the product cites it.</p>`}
    ${rules.length ? `<div><h3>Used in the playground</h3><ul>${rules.map(x => `<li>${x.challenges.includes(r.id) ? 'Argues against' : 'Supports'}: <a href="../play/?pack=${esc(x.pack)}&amp;goal=${esc(x.objective)}&amp;step=shape">${esc(x.option_name)}</a> <span class="fine">(${esc(x.statement)})</span></li>`).join('')}</ul></div>` : ''}
    ${(r.related || []).filter(id => byId[id]).length ? `<div><h3>Related records</h3><p>${r.related.filter(id => byId[id]).map(id => `<button class="small" data-open="${esc(id)}">${esc(byId[id].title.slice(0, 48))}${byId[id].title.length > 48 ? '…' : ''}</button>`).join(' ')}</p></div>` : ''}
    <dl><dt>Subject</dt><dd>${esc(cats.join(', '))}</dd><dt>Found through</dt><dd>${esc((r.seen_in || [r.source]).map(s => index.sources.find(x => x.id === s)?.name || s).join('; '))}</dd><dt>First seen</dt><dd>${day(r.first_seen)}</dd><dt>Last checked</dt><dd>${day(r.last_checked)}</dd><dt>Version</dt><dd>${esc(r.version)}</dd><dt>Id</dt><dd>${esc(r.id)}</dd></dl>
    ${url ? `<p><a href="${esc(url)}" rel="noopener noreferrer external">Open the source</a></p>` : ''}`;
}
function select(id, { focus = false, hash = true } = {}) {
  selected = byId[id] ? id : null; sky.set({ select: selected, related: selected ? byId[selected].related || [] : [] }); card();
  if (hash) history.replaceState(null, '', selected ? `#record=${encodeURIComponent(selected)}` : location.pathname);
  if (focus && selected) { $('#card').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('#card h2')?.focus({ preventScroll: true }); }
}
function list() {
  const rows = index.records.filter(match).sort((a, b) => (a.status === b.status ? 0 : a.status === 'reviewed' ? -1 : 1) || a.title.localeCompare(b.title));
  $('#rows').innerHTML = rows.map(r => `<tr><td><button data-open="${esc(r.id)}">${esc(r.title)}</button><br><span class="fine">${esc(r.publisher || '')}</span></td><td>${esc(r.kind)}</td><td><span class="pill ${esc(r.status)}">${r.status === 'reviewed' ? 'Reviewed' : 'Candidate'}</span></td><td>${esc(r.published ? r.published.slice(0, 4) : '')}</td></tr>`).join('') || '<tr><td colspan="4">Nothing matches. Clear the search or choose another subject.</td></tr>';
  const all = index.records.length; $('#shown').textContent = rows.length === all ? `${all} records` : `${rows.length} of ${all} records shown`;
  $('#list-say').textContent = rows.length === all ? `${all} records, reviewed first.` : `${rows.length} of ${all} records match the search and filters above.`;
  sky.set({ filter: match });
}

try {
  [index, manifest] = await Promise.all(['index', 'manifest'].map(async n => (await fetch(new URL(`../atlas/data/${n}.json`, import.meta.url))).json()));
  for (const r of index.records) byId[r.id] = r;
  const n = s => index.records.filter(r => r.status === s).length;
  $('#fresh').textContent = `${n('reviewed')} reviewed and ${n('candidate')} candidate records from ${manifest.sources.length} sources. Last refreshed ${when(manifest.last_success)}.`;
  const tip = $('#tip'), canvas = $('#sky');
  canvas.setAttribute('aria-label', `The Atlas as a night sky: ${n('reviewed')} reviewed records as bright stars and ${n('candidate')} candidates as faint rings, grouped into ${index.categories.length} subjects. The same records are listed in the table below.`);
  sky = mount(canvas, index, { onPick: r => select(r.id, { focus: innerWidth < 900 }), onHover: (r, e) => { if (!r) return tip.hidden = true; const b = canvas.getBoundingClientRect(); tip.textContent = r.title; tip.style.left = Math.max(140, Math.min(b.width - 140, e.clientX - b.left)) + 'px'; tip.style.top = e.clientY - b.top + 'px'; tip.hidden = false; } });
  $('#cats').innerHTML = `<button class="small" data-cat="" aria-pressed="true">Every subject</button>` + index.categories.filter(c => index.records.some(r => r.categories?.includes(c.id))).map(c => `<button class="small" data-cat="${esc(c.id)}" aria-pressed="false">${esc(c.name)} <span aria-hidden="true">${index.records.filter(r => r.categories?.includes(c.id)).length}</span></button>`).join('');
  $('#q').addEventListener('input', e => { f.q = e.target.value.trim().toLowerCase(); list(); });
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-status]'), c = e.target.closest('[data-cat]'), o = e.target.closest('[data-open]');
    if (s) { f.status = s.dataset.status; document.querySelectorAll('[data-status]').forEach(b => b.setAttribute('aria-pressed', b === s)); list(); }
    if (c) { f.cat = c.dataset.cat; document.querySelectorAll('[data-cat]').forEach(b => b.setAttribute('aria-pressed', b === c)); list(); }
    if (o) select(o.dataset.open, { focus: true });
  });
  const cited = index.rules.filter(r => r.supports.length || r.challenges.length), packName = { estate: 'Real estate homepage', shop: 'Furniture product page' };
  $('#learn').innerHTML = cited.map(r => `<article><h3>${esc(r.option_name)}</h3><p class="fine">${esc(packName[r.pack] || r.pack)}, when the goal is “${esc(r.objective)}”</p><p>${esc(r.statement)}</p>
    ${r.supports.length ? `<p>Supported by ${r.supports.map(id => `<button class="small" data-open="${esc(id)}">${esc(byId[id]?.publisher || id)}</button>`).join(' ')}</p>` : ''}${r.challenges.length ? `<p>Challenged by ${r.challenges.map(id => `<button class="small" data-open="${esc(id)}">${esc(byId[id]?.publisher || id)}</button>`).join(' ')}</p>` : ''}</article>`).join('');
  const groups = {}; for (const e of [...manifest.events].reverse()) { const k = `${e.at}|${e.type}`; (groups[k] ||= { at: e.at, type: e.type, items: [] }).items.push(e); }
  const verb = { added: 'found', reviewed: 'reviewed', updated: 'updated', source_ok: 'sources read successfully', source_error: 'sources could not be read', withdrawn: 'withdrawn', rejected: 'rejected' };
  $('#log').innerHTML = Object.values(groups).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10).map(g => `<li><time datetime="${esc(g.at)}">${when(g.at)}</time><span><strong>${g.items.length} ${esc(verb[g.type] || g.type)}.</strong> ${g.items.slice(0, 3).map(e => esc(e.title || e.id || e.note || '')).join('; ')}${g.items.length > 3 ? `; and ${g.items.length - 3} more` : ''}</span></li>`).join('');
  $('#sched').textContent = manifest.schedule?.enabled ? `The pipeline runs ${manifest.schedule.cadence}.` : 'The pipeline is run by hand for now. A daily schedule is prepared but not switched on, so the dates below are the real last runs.';
  $('#srcs').innerHTML = manifest.sources.map(s => { const meta = index.sources.find(x => x.id === s.id) || {}; return `<tr><td>${esc(s.name)}<br><span class="fine">${s.type === 'manual' ? 'Chosen by hand' : 'Read automatically'}</span></td><td>${s.status === 'ok' ? when(s.last_ok) : `Failed on the last run. Last good read ${s.last_ok ? when(s.last_ok) : 'never'}; its records are kept from then.`}</td><td>${esc(s.records)}</td><td class="fine">${esc((meta.license || '').slice(0, 180))}</td></tr>`; }).join('');
  list(); card();
  const open = () => { const m = location.hash.match(/^#record=(.+)$/); if (m) select(decodeURIComponent(m[1]), { hash: false, focus: true }); };
  open(); addEventListener('hashchange', open);
} catch (e) { $('#fresh').textContent = 'The Atlas index could not be loaded.'; $('#card').textContent = String(e.message || e); }
