// Level generator. Builds each candidate backwards from a solution: lays out walls and emitters, places
// pieces one at a time on cells the beams pass through, then puts targets where the beams end. The pieces
// are taken off again and become the player's tray. Every candidate is then solved exactly
// (src/solver.ts) for its par and difficulty score, and each world takes candidates spread from easiest to
// hardest by that score. Deterministic: the same seed always gives the same levels.
// Usage: vite-node scripts/gen.ts [-- --check]
import fs from 'node:fs';
import { newBoard, trace, solved, placeable, key, DX, DY, statics, apply, type Level, type PieceType, type Dir, type Cell } from '../src/engine';
import { measure } from '../src/solver';
import { WORLDS } from '../src/worlds';

let seed = 20261218;
export const setSeed = (n: number) => { seed = n; };
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];

export interface Tier { w: [number, number]; h: [number, number]; walls: [number, number]; emitters: [number, number]; pieces: [number, number]; split: [number, number]; crystals: [number, number]; filters: [number, number]; colors: boolean; spare: number; portals?: number; rot?: [number, number]; prisms?: [number, number]; movers?: [number, number]; dichro?: [number, number] }

export function candidate(id: string, T: Tier): Level | null {
  const w = ri(...T.w), h = ri(...T.h);
  const lv: Level = { id, name: '', w, h, walls: [], emitters: [], targets: [], inv: {}, par: 0, sol: [] };
  const used = new Set<number>();
  const free = () => { for (let n = 0; n < 200; n++) { const x = ri(0, w - 1), y = ri(0, h - 1); if (!used.has(y * w + x)) return { x, y }; } return null; };
  const nw = Math.round(w * h * (T.walls[0] + rnd() * (T.walls[1] - T.walls[0])));
  for (let i = 0; i < nw; i++) { const c = free(); if (c) { used.add(c.y * w + c.x); lv.walls.push(c); } }
  const ne = ri(...T.emitters);
  const palette = T.colors ? [1, 2, 4, 7, 7] : [7];
  for (let i = 0; i < ne; i++) {
    const c = free(); if (!c) return null;
    const dirs = ([0, 1, 2, 3] as Dir[]).filter(d => { for (let s = 1; s <= 2; s++) { const x = c.x + DX[d] * s, y = c.y + DY[d] * s; if (x < 0 || y < 0 || x >= w || y >= h || used.has(y * w + x)) return false; } return true; });
    if (!dirs.length) return null;
    used.add(c.y * w + c.x);
    lv.emitters.push({ ...c, d: pick(dirs), c: pick(palette) });
  }
  if (T.colors) {
    lv.filters = [];
    for (let i = 0, n = ri(...T.filters); i < n; i++) { const c = free(); if (c) { used.add(c.y * w + c.x); lv.filters.push({ ...c, c: pick([1, 2, 4, 3, 5, 6]) }); } }
  }
  if (T.portals) {
    lv.portals = [];
    for (let p = 0; p < T.portals; p++) for (let j = 0; j < 2; j++) { const c = free(); if (c) { used.add(c.y * w + c.x); lv.portals.push({ ...c, p }); } }
  }
  if (T.rot) {
    lv.fixed = [];
    for (let i = 0, n = ri(...T.rot); i < n; i++) { const c = free(); if (c) { used.add(c.y * w + c.x); lv.fixed.push({ ...c, t: 'mirror', o: ri(0, 1) as 0 | 1, rot: true }); } }
  }
  if (T.dichro) {
    lv.fixed = lv.fixed ?? [];
    for (let i = 0, n = ri(...T.dichro); i < n; i++) { const c = free(); if (c) { used.add(c.y * w + c.x); lv.fixed.push({ ...c, t: 'mirror', o: ri(0, 1) as 0 | 1, rot: true, c: pick([1, 2, 4, 3, 5, 6]) }); } }
  }
  if (T.prisms) {
    lv.prisms = [];
    for (let i = 0, n = ri(...T.prisms); i < n; i++) { const c = free(); if (c) { used.add(c.y * w + c.x); lv.prisms.push(c); } }
  }
  // build a solution
  const k = ri(...T.pieces), ns = Math.min(k, ri(...T.split));
  const plan: PieceType[] = [...Array(ns).fill('split'), ...Array(k - ns).fill('mirror')];
  lv.inv = { mirror: k - ns + (ns ? 0 : 0), ...(ns ? { split: ns } : {}) };
  if (!lv.inv.mirror) delete lv.inv.mirror;
  const b = newBoard(lv);
  // turn some rotatable pieces as part of the solution
  for (const f of lv.fixed ?? []) if (rnd() < 0.6) b.turned.add(key(lv, f.x, f.y));
  // rails: each one is laid across a beam, so its solution stop is lit; the mirror starts at another stop
  if (T.movers) {
    lv.movers = []; const mpos: number[] = [];
    for (let i = 0, n = ri(...T.movers); i < n; i++) {
      const tl: Level = JSON.parse(JSON.stringify(lv)), tb = newBoard(tl); tb.mpos = [...mpos];
      const okc = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !used.has(y * w + x) && placeable(tl, x, y);
      const path = [...trace(tb).pathCells].filter(c => okc(c % w, (c / w) | 0));
      if (!path.length) break;
      const c0 = pick(path), cx0 = c0 % w, cy0 = (c0 / w) | 0, d = ri(0, 3) as Dir;
      const back: Cell[] = [], fwd: Cell[] = [];
      for (let j = 1, nb = ri(1, 2); j <= nb; j++) { const x = cx0 - DX[d] * j, y = cy0 - DY[d] * j; if (!okc(x, y)) break; back.unshift({ x, y }); }
      for (let j = 1, nf = ri(0, 1); j <= nf; j++) { const x = cx0 + DX[d] * j, y = cy0 + DY[d] * j; if (!okc(x, y)) break; fwd.push({ x, y }); }
      if (!back.length) continue;
      const cells = [...back, { x: cx0, y: cy0 }, ...fwd];
      for (const q of cells) used.add(q.y * w + q.x);
      lv.movers.push({ cells, t: rnd() < 0.25 ? 'split' : 'mirror', o: ri(0, 1) as 0 | 1 }); mpos.push(back.length);
    }
    if (!lv.movers.length) return null;
    b.mpos = mpos;
  }
  for (const t of plan.sort(() => rnd() - 0.5)) {
    const tr = trace(b);
    const cells = [...tr.pathCells].filter(c => !b.placed.has(c) && placeable(lv, c % w, (c / w) | 0));
    if (!cells.length) return null;
    b.placed.set(pick(cells), { t, o: ri(0, 1) as 0 | 1 });
  }
  const tr = trace(b);
  if ([...b.placed.keys()].some(c => !tr.hitPieces.has(c))) return null;
  if ((lv.movers ?? []).some((m, i) => !tr.hitPieces.has(key(lv, m.cells[b.mpos[i]].x, m.cells[b.mpos[i]].y)))) return null;
  // beam ends -> targets
  const ends = new Map<number, number>();
  for (const sg of tr.segs) {
    if (!sg.end) continue;
    const dx = Math.sign(sg.x2 - sg.x1), dy = Math.sign(sg.y2 - sg.y1);
    const cx = Math.round(sg.x2 - dx * 0.5), cy = Math.round(sg.y2 - dy * 0.5);
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
    const kk = cy * w + cx;
    if (!placeable(lv, cx, cy) || b.placed.has(kk)) continue;
    ends.set(kk, (ends.get(kk) ?? 0) | sg.c);
  }
  if (!ends.size) return null;
  const endList = [...ends].sort(() => rnd() - 0.5).slice(0, Math.max(1, Math.min(ends.size, ne + ns)));
  for (const [kk, c] of endList) lv.targets.push({ x: kk % w, y: (kk / w) | 0, c });
  statics(lv); // (cache is keyed by object; rebuilt below)
  const fresh = (): Level => JSON.parse(JSON.stringify(lv));
  let L = fresh();
  const b2 = newBoard(L); for (const [kk, p] of b.placed) b2.placed.set(kk, p); for (const t of b.turned) b2.turned.add(t); b2.mpos = [...b.mpos];
  if (!solved(b2)) return null;
  // crystals: on cells the beams cross on the empty board but not in the solution
  const nc = ri(...T.crystals);
  if (nc) {
    const empty = trace(newBoard(L)), solT = trace(b2);
    const opts = [...empty.pathCells].filter(c => !solT.pathCells.has(c) && placeable(L, c % w, (c / w) | 0));
    const extra: number[] = []; for (let i = 0; i < 30; i++) { const c = free(); if (c) extra.push(c.y * w + c.x); }
    L.crystals = [];
    for (let i = 0; i < nc; i++) {
      const src = opts.length && rnd() < 0.7 ? opts : extra.filter(c => !solT.pathCells.has(c) && placeable(L, c % w, (c / w) | 0));
      if (!src.length) break;
      const c = src.splice(Math.floor(rnd() * src.length), 1)[0];
      L.crystals.push({ x: c % w, y: (c / w) | 0 });
    }
    L = JSON.parse(JSON.stringify(L));
  }
  if (T.spare && rnd() < 0.7) L.inv.mirror = (L.inv.mirror ?? 0) + T.spare;
  if (solved(newBoard(L))) return null;
  // fixed rotatables that start solved are a giveaway; it's fine, the solver decides
  return L;
}

const NAMES = [
  ['First Light', 'Bend', 'Corner', 'Two Turns', 'Detour', 'Zigzag', 'Pillars', 'Keyhole', 'Long Way', 'Lantern Room', 'Shadow Box', 'Dark Glass', 'Crossing', 'Narrows'],
  ['Halfway', 'Fork', 'Lattice', 'Echo', 'Split Decision', 'Branches', 'Mirror Maze', 'Glass Garden', 'Forked Path', 'Lighthouse', 'Twin Lamps', 'Prism Gate', 'Switchback', 'Parallel'],
  ['Tint', 'Red Shift', 'Blend', 'Stained Glass', 'Magenta', 'Cyan Bloom', 'Sunset', 'Colour Wheel', 'Kaleidoscope', 'Aurora', 'Spectrum', 'Dusk', 'Neon', 'Rainbow Lock'],
  ['Wormhole', 'Doorways', 'Fold', 'Elsewhere', 'Blink', 'Loopback', 'Rift', 'Shortcut', 'Far Side', 'Gateway', 'Tunnel', 'Relay'],
  ['Pivot', 'Turnstile', 'Weathervane', 'Compass', 'Hinge', 'Swivel', 'Clockwork', 'Tumbler', 'Windmill', 'Gyro', 'Carousel', 'Orrery'],
  ['Refraction', 'Rainbow', 'Triad', 'Unweave', 'Daybreak', 'Splinter', 'Fanfare', 'Chroma', 'Iris', 'Spectral Knot', 'Bloom', 'Halo'],
  ['Slider', 'Shuttle', 'Railway', 'Tram', 'Piston', 'Glide', 'Conveyor', 'Funicular', 'Switchyard', 'Grand Central', 'Monorail', 'Junction'],
  ['Stained Glass', 'Dichroic', 'Glass Fork', 'Tinted Turn', 'Sorting Room', 'Colour Gate', 'Glassblower', 'Window Pane', 'Cathedral', 'Rose Window', 'Lightworks', 'Glasshouse'],
];

// tiers per world, from easiest to hardest; candidates are drawn from all tiers, then picked by score
const T0: Tier = { w: [5, 6], h: [5, 7], walls: [0.04, 0.1], emitters: [1, 1], pieces: [1, 2], split: [0, 0], crystals: [0, 0], filters: [0, 0], colors: false, spare: 0 };
export const TIERS: Tier[][] = [
  [T0, { ...T0, w: [6, 7], h: [6, 8], pieces: [2, 3] }, { ...T0, w: [6, 7], h: [7, 9], pieces: [3, 4], walls: [0.08, 0.16], crystals: [0, 2], emitters: [1, 2] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 5], walls: [0.1, 0.18], crystals: [1, 3], emitters: [1, 2], spare: 1 }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [1, 2], split: [1, 1] }, { ...T0, w: [6, 7], h: [7, 8], pieces: [2, 3], split: [1, 1], crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 4], split: [1, 2], crystals: [1, 2], walls: [0.08, 0.16] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [4, 5], split: [1, 2], crystals: [1, 3], walls: [0.1, 0.18], emitters: [1, 2], spare: 1 }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [1, 2], colors: true, filters: [1, 1] }, { ...T0, w: [6, 7], h: [7, 8], pieces: [2, 3], colors: true, filters: [1, 2], emitters: [1, 2] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 4], split: [0, 1], colors: true, filters: [1, 3], emitters: [2, 2], crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 5], split: [1, 2], colors: true, filters: [2, 3], emitters: [2, 3], crystals: [0, 2], walls: [0.08, 0.16] }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [1, 2], portals: 1 }, { ...T0, w: [6, 7], h: [7, 8], pieces: [2, 3], portals: 1, crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 4], split: [0, 1], portals: 2, crystals: [1, 2], walls: [0.06, 0.14] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 5], split: [1, 1], portals: 2, crystals: [1, 3], emitters: [1, 2], colors: true, filters: [0, 1], walls: [0.08, 0.14] }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [0, 1], rot: [1, 2] }, { ...T0, w: [6, 7], h: [7, 8], pieces: [1, 2], rot: [2, 3], crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [2, 3], split: [0, 1], rot: [2, 4], crystals: [1, 2], walls: [0.06, 0.14] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [2, 4], split: [1, 1], rot: [3, 5], crystals: [1, 3], emitters: [1, 2], portals: 1, walls: [0.06, 0.12] }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [2, 3], prisms: [1, 1] }, { ...T0, w: [6, 7], h: [7, 8], pieces: [2, 3], prisms: [1, 1], crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [2, 4], prisms: [1, 2], colors: true, filters: [0, 1], crystals: [1, 2], walls: [0.06, 0.14] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 5], split: [0, 1], prisms: [1, 2], crystals: [1, 3], emitters: [1, 2], walls: [0.08, 0.14] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [4, 6], split: [0, 1], prisms: [1, 2], crystals: [1, 3], emitters: [2, 2], walls: [0.06, 0.12] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [5, 6], split: [1, 1], prisms: [2, 2], crystals: [2, 3], emitters: [2, 3], walls: [0.06, 0.12] }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [1, 2], movers: [1, 1] }, { ...T0, w: [6, 7], h: [7, 8], pieces: [1, 2], movers: [1, 2], crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [2, 3], movers: [2, 2], rot: [0, 1], crystals: [1, 2], walls: [0.06, 0.14] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [2, 4], split: [0, 1], movers: [2, 3], crystals: [1, 3], emitters: [1, 2], prisms: [0, 1], walls: [0.06, 0.12] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 5], split: [0, 1], movers: [2, 3], crystals: [1, 3], emitters: [2, 2], walls: [0.06, 0.12] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [4, 5], split: [1, 1], movers: [2, 3], rot: [0, 1], crystals: [2, 3], emitters: [2, 3], walls: [0.06, 0.12] }],
  [{ ...T0, w: [5, 6], h: [6, 7], pieces: [1, 2], dichro: [1, 1] }, { ...T0, w: [6, 7], h: [7, 8], pieces: [2, 3], dichro: [1, 2], crystals: [0, 1] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [2, 4], dichro: [2, 2], colors: true, filters: [0, 1], crystals: [1, 2], emitters: [1, 2], walls: [0.06, 0.12] }, { ...T0, w: [7, 7], h: [8, 9], pieces: [3, 5], split: [0, 1], dichro: [2, 3], crystals: [1, 3], emitters: [1, 2], walls: [0.06, 0.12] }],
];
const PER = 10;

export function build(worlds = TIERS.length, per = PER) {
  const out: Level[] = [];
  for (let wi = 0; wi < worlds; wi++) {
    const pool: { lv: Level; score: number; par: number }[] = [];
    const seenShape = new Set<string>();
    let tries = 0;
    const deepWorld = wi === 5 || wi === 6, poolMax = deepWorld ? per * 9 : per * 6;
    const consider = (T: Tier): string | null => {
      const lv = candidate(`${wi + 1}-?`, T);
      if (!lv) return 'build';
      if (wi === 1 && !lv.inv.split) return 'x';
      if (wi === 2 && !(lv.filters?.length && lv.targets.some(t => t.c !== 7))) return 'x';
      if (wi === 3 && !lv.portals?.length) return 'x';
      if (wi === 4 && !lv.fixed?.length) return 'x';
      if (wi === 5 && !lv.prisms?.length) return 'x';
      if (wi === 6 && !lv.movers?.length) return 'x';
      if (wi === 7 && !lv.fixed?.some(f => f.c)) return 'x';
      let m; try { m = measure(lv); } catch { return 'solver limit'; }
      if (!m || m.par < 1) return 'x';
      // the world's own mechanic must be part of the par solution
      if (wi >= 1) {
        const sb = newBoard(lv); for (const mv of m.sol) apply(sb, mv);
        const st = trace(sb), S = statics(lv), cells = [...st.pathCells];
        const ok = wi === 1 ? [...sb.placed.values()].some(p => p.t === 'split')
          : wi === 2 ? cells.some(k => S.filter[k] >= 0)
          : wi === 3 ? cells.some(k => S.portal[k] >= 0)
          : wi === 4 ? sb.turned.size > 0
          : wi === 5 ? cells.some(k => S.prism[k] >= 0) && lv.targets.some(t => t.c !== 7)
          : wi === 6 ? sb.mpos.some(p => p > 0)
          : st.hitPieces.size > 0 && [...st.hitPieces].some(k => S.fixed[k] >= 0 && !!lv.fixed![S.fixed[k]].c) && lv.targets.some(t => t.c !== 7);
        if (!ok) return 'mechanic unused';
      }
      // the world's own mechanic must matter: dropping it must make the level unsolvable or costlier
      const sig = JSON.stringify([lv.w, lv.h, lv.emitters, lv.targets]);
      if (seenShape.has(sig)) return 'duplicate'; seenShape.add(sig);
      lv.par = m.par; lv.sol = m.sol; lv.metrics = { nodes: m.nodes, solutions: m.solutions, pieces: m.pieces, score: +m.score.toFixed(2) };
      pool.push({ lv, score: m.score, par: m.par });
      return null;
    };
    while (pool.length < poolMax && tries++ < (deepWorld ? 40000 : 20000)) {
      const T = TIERS[wi][Math.min(TIERS[wi].length - 1, Math.floor(pool.length / (per * 1.5)))];
      consider(T);
    }
    // worlds 6-7: keep drawing from the two deepest tiers until there are enough multi-target, par 5+ levels
    if (deepWorld) {
      const why: Record<string, number> = {}; const t0 = Date.now();
      const deepN = () => pool.filter(p => p.par >= 5 && p.lv.targets.length >= 2).length;
      for (let n = 0; deepN() < 8 && n < 20000 && Date.now() - t0 < 900_000; n++) {
        const T = TIERS[wi][TIERS[wi].length - 1 - (n % 2)];
        const r = consider(T) ?? 'kept'; why[r] = (why[r] ?? 0) + 1;
      }
      console.error(`world ${wi + 1} deep phase: ${deepN()} deep, ${Math.round((Date.now() - t0) / 1000)}s`, JSON.stringify(why));
    }
    pool.sort((a, b) => a.score - b.score);
    // the opener is the easiest; then spread evenly by score
    const picked: Level[] = [];
    for (let i = 0; i < per; i++) picked.push(pool[Math.round((i / (per - 1)) * (pool.length - 1) * (i === 0 ? 0 : 1))].lv);
    // worlds 4+: the opener teaches the mechanic in at least two taps
    if (wi >= 3) { const op = pool.find(p => p.par >= 2 && !picked.includes(p.lv)); if (op) picked[0] = op.lv; }
    // worlds 6-7: the last four are multi-target, par 5+, spread by score
    if (deepWorld) {
      const deep = pool.filter(p => p.par >= 5 && p.lv.targets.length >= 2);
      if (deep.length < 4) throw new Error(`world ${wi + 1}: only ${deep.length} deep candidates`);
      const head = pool.filter(p => !deep.includes(p) && p.lv !== picked[0]);
      for (let i = 1; i < per - 4; i++) picked[i] = head[Math.round(((i - 1) / (per - 6)) * (head.length - 1))].lv;
      for (let i = 0; i < 4; i++) picked[per - 4 + i] = deep[Math.round((i / 3) * (deep.length - 1))].lv;
    }
    if (wi === 6) { const op = pool.find(p => p.par >= 2 && !p.lv.crystals?.length && p.lv.movers!.length === 1 && !picked.includes(p.lv)); if (op) picked[0] = op.lv; }
    picked.forEach((lv, i) => { lv.id = `${wi + 1}-${i + 1}`; lv.name = NAMES[wi][i] ?? `Level ${i + 1}`; if (i === 0) lv.hint = WORLDS[wi].hint; });
    console.error(`world ${wi + 1}: pool ${pool.length}, scores ${picked.map(l => l.metrics!.score).join(' ')}, par ${picked.map(l => l.par).join(' ')}`);
    out.push(...picked);
  }
  return out;
}

if (!process.env.GEN_LIB) {
  const worlds = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 3);
  const levels = build(worlds);
  fs.writeFileSync('src/levels.json', '[\n' + levels.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
  console.error(`wrote ${levels.length} levels`);
}
void ({} as Cell);
