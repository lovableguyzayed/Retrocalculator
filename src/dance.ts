import { Pose, STRAIGHT } from "./robotPose";

// The robot's dance: moves of eight beats, one pose a beat, and the music to
// them. Everything is made here, so no sound files are needed.

export const BEAT = 0.48; // seconds; 125 beats a minute
export const BEATS_IN_MOVE = 8;

type Step = Partial<Pose>; // joints left out are straight

const full = (step: Step): Pose => ({ ...STRAIGHT, ...step });

const mirror = (pose: Pose): Pose => ({
  ...pose,
  shoulderL: pose.shoulderR, shoulderR: pose.shoulderL,
  elbowL: pose.elbowR, elbowR: pose.elbowL,
  hipL: pose.hipR, hipR: pose.hipL,
  kneeL: pose.kneeR, kneeR: pose.kneeL,
  neck: -pose.neck, waist: -pose.waist, x: -pose.x
});

const swap = (step: Step): Pose[] => [full(step), mirror(full(step))];
const both = (shoulder: number, elbow: number, rest: Step = {}): Step => ({ shoulderL: shoulder, shoulderR: shoulder, elbowL: elbow, elbowR: elbow, ...rest });
const squat = (depth: number): Step => ({ hipL: depth, hipR: depth, kneeL: -depth * 1.2, kneeR: -depth * 1.2 });

const MOVES: Pose[][] = [
  // Robot: arms at right angles, one up and one down
  swap({ shoulderL: 90, elbowL: 90, shoulderR: 90, elbowR: -90, neck: 14, waist: -6, x: -12 }),
  // Bhangra: hands up, one knee up on every beat
  swap(both(150, 22, { hipL: 52, kneeL: -95, lift: 16, neck: -10, waist: 7 })),
  // Disco: point up, then down across
  swap({ shoulderL: 148, elbowL: 0, shoulderR: 32, elbowR: -62, waist: 14, neck: -12, hipR: 14, x: 14 }),
  // Down and up
  [both(92, 30, squat(48)), both(172, 6, { lift: 26 })].map(full),
  // A wave that runs from one hand to the other
  [
    { shoulderL: 122, elbowL: -40, shoulderR: 62, elbowR: 24, waist: 6 },
    { shoulderL: 92, elbowL: 42, shoulderR: 92, elbowR: 0, neck: 12 },
    { shoulderL: 62, elbowL: 24, shoulderR: 122, elbowR: -40, waist: -6 },
    { shoulderL: 92, elbowL: 0, shoulderR: 92, elbowR: 42, neck: -12 }
  ].map(full),
  // Kicks to the side
  swap({ hipL: 62, kneeL: 4, shoulderL: 40, elbowL: 60, shoulderR: 112, elbowR: 30, waist: 10, x: 16 }),
  // Turning around with a jump
  [both(165, 10, { spin: 180, lift: 22 }), both(70, 50, { spin: 360, ...squat(24) })].map(full)
];

// The pose for a beat of the dance. Turns add up, so the robot keeps going
// round in the same direction.
export function stepAt(moves: number[], beat: number): Pose {
  const move = MOVES[moves[Math.floor(beat / BEATS_IN_MOVE) % moves.length]];
  const step = move[beat % move.length];
  return step.spin ? { ...step, spin: step.spin + 360 * Math.floor((beat % BEATS_IN_MOVE) / move.length) } : step;
}

// Starts with the robot move; the others follow in a new order each time.
export function newRoutine(): number[] {
  const others = MOVES.map((_, i) => i).slice(1);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [0, ...others];
}

const NOTE = (semitonesFromA: number) => 220 * 2 ** (semitonesFromA / 12);
const BASS = [0, 0, 12, 0, -4, -4, 8, -4, -7, -7, 5, -7, -2, -2, 10, -2];
const TUNE = [12, null, 15, 12, 19, null, 15, null, 12, 15, 17, 15, 12, null, 10, null];

// Plays the eighth note with this number at the given time.
export function playEighth(audio: AudioContext, out: AudioNode, eighth: number, when: number): void {
  const tone = (type: OscillatorType, from: number, to: number, length: number, volume: number) => {
    const source = audio.createOscillator();
    const gain = audio.createGain();
    source.type = type;
    source.frequency.setValueAtTime(from, when);
    source.frequency.exponentialRampToValueAtTime(to, when + length);
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + length);
    source.connect(gain).connect(out);
    source.start(when);
    source.stop(when + length);
  };
  const place = eighth % 16;
  if (place % 2 === 0) tone('sine', 150, 42, 0.18, 0.5); // drum
  else tone('square', 7000, 5000, 0.03, 0.03); // hat
  if (place % 4 === 2) tone('triangle', 420, 160, 0.12, 0.3); // clap
  const bass = NOTE(BASS[place] - 24);
  tone('sawtooth', bass, bass, 0.2, 0.12);
  const note = TUNE[place];
  if (note !== null) tone('square', NOTE(note), NOTE(note), 0.18, 0.06);
}
