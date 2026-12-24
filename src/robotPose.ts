// How the full-size robot stands: the angle of every joint, in degrees, and the
// geometry that goes with it. Units are those of the drawing in Puppet.tsx.
//
// The right arm and leg are drawn as mirror images of the left ones, so for both
// sides a positive angle moves the limb outwards: an arm hangs at 0, points
// sideways at 90 and straight up at 180.

export type Joint =
  | 'neck' | 'waist'
  | 'shoulderL' | 'elbowL' | 'shoulderR' | 'elbowR'
  | 'hipL' | 'kneeL' | 'hipR' | 'kneeR';

// x: steps sideways; lift: height of a jump; spin: turning around, 360 a full turn.
export type Part = Joint | 'x' | 'lift' | 'spin';
export type Pose = Record<Part, number>;

export const PIVOT = {
  neck: [200, 172], waist: [200, 336],
  shoulder: [108, 214], elbow: [108, 292],
  hip: [168, 366], knee: [168, 456]
} as const;

export const PIVOT_OF: Record<Joint, readonly [number, number]> = {
  neck: PIVOT.neck, waist: PIVOT.waist,
  shoulderL: PIVOT.shoulder, shoulderR: PIVOT.shoulder,
  elbowL: PIVOT.elbow, elbowR: PIVOT.elbow,
  hipL: PIVOT.hip, hipR: PIVOT.hip,
  kneeL: PIVOT.knee, kneeR: PIVOT.knee
};

export const JOINTS = Object.keys(PIVOT_OF) as Joint[];

// Shoulders turn all the way round; the others stop before the parts overlap.
const LIMIT: Partial<Record<Joint, number>> = { neck: 110, waist: 75, elbowL: 155, elbowR: 155, hipL: 170, hipR: 170, kneeL: 155, kneeR: 155 };

export const limit = (joint: Joint, angle: number) => {
  const most = LIMIT[joint] ?? Infinity;
  return Math.max(-most, Math.min(most, angle));
};

export const STRAIGHT: Pose = {
  neck: 0, waist: 0, shoulderL: 8, elbowL: 0, shoulderR: 8, elbowR: 0,
  hipL: 0, kneeL: 0, hipR: 0, kneeR: 0, x: 0, lift: 0, spin: 0
};

const toRadians = Math.PI / 180;

// The same direction as an angle between -180 and 180.
export const shortest = (angle: number) => angle - 360 * Math.round(angle / 360);

// The two limbs that can be pulled by their end, a hand or a foot.
export const LIMBS = {
  handL: { root: 'shoulderL', middle: 'elbowL', upper: 78, lower: 88 },
  handR: { root: 'shoulderR', middle: 'elbowR', upper: 78, lower: 88 },
  footL: { root: 'hipL', middle: 'kneeL', upper: 90, lower: 100 },
  footR: { root: 'hipR', middle: 'kneeR', upper: 90, lower: 100 }
} as const;
export type Limb = keyof typeof LIMBS;

// Angles that bring the end of a limb to (dx, dy), measured from its root. The
// middle joint keeps bending the way it already does.
export function reach(limb: Limb, dx: number, dy: number, middleNow: number): { root: number; middle: number } {
  const { upper, lower } = LIMBS[limb];
  const distance = Math.max(upper + lower * -0.75, Math.min(upper + lower - 0.5, Math.hypot(dx, dy)));
  const arccos = (value: number) => Math.acos(Math.max(-1, Math.min(1, value))) / toRadians;
  const bend = 180 - arccos((upper ** 2 + lower ** 2 - distance ** 2) / (2 * upper * lower));
  const lean = arccos((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance));
  const side = middleNow < 0 ? -1 : 1;
  const direction = Math.atan2(-dx, dy) / toRadians;
  return { root: direction - side * lean, middle: side * bend };
}

// How far the body has to come down for the lower foot to touch the ground.
export function dropToGround(pose: Pose): number {
  const legLength = (hip: number, knee: number) => 90 * Math.cos(hip * toRadians) + 112 * Math.cos((hip + knee) * toRadians);
  const longest = Math.max(legLength(pose.hipL, pose.kneeL), legLength(pose.hipR, pose.kneeR), 20);
  return 202 - longest;
}
