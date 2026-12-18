// World titles, subtitles and the tip shown on each world's first level. Accent colours for the UI.
export const WORLDS = [
  { accent: '#46f0ff', name: 'First Light', sub: 'Mirrors bend the beam. Light every target.', hint: 'Tap an empty tile to place a mirror. Tap it again to turn it, and once more to take it back.' },
  { accent: '#7ff8ff', name: 'Split Beam', sub: 'Half-silvered glass: the beam goes both ways.', hint: 'Splitters reflect the beam and let it through, so one laser can reach two targets.' },
  { accent: '#ff4fd8', name: 'Spectrum', sub: 'Colour filters tint the beam. Mixed light lights mixed targets.', hint: 'A filter only lets its colours through. A target needs exactly its colour: red and blue beams together make magenta.' },
  { accent: '#b48cff', name: 'Wormholes', sub: 'Beams that enter one ring leave its twin.', hint: 'Matching rings are linked: a beam that enters one comes out of the other, still heading the same way.' },
  { accent: '#ffbe5a', name: 'Clockwork', sub: 'Brass mirrors are fixed in place, but they turn.', hint: 'Brass mirrors can\'t be moved, but a tap turns them. Every turn counts as a move.' },
];
export const PER_WORLD = 10;
