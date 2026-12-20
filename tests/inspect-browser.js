// Run in the page: (await import('./tests/inspect-browser.js')).default()
// Draws random designs at two widths and checks that inspect() reads every decision back.
import { DIMENSIONS } from '../js/knowledge.js';
import { render, inspect } from '../js/mock.js';
export default async function (n = 250) {
  await document.fonts.ready;
  const out = {};
  for (const width of [343, 640]) {
    const box = document.createElement('div'); box.style.cssText = `width:${width}px;position:absolute;left:0;top:0`; document.body.append(box);
    const wrong = {}; let spill = 0;
    for (let i = 0; i < n; i++) {
      const spec = Object.fromEntries(DIMENSIONS.map(d => [d.id, d.options[Math.random() * d.options.length | 0].id]));
      if (spec.opening === 'map') spec.motion = 'still'; // a map has no picture to move
      box.innerHTML = render(spec);
      const f = inspect(box);
      for (const d in spec) if (f[d] !== spec[d]) wrong[`${d}: ${spec[d]} read as ${f[d]}`] = (wrong[`${d}: ${spec[d]} read as ${f[d]}`] || 0) + 1;
      const m = box.querySelector('.m').getBoundingClientRect();
      for (const e of box.querySelectorAll('button, h4, h5, .m-facts span, a, p')) { const r = e.getBoundingClientRect(); if (r.right > m.right + 1) { spill++; wrong['spill ' + spec.listings + '/' + spec.facts + '/' + spec.opening + '/' + spec.type + ' ' + e.textContent.slice(0, 20)] = 1; break; } }
    }
    box.remove(); out[width] = { tested: n, spill, wrong: Object.entries(wrong).slice(0, 14) };
  }
  return out;
}
