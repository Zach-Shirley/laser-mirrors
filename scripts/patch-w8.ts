// v1.8 World 8 replacements (ids, names and hints kept so stars carry over):
//   8-2: a real step up from 8-1; the colour glass must reflect light in the shortest solution (8-3 search found none, kept)
//   v1.8.1 (tester pass): 8-9 replaced (glass required), glass the solution never touches removed (ONLY=8-9b,prune,order)
//   8-7: two targets, par 4-5, and every piece of glass the beam meets reflects part of it;
//   then 8-2..8-9 are put in rising score order (ONLY=order runs just that step)
// Each replacement is solved exactly; par, solution and metrics come from the solver.
// Usage: GEN_LIB=1 vite-node scripts/patch-w8.ts
import fs from 'node:fs';
import { newBoard, apply, trace, type Level } from '../src/engine';
import { measure } from '../src/solver';
import { candidate, TIERS, setSeed } from './gen';

type M = NonNullable<ReturnType<typeof measure>>;
const L: Level[] = JSON.parse(fs.readFileSync('src/levels.json', 'utf8'));
const sig = (l: Level) => JSON.stringify([l.w, l.h, l.walls, l.emitters, l.targets]);
const taken = new Set(L.map(sig));
const at = (id: string) => L.findIndex(l => l.id === id);

// what each piece of glass does in the solution: R = reflects some colour, P = passes some colour
function glassUse(lv: Level, m: M) {
  const b = newBoard(lv); for (const mv of m.sol) apply(b, mv); const t = trace(b);
  return (lv.fixed ?? []).filter(f => f.c).map(g => {
    const s = t.segs.filter(s => s.x1 === g.x && s.y1 === g.y);
    return { r: s.some(s => s.c & g.c!), p: s.some(s => s.c & ~g.c! & 7) };
  }).filter(u => u.r || u.p);
}

function noGlassPar(lv: Level) {
  const g = (lv.fixed ?? []).filter(f => f.c); if (!g.length) return null;
  const w: Level = JSON.parse(JSON.stringify(lv)); w.fixed = (w.fixed ?? []).filter(f => !f.c); if (!w.fixed.length) delete w.fixed;
  w.walls = [...w.walls, ...g.map(f => ({ x: f.x, y: f.y }))];
  return measure(w)?.par ?? null;
}
const needsGlass = (lv: Level, par: number) => { const p = noGlassPar(lv); return p === null || p > par; };

function find(tiers: number[], ok: (lv: Level, m: M) => boolean, budgetMs: number) {
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < budgetMs) {
    const lv = candidate('8-?', TIERS[7][tiers[n++ % tiers.length]]); if (!lv) continue;
    let m; try { m = measure(lv); } catch { continue; } if (!m) continue;
    if (taken.has(sig(lv))) continue;
    if (ok(lv, m)) { taken.add(sig(lv)); lv.par = m.par; lv.sol = m.sol; lv.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) }; console.error(`  found after ${n} tries, ${Math.round((Date.now() - t0) / 1000)}s: par ${m.par}, score ${m.score.toFixed(2)}`); return lv; }
  }
  return null;
}
function put(id: string, lv: Level | null) { if (!lv) { console.error(`  ${id} kept as it was`); return; } const i = at(id), old = L[i]; lv.id = old.id; lv.name = old.name; if (old.hint) lv.hint = old.hint; L[i] = lv; }

setSeed(20261220);
const only = process.env.ONLY?.split(',');
const want = (id: string) => !only || only.includes(id);
if (want('8-2')) { console.error('8-2'); put('8-2', find([0, 1], (lv, m) => m.par === 2 && m.score >= 5 && m.score <= 6.2 && glassUse(lv, m).some(u => u.r), 420_000)); }
if (want('8-3')) { console.error('8-3'); put('8-3', find([1, 2], (lv, m) => [2, 3].includes(m.par) && m.score >= 5.9 && m.score <= 7.2 && glassUse(lv, m).some(u => u.r && u.p), 600_000)); }
if (want('8-7')) { console.error('8-7'); put('8-7', find([2, 3], (lv, m) => {
  if (![4, 5].includes(m.par) || m.score < 12 || m.score > 14.5 || lv.targets.length < 2 || !lv.targets.some(q => q.c !== 7)) return false;
  const u = glassUse(lv, m); return u.length > 0 && u.every(x => x.r);
}, 900_000)); }
// v1.8.1 (tester pass): 8-9 could be won at par without touching glass; find one where glass is required
if (want('8-9b')) { console.error('8-9b'); put('8-9', find([3, 2], (lv, m) => {
  if (m.par !== 6 || m.score < 14 || m.score > 22 || !lv.targets.some(q => q.c !== 7)) return false;
  return glassUse(lv, m).some(u => u.r) && needsGlass(lv, m.par);
}, 900_000)); }
// v1.8.1: remove glass the stored solution never touches, if par stays and glass is still required
if (want('prune')) for (const lv of L.filter(l => l.id.startsWith('8-'))) {
  const b = newBoard(lv); for (const mv of lv.sol!) apply(b, mv); const t = trace(b);
  const idle = (lv.fixed ?? []).filter(f => f.c && !t.hitPieces.has(f.y * lv.w + f.x));
  if (!idle.length) continue;
  const c: Level = JSON.parse(JSON.stringify(lv)); c.fixed = c.fixed!.filter(f => !idle.some(g => g.x === f.x && g.y === f.y)); if (!c.fixed.length) delete c.fixed;
  const m = measure(c);
  if (!m || m.par !== lv.par || !needsGlass(c, m.par)) { console.error(`  ${lv.id}: kept idle glass (par ${m?.par})`); continue; }
  c.sol = m.sol; c.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) };
  L[L.indexOf(lv)] = c; console.error(`  ${lv.id}: removed ${idle.length} idle glass, score ${lv.metrics!.score} -> ${c.metrics.score}`);
}
// World 8 slots 8-2..8-9 hold their levels in rising score order; ids, names and hints stay with the slot
if (want('order')) {
  const ids = ['8-2', '8-3', '8-4', '8-5', '8-6', '8-7', '8-8', '8-9'], slots = ids.map(at), lv = slots.map(i => L[i]);
  const sorted = [...lv].sort((a, b) => a.metrics!.score - b.metrics!.score);
  slots.forEach((i, k) => { const s = lv[k], v = { ...sorted[k], id: s.id, name: s.name } as Level; delete v.hint; if (s.hint) v.hint = s.hint; L[i] = v; });
  console.error('  order', slots.map(i => `${L[i].id}:${L[i].metrics!.score}`).join(' '));
}

fs.writeFileSync('src/levels.json', '[\n' + L.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
console.error('wrote', L.length);
