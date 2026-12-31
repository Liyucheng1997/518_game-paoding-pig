// 用真实鼠标事件玩：FROM/TO 控制步骤区间，验证每一步都能靠拖拽、点击完成
export default async (page, shot) => {
  const from = +process.env.FROM || 0, to = +process.env.TO || 24, w = (ms) => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
  await ev(() => { __dbg.setMode('game'); }); await w(1300); if (from) await ev((i) => __dbg.game.begin(i), from);
  for (let i = from; i < to; i++) {
    await page.waitForFunction((i) => __dbg.game.i === i && __dbg.game.act && !__dbg.rig.fly, i, { timeout: 15000 }); await w(120);
    const act = await ev(() => __dbg.game.act), name = await ev(() => __dbg.STEPS[__dbg.game.i].name);
    if (act === 'slice') { const P = await ev(() => { const g = __dbg.game; return Array.from({ length: 41 }, (_, k) => g.px(g.at(k / 40))); }); await page.mouse.move(...P[0]); await page.mouse.down(); for (const p of P) await page.mouse.move(p[0] + 3, p[1] - 2, { steps: 2 }); await page.mouse.up(); }
    else if (act === 'pull') { const p = await ev(() => { const g = __dbg.game; for (let r = 0; r < 260; r += 14) for (let a = 0; a < 6.3; a += .5) { const x = innerWidth / 2 + r * 1.8 * Math.cos(a), y = innerHeight / 2 + r * Math.sin(a); if (g.hoverOrgan(x, y)) return [x, y]; } }); if (!p) throw new Error('抓不到 ' + name); await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1] - 320, { steps: 14 }); await page.mouse.up(); }
    else { for (let k = 0; k < 60 && await ev(() => __dbg.game.act === 'chop'); k++) { await page.waitForFunction(() => { const g = __dbg.game; return g.act !== 'chop' || (!g.chopK && Math.abs(g.mk - g.zone) < .05); }, null, { polling: 'raf' }); await page.mouse.click(800, 450); await w(120); } }
    await w(260); const ok = await ev((i) => __dbg.game.i > i || !__dbg.game.act, i); console.log(ok ? 'ok' : 'STUCK', i, name, act, await ev(() => `s=${__dbg.game.s?.toFixed(2)} 碰骨=${__dbg.game.slips}`)); if (!ok) { await shot('stuck' + i); await ev(() => __dbg.game.auto()); }
    if (process.env.PIC?.split(',').includes(String(i))) { await w(700); await shot('p' + i); }
  }
  if (to >= 24) { await w(6500); await shot('finish'); }
};
