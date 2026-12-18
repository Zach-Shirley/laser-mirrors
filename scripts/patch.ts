// Targeted level replacements that keep every other level byte-for-byte (v1.7):
//   6-9, 6-10: the shortest solution must send light through both prisms (not one prism feeding everything)
//   7-7: drop the brass mirror no solution needs
//   8-9: a par-6 step between 8-8 (par 4) and 8-10 (par 8)
// Each replacement is solved exactly; par, solution and metrics come from the solver.
// Usage: GEN_LIB=1 vite-node scripts/patch.ts
import fs from 'node:fs';
import { newBoard, apply, trace, statics, type Level } from '../src/engine';
import { measure } from '../src/solver';
import { candidate, TIERS, setSeed } from './gen';

const L: Level[] = JSON.parse(fs.readFileSync('src/levels.json', 'utf8'));
const sig = (l: Level) => JSON.stringify([l.w, l.h, l.walls, l.emitters, l.targets]);
const taken = new Set(L.map(sig));
const at = (id: string) => L.findIndex(l => l.id === id);
const sol = (lv: Level, m: NonNullable<ReturnType<typeof measure>>) => { const b = newBoard(lv); for (const mv of m.sol) apply(b, mv); return { b, t: trace(b), S: statics(lv) }; };

function find(wi: number, tiers: number[], ok: (lv: Level, m: NonNullable<ReturnType<typeof measure>>) => boolean, budgetMs: number) {
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < budgetMs) {
    const lv = candidate(`${wi + 1}-?`, TIERS[wi][tiers[n++ % tiers.length]]); if (!lv) continue;
    let m; try { m = measure(lv); } catch { continue; } if (!m) continue;
    if (taken.has(sig(lv))) continue;
    if (ok(lv, m)) { taken.add(sig(lv)); lv.par = m.par; lv.sol = m.sol; lv.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) }; console.error(`  found after ${n} tries, ${Math.round((Date.now() - t0) / 1000)}s: par ${m.par}, score ${m.score.toFixed(2)}`); return lv; }
  }
  return null;
}
function put(id: string, lv: Level | null) { if (!lv) { console.error(`  ${id} kept as it was`); return; } const i = at(id), old = L[i]; lv.id = old.id; lv.name = old.name; if (old.hint) lv.hint = old.hint; L[i] = lv; }

setSeed(20261219);
const twoPrisms = (par: number[], minScore: number, orSplit = false) => (lv: Level, m: NonNullable<ReturnType<typeof measure>>) => {
  if (!par.includes(m.par) || lv.targets.length < 2 || m.score < minScore || !lv.targets.some(t => t.c !== 7)) return false;
  const { b, t } = sol(lv, m);
  const lit = (lv.prisms ?? []).filter(p => t.pathCells.has(p.y * lv.w + p.x)).length;
  return lit >= 2 || (orSplit && lit >= 1 && [...b.placed.values()].some(p => p.t === 'split'));
};
console.error('6-9'); put('6-9', find(5, [5], twoPrisms([5, 6], 18), 1_200_000));
console.error('6-10'); put('6-10', find(5, [5], twoPrisms([6, 7], 20, true), 1_200_000));

// 7-7: drop the brass mirror if the level stays par 5 without it
{
  const i = at('7-7'), lv: Level = JSON.parse(JSON.stringify(L[i])); delete lv.fixed;
  const m = measure(lv)!;
  console.error(`7-7 without brass: par ${m.par} (was ${L[i].par})`);
  if (m.par === L[i].par) { lv.sol = m.sol; lv.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) }; L[i] = lv; }
}

// 8-9: par 6, harder than 8-8, easier than 8-10, glass used with a coloured target
console.error('8-9'); put('8-9', find(7, [3, 2], (lv, m) => {
  if (m.par !== 6 || m.score < 15 || m.score > 24) return false;
  const { t, S } = sol(lv, m);
  return [...t.hitPieces].some(k => S.fixed[k] >= 0 && !!lv.fixed![S.fixed[k]].c) && lv.targets.some(q => q.c !== 7);
}, 900_000));

fs.writeFileSync('src/levels.json', '[\n' + L.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
console.error('wrote', L.length);
