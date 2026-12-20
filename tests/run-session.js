// Run in the page: plays whole sessions by clicking real buttons, and reports anything that breaks.
export default async function (times = 40) {
  const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
  const any = a => a[Math.random() * a.length | 0], bad = [];
  addEventListener('error', e => bad.push(e.message));
  let careful = 0, careless = 0, steps = 0;
  for (let i = 0; i < times; i++) {
    const goal = any($$('#goal input:not(:checked)')); goal.click();
    for (let n = 0; $('.duo'); n++) {
      any($$('.duo .btn, [data-keep], [data-reject], [data-pick=none]')).click(); steps++;
      if (n > 60) { bad.push('comparison never ended'); break; }
    }
    for (let n = 0; !$('.paper') && n < 60; n++) {
      (any($$('[data-fix], [data-over], [data-agree]')) || $('[data-all]') || $('[data-sign]')).click(); steps++;
    }
    if (!$('.paper')) { bad.push('never reached sign-off'); continue; }
    for (const k of ['faithful', 'careless']) {
      $(`[data-build=${k}]`).click();
      await document.fonts.ready; await new Promise(r => setTimeout(r));
      const miss = $$('.results .bad').length;
      if (k === 'faithful') { careful += miss === 0; if (miss) bad.push($('.results .bad').textContent); }
      else { careless += miss === 2; if (miss !== 2) bad.push('careless build: ' + miss + ' misses, ' + $('.results').innerText); }
    }
  }
  return { times, steps, careful, careless, bad: bad.slice(0, 8) };
}
