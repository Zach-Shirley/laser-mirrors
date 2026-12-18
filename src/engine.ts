// Laser Mirrors engine: grid, pieces and the beam tracer. Shared by the game, the solver, the level
// generator and the tests. Pure and deterministic.
//
// Directions: 0 right, 1 down, 2 left, 3 up. Colours are RGB bit masks: 1 red, 2 green, 4 blue, 7 white.
// A mirror's orientation is 0 for "/" and 1 for "\". A splitter is a half-silvered mirror: the beam
// both reflects and carries straight on.

export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export type Dir = 0 | 1 | 2 | 3;
export type PieceType = 'mirror' | 'split';
export const REFLECT: Record<0 | 1, number[]> = { 0: [3, 2, 1, 0], 1: [1, 0, 3, 2] };

export interface Emitter { x: number; y: number; d: Dir; c: number }
export interface Target { x: number; y: number; c: number }
export interface Fixed { x: number; y: number; t: PieceType; o: 0 | 1; rot?: boolean; c?: number } // rot: the player may turn it; c: colour glass (reflects colours c, passes the rest)
export interface Filter { x: number; y: number; c: number }
export interface Portal { x: number; y: number; p: number } // two cells with the same p form a pair
export interface Cell { x: number; y: number }
export interface Mover { cells: Cell[]; t: PieceType; o: 0 | 1 } // a mirror on a rail: a tap slides it to the next stop (it wraps round)

export interface Level {
  id: string;
  name: string;
  w: number; h: number;
  walls: Cell[];
  emitters: Emitter[];
  targets: Target[];
  fixed?: Fixed[];
  filters?: Filter[];
  crystals?: Cell[];   // dark crystals: must stay unlit
  portals?: Portal[];
  prisms?: Cell[];     // split light into its colours: red straight on, green turns right, blue turns left
  movers?: Mover[];
  inv: Partial<Record<PieceType, number>>;
  par: number;
  sol: Move[];         // a par solution, proven by the solver
  hint?: string;       // first-time tip shown at the start
  metrics?: { nodes: number; solutions: number; pieces: number; score: number };
}

// A move is one tap: place a piece ("/" orientation), turn a placed piece, remove it, or turn a fixed one.
export type Move = { k: 'place'; x: number; y: number; t: PieceType } | { k: 'turn'; x: number; y: number } | { k: 'remove'; x: number; y: number };

export interface Placed { t: PieceType; o: 0 | 1 }
export interface Board {
  lv: Level;
  placed: Map<number, Placed>;    // key y*w+x
  turned: Set<number>;            // fixed rotatable pieces that were turned (orientation flipped)
  mpos: number[];                 // stop index of each rail mirror
}

export const key = (lv: Level, x: number, y: number) => y * lv.w + x;
export const newBoard = (lv: Level): Board => ({ lv, placed: new Map(), turned: new Set(), mpos: (lv.movers ?? []).map(() => 0) });
export const cloneBoard = (b: Board): Board => ({ lv: b.lv, placed: new Map(b.placed), turned: new Set(b.turned), mpos: [...b.mpos] });

export interface Statics {
  wall: Uint8Array; target: Int16Array; emitter: Int16Array; fixed: Int16Array; filter: Int16Array; crystal: Int16Array; portal: Int16Array; prism: Int16Array; rail: Int16Array;
}
const cache = new WeakMap<Level, Statics>();
export function statics(lv: Level): Statics {
  let s = cache.get(lv);
  if (s) return s;
  const n = lv.w * lv.h, mk = () => new Int16Array(n).fill(-1);
  s = { wall: new Uint8Array(n), target: mk(), emitter: mk(), fixed: mk(), filter: mk(), crystal: mk(), portal: mk(), prism: mk(), rail: mk() };
  for (const c of lv.walls) s.wall[key(lv, c.x, c.y)] = 1;
  lv.targets.forEach((c, i) => { s!.target[key(lv, c.x, c.y)] = i; });
  lv.emitters.forEach((c, i) => { s!.emitter[key(lv, c.x, c.y)] = i; });
  (lv.fixed ?? []).forEach((c, i) => { s!.fixed[key(lv, c.x, c.y)] = i; });
  (lv.filters ?? []).forEach((c, i) => { s!.filter[key(lv, c.x, c.y)] = i; });
  (lv.crystals ?? []).forEach((c, i) => { s!.crystal[key(lv, c.x, c.y)] = i; });
  (lv.portals ?? []).forEach((c, i) => { s!.portal[key(lv, c.x, c.y)] = i; });
  (lv.prisms ?? []).forEach((c, i) => { s!.prism[key(lv, c.x, c.y)] = i; });
  (lv.movers ?? []).forEach((m, i) => { for (const c of m.cells) s!.rail[key(lv, c.x, c.y)] = i; });
  cache.set(lv, s);
  return s;
}

/** Cells where the player may put a piece. */
export function placeable(lv: Level, x: number, y: number) {
  if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return false;
  const s = statics(lv), k = key(lv, x, y);
  return !s.wall[k] && s.target[k] < 0 && s.emitter[k] < 0 && s.fixed[k] < 0 && s.filter[k] < 0 && s.crystal[k] < 0 && s.portal[k] < 0 && s.prism[k] < 0 && s.rail[k] < 0;
}

export function pieceAt(b: Board, k: number): Placed | null {
  const s = statics(b.lv);
  const p = b.placed.get(k);
  if (p) return p;
  const fi = s.fixed[k];
  if (fi >= 0) { const f = b.lv.fixed![fi]; return { t: f.t, o: (b.turned.has(k) ? 1 - f.o : f.o) as 0 | 1 }; }
  const ri = s.rail[k];
  if (ri >= 0) { const m = b.lv.movers![ri], c = m.cells[b.mpos[ri]]; if (key(b.lv, c.x, c.y) === k) return { t: m.t, o: m.o }; }
  return null;
}

export interface Seg { x1: number; y1: number; x2: number; y2: number; c: number; end?: 'stop' | 'edge' }
export interface Trace {
  segs: Seg[];            // beam pieces from cell centre to cell centre, in cell units
  lit: Int8Array;         // per target: colour mask received
  litCrystal: boolean[];  // per crystal: hit?
  pathCells: Set<number>; // every cell a beam passes through (used by the solver)
  hitPieces: Set<number>;
}

const MAXSTEPS = 4000;
export function trace(b: Board): Trace {
  const lv = b.lv, s = statics(lv), w = lv.w, h = lv.h;
  const segs: Seg[] = [], lit = new Int8Array(lv.targets.length), litCrystal = (lv.crystals ?? []).map(() => false);
  const pathCells = new Set<number>(), hitPieces = new Set<number>();
  const seen = new Set<number>();
  const stack: { x: number; y: number; d: number; c: number }[] = lv.emitters.map(e => ({ x: e.x, y: e.y, d: e.d, c: e.c }));
  let steps = 0;
  while (stack.length && steps < MAXSTEPS) {
    let { x, y, d, c } = stack.pop()!;
    const sx = x, sy = y;
    let seg: Seg = { x1: sx, y1: sy, x2: sx, y2: sy, c };
    const flush = (end?: Seg['end']) => { if (seg.x1 !== seg.x2 || seg.y1 !== seg.y2 || end) { seg.end = end; segs.push(seg); } };
    for (;;) {
      if (++steps > MAXSTEPS) break;
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) { seg.x2 = x + DX[d] * 0.5; seg.y2 = y + DY[d] * 0.5; flush('edge'); break; }
      x = nx; y = ny;
      const k = ny * w + nx;
      const sk = ((k * 4 + d) << 3) | c;
      if (seen.has(sk)) { seg.x2 = x; seg.y2 = y; flush(); break; }
      seen.add(sk);
      seg.x2 = x; seg.y2 = y;
      if (s.wall[k] || s.emitter[k] >= 0) { seg.x2 = x - DX[d] * 0.5; seg.y2 = y - DY[d] * 0.5; flush('stop'); break; }
      pathCells.add(k);
      if (s.target[k] >= 0) { lit[s.target[k]] |= c; flush('stop'); break; }
      if (s.crystal[k] >= 0) { litCrystal[s.crystal[k]] = true; flush('stop'); break; }
      const fi = s.filter[k];
      if (fi >= 0) {
        const nc = c & lv.filters![fi].c;
        if (nc !== c) { flush(); if (!nc) break; c = nc; seg = { x1: x, y1: y, x2: x, y2: y, c }; }
        continue;
      }
      if (s.prism[k] >= 0) {
        flush();
        const parts: [number, number][] = [[1, d], [2, (d + 1) % 4], [4, (d + 3) % 4]];
        for (const [bit, nd] of parts) if (c & bit) stack.push({ x, y, d: nd, c: bit });
        break;
      }
      const pi = s.portal[k];
      if (pi >= 0) {
        const me = lv.portals![pi];
        const twin = lv.portals!.find((q, j) => j !== pi && q.p === me.p);
        if (twin) { flush(); x = twin.x; y = twin.y; seg = { x1: x, y1: y, x2: x, y2: y, c }; seen.add((((y * w + x) * 4 + d) << 3) | c); }
        continue;
      }
      const p = pieceAt(b, k);
      if (p) {
        hitPieces.add(k);
        const r = REFLECT[p.o][d];
        flush();
        const fx = s.fixed[k] >= 0 ? lv.fixed![s.fixed[k]] : null;
        if (fx?.c) {
          const rc = c & fx.c, pc = c & ~fx.c;
          if (pc) stack.push({ x, y, d, c: pc });
          if (!rc) break;
          c = rc; d = r; seg = { x1: x, y1: y, x2: x, y2: y, c };
          continue;
        }
        if (p.t === 'split') stack.push({ x, y, d, c });
        d = r;
        seg = { x1: x, y1: y, x2: x, y2: y, c };
      }
    }
  }
  return { segs, lit, litCrystal, pathCells, hitPieces };
}

export function solved(b: Board, t = trace(b)) {
  for (let i = 0; i < b.lv.targets.length; i++) if (t.lit[i] !== b.lv.targets[i].c) return false;
  return !t.litCrystal.some(Boolean);
}

export function usedCount(b: Board, t: PieceType) { let n = 0; for (const p of b.placed.values()) if (p.t === t) n++; return n; }

/** Applies one tap. Returns false if the tap does nothing. */
export function apply(b: Board, m: Move): boolean {
  const lv = b.lv, k = key(lv, m.x, m.y), s = statics(lv);
  if (m.k === 'place') {
    if (!placeable(lv, m.x, m.y) || b.placed.has(k) || usedCount(b, m.t) >= (lv.inv[m.t] ?? 0)) return false;
    b.placed.set(k, { t: m.t, o: 0 }); return true;
  }
  if (m.k === 'turn') {
    const p = b.placed.get(k);
    if (p) { if (p.o === 1) return false; b.placed.set(k, { t: p.t, o: 1 }); return true; }
    const fi = s.fixed[k];
    if (fi >= 0 && lv.fixed![fi].rot) { if (b.turned.has(k)) b.turned.delete(k); else b.turned.add(k); return true; }
    const ri = s.rail[k];
    if (ri >= 0) { const m = lv.movers![ri], c = m.cells[b.mpos[ri]]; if (key(lv, c.x, c.y) !== k) return false; b.mpos[ri] = (b.mpos[ri] + 1) % m.cells.length; return true; }
    return false;
  }
  if (!b.placed.has(k)) return false;
  b.placed.delete(k); return true;
}

/** What a tap on a cell does: place the selected piece, turn it, take it back, or turn a fixed piece. */
export function tapMove(b: Board, x: number, y: number, sel: PieceType | null): Move | null {
  const lv = b.lv, k = key(lv, x, y), s = statics(lv);
  const p = b.placed.get(k);
  if (p) return p.o === 0 ? { k: 'turn', x, y } : { k: 'remove', x, y };
  if (s.fixed[k] >= 0) return lv.fixed![s.fixed[k]].rot ? { k: 'turn', x, y } : null;
  if (s.rail[k] >= 0) return pieceAt(b, k) ? { k: 'turn', x, y } : null;
  if (!placeable(lv, x, y)) return null;
  const pick = sel && usedCount(b, sel) < (lv.inv[sel] ?? 0) ? sel : (['mirror', 'split'] as PieceType[]).find(t => usedCount(b, t) < (lv.inv[t] ?? 0));
  return pick ? { k: 'place', x, y, t: pick } : null;
}

export function boardKey(b: Board) {
  const a: string[] = [];
  for (const [k, p] of b.placed) a.push(`${k}${p.t[0]}${p.o}`);
  a.sort();
  return a.join(',') + '|' + [...b.turned].sort((x, y) => x - y).join(',') + '|' + b.mpos.join(',');
}
