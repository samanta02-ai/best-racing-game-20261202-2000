// Every tuning number, colour and the track shape in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to fit
// the window, so no rule below depends on the screen size. Screenshots are
// taken at 1280x480, so the field fills the frame exactly at scale 1.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** Half the asphalt width, in pixels. */
export const TRACK_HALF = 44;

/**
 * The circuit's centreline, as control points in driving order. Start/finish
 * sits on the long bottom straight at (640, 400); the loop runs clockwise
 * (seen on screen): up the right side, an S-curve across the top, down the
 * left side and back along the bottom. "Cemara Ring", Sunset Circuit GP.
 */
export const TRACK_POINTS = [
  [640, 400], [880, 400], [1050, 360], [1125, 260], [1090, 160],
  [950, 100], [780, 78], [640, 122], [480, 78], [300, 98],
  [180, 168], [148, 278], [228, 368], [400, 402],
];

/** How many samples the spline is cut into (also the lap-progress resolution). */
export const TRACK_SAMPLES = 720;

export const PLAYER = {
  /** px/s^2 of engine force. */
  accel: 320,
  /** px/s^2 of braking. */
  brake: 560,
  /** Top speed on asphalt, px/s (~165 km/h on the HUD). */
  maxSpeed: 230,
  /** Top speed on the grass. */
  maxSpeedOff: 110,
  /** Top reverse speed, px/s. */
  maxReverse: 130,
  /** Steering, radians per second at full lock and good speed. */
  turnRate: 2.7,
  /** How fast sideways slide is killed on asphalt (higher = grippier). */
  grip: 9,
  /** Sideways grip on the grass. */
  gripOff: 3.2,
  /** Sideways grip while the handbrake is held (drift). */
  gripDrift: 1.4,
  /** Car body length/width, px. */
  length: 30,
  width: 16,
  /** Collision circle radius, px. */
  radius: 15,
};

export const PALETTE = {
  backdrop: '#10160f',
  grass: '#3f8f3a',
  grassDark: '#37802f',
  sand: '#c9a86a',
  asphalt: '#3c4148',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d43a2f',
  kerbWhite: '#f4f4f4',
  line: '#f8f8f8',
  startLine: '#111111',
  tree: '#1e6b24',
  treeDark: '#17541c',
  grandstand: '#8a5a2b',
  grandstandRoof: '#b8452f',
  panel: 'rgba(12, 18, 12, 0.88)',
  text: '#f2f5ef',
  muted: '#b9c4b2',
  accent: '#ffc93c',
  player: '#ffcf3d',
  playerDark: '#c79a12',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-circuit-gp.best-lap-ms';

/** Pixels per second shown as one km/h on the speed readout. */
export const KMH_PER_PX = 0.72;
