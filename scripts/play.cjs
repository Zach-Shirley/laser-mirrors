// Plays every level through the real UI by tapping the stored par solution, at a given viewport.
// Usage: node scripts/play.cjs <url> <outdir> [w] [h]   (Playwright from ../Amnesia Chess; audio muted)
const path = require('path');
const { chromium } = require(require.resolve('playwright', { paths: [path.resolve(__dirname, '../../Amnesia Chess/node_modules')] }));
const [url, out, W = 375, H = 812] = [process.argv[2], process.argv[3], +process.argv[4] || 375, +process.argv[5] || 812];
(async () => {
  const b = await chromium.launch({ args: ['--mute-audio'] }); const errs = [];
  const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 600, isMobile: W < 600, serviceWorkers: 'block' });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url); await p.waitForTimeout(600); await p.screenshot({ path: path.join(out, '00menu.png') });
  await p.click('#how-btn'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, '00how.png') }); await p.click('#how-close');
  await p.click('#play');
  const n = await p.evaluate(() => __lm.levels.length);
  for (let i = 0; i < n; i++) {
    const lv = await p.evaluate(i => { const l = __lm.levels[i]; return { id: l.id, sol: l.sol, par: l.par }; }, i);
    await p.waitForFunction(id => __lm.board && __lm.board.lv.id === id, lv.id);
    if (i % 10 === 0 || i % 10 === 9) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(out, lv.id + '.png') }); }
    for (const m of lv.sol) {
      const pt = await p.evaluate(m => { const r = __lm.rnd; return { x: r.cc(m.x), y: r.cr(m.y) }; }, m);
      if (m.k === 'place') {
        const t = await p.evaluate(m => { const types = ['mirror', 'split'].filter(t => (__lm.board.lv.inv[t] ?? 0) > 0); return types.indexOf(m.t); }, m);
        if (t >= 0) await p.locator('#tray .piece').nth(t).click();
      }
      if (W < 600) await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y);
      await p.waitForTimeout(40);
    }
    const ok = await p.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 5000 }).then(() => 1).catch(() => 0);
    const res = await p.evaluate(id => ({ moves: __lm.history.length, best: __lm.save.best[id] }), lv.id);
    console.log(lv.id, ok ? 'won' : 'NOT WON', JSON.stringify(res), 'par', lv.par);
    if (!ok) { errs.push('FAILED ' + lv.id); await p.evaluate(i => __lm.start(i + 1), i); continue; }
    if (i % 10 === 9) { await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, lv.id + 'win.png') }); }
    await p.click('#end-next');
  }
  await p.waitForTimeout(400); await p.screenshot({ path: path.join(out, '99levels.png') });
  const ov = await p.evaluate(() => [...document.querySelectorAll('.panel')].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return [r.left, r.right]; }));
  await p.reload(); await p.waitForTimeout(500);
  console.log('after reload', await p.textContent('#stars-total'), 'panels', JSON.stringify(ov), 'sw', await p.evaluate(() => document.documentElement.scrollWidth), errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
