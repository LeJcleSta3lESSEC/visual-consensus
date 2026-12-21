// The Atlas sky. Every light is one real record from atlas/data/index.json: nothing is drawn
// that is not in the index. Each subject is a cloud; reviewed records are bright stars with a
// halo, candidates are faint rings. Positions come from the record id, so the sky is the same
// on every visit and only changes when the index does.
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const TAU = Math.PI * 2;

export function layout(index, narrow = false) {
  const cats = index.categories.filter(c => index.records.some(r => r.categories?.[0] === c.id || r.categories?.includes(c.id)));
  const n = cats.length, cols = narrow ? Math.min(2, Math.max(n, 1)) : n > 6 ? 4 : n > 3 ? 3 : Math.max(n, 1), rows = Math.ceil(n / cols);
  const centre = {}, count = {};
  cats.forEach((c, i) => {
    const col = i % cols, row = Math.floor(i / cols), odd = !narrow && row % 2 ? .5 : 0;
    centre[c.id] = { x: (col + .5 + odd * .6) / (cols + .3), y: (row + .5) / rows * .86 + .07 + (hash(c.id) - .5) * .06, name: c.name };
  });
  const stars = index.records.filter(r => r.status !== 'rejected').map(r => {
    const cat = r.categories?.find(c => centre[c]) || cats[0]?.id, c = centre[cat], k = count[cat] = (count[cat] || 0) + 1;
    const a = hash(r.id) * TAU, d = Math.sqrt(hash(r.id + '~')) * (.05 + Math.min(k, 26) * .0038);
    return { r, cat, x: c.x + Math.cos(a) * d * 1.25, y: c.y + Math.sin(a) * d, phase: hash(r.id + '!') * TAU, reviewed: r.status === 'reviewed' };
  });
  return { centre, stars };
}

export function mount(canvas, index, { onPick, onHover, labels = true, still = false } = {}) {
  const ctx = canvas.getContext('2d'); let narrow = canvas.getBoundingClientRect().width < 560, { centre, stars } = layout(index, narrow);
  const calm = still || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, match = () => true, selected = null, hover = null, raf = 0, links = [];
  const pos = (s, t) => ({ x: (s.x + (calm ? 0 : Math.sin(t / 9000 + s.phase) * .004)) * W, y: (s.y + (calm ? 0 : Math.cos(t / 11000 + s.phase) * .004)) * H });
  function size() { const b = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); W = b.width; H = b.height; if ((W < 560) !== narrow) { narrow = W < 560; ({ centre, stars } = layout(index, narrow)); } canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); draw(performance.now()); }
  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0B1030'); g.addColorStop(1, '#141B4D'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const unit = Math.min(W, H);
    for (const [id, c] of Object.entries(centre)) { // the clouds
      const lit = stars.filter(s => s.cat === id && match(s.r)).length, r = unit * (.2 + Math.min(lit, 20) * .006);
      const cg = ctx.createRadialGradient(c.x * W, c.y * H, 0, c.x * W, c.y * H, r);
      cg.addColorStop(0, `rgba(150,175,255,${lit ? .2 : .05})`); cg.addColorStop(.6, `rgba(120,140,240,${lit ? .07 : .02})`); cg.addColorStop(1, 'rgba(120,140,240,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(c.x * W, c.y * H, r * 1.3, r, 0, 0, TAU); ctx.fill();
    }
    if (selected) { // threads from the selected record to the records it is related to
      const a = stars.find(s => s.r.id === selected);
      if (a) for (const id of links) { const b = stars.find(s => s.r.id === id); if (!b) continue; const p = pos(a, t), q = pos(b, t); ctx.strokeStyle = 'rgba(255,214,10,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
    }
    for (const s of stars) {
      const on = match(s.r), p = pos(s, t), sel = s.r.id === selected, hov = s === hover;
      const tw = calm ? 1 : .82 + .18 * Math.sin(t / 1700 + s.phase * 3), rad = (s.reviewed ? 3.4 : 2.4) * (sel || hov ? 1.7 : 1) * Math.max(.8, Math.min(1.5, unit / 520));
      ctx.globalAlpha = on ? 1 : .13;
      if (s.reviewed) {
        const hg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 5); hg.addColorStop(0, `rgba(255,236,150,${.5 * tw})`); hg.addColorStop(1, 'rgba(255,236,150,0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(p.x, p.y, rad * 5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#FFE566'; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, TAU); ctx.fill();
      } else { ctx.strokeStyle = `rgba(200,212,255,${.75 * tw})`; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, TAU); ctx.stroke(); }
      if (sel || hov) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, rad + 5, 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (labels) { ctx.font = `500 ${Math.max(12, Math.min(15, W / 70))}px 'Anek Latin', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(214,224,255,.82)';
      for (const [id, c] of Object.entries(centre)) { const r = unit * (.2 + Math.min(stars.filter(s => s.cat === id).length, 20) * .006); const tw = ctx.measureText(c.name).width / 2 + 8; ctx.fillText(c.name, Math.max(tw, Math.min(W - tw, c.x * W)), Math.min(H - 8, c.y * H + r * (narrow ? .5 : .72) + 14)); } }
    if (!calm) raf = requestAnimationFrame(draw);
  }
  const at = e => { const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, t = performance.now(); let best = null, bd = 18 * 18;
    for (const s of stars) { if (!match(s.r)) continue; const p = pos(s, t), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = s; } } return best; };
  if (onPick || onHover) {
    canvas.addEventListener('pointermove', e => { const s = at(e); if (s !== hover) { hover = s; canvas.style.cursor = s ? 'pointer' : ''; onHover?.(s?.r || null, e); if (calm) draw(0); } });
    canvas.addEventListener('pointerleave', () => { hover = null; onHover?.(null); if (calm) draw(0); });
    canvas.addEventListener('click', e => { const s = at(e); if (s) onPick?.(s.r); });
  }
  const ro = new ResizeObserver(size); ro.observe(canvas); size();
  return {
    set({ filter, select, related } = {}) { if (filter) match = filter; if (select !== undefined) { selected = select; links = related || []; } if (calm) draw(0); },
    count: () => stars.length,
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
