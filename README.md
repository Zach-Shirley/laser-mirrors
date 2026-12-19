# Laser Mirrors

**Bend the light. Light every target.**

Laser Mirrors is a grid puzzle game for phone and desktop. Lasers fire glowing beams across a board of walls and dark crystals. Place and turn mirrors to steer every beam into a target of its own colour. Later worlds add splitters that send a beam two ways, colour filters whose beams mix at the targets, wormholes, brass mirrors that turn in place, prisms that split white light into colours, mirrors that slide on rails, and colour glass that sorts light by colour.

**Play it:** https://zach-shirley.github.io/laser-mirrors/

**Status:** v1.9.1. 80 levels in 8 worlds. Every level is proven solvable by an exact solver, which also sets its par.

## How to play

- **Tap** an empty tile to place a mirror ( / ). Tap it again to turn it ( \ ), and once more to take it back.
- Light every **target** with exactly its colour. **Walls** stop beams. **Dark crystals** must stay unlit.
- **Splitters** reflect the beam and let it through at the same time.
- **Filters** only pass their own colours. Beams that meet at a target mix: red and blue make magenta.
- Every tap is a move. Solve in **par** or fewer for three stars; up to two over par earns two. A **hint** shows one good move but caps that level at two stars.
- **Wormholes** come in pairs: a beam that enters one ring leaves its twin, heading the same way.
- **Brass mirrors** can't be moved, but a tap turns them (one move).
- **Prisms** split white light: red goes straight on, green turns right, blue turns left.
- Mirrors on a **rail** slide to the next stop when tapped, and wrap back to the first.
- **Colour glass** reflects its own colours like a mirror and lets the other colours straight through. A tap turns it.
- **Undo** (`Z`) and **reset** (`R`) are always there. Keyboard: arrows or WASD move a cursor, `Space` taps, `1`/`2` pick a piece, `H` hint, `Esc` pause.

| World | Levels | New idea |
|---|---|---|
| First Light | 1-1 to 1-10 | mirrors, walls, dark crystals |
| Split Beam | 2-1 to 2-10 | splitters |
| Spectrum | 3-1 to 3-10 | colour filters and mixing |
| Wormholes | 4-1 to 4-10 | linked portal rings |
| Clockwork | 5-1 to 5-10 | brass mirrors that turn in place |
| Prism | 6-1 to 6-10 | prisms split white light |
| Rail Yard | 7-1 to 7-10 | mirrors that slide on rails |
| Glasswork | 8-1 to 8-10 | colour glass: part mirror, part filter |

Progress is saved in the browser (`localStorage`, key `laser-mirrors.v1`), including a level left partway through: Continue picks it up after a reload.

## How the levels are made and checked

- `src/engine.ts` traces beams cell by cell (with loop detection). `src/solver.ts` finds the fewest taps that solve a level by iterative deepening on tap cost. It only tries pieces on cells a beam already crosses, which is complete: in a minimal solution every piece is hit by a beam, and the pieces can be placed in the order the beams reach them.
- `scripts/gen.ts` builds candidates backwards from a solution (walls and lasers first, then pieces on beam cells, then targets where the beams end; crystals go on cells a naive beam would cross). Each candidate is solved exactly. Its difficulty score combines search size, par and how many different par answers exist (fewer answers is harder). A candidate only counts for a world if that world's mechanic is part of its par solution (a splitter placed, a filter or wormhole crossed, a brass mirror turned, a prism crossed with a coloured target, a rail mirror moved, colour glass hit with a coloured target). From World 4 on, each world's first level takes at least two taps. In worlds 6 and 7 the last four levels have two or more targets and par 5 or more. Each world takes 10 candidates spread evenly from easiest to hardest by that score, so difficulty ramps by measurement. The same seed always gives the same levels.
- The tests replay every stored solution in exactly par taps, and re-run the solver to prove par cannot be beaten.
- `scripts/play.cjs` plays every level through the real UI with taps (Playwright, muted).

## Run it locally

```bash
npm install
npm run dev        # http://127.0.0.1:5471
npm test
npm run build
npm run gen -- 8   # regenerate src/levels.json (8 worlds)
```

`BASE_PATH=/play/laser-mirrors/ npm run build` builds for a sub-path.

## Licence

All rights reserved; source is public to read.
