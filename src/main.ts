import './style.css';
import { statics, newBoard, cloneBoard, trace, solved, apply, tapMove, usedCount, key, type Board, type Level, type Move, type PieceType, type Trace } from './engine';
import { solve } from './solver';
import { Renderer, COLOR_NAME } from './render';
import { WORLDS, PER_WORLD } from './worlds';
import * as audio from './audio';
import LEVELS_JSON from './levels.json';

const LEVELS = LEVELS_JSON as unknown as Level[];
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVE = 'laser-mirrors.v1';
interface Best { s: number; m: number }
interface Save { best: Record<string, Best>; cur?: { id: string; h: Move[]; hint: boolean } } // cur: the level in progress, so a reload resumes it
const save: Save = (() => { try { const v = JSON.parse(localStorage.getItem(SAVE) || '{}'); return { best: {}, ...v }; } catch { return { best: {} }; } })();
const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* storage blocked: play on without saving */ } };

const rnd = new Renderer($<HTMLCanvasElement>('scene'));
let idx = 0, board: Board | null = null, tr: Trace | null = null;
let history: Move[] = [], hintUsed = false, won = false, sel: PieceType | null = null;
let tabWorld = 0, hintTimer = 0, last = performance.now();

const worldCount = Math.ceil(LEVELS.length / PER_WORLD);
const isDone = (i: number) => save.best[LEVELS[i].id] !== undefined;
const unlocked = (i: number) => i === 0 || isDone(i - 1) || isDone(i);
const totalStars = () => Object.values(save.best).reduce((a, b) => a + b.s, 0);
const firstOpen = () => { const i = LEVELS.findIndex((_, k) => !isDone(k)); return i < 0 ? 0 : i; };
const worldStars = (w: number) => LEVELS.slice(w * PER_WORLD, (w + 1) * PER_WORLD).reduce((a, l) => a + (save.best[l.id]?.s ?? 0), 0);

// ---------------- screens ----------------
const screens = ['menu', 'levels', 'how', 'paused', 'end'];
function show(id: string | null) {
  for (const s of screens) $(s).hidden = s !== id;
  $('won-bar').hidden = true;
  const playing = !!board && (id === null || id === 'paused' || id === 'end');
  $('hud').hidden = !playing; $('dock').hidden = !playing || id !== null;
  if (id === 'menu') { $('stars-total').textContent = `★ ${totalStars()}/${LEVELS.length * 3}`; $('play').textContent = Object.keys(save.best).length || save.cur?.h.length ? 'Continue' : 'Play'; }
}

function buildLevels() {
  const tabs = $('world-tabs'); tabs.innerHTML = '';
  for (let w = 0; w < worldCount; w++) {
    const wd = WORLDS[w], first = w * PER_WORLD, open = unlocked(first);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tab' + (open ? '' : ' locked'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(w === tabWorld));
    b.style.setProperty('--wacc', wd.accent);
    b.innerHTML = `${wd.name}<small>${open ? `★ ${worldStars(w)}/${PER_WORLD * 3}` : '🔒'}</small>`;
    b.onclick = () => { tabWorld = w; audio.sfx('click'); buildLevels(); };
    tabs.appendChild(b);
  }
  $('world-sub').textContent = unlocked(tabWorld * PER_WORLD) ? WORLDS[tabWorld].sub : `Locked: finish ${WORLDS[tabWorld - 1].name} (level ${tabWorld}-${PER_WORLD}) to open it.`;
  const grid = $('level-grid'); grid.innerHTML = ''; grid.style.setProperty('--wacc', WORLDS[tabWorld].accent);
  const next = firstOpen();
  for (let k = 0; k < PER_WORLD; k++) {
    const i = tabWorld * PER_WORLD + k; if (i >= LEVELS.length) break;
    const l = LEVELS[i], b = document.createElement('button');
    b.type = 'button'; b.className = 'lv' + (i === next && !isDone(i) ? ' next' : '');
    if (unlocked(i)) {
      const st = save.best[l.id]?.s ?? 0;
      b.innerHTML = `${k + 1}<span class="st">${[0, 1, 2].map(s => s < st ? '<i>★</i>' : '★').join('')}</span>`;
      b.title = `${l.name} (par ${l.par})`;
      b.onclick = () => { audio.sfx('click'); start(i); };
    } else { b.className = 'lv locked'; b.textContent = '🔒'; b.setAttribute('aria-label', 'Locked'); b.onclick = () => { $('world-sub').textContent = `Locked: finish ${LEVELS[i - 1].id} to open it.`; }; }
    grid.appendChild(b);
  }
}

function hint(text: string, ms = 3800) {
  const h = $('hint'); h.textContent = text; h.classList.add('show'); h.removeAttribute('aria-hidden');
  clearTimeout(hintTimer); hintTimer = window.setTimeout(hideHint, ms);
}
// hidden toasts keep their text for the fade-out, so also hide them from screen readers
function hideHint() { clearTimeout(hintTimer); const h = $('hint'); h.classList.remove('show'); h.setAttribute('aria-hidden', 'true'); hintTimer = window.setTimeout(() => { if (!h.classList.contains('show')) h.textContent = ''; }, 600); }

// ---------------- play ----------------
function start(i: number) {
  idx = i; const lv = LEVELS[i];
  board = newBoard(lv); history = []; hintUsed = false; won = false;
  // resume a level left partway through (moves that no longer apply are dropped)
  if (save.cur?.id === lv.id) {
    for (const m of save.cur.h) if (apply(board, m)) history.push(m);
    hintUsed = save.cur.hint;
    if (solved(board)) { board = newBoard(lv); history = []; }
  }
  save.cur = { id: lv.id, h: [...history], hint: hintUsed }; persist();
  rnd.setLevel(lv); rnd.cursor = null;
  sel = (['mirror', 'split'] as PieceType[]).find(t => (lv.inv[t] ?? 0) > 0) ?? null;
  $('lvl-id').textContent = lv.id; $('lvl-name').textContent = lv.name;
  document.documentElement.style.setProperty('--accent', WORLDS[Math.floor(i / PER_WORLD)].accent);
  retrace(); buildTray(); updateHud();
  show(null);
  audio.unlock();
  if (lv.hint && !isDone(i)) hint(lv.hint, 6500);
  else if (tr!.litCrystal.some(Boolean) && !history.length) hint('A crystal starts lit: move the beam off it.', 6500);
  else hideHint();
}

function saveCur() { if (board && !won) { save.cur = { id: board.lv.id, h: [...history], hint: hintUsed }; persist(); } }
function retrace() { tr = board ? trace(board) : null; }
function litCount(t: Trace) { return board!.lv.targets.filter((x, i) => t.lit[i] === x.c).length; }

function doMove(m: Move, record = true) {
  if (!board || won) return false;
  const before = tr!;
  if (!apply(board, m)) return false;
  if (record) history.push(m);
  rnd.flash.set(key(board.lv, m.x, m.y), rnd.t);
  rnd.hintCell = null;
  audio.sfx(m.k === 'place' ? 'place' : m.k === 'turn' ? 'turn' : 'remove');
  retrace();
  const a = litCount(before), b = litCount(tr!);
  if (b > a) setTimeout(() => audio.sfx('lit', b), 60); else if (b < a) audio.sfx('unlit');
  if (tr!.litCrystal.some(Boolean) && !before.litCrystal.some(Boolean)) { audio.sfx('bad'); hint('A dark crystal is lit: keep beams off them.', 2200); }
  else if (!tr!.litCrystal.some(Boolean) && before.litCrystal.some(Boolean) && /crystal/.test($('hint').textContent ?? '')) hideHint();
  buildTray(); updateHud(); saveCur();
  if (b === board!.lv.targets.length && tr!.litCrystal.some(Boolean)) hint('Every target is lit, but so is a dark crystal (red). Keep beams off crystals.', 3200);
  if (solved(board, tr!)) win();
  return true;
}

// undo replays the history without its last tap
function undo() {
  if (!board || won || !history.length) return;
  history.pop();
  const b = newBoard(board.lv); for (const m of history) apply(b, m);
  board = b; rnd.hintCell = null; retrace(); buildTray(); updateHud(); saveCur(); audio.sfx('undo');
}
function reset() {
  if (!board || won || !history.length) return;
  board = newBoard(board.lv); history = []; rnd.hintCell = null; retrace(); buildTray(); updateHud(); saveCur(); audio.sfx('remove');
}

function stars(moves: number, par: number) { const s = moves <= par ? 3 : moves <= par + 2 ? 2 : 1; return hintUsed ? Math.min(2, s) : s; }

function win() {
  won = true; hideHint();
  const lv = board!.lv, moves = history.length, s = stars(moves, lv.par);
  for (const t of lv.targets) rnd.burst(rnd.cc(t.x), rnd.cr(t.y), '#ffffff', 22, 3.5);
  audio.sfx('win');
  const prev = save.best[lv.id];
  save.best[lv.id] = { s: Math.max(prev?.s ?? 0, s), m: Math.min(prev?.m ?? 99, moves) }; delete save.cur; persist();
  setTimeout(() => {
    $('end-title').textContent = s === 3 ? 'Brilliant!' : s === 2 ? 'Lit!' : 'Solved!';
    $('end-stars').innerHTML = [0, 1, 2].map(k => `<span class="${k < s ? 'on' : ''}" style="animation-delay:${0.1 + k * 0.15}s">★</span>`).join('');
    let text = `${moves} move${moves === 1 ? '' : 's'} · par ${lv.par}`;
    if (s < 3) text += hintUsed && moves <= lv.par ? '\nNo hint for ★★★.' : `\nSolve it in ${lv.par} for ★★★.`;
    if (prev && moves < prev.m) text += '\nNew best!';
    const last = idx === LEVELS.length - 1;
    if (!last && (idx + 1) % PER_WORLD === 0) text += `\nNew world open: ${WORLDS[(idx + 1) / PER_WORLD].name}`;
    if (last) text += Object.keys(save.best).length >= LEVELS.length ? `\nYou lit every level! ★ ${totalStars()}/${LEVELS.length * 3}` : `\nThat's the last level. ${LEVELS.length - Object.keys(save.best).length} still to light.`;
    $('end-text').textContent = text;
    $('end-next').textContent = last ? 'Levels' : 'Next level';
    $('end-levels').hidden = last;
    for (let k = 0; k < s; k++) setTimeout(() => audio.sfx('star'), 150 + k * 150);
    $('won-card').textContent = '★'.repeat(s) + '☆'.repeat(3 - s); $('won-next').textContent = $('end-next').textContent!;
    show('end');
    setTimeout(() => $('end-next').focus({ preventScroll: true }), 50);
  }, 900);
}

function useHint() {
  if (!board || won) return;
  hintUsed = true; audio.sfx('hint'); updateHud(); saveCur();
  const lv = board.lv;
  // 1. if everything placed so far agrees with the stored par solution, point at its next piece
  const want = new Map<number, { t: PieceType; o: 0 | 1 }>();
  for (const m of lv.sol) { const k = key(lv, m.x, m.y); if (m.k === 'place') want.set(k, { t: m.t, o: 0 }); else if (want.has(k)) want.get(k)!.o = 1; }
  const turns = lv.sol.filter(m => m.k === 'turn' && !lv.sol.some(p => p.k === 'place' && p.x === m.x && p.y === m.y)).map(m => key(lv, m.x, m.y));
  const agrees = [...board.placed].every(([k, p]) => want.get(k)?.t === p.t && (p.o === 0 || want.get(k)!.o === 1));
  const turnedOk = [...board.turned].every(k => turns.includes(k));
  if (agrees && turnedOk && !lv.movers?.length) {
    for (const [k, w] of want) {
      const p = board.placed.get(k), x = k % lv.w, y = (k / lv.w) | 0;
      if (!p) { rnd.hintCell = { x, y, ghost: w.o, t: w.t }; sel = w.t; buildTray(); hint(`Place a ${w.t === 'split' ? 'splitter' : 'mirror'} here${w.o ? ', then tap it once more to turn it' : ''}.`); return; }
      if (p.o !== w.o) { rnd.hintCell = { x, y, ghost: -1 }; hint('Tap this piece once to turn it.'); return; }
    }
    const k = turns.find(t => !board!.turned.has(t));
    if (k !== undefined) { rnd.hintCell = { x: k % lv.w, y: (k / lv.w) | 0, ghost: -1 }; hint('Tap the highlighted brass mirror to turn it.'); return; }
  }
  // 2. otherwise search from the current board, briefly
  let r = null;
  try { r = solve(lv, { from: board, maxCost: lv.par + 6, maxNodes: 40_000 }); } catch { r = null; }
  if (r && r.sol.length) {
    const m = r.sol[0];
    const turnNext = r.sol[1]?.k === 'turn' && r.sol[1].x === m.x && r.sol[1].y === m.y;
    if (m.k === 'place') { rnd.hintCell = { x: m.x, y: m.y, ghost: turnNext ? 1 : 0, t: m.t }; sel = m.t; buildTray(); hint(`Place a ${m.t === 'split' ? 'splitter' : 'mirror'} here${turnNext ? ', then tap it once to turn it' : ''}.`); }
    else { rnd.hintCell = { x: m.x, y: m.y, ghost: -1 }; hint(board.lv.movers?.length && statics(board.lv).rail[key(board.lv, m.x, m.y)] >= 0 ? 'Tap the highlighted mirror to slide it along its rail.' : 'Tap the highlighted piece to turn it.'); }
    return;
  }
  // stuck: point at a placed piece that the par solution doesn't use
  const solCells = new Set(board.lv.sol.filter(m => m.k === 'place').map(m => key(board!.lv, m.x, m.y)));
  const wrong = [...board.placed.keys()].reverse().find(k => !solCells.has(k)) ?? [...board.placed.keys()].pop();
  if (wrong !== undefined) { rnd.hintCell = { x: wrong % board.lv.w, y: (wrong / board.lv.w) | 0, ghost: -1 }; hint('This piece is in the way. Take it back (tap until it disappears).'); }
  else hint('Reset and try a fresh start.');
}

function updateHud() {
  if (!board) return;
  const lv = board.lv, m = history.length;
  $('moves').innerHTML = `<b>${m}</b><em>/ par ${lv.par}</em>${hintUsed ? '<em>· hint</em>' : ''}`;
  $('moves').classList.toggle('over', m > lv.par);
  ($('undo') as HTMLButtonElement).disabled = !m; ($('reset') as HTMLButtonElement).disabled = !m;
}

const ICON: Record<PieceType, string> = {
  mirror: '<svg viewBox="0 0 26 26"><line x1="5" y1="21" x2="21" y2="5" stroke="#9fe9ff" stroke-width="4" stroke-linecap="round"/></svg>',
  split: '<svg viewBox="0 0 26 26"><line x1="5" y1="21" x2="21" y2="5" stroke="#bffcff" stroke-width="3" stroke-dasharray="4 3" stroke-linecap="round"/></svg>',
};
function buildTray() {
  const tray = $('tray'); tray.innerHTML = '';
  if (!board) return;
  const types = (['mirror', 'split'] as PieceType[]).filter(t => (board!.lv.inv[t] ?? 0) > 0);
  types.forEach((t, i) => {
    const left = (board!.lv.inv[t] ?? 0) - usedCount(board!, t);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'piece'; b.setAttribute('aria-pressed', String(sel === t && types.length > 1));
    b.innerHTML = `${ICON[t]}<span><b>×${left}</b><small>${t === 'mirror' ? 'Mirror' : 'Splitter'}${types.length > 1 ? `<i class="key"> · ${i + 1}</i>` : ''}</small></span>`;
    b.title = `${t === 'mirror' ? 'Mirror' : 'Splitter'} (${i + 1})`;
    b.disabled = left <= 0 && types.length === 1;
    b.onclick = () => { sel = t; audio.sfx('click'); buildTray(); };
    tray.appendChild(b);
  });
}

function tapCell(x: number, y: number) {
  if (!board || won) return;
  const m = tapMove(board, x, y, sel);
  if (!m) {
    const lv = board.lv, t = lv.targets.find(q => q.x === x && q.y === y);
    if (t) hint(`This target needs ${COLOR_NAME[t.c]} light.`, 2000);
    else if (statics(lv).rail[key(lv, x, y)] >= 0) hint('This is a rail stop. Tap the mirror on this rail to slide it along.', 2400);
    else if (lv.inv && Object.values(lv.inv).some(n => n) && !(['mirror', 'split'] as PieceType[]).some(q => usedCount(board!, q) < (lv.inv[q] ?? 0)) && !board.placed.has(key(lv, x, y))) hint('No pieces left. Tap a placed piece until it disappears to take it back.', 2200);
    return;
  }
  doMove(m);
}

// ---------------- loop ----------------
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
  if (board) rnd.draw(board, tr, dt);
  else { if (rnd.lv !== demo.lv) rnd.setLevel(demo.lv); rnd.draw(demo, demoTr, dt); }
}
// title screen backdrop: a solved level glowing behind the menu
const demo = (() => { const l = LEVELS[Math.min(LEVELS.length - 1, 19)]; const b = newBoard(l); for (const m of l.sol) apply(b, m); return b; })();
const demoTr = trace(demo);
requestAnimationFrame(frame);

// ---------------- input ----------------
rnd.cv.addEventListener('pointerdown', e => {
  audio.unlock();
  if (!board || !$('end').hidden || !$('paused').hidden) return;
  const c = rnd.toCell(e.clientX, e.clientY);
  if (c) { rnd.cursor = null; tapCell(c.x, c.y); }
});
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  audio.unlock();
  const k = e.key;
  if (!$('won-bar').hidden) { if (k === 'Enter' || k === ' ') { e.preventDefault(); $('won-next').click(); } else if (k === 'Escape') $('won-card').click(); return; }
  if (!$('end').hidden) { if (k === 'Enter' || k === ' ') { e.preventDefault(); $('end-next').click(); } else if (k === 'r' || k === 'R') $('end-replay').click(); return; }
  if (!$('paused').hidden) { if (k === 'Escape' || k === 'p' || k === 'P') resume(); return; }
  if (!$('how').hidden && k === 'Escape') { show('menu'); return; }
  if (!$('levels').hidden && k === 'Escape') { show('menu'); return; }
  if (!board || !$('menu').hidden || !$('levels').hidden || !$('how').hidden) return;
  const lv = board.lv;
  const mv: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1], A: [-1, 0], D: [1, 0], W: [0, -1], S: [0, 1] };
  if (mv[k]) { e.preventDefault(); const c = rnd.cursor ?? { x: Math.floor(lv.w / 2), y: Math.floor(lv.h / 2) }; { c.x = Math.max(0, Math.min(lv.w - 1, c.x + mv[k][0])); c.y = Math.max(0, Math.min(lv.h - 1, c.y + mv[k][1])); } rnd.cursor = { ...c }; return; }
  if ((k === ' ' || k === 'Enter') && rnd.cursor) { e.preventDefault(); tapCell(rnd.cursor.x, rnd.cursor.y); return; }
  if (k === '1' || k === '2') { const types = (['mirror', 'split'] as PieceType[]).filter(t => (lv.inv[t] ?? 0) > 0); const t = types[Number(k) - 1]; if (t) { sel = t; buildTray(); } return; }
  if (k === 'z' || k === 'Z' || k === 'Backspace') undo();
  else if (k === 'r' || k === 'R') reset();
  else if (k === 'h' || k === 'H') useHint();
  else if (k === 'Escape' || k === 'p' || k === 'P') pause();
});
window.addEventListener('resize', () => rnd.resize());

function pause() { if (!board || won) return; show('paused'); }
function resume() { if (!board) return; show(null); }

// ---------------- buttons ----------------
function syncToggles() {
  const p = audio.getPrefs();
  for (const id of ['music-btn', 'music-btn2']) $(id).setAttribute('aria-pressed', String(p.music));
  for (const id of ['sfx-btn', 'sfx-btn2']) $(id).setAttribute('aria-pressed', String(p.sfx));
}
for (const id of ['music-btn', 'music-btn2']) $(id).onclick = () => { audio.unlock(); audio.setMusic(!audio.getPrefs().music); syncToggles(); };
for (const id of ['sfx-btn', 'sfx-btn2']) $(id).onclick = () => { audio.unlock(); audio.setSfx(!audio.getPrefs().sfx); syncToggles(); audio.sfx('click'); };
syncToggles();
$('play').onclick = () => { audio.unlock(); const c = LEVELS.findIndex(l => l.id === save.cur?.id); start(c >= 0 && unlocked(c) ? c : firstOpen()); };
$('levels-btn').onclick = () => { audio.unlock(); audio.sfx('click'); tabWorld = Math.floor(firstOpen() / PER_WORLD); buildLevels(); show('levels'); };
$('levels-back').onclick = () => show('menu');
$('how-btn').onclick = () => show('how');
$('how-close').onclick = () => show('menu');
$('pause').onclick = () => pause();
$('resume').onclick = () => resume();
$('restart').onclick = () => { reset(); resume(); };
$('to-levels').onclick = () => { tabWorld = Math.floor(idx / PER_WORLD); board = null; tr = null; buildLevels(); show('levels'); };
$('quit').onclick = () => { board = null; tr = null; hideHint(); show('menu'); };
$('undo').onclick = () => undo();
$('reset').onclick = () => reset();
$('hint-btn').onclick = () => useHint();
$('end-next').onclick = () => { if (idx < LEVELS.length - 1) start(idx + 1); else { tabWorld = worldCount - 1; board = null; buildLevels(); show('levels'); } };
$('end-replay').onclick = () => start(idx);
$('end-view').onclick = () => { $('end').hidden = true; $('won-bar').hidden = false; $('won-next').focus({ preventScroll: true }); };
$('won-card').onclick = () => { $('won-bar').hidden = true; $('end').hidden = false; $('end-next').focus({ preventScroll: true }); };
$('won-next').onclick = () => $('end-next').click();
$('end-levels').onclick = () => { tabWorld = Math.floor(idx / PER_WORLD); board = null; tr = null; buildLevels(); show('levels'); };
show('menu');

if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

// test hook
(window as unknown as Record<string, unknown>).__lm = { get board() { return board; }, get won() { return won; }, get history() { return history; }, levels: LEVELS, start, rnd, tapCell, save, cloneBoard };
