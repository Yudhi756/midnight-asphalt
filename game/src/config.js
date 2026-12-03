// Midnight Asphalt — tuning, palette, tracks and cars.
// One job: every number the rest of the game reads, in one place.

export const GAME_NAME = 'MIDNIGHT ASPHALT';
export const GAME_TAGLINE = 'Night street circuit racing. Three laps. Six cars. One winner.';

export const RACE_LAPS = 3;
export const FIELD_SIZE = 6; // player + 5 AI opponents
export const TRACK_WIDTH = 16; // metres of asphalt, edge to edge
export const SAMPLE_STEP = 2; // metres between centreline samples

// Palette: night asphalt, sodium floodlights, red/white curbs. No pastels.
export const PALETTE = {
  ground: '#0b0d10',
  groundGrid: '#101318',
  asphalt: '#1c1f26',
  asphaltEdge: '#2a2e38',
  asphaltCentre: '#23262e',
  curbRed: '#c22e24',
  curbWhite: '#d9d5c8',
  startLine: '#e8e6da',
  grass: '#0e1410',
  concrete: '#14161a',
  floodlight: '#ffb347',
  floodGlow: 'rgba(255, 179, 71, 0.10)',
  headlight: 'rgba(255, 244, 200, 0.10)',
  hudPanel: 'rgba(8, 10, 13, 0.72)',
  hudBorder: 'rgba(255, 255, 255, 0.16)',
  hudText: '#f2f0e8',
  hudDim: '#9aa0ab',
  hudAmber: '#ffb347',
  hudRed: '#ff4d3d',
  hudGreen: '#7ee081',
  minimapTrack: '#8b93a3',
  minimapBg: 'rgba(8, 10, 13, 0.72)',
};

// Car roster. Each car is a different silhouette with different handling:
// top speed, acceleration and grip trade against each other.
export const CARS = [
  {
    id: 'vanta',
    name: 'VANTA GT',
    blurb: 'Balanced coupe. Quick everywhere, forgiving nowhere.',
    topSpeed: 58, // m/s ~ 209 km/h
    accel: 15.5,
    brake: 30,
    grip: 1.0,
    turn: 1.0, // multiplier on the speed-capped turn rate
    colour: '#d21f2e',
    roof: '#1a1214',
    accent: '#ffb347',
    silhouette: 'coupe',
  },
  {
    id: 'falcon',
    name: 'FALCON S',
    blurb: 'Low wedge. Fastest on the straights, loose in the slow stuff.',
    topSpeed: 64, // ~ 230 km/h
    accel: 13.5,
    brake: 28,
    grip: 0.86,
    turn: 0.95,
    colour: '#e8a020',
    roof: '#241c08',
    accent: '#f2f0e8',
    silhouette: 'wedge',
  },
  {
    id: 'atlas',
    name: 'ATLAS SEDAN',
    blurb: 'Heavy sedan. Grips the road, pulls hard out of corners.',
    topSpeed: 54, // ~ 194 km/h
    accel: 17.5,
    brake: 32,
    grip: 1.18,
    turn: 1.08,
    colour: '#2f6fb2',
    roof: '#0e1622',
    accent: '#7ee081',
    silhouette: 'sedan',
  },
];

// AI field: gritty street names, mixed cars, mixed skill.
export const OPPONENTS = [
  { name: 'ROOK', car: 'falcon', skill: 0.99, colour: '#c8ccd4', accent: '#c22e24' },
  { name: 'VEX', car: 'vanta', skill: 0.97, colour: '#3f7d6b', accent: '#f2f0e8' },
  { name: 'MARA', car: 'atlas', skill: 0.95, colour: '#7a5a9e', accent: '#ffb347' },
  { name: 'KESSLER', car: 'falcon', skill: 0.93, colour: '#8a6d3b', accent: '#e8e6da' },
  { name: 'DANTE', car: 'atlas', skill: 0.91, colour: '#4a4f57', accent: '#ff4d3d' },
];

// Tracks: control points (x, y) in metres, y pointing down the page.
// Each loop is a closed Catmull-Rom spline. Keep the points spread out:
// tight kinks make the spline fold over itself.
export const TRACKS = [
  {
    id: 'harbour',
    name: 'HARBOUR LOOP',
    blurb: 'Tight dockside loop. Brake late, or brake into the wall.',
    points: [
      [0, 0], [130, 8], [250, -6], [350, 44], [396, 130],
      [352, 216], [240, 252], [120, 238], [34, 186], [-8, 92],
    ],
  },
  {
    id: 'foundry',
    name: 'FOUNDRY RING',
    blurb: 'Fast industrial ring. Long straights, heavy braking zones.',
    points: [
      [0, 0], [220, -14], [420, 18], [520, 110], [500, 240],
      [400, 320], [210, 330], [60, 296], [-30, 190], [-22, 78],
    ],
  },
  {
    id: 'oldtown',
    name: 'OLD TOWN',
    blurb: 'Twisty old-town circuit. S-curves that punish the greedy.',
    points: [
      [96, 34], [168, -24], [252, 42], [330, -8], [392, 66],
      [348, 152], [258, 128], [196, 204], [96, 178], [28, 104],
      [-16, 30], [30, -6],
    ],
  },
];

// Physics tuning shared by player and AI.
export const PHYSICS = {
  drag: 0.22, // quadratic drag coefficient (1/s at speed^2 scale)
  rollingDrag: 0.35, // linear drag (1/s)
  offTrackDrag: 1.6, // extra linear drag on the runoff
  offTrackAccel: 0.55, // engine multiplier off the asphalt
  reverseTop: 12, // m/s
  handbrakeGrip: 0.42, // lateral grip multiplier while drifting
  wallBounce: 0.35, // how much outward speed survives a wall hit
  carRadius: 2.3, // collision circle around each car
};
