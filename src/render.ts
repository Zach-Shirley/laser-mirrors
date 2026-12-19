// Canvas renderer. Everything is drawn in code.
import { statics, pieceAt, key, type Board, type Trace, type Level } from './engine';

export const COLOR: Record<number, string> = { 1: '#ff3b5c', 2: '#3bff8a', 4: '#4a8cff', 3: '#ffe14a', 5: '#ff4fd8', 6: '#46f0ff', 7: '#ffffff' };
export const COLOR_NAME: Record<number, string> = { 1: 'red', 2: 'green', 4: 'blue', 3: 'yellow', 5: 'magenta', 6: 'cyan', 7: 'white' };
const PORTAL = ['#b48cff', '#ffb35c', '#5cffd6'];
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number }

const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

export class Renderer {
  cv: HTMLCanvasElement; cx: CanvasRenderingContext2D;
  dpr = 1; vw = 0; vh = 0; cell = 48; ox = 0; oy = 0;
  t = 0;
  parts: Particle[] = [];
  cursor: { x: number; y: number } | null = null;
  hintCell: { x: number; y: number; ghost?: 0 | 1 | -1; t?: 'mirror' | 'split' } | null = null;
  flash = new Map<number, number>(); // cell -> time of last change
  winAt = -1;
  stars: { x: number; y: number; r: number; p: number }[] = [];
  lv: Level | null = null;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv; this.cx = cv.getContext('2d')!;
    for (let i = 0; i < 70; i++) this.stars.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.3 + 0.3, p: Math.random() * 6.3 });
    this.resize();
  }
  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.cv.width = Math.round(this.vw * this.dpr); this.cv.height = Math.round(this.vh * this.dpr);
    this.cv.style.width = this.vw + 'px'; this.cv.style.height = this.vh + 'px';
    this.layout();
  }
  layout() {
    const lv = this.lv; if (!lv) return;
    const top = 64, bottom = 76, side = 10;
    this.cell = Math.floor(Math.min(84, (this.vw - side * 2) / lv.w, (this.vh - top - bottom) / lv.h));
    this.ox = Math.round((this.vw - this.cell * lv.w) / 2);
    this.oy = Math.round(top + (this.vh - top - bottom - this.cell * lv.h) / 2);
  }
  setLevel(lv: Level) { this.lv = lv; this.parts = []; this.winAt = -1; this.hintCell = null; this.flash.clear(); this.layout(); }
  toCell(px: number, py: number) {
    const x = Math.floor((px - this.ox) / this.cell), y = Math.floor((py - this.oy) / this.cell);
    return this.lv && x >= 0 && y >= 0 && x < this.lv.w && y < this.lv.h ? { x, y } : null;
  }
  cc(x: number) { return this.ox + (x + 0.5) * this.cell; }
  cr(y: number) { return this.oy + (y + 0.5) * this.cell; }

  burst(x: number, y: number, c: string, n = 18, sp = 3) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = sp * (0.3 + Math.random()); const max = 30 + Math.random() * 30; this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, c, r: 1 + Math.random() * 2.2 }); }
  }

  background() {
    const { cx, vw, vh } = this;
    const g = cx.createRadialGradient(vw / 2, vh * 0.42, 10, vw / 2, vh / 2, Math.max(vw, vh) * 0.8);
    g.addColorStop(0, '#0d1533'); g.addColorStop(0.6, '#060914'); g.addColorStop(1, '#020309');
    cx.fillStyle = g; cx.fillRect(0, 0, vw, vh);
    for (const s of this.stars) { cx.fillStyle = `rgba(170,200,255,${0.25 + 0.25 * Math.sin(this.t * 0.8 + s.p)})`; cx.fillRect(s.x * vw, s.y * vh, s.r, s.r); }
  }

  draw(b: Board | null, tr: Trace | null, dt: number) {
    this.t += dt;
    const cx = this.cx;
    cx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.background();
    if (!b || !tr) return;
    const lv = b.lv, s = statics(lv), C = this.cell;
    // board plate
    cx.save();
    rr(cx, this.ox - 6, this.oy - 6, C * lv.w + 12, C * lv.h + 12, 14);
    cx.fillStyle = 'rgba(14,22,48,0.55)'; cx.fill(); cx.strokeStyle = 'rgba(120,180,255,0.14)'; cx.lineWidth = 1; cx.stroke();
    cx.restore();
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const k = key(lv, x, y), px = this.ox + x * C, py = this.oy + y * C;
      if (s.wall[k]) {
        const g = cx.createLinearGradient(px, py, px + C, py + C); g.addColorStop(0, '#2a3358'); g.addColorStop(1, '#12172c');
        rr(cx, px + 2, py + 2, C - 4, C - 4, C * 0.14); cx.fillStyle = g; cx.fill();
        cx.strokeStyle = 'rgba(150,180,255,0.18)'; cx.lineWidth = 1; cx.stroke();
      } else {
        rr(cx, px + 2, py + 2, C - 4, C - 4, C * 0.14); cx.fillStyle = 'rgba(120,160,255,0.045)'; cx.fill();
      }
    }
    // filters (glass) and portals under the beams
    for (const f of lv.filters ?? []) {
      const px = this.ox + f.x * C, py = this.oy + f.y * C;
      // a hatched pane with a dashed rim, so it reads as see-through glass rather than a round target
      rr(cx, px + 5, py + 5, C - 10, C - 10, C * 0.08); cx.fillStyle = rgba(COLOR[f.c], 0.14); cx.fill();
      cx.save(); cx.clip();
      cx.strokeStyle = rgba(COLOR[f.c], 0.45); cx.lineWidth = 1.5; cx.beginPath();
      for (let k = -1; k <= 4; k++) { const o = k * C * 0.22; cx.moveTo(px + o, py + C); cx.lineTo(px + o + C, py); }
      cx.stroke(); cx.restore();
      rr(cx, px + 5, py + 5, C - 10, C - 10, C * 0.08); cx.setLineDash([4, 3]); cx.strokeStyle = rgba(COLOR[f.c], 0.85); cx.lineWidth = 1.5; cx.stroke(); cx.setLineDash([]);
    }
    (lv.portals ?? []).forEach(p => {
      const x = this.cc(p.x), y = this.cr(p.y), c = PORTAL[p.p % PORTAL.length];
      cx.save(); cx.translate(x, y); cx.rotate(this.t * (p.p % 2 ? -1.2 : 1.2));
      for (let i = 0; i < 3; i++) { cx.strokeStyle = rgba(c, 0.85 - i * 0.25); cx.lineWidth = 3 - i; cx.beginPath(); cx.arc(0, 0, C * (0.34 - i * 0.07), i, i + 4.5); cx.stroke(); }
      cx.restore();
      const g = cx.createRadialGradient(x, y, 0, x, y, C * 0.35); g.addColorStop(0, rgba(c, 0.35)); g.addColorStop(1, rgba(c, 0)); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, C * 0.35, 0, 7); cx.fill();
    });
    // rails: a brass track joining the stops of each sliding mirror
    for (const m of lv.movers ?? []) {
      cx.save(); cx.strokeStyle = 'rgba(255,190,90,0.35)'; cx.lineWidth = C * 0.1; cx.lineCap = 'round'; cx.lineJoin = 'round';
      cx.beginPath(); m.cells.forEach((c, i) => i ? cx.lineTo(this.cc(c.x), this.cr(c.y)) : cx.moveTo(this.cc(c.x), this.cr(c.y))); cx.stroke();
      for (const c of m.cells) { cx.fillStyle = 'rgba(255,190,90,0.55)'; cx.beginPath(); cx.arc(this.cc(c.x), this.cr(c.y), C * 0.08, 0, 7); cx.fill(); }
      cx.restore();
    }
    this.beams(tr);
    // rails: mark the stop the mirror slides to next (drawn over the beams so it stays visible)
    if (b) (lv.movers ?? []).forEach((m, i) => {
      const cur = m.cells[b.mpos[i] ?? 0], nx = m.cells[((b.mpos[i] ?? 0) + 1) % m.cells.length];
      const x = this.cc(nx.x), y = this.cr(nx.y), a = Math.atan2(nx.y - cur.y, nx.x - cur.x), wob = 0.5 + 0.5 * Math.sin(this.t * 4);
      cx.save(); cx.strokeStyle = `rgba(255,205,120,${0.55 + 0.35 * wob})`; cx.lineWidth = 2; cx.setLineDash([3, 3]);
      cx.beginPath(); cx.arc(x, y, C * 0.24, 0, 7); cx.stroke(); cx.setLineDash([]);
      // arrowhead on the ring's far side, pointing the way the mirror travels, with a dark edge so beams don't hide it
      cx.translate(x, y); cx.rotate(a); cx.translate(C * 0.24, 0); const k = C * 0.12;
      cx.beginPath(); cx.moveTo(k, 0); cx.lineTo(-k * 0.5, -k * 0.85); cx.lineTo(-k * 0.5, k * 0.85); cx.closePath();
      cx.fillStyle = '#ffd98a'; cx.fill(); cx.strokeStyle = 'rgba(10,14,30,0.9)'; cx.lineWidth = 1.5; cx.stroke();
      cx.restore();
    });
    // prisms: glass triangles with a rainbow edge
    for (const p of lv.prisms ?? []) {
      const x = this.cc(p.x), y = this.cr(p.y), r = C * 0.34;
      cx.save(); cx.translate(x, y);
      cx.beginPath(); cx.moveTo(0, -r); cx.lineTo(r * 0.92, r * 0.62); cx.lineTo(-r * 0.92, r * 0.62); cx.closePath();
      cx.fillStyle = 'rgba(200,230,255,0.16)'; cx.fill();
      const g = cx.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, '#ff3b5c'); g.addColorStop(0.5, '#4dff88'); g.addColorStop(1, '#4d7dff');
      cx.shadowColor = '#ffffff'; cx.shadowBlur = 10; cx.strokeStyle = g; cx.lineWidth = 2.5; cx.stroke();
      cx.restore();
    }
    // targets
    lv.targets.forEach((t, i) => {
      const x = this.cc(t.x), y = this.cr(t.y), col = COLOR[t.c], got = tr.lit[i], ok = got === t.c;
      const pulse = ok ? 1 + 0.06 * Math.sin(this.t * 6) : 1;
      cx.save();
      cx.shadowColor = col; cx.shadowBlur = ok ? 28 : 8;
      // a wrong colour mix gets a broken ring, so it never reads as lit
      if (got && !ok) cx.setLineDash([C * 0.12, C * 0.08]);
      cx.strokeStyle = col; cx.lineWidth = 3; cx.beginPath(); cx.arc(x, y, C * 0.32 * pulse, 0, 7); cx.stroke(); cx.setLineDash([]);
      cx.restore();
      cx.beginPath(); cx.arc(x, y, C * 0.22, 0, 7);
      cx.fillStyle = ok ? col : got ? rgba(COLOR[got] ?? '#fff', 0.35 + 0.15 * Math.sin(this.t * 10)) : 'rgba(0,0,0,0.55)'; cx.fill();
      cx.strokeStyle = rgba(col, 0.6); cx.lineWidth = 1.5; cx.beginPath(); cx.arc(x, y, C * 0.12, 0, 7); cx.stroke();
      if (t.c !== 7 && !ok) { cx.fillStyle = rgba(col, 0.9); cx.font = `700 ${Math.round(C * 0.16)}px system-ui,sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(COLOR_NAME[t.c][0].toUpperCase(), x, y + 0.5); }
    });
    // crystals
    (lv.crystals ?? []).forEach((c, i) => {
      const x = this.cc(c.x), y = this.cr(c.y), lit = tr.litCrystal[i], r = C * 0.3;
      cx.save(); if (lit) { cx.shadowColor = '#ff2a4a'; cx.shadowBlur = 24; }
      cx.beginPath(); cx.moveTo(x, y - r); cx.lineTo(x + r * 0.7, y); cx.lineTo(x, y + r); cx.lineTo(x - r * 0.7, y); cx.closePath();
      const g = cx.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, lit ? '#ff6a80' : '#5a3a8a'); g.addColorStop(1, lit ? '#80001a' : '#1a0f2e');
      cx.fillStyle = g; cx.fill(); cx.strokeStyle = lit ? '#ffb0bd' : 'rgba(200,160,255,0.55)'; cx.lineWidth = 1.5; cx.stroke(); cx.restore();
      cx.strokeStyle = 'rgba(255,255,255,0.25)'; cx.beginPath(); cx.moveTo(x, y - r); cx.lineTo(x, y + r); cx.stroke();
    });
    // emitters
    for (const e of lv.emitters) {
      const x = this.cc(e.x), y = this.cr(e.y), col = COLOR[e.c];
      cx.save(); cx.translate(x, y); cx.rotate(e.d * Math.PI / 2);
      rr(cx, -C * 0.34, -C * 0.3, C * 0.6, C * 0.6, C * 0.12); cx.fillStyle = '#1b2240'; cx.fill(); cx.strokeStyle = rgba(col, 0.7); cx.lineWidth = 2; cx.stroke();
      cx.fillStyle = '#2b3460'; cx.fillRect(C * 0.2, -C * 0.12, C * 0.24, C * 0.24);
      cx.shadowColor = col; cx.shadowBlur = 16; cx.fillStyle = col; cx.beginPath(); cx.arc(-C * 0.04, 0, C * 0.11, 0, 7); cx.fill();
      cx.restore();
    }
    // pieces
    for (let k = 0; k < lv.w * lv.h; k++) {
      const p = pieceAt(b, k); if (!p) continue;
      const x = k % lv.w, y = (k / lv.w) | 0, rail = s.rail[k] >= 0, fixed = s.fixed[k] >= 0 || rail, f = s.fixed[k] >= 0 ? lv.fixed![s.fixed[k]] : null;
      const age = this.flash.has(k) ? this.t - this.flash.get(k)! : 9;
      this.piece(this.cc(x), this.cr(y), p.t, p.o, fixed, !!f?.rot && !rail, tr.hitPieces.has(k), age, f?.c ? COLOR[f.c] : undefined);
    }
    // hint
    if (this.hintCell) {
      const h = this.hintCell, px = this.ox + h.x * C, py = this.oy + h.y * C, a = 0.5 + 0.5 * Math.sin(this.t * 6);
      cx.save(); cx.setLineDash([6, 6]); cx.lineDashOffset = -this.t * 20; rr(cx, px + 3, py + 3, C - 6, C - 6, C * 0.14);
      cx.strokeStyle = `rgba(255,230,120,${0.5 + 0.4 * a})`; cx.lineWidth = 2.5; cx.stroke(); cx.restore();
      if (h.ghost === 0 || h.ghost === 1) { cx.globalAlpha = 0.35 + 0.2 * a; this.piece(this.cc(h.x), this.cr(h.y), h.t ?? 'mirror', h.ghost, false, false, false, 9); cx.globalAlpha = 1; }
    }
    if (this.cursor) {
      const px = this.ox + this.cursor.x * C, py = this.oy + this.cursor.y * C;
      rr(cx, px + 1.5, py + 1.5, C - 3, C - 3, C * 0.16); cx.strokeStyle = 'rgba(255,255,255,0.85)'; cx.lineWidth = 2; cx.stroke();
    }
    this.particles(dt);
  }

  piece(x: number, y: number, t: 'mirror' | 'split', o: 0 | 1, fixed: boolean, rot: boolean, hit: boolean, age: number, tint?: string) {
    const cx = this.cx, C = this.cell, r = C * 0.36;
    const pop = age < 0.18 ? 1 + 0.18 * Math.sin((age / 0.18) * Math.PI) : 1;
    cx.save(); cx.translate(x, y); cx.scale(pop, pop);
    if (fixed) { cx.beginPath(); cx.arc(0, 0, C * 0.4, 0, 7); cx.fillStyle = 'rgba(255,190,90,0.08)'; cx.fill(); cx.strokeStyle = rot ? 'rgba(255,190,90,0.55)' : 'rgba(255,190,90,0.25)'; cx.setLineDash(rot ? [3, 4] : []); cx.lineWidth = 1.5; cx.stroke(); cx.setLineDash([]); }
    cx.rotate(o === 0 ? -Math.PI / 4 : Math.PI / 4);
    if (tint) {
      // colour glass: a translucent pane in its colour with a bright edge
      cx.shadowColor = tint; cx.shadowBlur = hit ? 20 : 10;
      rr(cx, -r, -C * 0.06, r * 2, C * 0.12, C * 0.05); cx.fillStyle = rgba(tint, 0.55); cx.fill();
      cx.strokeStyle = tint; cx.lineWidth = 2; cx.stroke();
    } else if (t === 'mirror') {
      cx.shadowColor = fixed ? '#ffbe5a' : '#9fe9ff'; cx.shadowBlur = hit ? 18 : 8;
      const g = cx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, fixed ? '#fff0c8' : '#ffffff'); g.addColorStop(0.5, fixed ? '#d79a3a' : '#8fdfff'); g.addColorStop(1, fixed ? '#7a4a14' : '#2a6a9a');
      rr(cx, -r, -C * 0.055, r * 2, C * 0.11, C * 0.05); cx.fillStyle = g; cx.fill();
    } else {
      cx.shadowColor = '#7ff8ff'; cx.shadowBlur = hit ? 18 : 8;
      rr(cx, -r, -C * 0.05, r * 2, C * 0.1, C * 0.05); cx.fillStyle = 'rgba(160,250,255,0.35)'; cx.fill();
      cx.strokeStyle = 'rgba(200,255,255,0.95)'; cx.lineWidth = 1.5; cx.setLineDash([4, 3]); cx.stroke(); cx.setLineDash([]);
    }
    cx.restore();
    if (rot) {
      cx.fillStyle = '#ffd98a'; cx.beginPath(); cx.arc(x, y, C * 0.05, 0, 7); cx.fill();
      // tap cue: a small turning arrow on the ring's top-right, in the piece's own colour
      const col = tint ?? '#ffbe5a', R = C * 0.4, a0 = -Math.PI * 0.42, a1 = -Math.PI * 0.08;
      cx.save(); cx.strokeStyle = col; cx.fillStyle = col; cx.lineWidth = 2; cx.lineCap = 'round'; cx.globalAlpha = 0.9;
      cx.beginPath(); cx.arc(x, y, R, a0, a1); cx.stroke();
      const hx = x + R * Math.cos(a1), hy = y + R * Math.sin(a1), tx = -Math.sin(a1), ty = Math.cos(a1), k = C * 0.09;
      cx.beginPath(); cx.moveTo(hx + tx * k, hy + ty * k); cx.lineTo(hx - ty * k * 0.6 - tx * k * 0.2, hy + tx * k * 0.6 - ty * k * 0.2); cx.lineTo(hx + ty * k * 0.6 - tx * k * 0.2, hy - tx * k * 0.6 - ty * k * 0.2); cx.closePath(); cx.fill();
      cx.restore();
    }
  }

  beams(tr: Trace) {
    const cx = this.cx, C = this.cell;
    cx.save(); cx.globalCompositeOperation = 'lighter'; cx.lineCap = 'round';
    const flick = 0.92 + 0.08 * Math.sin(this.t * 23);
    for (const [w, a] of [[C * 0.36, 0.08], [C * 0.18, 0.2], [C * 0.08, 0.55]] as const) {
      for (const sg of tr.segs) {
        cx.strokeStyle = rgba(COLOR[sg.c] ?? '#fff', a * flick); cx.lineWidth = w;
        cx.beginPath(); cx.moveTo(this.cc(sg.x1), this.cr(sg.y1)); cx.lineTo(this.cc(sg.x2), this.cr(sg.y2)); cx.stroke();
      }
    }
    for (const sg of tr.segs) {
      cx.strokeStyle = 'rgba(255,255,255,0.85)'; cx.lineWidth = Math.max(1.2, C * 0.025);
      cx.beginPath(); cx.moveTo(this.cc(sg.x1), this.cr(sg.y1)); cx.lineTo(this.cc(sg.x2), this.cr(sg.y2)); cx.stroke();
      // travelling sparkles along the beam
      cx.setLineDash([2, C * 0.45]); cx.lineDashOffset = -this.t * C * 2.2; cx.strokeStyle = rgba(COLOR[sg.c] ?? '#fff', 0.9); cx.lineWidth = Math.max(2, C * 0.06);
      cx.beginPath(); cx.moveTo(this.cc(sg.x1), this.cr(sg.y1)); cx.lineTo(this.cc(sg.x2), this.cr(sg.y2)); cx.stroke(); cx.setLineDash([]);
      if (sg.end) { const g = cx.createRadialGradient(this.cc(sg.x2), this.cr(sg.y2), 0, this.cc(sg.x2), this.cr(sg.y2), C * 0.3); g.addColorStop(0, rgba(COLOR[sg.c] ?? '#fff', 0.5)); g.addColorStop(1, rgba(COLOR[sg.c] ?? '#fff', 0)); cx.fillStyle = g; cx.beginPath(); cx.arc(this.cc(sg.x2), this.cr(sg.y2), C * 0.3, 0, 7); cx.fill(); }
    }
    cx.restore();
  }

  particles(dt: number) {
    const cx = this.cx, k = dt * 60;
    cx.save(); cx.globalCompositeOperation = 'lighter';
    this.parts = this.parts.filter(p => {
      p.x += p.vx * k; p.y += p.vy * k; p.vx *= 0.95 ** k; p.vy *= 0.95 ** k; p.life -= k;
      cx.globalAlpha = Math.max(0, p.life / p.max); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill();
      return p.life > 0;
    });
    cx.restore();
  }
}

function rr(cx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath();
}
