import { describe, it, expect } from 'vitest';
import { newBoard, apply, trace, solved, tapMove, type Level } from '../src/engine';
import { solve } from '../src/solver';
import { WORLDS, PER_WORLD } from '../src/worlds';
import LEVELS_JSON from '../src/levels.json';
const LEVELS = LEVELS_JSON as unknown as Level[];

describe('level set', () => {
  it('has whole worlds of 10 with unique ids', () => {
    expect(LEVELS.length % PER_WORLD).toBe(0);
    expect(LEVELS.length / PER_WORLD).toBeLessThanOrEqual(WORLDS.length);
    expect(new Set(LEVELS.map(l => l.id)).size).toBe(LEVELS.length);
  });
  it('no level starts solved', () => { for (const l of LEVELS) expect(solved(newBoard(l)), l.id).toBe(false); });
});

describe('every level is solved by its stored solution in exactly par moves', () => {
  for (const l of LEVELS) it(`${l.id} ${l.name}`, () => {
    const b = newBoard(l);
    for (const m of l.sol) expect(apply(b, m), JSON.stringify(m)).toBe(true);
    expect(l.sol.length).toBe(l.par);
    expect(solved(b)).toBe(true);
  });
});

describe('par is the true minimum (solver re-run)', () => {
  for (const l of LEVELS) it(`${l.id}`, () => {
    const r = solve(l, { maxCost: l.par });
    expect(r?.par).toBe(l.par);
    if (l.par > 1) expect(solve(l, { maxCost: l.par - 1 })).toBeNull();
  });
});

describe('World 8 needs its colour glass: with every glass turned to wall, par is out of reach', () => {
  for (const lv of LEVELS.filter(l => l.id.startsWith('8-'))) it(lv.id, () => {
    const w: Level = JSON.parse(JSON.stringify(lv)), g = (w.fixed ?? []).filter(f => f.c);
    w.fixed = (w.fixed ?? []).filter(f => !f.c); w.walls = [...w.walls, ...g.map(f => ({ x: f.x, y: f.y }))];
    expect(solve(w, { maxCost: lv.par }), lv.id).toBeNull();
  });
});

describe('6-9 needs both prisms', () => {
  it('each prism, turned to wall, puts par out of reach', () => {
    const lv = LEVELS.find(l => l.id === '6-9')!;
    expect(lv.prisms!.length).toBe(2);
    lv.prisms!.forEach((p, j) => {
      const w: Level = JSON.parse(JSON.stringify(lv)); w.prisms = w.prisms!.filter((_, k) => k !== j); w.walls = [...w.walls, { x: p.x, y: p.y }];
      expect(solve(w, { maxCost: lv.par })).toBeNull();
    });
  });
});

describe('engine', () => {
  const lv: Level = { id: 't', name: 't', w: 5, h: 5, walls: [], emitters: [{ x: 0, y: 2, d: 0, c: 7 }], targets: [{ x: 2, y: 0, c: 7 }], inv: { mirror: 1 }, par: 1, sol: [] };
  it('a "/" mirror turns a rightward beam upward', () => {
    const b = newBoard(lv);
    apply(b, { k: 'place', x: 2, y: 2, t: 'mirror' });
    expect(solved(b)).toBe(true);
  });
  it('tapping cycles place -> turn -> take back', () => {
    const b = newBoard(lv);
    apply(b, tapMove(b, 2, 2, 'mirror')!); expect(b.placed.get(12)?.o).toBe(0);
    apply(b, tapMove(b, 2, 2, 'mirror')!); expect(b.placed.get(12)?.o).toBe(1);
    apply(b, tapMove(b, 2, 2, 'mirror')!); expect(b.placed.size).toBe(0);
  });
  it('cannot place more pieces than the tray holds', () => {
    const b = newBoard(lv);
    expect(apply(b, { k: 'place', x: 1, y: 1, t: 'mirror' })).toBe(true);
    expect(apply(b, { k: 'place', x: 3, y: 3, t: 'mirror' })).toBe(false);
  });
  it('a splitter sends the beam both ways', () => {
    const l2: Level = { ...lv, targets: [{ x: 2, y: 0, c: 7 }, { x: 4, y: 2, c: 7 }], inv: { split: 1 } };
    const b = newBoard(l2); apply(b, { k: 'place', x: 2, y: 2, t: 'split' });
    expect(solved(b)).toBe(true);
  });
  it('filters tint and colours mix at targets', () => {
    const l3: Level = { ...lv, w: 6, emitters: [{ x: 0, y: 2, d: 0, c: 7 }], filters: [{ x: 1, y: 2, c: 5 }], targets: [{ x: 5, y: 2, c: 5 }], inv: {} };
    const t = trace(newBoard(l3));
    expect(t.lit[0]).toBe(5);
  });
  it('a prism splits white: red straight, green right, blue left', () => {
    const l5: Level = { ...lv, emitters: [{ x: 0, y: 2, d: 0, c: 7 }], prisms: [{ x: 2, y: 2 }], targets: [{ x: 4, y: 2, c: 1 }, { x: 2, y: 4, c: 2 }, { x: 2, y: 0, c: 4 }], inv: {} };
    expect(solved(newBoard(l5))).toBe(true);
  });
  it('a rail mirror slides to its next stop and wraps round', () => {
    const l6: Level = { ...lv, movers: [{ cells: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }], t: 'mirror', o: 0 }], inv: {} };
    const b = newBoard(l6);
    expect(solved(b)).toBe(false);
    expect(tapMove(b, 2, 2, null)).toBeNull();
    apply(b, tapMove(b, 1, 2, null)!); expect(b.mpos[0]).toBe(1); expect(solved(b)).toBe(true);
    apply(b, { k: 'turn', x: 2, y: 2 }); apply(b, { k: 'turn', x: 3, y: 2 }); expect(b.mpos[0]).toBe(0);
    expect(solve(l6)?.par).toBe(1);
  });
  it('colour glass reflects its colours and passes the rest', () => {
    const l7: Level = { ...lv, emitters: [{ x: 0, y: 2, d: 0, c: 7 }], fixed: [{ x: 2, y: 2, t: 'mirror', o: 0, rot: true, c: 1 }], targets: [{ x: 2, y: 0, c: 1 }, { x: 4, y: 2, c: 6 }], inv: {} };
    expect(solved(newBoard(l7))).toBe(true);
    const b = newBoard(l7); apply(b, { k: 'turn', x: 2, y: 2 });
    const t = trace(b); expect(t.lit[0]).toBe(0); expect(t.lit[1]).toBe(6);
  });
  it('a looping beam terminates', () => {
    const l4: Level = { ...lv, w: 3, h: 3, emitters: [{ x: 0, y: 0, d: 0, c: 7 }], targets: [{ x: 2, y: 2, c: 7 }], fixed: [{ x: 1, y: 0, t: 'mirror', o: 1 }, { x: 1, y: 1, t: 'mirror', o: 1 }], inv: {} };
    expect(() => trace(newBoard(l4))).not.toThrow();
  });
});
