// Draws a pack's design into a host element, and reads decisions back from what was drawn.
// Two renderers: the built-in real estate one, and "template", which any pack can use.
// Template packs are data. Their HTML is rebuilt from an allow-list, their CSS is confined
// to a shadow root, and they cannot run scripts or load anything from outside themselves.
import { opt, dim } from './engine.js';
import * as estate from './render-estate.js';
import { runChecks } from './verify.js';

const BASE = new URL('../', import.meta.url).href;
const TAGS = new Set('a abbr article aside b blockquote br button caption cite code dd del details div dl dt em figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input ins label li main mark nav ol option p q s section select small span strong sub summary sup table tbody td textarea tfoot th thead time tr u ul vc-slot'.split(' '));
const DROP = new Set('script style iframe object embed svg math link meta base template noscript frame frameset applet audio video source track canvas dialog'.split(' '));
const ATTRS = new Set('class id href src alt title type value placeholder name for role open colspan rowspan scope width height min max step checked disabled selected hidden lang dir datetime rows'.split(' '));
const INPUTS = new Set(['text', 'email', 'search', 'number', 'tel', 'checkbox', 'radio', 'range']);

// Rebuilds markup from an allow-list. Anything not listed is dropped; nothing is trusted to be harmless.
export function clean(html, { trusted = false } = {}) {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html'), out = document.createDocumentFragment();
  const copy = (node, into) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) { into.append(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (DROP.has(tag)) continue;
      if (!TAGS.has(tag)) { copy(n, into); continue; } // unknown wrapper: keep its text, lose the element
      const el = document.createElement(tag);
      for (const { name, value } of [...n.attributes]) {
        if (!(ATTRS.has(name) || /^(data|aria)-[a-z0-9-]+$/.test(name)) || value.length > 4000) continue;
        if (name === 'href') { el.setAttribute('href', /^#[\w-]*$/.test(value) ? value : '#'); continue; } // sketches never navigate away
        if (name === 'src') {
          if (trusted && /^assets\/[\w./-]+$/.test(value) && !value.includes('..')) el.setAttribute('src', BASE + value);
          else if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)) el.setAttribute('src', value);
          continue;
        }
        if (name === 'type' && tag === 'input' && !INPUTS.has(value.toLowerCase())) { el.setAttribute('type', 'text'); continue; }
        el.setAttribute(name, value);
      }
      if (tag === 'button' && !el.hasAttribute('type')) el.setAttribute('type', 'button');
      copy(n, el); into.append(el);
    }
  };
  copy(doc.body, out);
  return out;
}

const SHADOW_CSS = `:host { display: block; height: 100%; }
.site { container-type: inline-size; height: 100%; text-align: left; }
.p { position: relative; min-height: 100%; overflow: hidden; contain: paint; box-sizing: border-box; }
.p *, .p *::before, .p *::after { box-sizing: border-box; }
:where([data-stk]) { position: relative; }
.stk { position: absolute; left: 6px; top: 6px; z-index: 3; width: 24px; height: 24px; border-radius: 50%; background: #FFD60A; color: #1B1B7A; font: 700 14px/25px 'Anek Latin', sans-serif; letter-spacing: 0; text-align: center; text-shadow: none; font-style: normal; }
[hidden] { display: none !important; }
.site:not([inert]) :is(a, button, summary) { cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .p *, .p *::before, .p *::after { animation: none !important; transition: none !important; } }
`;

function drawTemplate(host, pack, spec, { stickers = {}, values = {}, live = false }) {
  const trusted = !!pack.builtin, root = host.shadowRoot || host.attachShadow({ mode: 'open' }), T = pack.template;
  const site = document.createElement('div'), p = document.createElement('div'), style = document.createElement('style');
  site.className = 'site'; site.inert = !live; p.className = 'p';
  style.textContent = SHADOW_CSS + T.css;
  const slots = { ...(T.slots || {}) };
  for (const d of pack.dimensions) {
    const a = opt(pack, d.id, spec[d.id])?.apply || {};
    for (const [k, v] of Object.entries(a.attrs || {})) p.setAttribute(k, v);
    for (const [k, v] of Object.entries(a.vars || {})) p.style.setProperty(k, v);
    Object.assign(slots, a.slots || {});
  }
  p.append(clean(T.html, { trusted }));
  for (let pass = 0; pass < 3; pass++) for (const s of [...p.querySelectorAll('vc-slot')]) s.replaceWith(clean(slots[s.getAttribute('name')] || '', { trusted }));
  for (const [key, v] of Object.entries(values)) {
    const [id, target] = key.split('@'), c = pack.controls.find(x => x.id === id);
    if (!c) continue;
    for (const el of target ? p.querySelectorAll(`[data-vc="${target}"]`) : [p]) el.style.setProperty(c.css_var, String(v));
  }
  for (const [d, n] of Object.entries(stickers)) {
    const el = p.querySelector(`[data-vc="${d}"]`) || p, i = document.createElement('i');
    i.className = 'stk'; i.dataset.d = d; i.textContent = n; el.dataset.stk = ''; el.append(i);
  }
  if (!p.hasAttribute('data-vc')) p.dataset.vc = pack.dimensions.find(d => !p.querySelector(`[data-vc="${d.id}"]`))?.id || '';
  site.append(p); root.replaceChildren(style, site);
  if (live) behave(p, host);
}

// What a template sketch can do in Experience mode. Packs ask for these with data-act;
// they cannot bring behaviour of their own.
function behave(p, host) {
  const say = text => host.dispatchEvent(new CustomEvent('vc-say', { detail: text, bubbles: true }));
  p.addEventListener('submit', e => { e.preventDefault(); const f = e.target; f.querySelector('[data-done]')?.removeAttribute('hidden'); say('Sandbox: the form worked, and nothing was sent.'); });
  p.addEventListener('click', e => {
    const t = e.target.closest('a, button'); if (!t) return;
    const act = t.dataset.act, href = t.getAttribute('href');
    if (t.localName === 'a') e.preventDefault();
    if (act === 'add') {
      const n = (+p.dataset.cart || 0) + 1; p.dataset.cart = n;
      p.querySelectorAll('[data-cart-count]').forEach(x => { x.textContent = n; });
      p.querySelectorAll('[data-panel="cart"]').forEach(x => { x.hidden = false; });
      say(`In the bag: ${n}. Sandbox: no order is placed and nothing is charged.`);
    } else if (act === 'toggle') {
      p.querySelectorAll(`[data-panel="${CSS.escape(t.dataset.target || '')}"]`).forEach(x => { x.hidden = !x.hidden; t.setAttribute('aria-expanded', !x.hidden); });
    } else if (act === 'choose') {
      const g = t.dataset.group || '';
      p.querySelectorAll(`[data-act="choose"][data-group="${CSS.escape(g)}"]`).forEach(x => x.setAttribute('aria-pressed', x === t));
      if (/^[a-z-]+$/.test(g)) p.setAttribute(`data-chosen-${g}`, t.dataset.value || '');
      p.querySelectorAll(`[data-echo="${CSS.escape(g)}"]`).forEach(x => { x.textContent = t.dataset.label || t.textContent.trim(); });
    } else if (act === 'checkout') {
      say('Checkout is where this sketch ends. Sandbox: nothing was ordered.');
    } else if (href && href.length > 1) {
      p.querySelector(`#${CSS.escape(href.slice(1))}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (t.localName === 'a') say(`“${t.textContent.trim()}” would open its own page. This sketch has one.`);
  });
}

// The element that holds the drawn page, whichever renderer made it.
export const pageOf = host => host.shadowRoot?.querySelector('.p') || host.querySelector('.m');

export function draw(host, pack, spec, o = {}) {
  if (pack.renderer === 'estate') {
    host.innerHTML = estate.render(pack, spec, o);
    if (o.live) estate.enliven(host.querySelector('.m'), text => host.dispatchEvent(new CustomEvent('vc-say', { detail: text, bubbles: true })));
  } else drawTemplate(host, pack, spec, o);
  return host;
}

export const describe = (pack, spec) => `Website sketch. ${pack.dimensions.map(d => `${d.name}: ${opt(pack, d.id, spec[d.id]).name}`).join('. ')}.`;

// Which option each decision ended up as on the page. null means "none we recognise".
export function inspect(host, pack) {
  const page = pageOf(host);
  if (pack.renderer === 'estate') return estate.inspect(host, pack);
  return Object.fromEntries(pack.dimensions.map(d => {
    const hit = d.options.filter(o => (o.tests || []).length && runChecks(page, o.tests).state === 'pass');
    return [d.id, hit.length === 1 ? hit[0].id : null];
  }));
}

// Draws something off-screen at a given width and hands back the host, for checks that need layout.
export function stage(pack, spec, o = {}, width = 900) {
  const host = document.createElement('div');
  host.style.cssText = `position:absolute;left:-9999px;top:0;width:${width}px;height:${Math.round(width * .9)}px`;
  document.body.append(host);
  return draw(host, pack, spec, o);
}
export { dim };
