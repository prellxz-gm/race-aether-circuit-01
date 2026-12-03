// Aether Circuit — tuning constants. One job: every number the game balances on.
export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 2600, height: 1800 };

export const RACE = {
  laps: 3,
  ships: 6,
  countdownSeconds: 3,
  fixedStep: 1 / 60,
  // Route balance targets (seconds per branch, measured by the playtest): the upper
  // route is longer but carries more boost pads, the lower is shorter and narrower.
  // Neither route may beat the other by more than ~1.5 s on a clean lap.
  routeBalanceToleranceSeconds: 1.5,
};

export const SHIP = {
  radius: 15,
  accel: 430, // px/s^2 at full throttle
  brake: 700,
  drag: 0.55, // 1/s, free coast drag
  offTrackDrag: 2.6,
  maxSpeed: 540, // px/s
  boostMaxSpeed: 810,
  boostAccel: 780,
  turnRate: 2.9, // rad/s at full steer and speed
  grip: 3.2, // 1/s, how fast lateral slip is damped
  driftSlip: 0.55, // fraction of speed kept sideways when coasting through a corner
  railPush: 900,
};

export const BOOST = {
  max: 100,
  drainPerSecond: 32,
  heatPerSecond: 55, // a full meter of continuous boost overheats before it empties
  heatCoolPerSecond: 26,
  overheatSeconds: 3,
  cleanChargePerSecond: 2.2, // clean racing, no contact in the last 2 s
  padCharge: 34,
  gateCharge: 25,
  nearMissCharge: 12,
  nearMissDistance: 40,
  nearMissMinRelativeSpeed: 130,
};

export const TRACK = {
  mainHalfWidth: 62,
  upperHalfWidth: 58,
  lowerHalfWidth: 46,
  railMargin: 26, // beyond the edge before the rail pushes the ship back
  padLength: 78,
};

export const AI = {
  lookaheadBase: 95,
  lookaheadSpeed: 0.45,
  rubberBand: 0.055, // max fractional speed shift toward the player
  skillSpread: 0.06, // per-driver top-speed spread
};

export const SHOTS = {
  startSeconds: 4.5,
  playSeconds: 21,
  actionSeconds: 38,
  endLimitSeconds: 300,
};
