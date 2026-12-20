// Draws a small, real website from a set of decisions, and reads one back.
// Nothing here is a picture of a website: 3 objectives x 8 decisions share this one renderer.
import { TOKENS } from './engine.js';
import { DIMENSIONS, opt } from './knowledge.js';

const IMG = 'assets/img/';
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

export function render(spec, { stickers = {} } = {}) {
  const st = d => stickers[d] ? `<i class="stk stk-${d}" data-d="${d}">${stickers[d]}</i>` : '';
  const c = TOKENS.colour[spec.colour], t = TOKENS.type[spec.type];
  const pic = `<div class="m-pic"><img src="${IMG}villa.webp" alt="">${spec.motion === 'fade' ? `<img class="second" src="${IMG}outdoor-covered.webp" alt="">` : ''}${st('motion')}</div>`;

  const nav = {
    quiet: `<b>Orsel</b><button>Menu</button>`,
    full: `<b>Orsel</b><span class="m-links"><a>Buy</a><a>Rent</a><a>Sell</a><a>Areas</a><a>Saved</a></span>`,
    call: `<b>Orsel</b><span class="m-links"><a>Homes</a><a>Sell</a><a class="m-tel" href="tel:+000000000">Call 00 00 00 00</a></span>`
  }[spec.nav];

  const opening = {
    search: `${pic}<div class="m-over"><h4>Homes along the coast${st('type')}</h4><div class="m-search"><input type="search" value="Cap Serein" tabindex="-1"><span>Any type</span><span>Up to €1.5m</span><button>Search</button></div></div>`,
    portrait: `${pic}<div class="m-over"><h4>The Arcade House${st('type')}</h4><p>Cap Serein</p></div>`,
    pitch: `<div class="m-say"><h4>Know what your home is worth this week${st('type')}</h4><p>A local agent visits, then you get a price in writing.</p><button>Book a valuation</button></div>${pic}`,
    map: `${MAP}${PINS.map(p => `<span class="m-pin" style="left:${p[0]}%;top:${p[1]}%">${p[2]}</span>`).join('')}<div class="m-count"><h4>214 homes${st('type')}</h4><p>Between Cap Serein and Vieux Port</p></div>${st('motion')}`
  }[spec.opening];

  const n = { single: 1, pairs: 2, grid: 6, rows: 6 }[spec.listings];
  const from = spec.listings === 'single' ? 3 : spec.listings === 'pairs' ? 1 : 0;
  const homes = HOMES.slice(from, from + n).map((h, i) =>
    `<article><img src="${IMG}${h[7]}.webp" alt=""><div class="m-cap"><h5>${h[0]}</h5><p>${h[1]}</p>${facts(h, spec.facts)}${i === 0 ? st('facts') : ''}</div></article>`).join('');

  const contact = {
    quiet: `<p class="m-line">If a house stays with you, write to us.</p>`,
    qualify: `<h5>Three questions, then we call you</h5><div class="m-form"><label>I want to<select tabindex="-1"><option>Sell</option></select></label><label>When<select tabindex="-1"><option>This spring</option></select></label><label>Where<select tabindex="-1"><option>Cap Serein</option></select></label><button>Continue</button></div>`,
    bar: `<div class="m-bar"><button>Call</button><button>Message</button><button>Book a visit</button></div>`,
    alert: `<h5>Hear about the next one</h5><div class="m-form"><input type="email" value="you@example.com" tabindex="-1"><button>Save this search</button></div>`
  }[spec.contact];

  const vars = `--g:${c.ground};--t:${c.text};--a:${c.action};--oa:${c.onAction};--fd:'${t.display}'`;
  return `<div class="site" inert><div class="m m-type-${spec.type} m-col-${spec.colour} m-mo-${spec.motion}" style="${vars}">
<div class="m-nav m-nav-${spec.nav}">${nav}${st('nav')}</div>
<div class="m-op m-op-${spec.opening}">${opening}${st('opening')}</div>
<div class="m-homes m-homes-${spec.listings} m-f-${spec.facts}">${homes}${st('listings')}</div>
<div class="m-contact m-contact-${spec.contact}">${contact}${st('contact')}</div>${st('colour')}</div></div>`;
}

export const describe = spec => 'Website sketch. ' + DIMENSIONS.map(d => `${d.name}: ${opt(d.id, spec[d.id]).name}`).join('. ') + '.';

// Reads the decisions back from a rendered page: elements, computed styles and positions.
// It never looks at the spec the page was drawn from.
export function inspect(root) {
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
