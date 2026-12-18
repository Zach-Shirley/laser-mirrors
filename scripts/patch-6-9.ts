// v1.9: 6-9 "Iris" replaced by a level whose shortest solution sends light through both prisms,
// and where turning either prism into a wall puts par out of reach (both prisms are needed).
// id, name and hint stay, so stars carry over. Usage: GEN_LIB=1 SEED=n vite-node scripts/patch-6-9.ts
import fs from 'node:fs';
import { newBoard, apply, trace, type Level } from '../src/engine';
import { measure, solve } from '../src/solver';
import { candidate, TIERS, setSeed } from './gen';

const L: Level[] = JSON.parse(fs.readFileSync('src/levels.json', 'utf8'));
const sig = (l: Level) => JSON.stringify([l.w, l.h, l.walls, l.emitters, l.targets]);
const taken = new Set(L.map(sig));
const i = L.findIndex(l => l.id === '6-9'), old = L[i];
setSeed(+(process.env.SEED ?? 20261221));
const budget = +(process.env.BUDGET ?? 900_000), t0 = Date.now(); let n = 0, near = 0;
const tiers = [TIERS[5][5], TIERS[5][4], TIERS[5][3]];
while (Date.now() - t0 < budget) {
  const T = { ...tiers[n++ % tiers.length], prisms: [2, 2] as [number, number] };
  const lv = candidate('6-?', T); if (!lv || (lv.prisms ?? []).length < 2) continue;
  let m; try { m = measure(lv); } catch { continue; } if (!m) continue;
  if (m.par < 5 || m.par > 6 || m.score < 18 || m.score > 21.8 || taken.has(sig(lv)) || lv.targets.length < 2) continue;
  const b = newBoard(lv); for (const mv of m.sol) apply(b, mv); const t = trace(b);
  if (!lv.prisms!.every(p => t.pathCells.has(p.y * lv.w + p.x))) continue;
  near++;
  // each prism must be needed: as a wall, no solution within par
  const needed = lv.prisms!.every((p, j) => { const w: Level = JSON.parse(JSON.stringify(lv)); w.prisms = w.prisms!.filter((_, k) => k !== j); w.walls = [...w.walls, { x: p.x, y: p.y }]; return solve(w, { maxCost: m.par }) === null; });
  if (!needed) continue;
  lv.id = old.id; lv.name = old.name; if (old.hint) lv.hint = old.hint;
  lv.par = m.par; lv.sol = m.sol; lv.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) };
  L[i] = lv; fs.writeFileSync('src/levels.json', '[\n' + L.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
  console.error(`found after ${n} tries (${near} near), ${Math.round((Date.now() - t0) / 1000)}s: par ${m.par}, score ${m.score.toFixed(2)}`);
  process.exit(0);
}
console.error(`none in ${n} tries (${near} lit both prisms but one was not needed); 6-9 kept`);
