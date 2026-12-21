// Browser tests. They need a real layout engine, so they run in a page, not in Node:
//   open http://localhost:4173/play/ and run   (await import('/tests/browser.js')).run()
// Returns { pass, fail, rows }. Nothing is mocked: packs are fetched, pages are rendered,
// and the same inspector and verifier the product uses read them back.
import * as E from '../js/engine.js';
import { draw, inspect, pageOf } from '../js/render.js';
import { runChecks, verifyAgreement } from '../js/verify.js';

export async function run() {
  const rows = [], ok = (name, pass, detail = '') => rows.push({ name, pass: !!pass, detail: String(detail).slice(0, 300) });
  const get = async p => (await fetch(new URL(p, import.meta.url), { cache: 'reload' })).json();
  const stage = document.createElement('div'); stage.style.cssText = 'position:fixed;left:0;top:0;width:1100px;height:800px;opacity:0;pointer-events:none;z-index:-1'; document.body.append(stage);
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const show = async (pack, spec, opts = {}) => { stage.innerHTML = '<div class="proof" style="width:1100px"></div>'; const host = draw(stage.firstChild, pack, spec, opts); await document.fonts.ready; await frame(); return host; };
  const list = await get('../packs/index.json'), packs = [];
  for (const c of list) packs.push({ ...(await get(`../packs/${c.file}`)), builtin: true });

  for (const pack of packs) {
    // 1. What is rendered is what the inspector reads back, for every option of every decision.
    let wrong = [], n = 0;
    for (const obj of pack.objectives) for (const d of pack.dimensions) for (const o of d.options) {
      const spec = { ...E.recommended(pack, obj.id), [d.id]: o.id };
      if ((pack.clashes || []).some(c => c.must && Object.entries(c.when).every(([k, v]) => spec[k] === v))) continue;
      const found = inspect(await show(pack, spec), pack); n++;
      for (const k of Object.keys(spec)) if (found[k] !== spec[k]) wrong.push(`${obj.id}/${d.id}=${o.id}: ${k} read as ${found[k]}`);
    }
    ok(`[${pack.id}] inspector reads back every rendered option (${n} pages)`, !wrong.length, wrong.slice(0, 4).join(' | '));

    // 2. Machine tests discriminate: the chosen option's tests pass, the other options' tests do not.
    if (pack.dimensions.every(d => d.options.every(o => o.tests))) {
      const bad = []; let m = 0;
      for (const d of pack.dimensions) for (const o of d.options) {
        const host = await show(pack, { ...E.recommended(pack, pack.objectives[0].id), [d.id]: o.id }), page = pageOf(host);
        for (const other of d.options) { const r = runChecks(page, other.tests).state; m++; if ((other.id === o.id) !== (r === 'pass')) bad.push(`${d.id}: rendered ${o.id}, tests of ${other.id} gave ${r}`); }
      }
      ok(`[${pack.id}] each option's tests pass on it and on no sibling (${m} runs)`, !bad.length, bad.slice(0, 4).join(' | '));
    }

    // 3. A signed agreement verifies against a faithful build and catches a changed one, including slider values.
    const s = E.newSession(pack, pack.objectives[0].id); let st = E.replay(pack, s);
    const c = pack.controls[0]; st = E.act(pack, s, { t: 'set', c: c.id, v: c.max }).state;
    for (const d of pack.dimensions) st = E.act(pack, s, { t: 'keep', d: d.id, o: E.currentSpec(st)[d.id], how: 'test' }).state;
    st = E.act(pack, s, { t: 'sign' }).state;
    const ag = E.agreement(st), spec = E.currentSpec(st);
    if (pack.renderer === 'template') {
      let r = verifyAgreement(pageOf(await show(pack, spec, { values: st.values })), ag);
      ok(`[${pack.id}] faithful build: every row passes`, r.fail === 0 && r.unknown === 0 && r.pass === ag.decisions.length + 1, JSON.stringify([r.pass, r.fail, r.unknown]));
      const d0 = pack.dimensions[0], alt = d0.options.find(o => o.id !== spec[d0.id]).id;
      r = verifyAgreement(pageOf(await show(pack, { ...spec, [d0.id]: alt }, {})), ag);
      const failed = r.rows.filter(x => x.state === 'fail').map(x => x.id);
      ok(`[${pack.id}] changed build: the changed decision and the dropped slider value fail, nothing else`, failed.length === 2 && failed.includes(d0.id) && failed.includes(c.id), failed.join(','));
      const empty = document.createElement('div'); stage.append(empty); r = verifyAgreement(empty, ag);
      ok(`[${pack.id}] an empty page never passes a check that needs an element`, r.rows.every(x => x.state !== 'pass' || x.results.every(y => y.check.exists === false || y.check.count?.is === 0)), JSON.stringify([r.pass, r.fail, r.unknown]));
    }
    // 4. Slider values reach the page.
    const host = await show(pack, spec, { values: st.values }), v = getComputedStyle(pageOf(host)).getPropertyValue(c.css_var).trim();
    ok(`[${pack.id}] slider value is applied to the page`, Math.abs(+v - c.max) < 1e-6, `${c.css_var}=${v}`);
    // 5. Experience mode works and stays inside the sandbox.
    const live = await show(pack, spec, { live: true }), page = pageOf(live), add = page.querySelector('[data-act="add"]');
    if (add) { let said = ''; live.addEventListener('vc-say', e => said = e.detail); add.click(); await frame(); ok(`[${pack.id}] add to bag updates the count and announces it`, page.querySelector('[data-cart-count]')?.textContent === '1' && said, said); }
    const form = page.querySelector('form');
    if (form) { const before = location.href; form.requestSubmit?.(); await frame(); ok(`[${pack.id}] submitting a form does not navigate`, location.href === before); }
  }

  // 6. Hostile pack: nothing runs, nothing leaves, the validator names the problems.
  const base = structuredClone(packs.find(p => p.renderer === 'template')); delete base.builtin; base.id = 'hostile';
  const evil = structuredClone(base);
  evil.template.html += '<script>window.__pwned=1<\/script><img src="https://example.invalid/x.png" onerror="window.__pwned=2"><a href="javascript:window.__pwned=3" id="j">x</a><iframe src="https://example.invalid"></iframe><form action="https://example.invalid" id="f"><input name="q"></form><svg onload="window.__pwned=4"></svg>';
  window.__pwned = 0;
  const hh = await show(evil, E.recommended(evil, evil.objectives[0].id), { live: true }), root = hh.shadowRoot || hh;
  root.querySelector('#j')?.click(); await frame();
  const attrs = [...root.querySelectorAll('*')].flatMap(e => [...e.attributes].map(a => a.name)).filter(a => a.startsWith('on'));
  ok('hostile markup: no script ran', window.__pwned === 0, `flag=${window.__pwned}`);
  ok('hostile markup: scripts, frames, svg and event attributes are removed', !root.querySelector('script,iframe,svg') && !attrs.length, attrs.join(','));
  ok('hostile markup: outside URLs are removed', ![...root.querySelectorAll('[src],[href],[action]')].some(e => /example\.invalid|javascript:/i.test(e.getAttribute('src') || e.getAttribute('href') || e.getAttribute('action') || '')));
  ok('hostile markup: built-in image paths are not honoured for an imported pack', ![...root.querySelectorAll('img')].some(i => /assets\//.test(i.getAttribute('src') || '')));
  const css = structuredClone(base); css.template.css += '@import url(https://example.invalid/a.css);.p{background:url(https://example.invalid/t.gif)}';
  ok('hostile styles are refused by the validator', E.validatePack(css).some(e => /css|style/i.test(e)), E.validatePack(css)[0]);
  const attr = structuredClone(base); attr.dimensions[0].options[0].apply = { attrs: { onclick: 'alert(1)' } };
  ok('non-data attributes in an option are refused', E.validatePack(attr).length > 0, E.validatePack(attr)[0]);
  ok('a pack with no decisions is refused with a readable message', E.validatePack({ format: 'visual-consensus/pack', version: '0.2', id: 'x', name: 'x' }).length > 0, E.validatePack({ format: 'visual-consensus/pack', version: '0.2', id: 'x', name: 'x' })[0]);

  stage.remove();
  return { pass: rows.filter(r => r.pass).length, fail: rows.filter(r => !r.pass).length, rows };
}
