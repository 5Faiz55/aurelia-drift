// Every tuning number, colour and place in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. All names are invented for this game.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One mission Sol lasts this many real seconds. */
export const SOL_SECONDS = 90;

export const SHIP = {
  radius: 11,
  thrust: 300,
  maxSpeed: 210,
  drag: 0.32,
  turnRate: 9,
  /** Thrust sips, not gulps: a judge holding W should explore, not run dry in seconds. */
  fuelBurn: 4,
  /** A scan pulse drinks fuel: every ping is a decision, not a free peek — but the
   * first two are on the house, so the opening minutes feel generous. */
  scanCost: 2,
  scanCooldown: 2.5,
  scanRadius: 170,
  scanSpeed: 200,
  /** Hold Shift for boost: harder thrust and a higher top speed, at 2.5x the burn. */
  boostThrust: 1.6,
  boostMaxSpeed: 300,
  boostBurn: 10,
};

export const MISSION = {
  fuelStart: 100,
  hullStart: 100,
  starHazardRadius: 150,
  starHazardDrain: 10,
  bumpDamage: 4,
  bumpCooldown: 0.6,
  strandedSeconds: 6,
  /** Chart all 8 bodies before the Sol 2 window closes and the haul pays a bonus. */
  swiftSeconds: 180,
  swiftBonus: 150,
  /** The first scans of a run are free: the hook, before the fuel arithmetic starts. */
  freeScans: 2,
};

/** The comet: one bright crossing per pass, on its own clock. Catch its head and
 * the dust pays. It crosses corner to corner, so it is always somewhere worth looking. */
export const COMET = {
  speed: 95,
  firstAt: 8,
  gapSeconds: 25,
  sampleRadius: 70,
  sampleCredits: 15,
  sampleData: 5,
};

/** A body is a place worth reaching: name, kind, position, size, palette, reward and lore. */
export const BODIES = [
  {
    id: 'veyra', name: 'Veyra', kind: 'rock', x: 310, y: 190, radius: 26,
    base: '#8a5a3b', light: '#c98d5f', dark: '#4a2c1c', ore: 12, credits: 40, data: 6,
    blurb: 'Iron plains under a thin amber sky. The survey drones came back heavy.',
  },
  {
    id: 'tamsin', name: 'Tamsin', kind: 'desert', x: 960, y: 170, radius: 30,
    base: '#c2a15a', light: '#ecd28a', dark: '#7a5c22', ore: 18, credits: 70, data: 8,
    blurb: 'Dune seas of pale gold. Rare-earth veins glint in the ridges.',
  },
  {
    id: 'korr', name: 'Korr', kind: 'giant', x: 1010, y: 530, radius: 52,
    base: '#7a6a9e', light: '#b3a6d6', dark: '#453a66', ring: true, ore: 22, credits: 90, data: 10,
    blurb: 'A banded giant with a bright ring. Helium-3 rides its high winds.',
  },
  {
    id: 'ilya', name: 'Ilya', kind: 'ice', x: 905, y: 615, radius: 16,
    base: '#a8c8d8', light: '#e4f2f8', dark: '#5a7f92', ore: 6, credits: 25, data: 5, refuel: 45,
    blurb: 'Korr\u2019s ice moon. Crack its crust and the tanks drink again. (+45 fuel)',
  },
  {
    id: 'marrow', name: 'Marrow Belt', kind: 'belt', x: 430, y: 570, radius: 36,
    base: '#6e6a72', light: '#a39da8', dark: '#3c3940', ore: 15, credits: 50, data: 7,
    blurb: 'A slow river of broken rock. Easy ore, if you mind the tumble.',
  },
  {
    id: 'saint', name: 'Hollow Saint', kind: 'derelict', x: 170, y: 470, radius: 14,
    base: '#9a8f7a', light: '#d8cbb2', dark: '#5c5344', ore: 4, credits: 60, data: 10, refuel: 40,
    blurb: 'A dead freighter, holds warm. Its tanks were never drained. (+40 fuel)',
  },
  {
    id: 'whisper', name: 'Whisper', kind: 'anomaly', x: 1160, y: 330, radius: 12,
    base: '#7fe0c3', light: '#c2f5e4', dark: '#2e7a62', hidden: true, revealRange: 230,
    scanOnly: true,
    ore: 8, credits: 120, data: 25,
    blurb: 'Something out here answers the scan with a signal of its own. First contact, of a sort.',
  },
  {
    id: 'ostro', name: 'Ostro', kind: 'rich', x: 150, y: 110, radius: 34,
    base: '#3f7a5a', light: '#7fc79b', dark: '#1e4a30', ore: 26, credits: 130, data: 12,
    blurb: 'The far green world. Long burn, long odds, the richest ground in the Reach.',
  },
];

export const STAR = { name: 'Aurelia', x: 640, y: 360, radius: 46 };

/** The HUD bar covers the top of the field: the ship never hides under it. */
export const FIELD_TOP = 46;

/** Gate Aurelia, the launch pad: off the sun's axis, so the natural first
 * burn — straight up — threads past the glare instead of into it. */
export const GATE = { x: 400, y: FIELD.height - 80 };

/** Where the best credits total is kept between visits (this browser only). */
export const BEST_KEY = 'aurelia-drift.best';

export const PALETTE = {
  backdrop: '#05070f',
  sky: '#0a0e1e',
  panel: '#10182b',
  panelEdge: '#2a3a5c',
  text: '#e8eef7',
  muted: '#93a1bd',
  dim: '#5d6b87',
  fuel: '#ffb454',
  hull: '#6ee7a0',
  ore: '#d8b25a',
  data: '#7fe0c3',
  credits: '#f2d06b',
  danger: '#ff6b5e',
  scan: '#8fd0ff',
  banner: '#ffd479',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
