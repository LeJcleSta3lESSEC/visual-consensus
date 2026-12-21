// Checks a rendered page against explicit test conditions. It reads the page (elements,
// computed styles, layout) and never the agreement's own claims about itself.
// Each check answers pass, fail or unknown, with what was actually found. A selector that
// matches nothing is never a pass.
//
// Check shapes (one per object):
//   { selector, exists: true|false }
//   { selector, count: { is | min | max } }
//   { selector, style: { prop, is | includes } }     colours may be written as #RRGGBB
//   { selector, text: "must include this" }
//   { selector, attr: { name, is } }
//   { selector, layout: "beside" | "stacked" }       compares the first two matches
//   { selector, visible: true|false }
// ":root" as a selector means the root element that was passed in.

const hex = v => { const m = String(v).match(/\d+(\.\d+)?/g); return m && m.length >= 3 ? '#' + m.slice(0, 3).map(n => Math.round(+n).toString(16).padStart(2, '0')).join('').toUpperCase() : String(v); };
const same = (found, want) => {
  const f = String(found).trim(), w = String(want).trim();
  if (/^#[0-9a-f]{6}$/i.test(w)) return hex(f) === w.toUpperCase();
  if (f !== '' && w !== '' && !isNaN(f) && !isNaN(w)) return Math.abs(+f - +w) < 1e-3;
  return f.replace(/["']/g, '').toLowerCase() === w.replace(/["']/g, '').toLowerCase();
};

export function runCheck(root, c) {
  let els;
  try { els = c.selector === ':root' ? [root] : [...root.querySelectorAll(c.selector)]; }
  catch { return { state: 'unknown', found: `the selector “${c.selector}” is not valid` }; }
  const none = els.length === 0, out = (ok, found) => ({ state: ok ? 'pass' : 'fail', found });
  const view = root.ownerDocument.defaultView;
  if ('exists' in c) return out(!none === !!c.exists, none ? 'nothing matches' : `${els.length} found`);
  if (c.count) { const n = els.length, k = c.count; return out((k.is === undefined || n === k.is) && (k.min === undefined || n >= k.min) && (k.max === undefined || n <= k.max), `${n} found`); }
  if (none) return { state: 'unknown', found: `nothing matches “${c.selector}”, so this could not be checked` };
  if (c.style) {
    const v = view.getComputedStyle(els[0]).getPropertyValue(c.style.prop).trim();
    if (v === '') return { state: 'unknown', found: `${c.style.prop} has no value` };
    return out('includes' in c.style ? v.toLowerCase().includes(String(c.style.includes).toLowerCase()) : same(v, c.style.is), /^(rgb|#)/.test(v) && /^#/.test(String(c.style.is ?? '')) ? hex(v) : v);
  }
  if ('text' in c) { const t = els.map(e => e.textContent).join(' ').replace(/\s+/g, ' ').trim(); return out(t.toLowerCase().includes(String(c.text).toLowerCase()), t.slice(0, 80)); }
  if (c.attr) { const v = els[0].getAttribute(c.attr.name); return out(v !== null && same(v, c.attr.is), v === null ? `no ${c.attr.name} attribute` : v); }
  if (c.layout) {
    if (els.length < 2) return { state: 'unknown', found: 'fewer than two elements to compare' };
    const [a, b] = els.map(e => e.getBoundingClientRect());
    if (!a.width || !b.width) return { state: 'unknown', found: 'the elements are not laid out' };
    const beside = Math.abs(a.top - b.top) < Math.min(a.height, b.height) && b.left >= a.right - 2;
    return out(c.layout === (beside ? 'beside' : 'stacked'), beside ? 'beside each other' : 'stacked');
  }
  if ('visible' in c) { const r = els[0].getBoundingClientRect(), s = view.getComputedStyle(els[0]); const vis = r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; return out(vis === !!c.visible, vis ? 'visible' : 'not visible'); }
  return { state: 'unknown', found: 'this kind of check is not understood' };
}

// All checks of one decision. Any fail fails it; otherwise any unknown makes it unknown.
export function runChecks(root, checks) {
  const results = (checks || []).map(c => ({ check: c, ...runCheck(root, c) }));
  const state = !results.length ? 'unknown' : results.some(r => r.state === 'fail') ? 'fail' : results.some(r => r.state === 'unknown') ? 'unknown' : 'pass';
  return { state, results };
}

// Verifies a page against an agreement that carries machine checks. Returns one row per
// decision and per adjusted value. Decisions without machine checks come back as unknown,
// with their written condition, so a person knows what is left to look at.
export function verifyAgreement(root, agreement) {
  const rows = agreement.decisions.map(d => {
    const t = d.tests[0], r = runChecks(root, t.checks);
    return { kind: 'decision', id: d.id, name: d.name, expected: d.choice.label, condition: t.describe, locked: d.state === 'locked', ...r,
      found: r.results.filter(x => x.state !== 'pass').map(x => x.found).join('; ') || null };
  });
  for (const v of agreement.values || []) {
    const sel = v.target ? `[data-vc="${v.target}"]` : ':root', r = runCheck(root, { selector: sel, style: { prop: v.css_var, is: v.value } });
    rows.push({ kind: 'value', id: `${v.control}${v.target ? '@' + v.target : ''}`, name: v.name, expected: `${v.value} (${v.scope.toLowerCase()})`, condition: `${v.css_var} is ${v.value}`, state: r.state, results: [r], found: r.state === 'pass' ? null : r.found });
  }
  const n = s => rows.filter(r => r.state === s).length;
  return { rows, pass: n('pass'), fail: n('fail'), unknown: n('unknown') };
}
