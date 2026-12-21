// The landing page's two live pieces: the split proof (two real designs from the same pack)
// and the Atlas teaser (the real index, drawn small).
import * as E from './engine.js';
import { draw, describe } from './render.js';
import { mount } from './atlas-view.js';
const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const get = async p => (await fetch(new URL(p, import.meta.url))).json();

const EXAMPLES = {
  estate: { prompt: '“Build a premium real estate website.”', a: 'prestige', b: 'discovery' },
  shop: { prompt: '“Build a product page for our new chair.”', a: 'desire', b: 'purchase' },
};
const box = $('#split'), range = $('#split-range');
async function show(id) {
  const pack = { ...(await get(`../packs/${id}.json`)), builtin: true }, ex = EXAMPLES[id];
  const name = o => pack.objectives.find(x => x.id === o).name.toLowerCase();
  for (const k of ['a', 'b']) {
    const spec = E.recommended(pack, ex[k]), el = box.querySelector(`.layer.${k}`);
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', `Reading ${k.toUpperCase()}, built to ${name(ex[k])}: ${describe(pack, spec)}`);
    draw(el, pack, spec, {});
    box.querySelector(`.tag.${k}`).textContent = `Built to ${name(ex[k])}`;
  }
  const a = E.recommended(pack, ex.a), b = E.recommended(pack, ex.b), n = pack.dimensions.filter(d => a[d.id] !== b[d.id]).length;
  $('#split-say').innerHTML = `<strong>${esc(ex.prompt)}</strong> Two honest readings of one prompt. They differ in ${n} of ${pack.dimensions.length} design decisions, and the prompt settles none of them.`;
  $('#split-try').href = `play/?pack=${id}`;
  document.querySelectorAll('#split-pick button').forEach(x => x.setAttribute('aria-pressed', x.dataset.ex === id));
}
range.addEventListener('input', () => box.style.setProperty('--cut', range.value + '%'));
$('#split-pick').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b) show(b.dataset.ex); });
show('estate').catch(() => { $('#split-say').textContent = 'The live example could not load. The playground has the full version.'; });

// Atlas teaser: counts and dates come from the published index, never from this file.
(async () => {
  try {
    const [index, manifest] = await Promise.all([get('../atlas/data/index.json'), get('../atlas/data/manifest.json')]);
    const reviewed = index.records.filter(r => r.status === 'reviewed').length, cand = index.records.filter(r => r.status === 'candidate').length;
    const ok = manifest.sources.filter(s => s.status === 'ok' && s.type !== 'manual').length;
    $('#atlas-facts').innerHTML = `<div><dt>${reviewed}</dt><dd>reviewed records</dd></div><div><dt>${cand}</dt><dd>candidates waiting for review</dd></div><div><dt>${ok}</dt><dd>sources read automatically</dd></div>`;
    $('#atlas-fresh').textContent = `Last refreshed ${new Date(manifest.last_success || manifest.generated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Each light is one record in the index.`;
    const c = $('#atlas-sky'); c.setAttribute('aria-label', `The Atlas drawn as a night sky: ${reviewed} reviewed records shown as bright stars and ${cand} candidates as faint rings, grouped by subject.`);
    mount(c, index, { labels: false });
  } catch { $('#atlas-fresh').textContent = 'The Atlas index could not be loaded here.'; }
})();
