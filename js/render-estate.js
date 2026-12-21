// Draws a small, real website from a set of decisions, and reads one back.
// Nothing here is a picture of a website: 3 objectives x 8 decisions share this one renderer.
import { opt } from './engine.js';

const IMG = new URL('../assets/img/', import.meta.url).href;
const HOMES = [
  ['The Arcade House', 'Cap Serein', 2450000, 5, 410, 'B', 12, 'villa'],
  ['Sea Room', 'Anse Claire', 890000, 2, 118, 'A', 4, 'light-bright'],
  ['Pergola House', 'Les Salines', 1180000, 3, 196, 'C', 31, 'outdoor-covered'],
  ['Long Pool', 'Cap Serein', 1640000, 4, 260, 'B', 9, 'garden-formal'],
  ['Five Arches', 'Vieux Port', 760000, 3, 174, 'D', 48, 'style-traditional'],
  ['Roof Garden', 'Anse Claire', 540000, 1, 72, 'C', 17, 'outdoor-roof']
];
const money = n => '€' + n.toLocaleString('en-GB');

function facts(h, level) {
  if (level === 'name') return '';
  const f = [`<span>${money(h[2])}</span>`, `<span>${h[3]} bed</span>`, `<span>${h[4]} m²</span>`];
  if (level === 'full') f.push(`<span>${money(Math.round(h[2] / h[4]))}/m²</span>`, `<span>Energy ${h[5]}</span>`, `<span>${h[6]} days</span>`);
  return `<div class="m-facts">${f.join('')}</div>`;
}

const MAP = `<svg class="m-map" viewBox="0 0 520 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<path class="sea" d="M0 0H520V92C470 118 452 84 404 104S338 170 288 158 214 112 166 138 92 214 0 196Z"/>
<path class="road" d="M0 232C92 246 150 176 226 190S360 226 520 138M226 190 252 300M382 208 420 300M92 236 70 300"/>
<path class="park" d="M286 222 352 232 344 284 278 276Z"/></svg>`;
const PINS = [[17, 70, '€890k'], [34, 52, '€2.4m'], [49, 66, '€1.2m'], [66, 50, '€1.6m'], [79, 60, '€760k'], [88, 40, '€540k']];

// values: slider settings, either for the whole page ("space") or one region ("space@nav").
// live: the sketch can be used (Experience mode); otherwise it is inert and only looked at.
export function render(pack, spec, { stickers = {}, values = {}, live = false } = {}) {
  const TOKENS = pack.tokens, cv = id => pack.controls.find(c => c.id === id).css_var, off = live ? '' : ' tabindex=-1';
  const at = d => { const v = Object.entries(values).filter(([k]) => k.endsWith('@' + d)).map(([k, x]) => `${cv(k.split('@')[0])}:${x}`).join(';'); return ` data-vc="${d}"${v ? ` style="${v}"` : ''}`; };
  const page = Object.entries(values).filter(([k]) => !k.includes('@')).map(([k, x]) => `;${cv(k)}:${x}`).join('');
  const st = d => stickers[d] ? `<i class="stk stk-${d}" data-d="${d}">${stickers[d]}</i>` : '';
  const c = TOKENS.colour[spec.colour], t = TOKENS.type[spec.type];
  const pic = `<div class="m-pic" data-vc="motion"><img src="${IMG}villa.webp" alt="">${spec.motion === 'fade' ? `<img class="second" src="${IMG}outdoor-covered.webp" alt="">` : ''}${st('motion')}</div>`;

  const nav = {
    quiet: `<b>Orsel</b><button>Menu</button>`,
    full: `<b>Orsel</b><span class="m-links"><a>Buy</a><a>Rent</a><a>Sell</a><a>Areas</a><a>Saved</a></span>`,
    call: `<b>Orsel</b><span class="m-links"><a>Homes</a><a>Sell</a><a class="m-tel" href="tel:+000000000">Call 00 00 00 00</a></span>`
  }[spec.nav];

  const opening = {
    search: `${pic}<div class="m-over"><h4 data-vc="type">Homes along the coast${st('type')}</h4><div class="m-search"><input type="search" value="Cap Serein" aria-label="Where"${off}><span>Any type</span><span>Up to €1.5m</span><button>Search</button></div></div>`,
    portrait: `${pic}<div class="m-over"><h4 data-vc="type">The Arcade House${st('type')}</h4><p>Cap Serein</p></div>`,
    pitch: `<div class="m-say"><h4 data-vc="type">Know what your home is worth this week${st('type')}</h4><p>A local agent visits, then you get a price in writing.</p><button>Book a valuation</button></div>${pic}`,
    map: `${MAP}${PINS.map(p => `<span class="m-pin" style="left:${p[0]}%;top:${p[1]}%">${p[2]}</span>`).join('')}<div class="m-count"><h4 data-vc="type">214 homes${st('type')}</h4><p>Between Cap Serein and Vieux Port</p></div>${st('motion')}`
  }[spec.opening];

  const n = { single: 1, pairs: 2, grid: 6, rows: 6 }[spec.listings];
  const from = spec.listings === 'single' ? 3 : spec.listings === 'pairs' ? 1 : 0;
  const homes = HOMES.slice(from, from + n).map((h, i) =>
    `<article data-place="${h[1]}"><img src="${IMG}${h[7]}.webp" alt=""><div class="m-cap"${at('facts')}><h5>${h[0]}</h5><p>${h[1]}</p>${facts(h, spec.facts)}${i === 0 ? st('facts') : ''}</div></article>`).join('');

  const contact = {
    quiet: `<p class="m-line">If a house stays with you, write to us.</p>`,
    qualify: `<h5>Three questions, then we call you</h5><div class="m-form"><label>I want to<select${off}><option>Sell</option><option>Buy</option><option>Let</option></select></label><label>When<select${off}><option>This spring</option><option>This year</option><option>Just looking</option></select></label><label>Where<select${off}><option>Cap Serein</option><option>Anse Claire</option><option>Vieux Port</option></select></label><button>Continue</button></div>`,
    bar: `<div class="m-bar"><button>Call</button><button>Message</button><button>Book a visit</button></div>`,
    alert: `<h5>Hear about the next one</h5><div class="m-form"><input type="email" value="you@example.com" aria-label="Email"${off}><button>Save this search</button></div>`
  }[spec.contact];

  const vars = `--g:${c.ground};--t:${c.text};--a:${c.action};--oa:${c.onAction};--fd:'${t.display}'${page}`;
  return `<div class="site"${live ? '' : ' inert'}><div class="m m-type-${spec.type} m-col-${spec.colour} m-mo-${spec.motion}" data-vc="colour" style="${vars}">
<div class="m-nav m-nav-${spec.nav}"${at('nav')}>${nav}${st('nav')}</div>
<div class="m-op m-op-${spec.opening}"${at('opening')}>${opening}${st('opening')}</div>
<div class="m-homes m-homes-${spec.listings} m-f-${spec.facts}"${at('listings')}>${homes}${st('listings')}</div>
<div class="m-contact m-contact-${spec.contact}"${at('contact')}>${contact}${st('contact')}</div>${st('colour')}</div></div>`;
}



// Reads the decisions back from a rendered page: elements, computed styles and positions.
// It never looks at the spec the page was drawn from.
export function inspect(root, pack) {
  const TOKENS = pack.tokens;
  const q = s => root.querySelector(s), all = s => [...root.querySelectorAll(s)];
  const m = q('.m'), css = getComputedStyle, op = q('.m-op'), hex = v => '#' + v.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
  const found = {};
  found.opening = op.querySelector('input[type=search]') ? 'search' : op.querySelector('svg') ? 'map' : op.querySelector('button') ? 'pitch' : 'portrait';
  const face = css(op.querySelector('h4')).fontFamily;
  found.type = Object.keys(TOKENS.type).find(k => face.startsWith(`"${TOKENS.type[k].display}"`) || face.startsWith(TOKENS.type[k].display));
  const ground = hex(css(m).backgroundColor), press = q('button') ? hex(css(q('.m-contact button, .m-op button') || m).backgroundColor) : '';
  const same = Object.keys(TOKENS.colour).filter(k => TOKENS.colour[k].ground === ground);
  found.colour = same.length === 1 ? same[0] : same.find(k => TOKENS.colour[k].action === press) || same.find(k => TOKENS.colour[k].text === hex(css(m).color));
  found.nav = q('.m-nav a[href^="tel:"]') ? 'call' : all('.m-nav a').length >= 5 ? 'full' : 'quiet';
  const box = all('.m-homes article').map(a => a.getBoundingClientRect());
  const beside = box.length > 1 && Math.abs(box[0].top - box[1].top) < box[0].height && box[1].left > box[0].left + 4;
  found.listings = box.length === 1 ? 'single' : !beside ? 'rows' : Math.abs(box[0].width - box[1].width) > box[0].width * .15 ? 'pairs' : 'grid';
  const figures = q('.m-homes article').querySelectorAll('.m-facts span').length;
  found.facts = figures === 0 ? 'name' : figures <= 3 ? 'essentials' : 'full';
  found.contact = q('.m-contact input[type=email]') ? 'alert' : q('.m-contact select') ? 'qualify' : q('.m-contact button') ? 'bar' : 'quiet';
  const pics = all('.m-op .m-pic img');
  // --motion is set by the same rule as the animation, so this still works when reduced motion switches it off.
  found.motion = pics.length > 1 ? 'fade' : pics.length && css(pics[0]).getPropertyValue('--motion').trim() === 'drift' ? 'drift' : 'still';
  return found;
}

// Experience mode: the sketch answers like a website. Everything is sandboxed: nothing is
// sent, called or saved, and every action says so.
export function enliven(root, say) {
  const q = s => root.querySelector(s), done = (el, text) => { el.innerHTML = `<p class="m-done" role="status">${text}</p>`; };
  root.addEventListener('submit', e => e.preventDefault());
  root.addEventListener('click', e => {
    const t = e.target.closest('a, button'); if (!t) return;
    e.preventDefault();
    const label = t.textContent.trim();
    if (t.matches('.m-tel')) return say('On a phone this opens the dialler. Nothing was called.');
    if (t.closest('.m-nav-quiet')) {
      const m = q('.m-menu');
      if (m) m.remove(); else q('.m-nav').insertAdjacentHTML('beforeend', '<div class="m-menu"><a href="#">Houses</a><a href="#">Sold</a><a href="#">About</a><a href="#">Write to us</a></div>');
      return t.setAttribute('aria-expanded', !m);
    }
    if (t.closest('.m-nav') || t.closest('.m-menu')) { q('.m-homes').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return say(`“${label}” would open its own page. This sketch has one.`); }
    if (t.closest('.m-search')) {
      const v = q('.m-search input').value.trim().toLowerCase(), all = [...root.querySelectorAll('.m-homes article')];
      let n = 0; for (const a of all) { const hit = !v || a.textContent.toLowerCase().includes(v); a.hidden = !hit; n += hit; }
      q('.m-empty')?.remove();
      if (!n) q('.m-homes').insertAdjacentHTML('beforeend', '<p class="m-empty" role="status">No homes match that. Try Cap Serein, Anse Claire or Vieux Port.</p>');
      q('.m-homes').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return say(n ? `${n} ${n === 1 ? 'home matches' : 'homes match'} “${v || 'everything'}”.` : 'No matches, and the page says how to widen the search.');
    }
    if (t.closest('.m-say')) return q('.m-contact').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (t.closest('.m-contact-qualify')) {
      const [what, when, where] = [...root.querySelectorAll('.m-form select')].map(x => x.value);
      done(q('.m-contact'), `Thank you. An agent would call you about: ${what.toLowerCase()}, ${when.toLowerCase()}, ${where}.`);
      return say('Sandbox: the form worked, and nothing was sent.');
    }
    if (t.closest('.m-contact-alert')) {
      const i = q('.m-form input'), ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(i.value);
      if (!ok) { i.setAttribute('aria-invalid', 'true'); i.focus(); return say('The form asks for a valid email address before it continues.'); }
      done(q('.m-contact'), 'Saved. You would get an email when a matching home appears.');
      return say('Sandbox: the search was not saved and no email will be sent.');
    }
    if (t.closest('.m-bar')) return say(`“${label}”: sandbox, nothing was sent.`);
  });
}
