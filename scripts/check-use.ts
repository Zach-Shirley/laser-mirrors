// Reports, per level, whether the par solution's beams pass through portals / filters / splitters and turn brass mirrors.
import { newBoard, apply, trace, statics, type Level } from '../src/engine';
import L from '../src/levels.json';
for (const lv of L as unknown as Level[]) {
  const b = newBoard(lv); for (const m of lv.sol) apply(b, m);
  const t = trace(b), s = statics(lv);
  const portal = [...t.pathCells].some(k => s.portal[k] >= 0), filter = [...t.pathCells].some(k => s.filter[k] >= 0);
  const prism = [...t.pathCells].some(k => s.prism[k] >= 0), slide = b.mpos.filter(p => p > 0).length;
  const split = [...b.placed.values()].some(p => p.t === 'split'), turn = b.turned.size;
  console.log(lv.id, `par ${lv.par}`, portal ? 'portal' : '', filter ? 'filter' : '', split ? 'split' : '', turn ? `turn${turn}` : '', prism ? 'prism' : '', slide ? `slide${slide}` : '', `crystals ${lv.crystals?.length ?? 0}`, `targets ${lv.targets.length}`);
}
