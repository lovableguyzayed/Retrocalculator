// What the small robot does with its body: one act for every thing that happens
// in the app, and how it walks and runs. Angles are in degrees, lengths in the
// units of the drawing in RobotFigure.tsx.
//
// Limbs hang straight down at 0. A positive angle turns them towards the right
// of the drawing, which is forwards when the robot is turned that way.

export type RobotState =
  | 'idle'
  | 'wave'
  | 'excited'
  | 'thinking'
  | 'celebrating'
  | 'nodding'
  | 'scanning'
  | 'processing'
  | 'amazed'
  | 'teleporting'
  | 'glitching'
  | 'weight-mode'
  | 'volume-mode'
  | 'confirm-rate'
  | 'dancing'
  | 'speaking';

export type Face = 'calm' | 'happy' | 'ouch' | 'wide';

export interface Pose {
  armL: number; foreL: number; armR: number; foreR: number;
  legL: number; shinL: number; legR: number; shinR: number;
  lean: number; // the body, forwards
  head: number; // tilted
  nod: number; // the head, down
  turn: number; // -1 turned to the left, 0 to the front, 1 to the right
  spin: number; // around its own axis
  flip: number; // head over heels
  lift: number; // off the ground
  back: number; // 0 near, 1 a few steps back, with room for big movements
  size: number;
  x: number; // to the side
}

const STAND: Pose = {
  armL: -10, foreL: 6, armR: 10, foreR: -6, legL: 0, shinL: 0, legR: 0, shinR: 0,
  lean: 0, head: 0, nod: 0, turn: 0, spin: 0, flip: 0, lift: 0, back: 0, size: 1, x: 0
};
export const PARTS = Object.keys(STAND) as (keyof Pose)[];
export const pose = (parts: Partial<Pose>): Pose => ({ ...STAND, ...parts });

export const FIGURE = { width: 200, height: 240 };

// Where the joints are.
export const NECK = 106;
export const SHOULDER = { y: 122, apart: 40 };
export const HIP = { y: 168, apart: 15 };
export const UPPER_ARM = 24;
export const FOREARM = 34; // as far as the grip of the hand
export const THIGH = 26;
export const SHIN = 34; // as far as the sole
export const GROUND = 228;

const toRadians = Math.PI / 180;
const { sin, cos, abs, max, min, PI } = Math;

// How far a pair of joints stands from the middle: close together from the side.
export const apart = (distance: number, turn: number) => distance * cos(abs(turn) * 80 * toRadians);

// How far the body comes down so that the lower foot stands on the ground.
export function dropToGround({ legL, shinL, legR, shinR }: Pose): number {
  const length = (leg: number, shin: number) => THIGH * cos(leg * toRadians) + SHIN * cos((leg + shin) * toRadians);
  return THIGH + SHIN - max(length(legL, shinL), length(legR, shinR), 12);
}

// How far the body is below its place when it stands upright.
export const sinking = (body: Pose) => dropToGround(body) - body.lift;

// The angles that bring a hand to a place, seen from its shoulder. `elbow` is 1
// or -1: the side to which the elbow points.
function reach(dx: number, dy: number, elbow: 1 | -1): [arm: number, fore: number] {
  const distance = min(UPPER_ARM + FOREARM - 0.5, max(FOREARM - UPPER_ARM + 0.5, Math.hypot(dx, dy)));
  const angle = (a: number, b: number, opposite: number) => Math.acos((a * a + b * b - opposite * opposite) / (2 * a * b)) / toRadians;
  const direction = Math.atan2(dx, dy) / toRadians;
  return [
    direction + elbow * angle(UPPER_ARM, distance, FOREARM),
    -elbow * (180 - angle(UPPER_ARM, FOREARM, distance))
  ];
}

// Both hands on something in front of it. The thing stays level and at its height, however the body leans, sinks and jumps.
function holding(near: [x: number, y: number], far: [x: number, y: number], body: Pose, turned = 1): Partial<Pose> {
  const side = apart(SHOULDER.apart, turned);
  const lean = body.lean * toRadians;
  const hand = ([x, y]: [number, number], shoulder: number) => {
    const dx = x - 100;
    const dy = y - HIP.y - sinking(body);
    return reach(dx * cos(lean) + dy * sin(lean) - shoulder, dy * cos(lean) - dx * sin(lean) + HIP.y - SHOULDER.y, -1);
  };
  const [armL, foreL] = hand(near, -side);
  const [armR, foreR] = hand(far, side);
  return { armL, foreL, armR, foreR };
}

const symmetric = (arm: number, fore = 0): Partial<Pose> => ({ armL: -arm, foreL: -fore, armR: arm, foreR: fore });
const squat = (depth: number): Partial<Pose> => ({ legL: -depth, shinL: depth * 1.7, legR: depth, shinR: -depth * 1.7 });
const raise = (side: 'L' | 'R', height: number): Partial<Pose> =>
  side === 'L' ? { legL: -height, shinL: height * 1.7 } : { legR: height, shinR: -height * 1.7 };

// One leg of somebody who walks to the right, a full circle a stride.
function leg(phase: number, stride: number, kneeUp: number): [leg: number, shin: number] {
  const forwards = cos(phase);
  return [stride * sin(phase) + stride * 0.15, -(8 + kneeUp * max(0, forwards) ** 1.5 + stride * 0.35 * max(0, -sin(phase)))];
}

function legs(phase: number, stride: number, kneeUp: number): Partial<Pose> {
  const [legL, shinL] = leg(phase, stride, kneeUp);
  const [legR, shinR] = leg(phase + PI, stride, kneeUp);
  return { legL, shinL, legR, shinR };
}

// --- Carrying the basket: in the game ---

export const BASKET = { x: 88, width: 116, rim: 114 };

// `side` is where it goes, `turned` how far it has turned there by now. `speed`
// runs from 0, standing, to 1; `phase` grows with the distance.
export function carry(time: number, side: number, turned: number, speed: number, phase: number): Pose {
  const now =
    speed < 0.04
      ? pose({ turn: side, legL: -9, legR: 9, head: -6, nod: sin(time * 3), lean: 0.6 * sin(time * 3) })
      : pose({
          ...legs(phase, 16 + 34 * speed, 30 + 62 * speed),
          turn: side,
          lean: 4 + 8 * speed,
          head: -9,
          lift: speed * 17 * abs(sin(phase)) // in the air while the legs are far apart
        });
  const aside = abs(turned);
  const middle = 100 + BASKET.x * aside;
  return { ...now, ...holding([middle - 44 + 4 * aside, 144], [middle + 44 - 76 * aside, 140], now, aside) };
}

// --- Pushing the cart: when the app opens ---

const HANDLE = { x: 152, y: 134 };

export function push(phase: number, x: number): Pose {
  const now = pose({ ...legs(phase, 28, 36), turn: 1, lean: 11, head: -6, nod: 1.5 * sin(phase * 2), x });
  return { ...now, ...holding([HANDLE.x, HANDLE.y], [HANDLE.x + 5, HANDLE.y], now) };
}

// --- The acts of the calculator's robot ---

const STEP_BACK = 0.35; // seconds of walking before an act starts

// Little steps, while it comes nearer or goes back.
function waddle(time: number): Partial<Pose> {
  const beat = sin(time * 20);
  return { lean: beat * 5, ...raise(beat > 0 ? 'L' : 'R', 16 * abs(beat)), ...symmetric(18, -12) };
}

const between = (time: number, from: number, to: number) => max(0, min(1, (time - from) / (to - from)));

type Act = (time: number) => Partial<Pose>;

const ACTS: Record<Exclude<RobotState, 'idle'>, { ms: number; face: Face; act: Act }> = {
  // Hello
  wave: {
    ms: 3400, face: 'happy',
    act: time => ({ armR: 148, foreR: 28 * sin(time * 10), armL: -16, foreL: 10, lean: -3, head: 6 * sin(time * 5) })
  },
  // The answer, when it does not say it: jumps for joy
  excited: {
    ms: 3200, face: 'happy',
    act: time => {
      const jump = abs(sin(time * 6));
      return { ...symmetric(128 + 34 * sin(time * 12), 14), ...squat(16 * (1 - jump)), lift: 20 * jump, head: 5 * sin(time * 6) };
    }
  },
  // The price: a somersault
  celebrating: {
    ms: 2300, face: 'happy',
    act: time => {
      const turn = between(time, 0.22, 0.85);
      if (time < 0.22) return { ...squat(34), ...symmetric(30, 20) };
      if (turn < 1) return { flip: 360 * turn, lift: 24 * sin(PI * turn), ...squat(38), ...symmetric(40, -60) };
      return { flip: 360, ...symmetric(152 + 8 * sin(time * 14), 8), lift: 8 * abs(sin(time * 7)) };
    }
  },
  // The answer, said aloud: points at the words with one hand, then the other
  speaking: {
    ms: 4000, face: 'calm',
    act: time => {
      const isRight = time % 2.6 < 1.7;
      const beat = sin(time * 7);
      const pointing = isRight ? { armR: 92 + 14 * beat, foreR: 18 + 10 * beat, armL: -44, foreL: 84 } : { armL: -70 - 16 * beat, foreL: -40, armR: 44, foreR: -84 };
      return { ...pointing, turn: isRight ? 0.3 : -0.1, nod: 2.5 * abs(beat), lean: isRight ? 3 : -3, head: 3 * beat };
    }
  },
  // NEXT was pressed: a hand on its chin, tapping a foot
  thinking: {
    ms: 2600, face: 'calm',
    act: time => ({ armL: -30, foreL: 70, armR: 20, foreR: -158, head: 9, turn: 0.35, nod: 1, ...raise('R', 9 * max(0, sin(time * 12))) })
  },
  // ₹→kg or kg→₹: works with both hands
  processing: {
    ms: 2300, face: 'calm',
    act: time => ({ armL: -34, foreL: 96 + 30 * sin(time * 24), armR: 34, foreR: -96 + 30 * sin(time * 24), nod: 3 + 2 * sin(time * 12), ...squat(6 + 4 * sin(time * 12)) })
  },
  // Yes!
  nodding: {
    ms: 1800, face: 'happy',
    act: time => ({ nod: 5 + 5 * sin(time * 14), armR: 62, foreR: 88, armL: -14, foreL: 8 })
  },
  // Looks into something: bends forwards, to one side and the other
  scanning: {
    ms: 2500, face: 'calm',
    act: time => ({ turn: sin(time * 4.2), lean: 4 * abs(sin(time * 4.2)), nod: 3, armL: -52, foreL: 100, armR: 52, foreR: -100 })
  },
  amazed: {
    ms: 2200, face: 'wide',
    act: time => ({ ...symmetric(138 + 5 * sin(time * 30), 18), lift: time < 0.35 ? 22 * sin((PI * time) / 0.35) : 0, lean: -4, head: 3 * sin(time * 8), ...raise('L', time < 0.35 ? 24 : 0) })
  },
  // New rate: spins away, and comes back
  teleporting: {
    ms: 2000, face: 'happy',
    act: time => {
      const gone = between(time, 0.05, 0.5);
      const here = between(time, 0.6, 1.05);
      if (here === 1) return { ...symmetric(112, 26), spin: 1440, ...raise('R', 14) };
      return { spin: 720 * gone + 720 * here, size: max(0.02, here || 1 - gone), ...symmetric(24 + 130 * gone, 0) };
    }
  },
  // CLEAR: takes a swing, and kicks the number away
  glitching: {
    ms: 1900, face: 'happy',
    act: time => {
      const kick = time % 0.75;
      if (kick < 0.24) return { turn: 1, legR: -42, shinR: -52, legL: 6, shinL: -10, armL: 46, armR: -40, lean: 8 };
      if (kick < 0.5) return { turn: 1, legR: 88, shinR: -4, legL: -8, shinL: -4, armL: -52, armR: 58, lean: -13, lift: 5 };
      return { turn: 1, legL: 4, shinL: -8, armL: 14, armR: -10, lean: 2 };
    }
  },
  // Weight: a pair of scales
  'weight-mode': {
    ms: 2300, face: 'calm',
    act: time => {
      const side = 24 * sin(time * 6.5);
      return { armL: -90 + side, armR: 90 + side, lean: side / 4, head: side / 3, ...raise(side > 0 ? 'L' : 'R', abs(side) / 3) };
    }
  },
  // Volume: sways like a liquid
  'volume-mode': {
    ms: 2300, face: 'calm',
    act: time => {
      const wave = sin(time * 6);
      const after = sin(time * 6 - 0.8);
      return { lean: 11 * wave, head: -9 * after, armL: -58 + 40 * after, foreL: 24 * wave, armR: 58 + 40 * after, foreR: 24 * wave, x: 9 * wave, ...squat(8 + 6 * abs(wave)) };
    }
  },
  // Saved: turns around once, and puts a hand up
  'confirm-rate': {
    ms: 1700, face: 'happy',
    act: time => {
      const turn = between(time, 0, 0.65);
      return { spin: 360 * turn, ...(turn < 1 ? symmetric(70, 40) : { armR: 158, foreR: 6, armL: -44, foreL: 84 }), lift: turn < 1 ? 9 * sin(PI * turn) : 0 };
    }
  },
  // Bhangra
  dancing: {
    ms: 4400, face: 'happy',
    act: time => {
      const beat = Math.floor(time / 0.32);
      const side = beat % 2 ? 1 : -1;
      const hop = sin((PI * (time % 0.32)) / 0.32);
      if (Math.floor(beat / 4) % 2) {
        return { armL: side > 0 ? -150 : -62, foreL: side > 0 ? -8 : 70, armR: side > 0 ? 62 : 150, foreR: side > 0 ? -70 : 8, x: side * 9, lean: side * 9, ...squat(14 * hop) };
      }
      return { ...symmetric(146 + 12 * hop, 22), ...raise(side > 0 ? 'R' : 'L', 40), lift: 9 * hop, lean: side * -6, head: side * 7 };
    }
  }
};

export const actMs = (state: RobotState) => (state === 'idle' ? 0 : ACTS[state].ms);
export const actFace = (state: RobotState): Face => (state === 'idle' ? 'calm' : ACTS[state].face);

// `time` counts from the start of the state, `wasBack` tells whether the robot
// stood back already, and so has nothing to walk.
export function actAt(state: RobotState, time: number, wasBack: boolean): Pose {
  if (state === 'idle') {
    if (time < STEP_BACK && wasBack) return pose(waddle(time));
    const breath = sin(time * 2);
    const look = time % 8 > 6.6 ? (time % 16 > 8 ? 0.6 : -0.6) : 0;
    return pose({ nod: 0.8 + 0.8 * breath, armL: -10 - breath, armR: 10 + breath, head: 2.5 * sin(time * 0.9), turn: look });
  }
  const start = wasBack ? 0 : STEP_BACK;
  return pose({ ...(time < start ? waddle(time) : ACTS[state].act(time - start)), back: 1 });
}
