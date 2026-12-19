// v1.9.1: World 7 clean-up. Removes rails and brass mirrors that the stored solution never touches,
// Then trims spare tray pieces from 6-9 and 7-7 (tester pass, v1.9.1).
// if par stays the same and the level still needs a rail mirror for par (rail cells as walls -> par out of reach).
// ids, names and hints stay, so stars carry over. Usage: vite-node scripts/patch-w7.ts
import fs from 'node:fs';
import { newBoard, apply, trace, type Level } from '../src/engine';
import { measure, solve } from '../src/solver';

const L: Level[] = JSON.parse(fs.readFileSync('src/levels.json', 'utf8'));
const clone = (l: Level): Level => JSON.parse(JSON.stringify(l));
const needsRail = (lv: Level, par: number) => { const w = clone(lv); const mv = w.movers ?? []; delete w.movers; w.walls = [...w.walls, ...mv.flatMap(m => m.cells)]; return solve(w, { maxCost: par }) === null; };
for (const [i, lv] of L.entries()) {
  if (!lv.id.startsWith('7-') || lv.id === '7-2') continue;
  const b = newBoard(lv); for (const x of lv.sol!) apply(b, x); const t = trace(b);
  const hit = (x: number, y: number) => t.hitPieces.has(y * lv.w + x);
  const c = clone(lv);
  c.movers = (c.movers ?? []).filter((r, j) => hit(r.cells[b.mpos[j]].x, r.cells[b.mpos[j]].y));
  c.fixed = (c.fixed ?? []).filter(f => hit(f.x, f.y));
  const dropped = (lv.movers?.length ?? 0) - c.movers.length + (lv.fixed?.length ?? 0) - c.fixed.length;
  if (!dropped) continue;
  if (!c.movers.length) { console.error(`${lv.id}: would lose every rail, kept`); continue; }
  if (!c.fixed.length) delete c.fixed;
  const m = measure(c);
  if (!m || m.par !== lv.par || !needsRail(c, m.par)) { console.error(`${lv.id}: kept (par ${m?.par})`); continue; }
  c.sol = m.sol; c.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) };
  L[i] = c; console.error(`${lv.id}: removed ${dropped} idle piece(s), score ${lv.metrics!.score} -> ${c.metrics.score}`);
}
fs.writeFileSync('src/levels.json', '[\n' + L.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');

// spare tray pieces no shortest solution needs (6-9, 7-7): drop them if par stays the same
{
  const L2: Level[] = JSON.parse(fs.readFileSync('src/levels.json', 'utf8'));
  for (const id of ['6-9', '7-7']) {
    const i = L2.findIndex(l => l.id === id), lv = L2[i], use: Record<string, number> = {};
    for (const mv of lv.sol!) if (mv.k === 'place') use[mv.t!] = (use[mv.t!] ?? 0) + 1;
    const c = clone(lv); c.inv = { ...(use.mirror ? { mirror: use.mirror } : {}), ...(use.split ? { split: use.split } : {}) };
    if (JSON.stringify(c.inv) === JSON.stringify(lv.inv)) continue;
    const m = measure(c);
    if (!m || m.par !== lv.par) { console.error(`${id}: tray kept (par ${m?.par})`); continue; }
    c.sol = m.sol; c.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) };
    L2[i] = c; console.error(`${id}: tray ${JSON.stringify(lv.inv)} -> ${JSON.stringify(c.inv)}, score ${lv.metrics!.score} -> ${c.metrics.score}`);
  }
  fs.writeFileSync('src/levels.json', '[\n' + L2.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
}
