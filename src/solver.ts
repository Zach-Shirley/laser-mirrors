// Exact solver. Finds the fewest taps that solve a level, by iterative deepening on tap cost.
// A "/" piece costs 1 tap, a "\" piece 2 (place, then turn), turning a fixed piece 1.
//
// Completeness: in a minimal solution every placed piece is hit by a beam (otherwise it could be left
// out). Order the pieces by when beams reach them: the first one lies on a beam of the empty board,
// and each next one lies on a beam of the board holding only the earlier ones. So it is enough to try
// pieces on cells that the current beams pass through, which keeps the search small.

import { cloneBoard, newBoard, trace, solved, statics, key, placeable, type Board, type Level, type Move, type PieceType, boardKey, usedCount } from './engine';

export interface SolveResult { par: number; sol: Move[]; nodes: number; solutions: number; pieces: number }

interface Step { k: number; t: PieceType | 'turn'; o: 0 | 1 }

export function solve(lv: Level, opts: { maxCost?: number; maxNodes?: number; countAll?: boolean; from?: Board } = {}): SolveResult | null {
  const maxCost = opts.maxCost ?? 14, maxNodes = opts.maxNodes ?? 3_000_000;
  const start = opts.from ? cloneBoard(opts.from) : newBoard(lv);
  const s = statics(lv);
  const rot: number[] = []; (lv.fixed ?? []).forEach(f => { if (f.rot) rot.push(key(lv, f.x, f.y)); });
  let nodes = 0;
  const types = (Object.keys(lv.inv) as PieceType[]).filter(t => (lv.inv[t] ?? 0) > 0);
  for (let bound = 0; bound <= maxCost; bound++) {
    const best = new Map<string, number>(); // state -> lowest cost reached
    const found: Step[][] = [];
    const finals = new Set<string>();
    const path: Step[] = [];
    const dfs = (b: Board, cost: number): boolean => {
      if (++nodes > maxNodes) throw new Error('node limit');
      const bk = boardKey(b);
      const prev = best.get(bk);
      if (prev !== undefined && prev <= cost) return false;
      best.set(bk, cost);
      const tr = trace(b);
      if (solved(b, tr)) {
        if (cost === bound || !opts.countAll) {
          if (!finals.has(bk)) { finals.add(bk); found.push([...path]); }
          return !opts.countAll;
        }
        return false;
      }
      if (cost >= bound) return false;
      // turn a fixed piece (each at most once: twice is a no-op)
      for (const k of rot) {
        if (b.turned.has(k) !== (start.turned.has(k))) continue;
        const nb = cloneBoard(b); if (nb.turned.has(k)) nb.turned.delete(k); else nb.turned.add(k);
        path.push({ k, t: 'turn', o: 0 });
        if (dfs(nb, cost + 1)) return true;
        path.pop();
      }
      // slide a rail mirror to its next stop
      for (let i = 0; i < (lv.movers ?? []).length; i++) {
        const m = lv.movers![i], c = m.cells[b.mpos[i]];
        const nb = cloneBoard(b); nb.mpos[i] = (nb.mpos[i] + 1) % m.cells.length;
        path.push({ k: key(lv, c.x, c.y), t: 'turn', o: 0 });
        if (dfs(nb, cost + 1)) return true;
        path.pop();
      }
      for (const k of tr.pathCells) {
        if (b.placed.has(k)) continue;
        const x = k % lv.w, y = (k / lv.w) | 0;
        if (!placeable(lv, x, y)) continue;
        for (const t of types) {
          if (usedCount(b, t) >= (lv.inv[t] ?? 0)) continue;
          for (const o of [0, 1] as const) {
            const c = 1 + o;
            if (cost + c > bound) continue;
            const nb = cloneBoard(b); nb.placed.set(k, { t, o });
            path.push({ k, t, o });
            if (dfs(nb, cost + c)) return true;
            path.pop();
          }
        }
      }
      return false;
    };
    dfs(start, 0);
    if (found.length) {
      const steps = found[0];
      const sol: Move[] = [];
      for (const st of steps) {
        const x = st.k % lv.w, y = (st.k / lv.w) | 0;
        if (st.t === 'turn') sol.push({ k: 'turn', x, y });
        else { sol.push({ k: 'place', x, y, t: st.t }); if (st.o) sol.push({ k: 'turn', x, y }); }
      }
      return { par: bound, sol, nodes, solutions: found.length, pieces: steps.filter(x => x.t !== 'turn').length };
    }
  }
  void s;
  return null;
}

/** Number of distinct par solutions and search effort: the inputs for the difficulty score. */
export function measure(lv: Level) {
  const r = solve(lv, { countAll: false });
  if (!r) return null;
  const all = solve(lv, { countAll: true, maxCost: r.par });
  const solutions = all ? all.solutions : 1;
  // effort a careful player needs: grows with search size and taps, shrinks when many answers work
  const score = Math.log2(r.nodes + 1) + r.par * 0.8 - Math.log2(solutions) * 0.7;
  return { ...r, solutions, score };
}
