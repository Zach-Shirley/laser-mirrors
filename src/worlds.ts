// World titles, subtitles and the tip shown on each world's first level. Accent colours for the UI.
export const WORLDS = [
  { accent: '#46f0ff', name: 'First Light', sub: 'Mirrors bend the beam. Light every target.', hint: 'Tap an empty tile to place a mirror. Tap it again to turn it, and once more to take it back.' },
  { accent: '#7ff8ff', name: 'Split Beam', sub: 'Half-silvered glass: the beam goes both ways.', hint: 'Splitters reflect the beam and let it through, so one laser can reach two targets.' },
  { accent: '#ff4fd8', name: 'Spectrum', sub: 'Colour filters tint the beam. Mixed light lights mixed targets.', hint: 'A filter only lets its colours through. A target needs exactly its colour: red and blue beams together make magenta.' },
  { accent: '#b48cff', name: 'Wormholes', sub: 'Beams that enter one ring leave its twin.', hint: 'Matching rings are linked: a beam that enters one comes out of the other, still heading the same way.' },
  { accent: '#ffbe5a', name: 'Clockwork', sub: 'Brass mirrors are fixed in place, but they turn.', hint: 'Brass mirrors can\'t be moved, but a tap turns them. Every turn counts as a move.' },
  { accent: '#9dff6a', name: 'Prism', sub: 'White light is three colours. A prism pulls them apart.', hint: 'A prism splits white light: red goes straight on, green turns right, blue turns left (seen from the beam).' },
  { accent: '#ffd36a', name: 'Rail Yard', sub: 'Some mirrors ride on rails. A tap slides them to the next stop.', hint: 'Tap a mirror on a rail to slide it to the next stop. After the last stop it goes back to the first.' },
  { accent: '#ff8a5c', name: 'Glasswork', sub: 'Colour glass reflects its own colours and lets the rest straight through.', hint: 'Coloured glass bounces its own colours like a mirror and lets the other colours through. Tap it to turn it.' },
];

export const PER_WORLD = 10;
