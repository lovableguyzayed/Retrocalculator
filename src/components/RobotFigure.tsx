import React, { useId, useLayoutEffect, useRef } from "react";
import { BASKET, FIGURE, FOREARM, Face, GROUND, HIP, NECK, PARTS, Pose, SHIN, SHOULDER, THIGH, UPPER_ARM, apart, sinking } from "../robotActs";

// The small robot, from head to foot. It asks for the pose of the moment and
// moves there with a little spring, many times a second and without React.
// When it turns to the side, its limbs move together and its face to the front.

interface RobotFigureProps {
  poseAt: (seconds: number, now: Pose) => Pose;
  face: Face;
  isSpeaking?: boolean;
  isResting?: boolean; // out of sight: does not move
  basket?: React.ReactNode; // carried in both hands; the robot then stands beside x
  cart?: React.ReactNode; // on the ground before it; parts with data-wheel turn
  className?: string;
}

const DARK = '#374151';
const LIGHT = '#9ca3af';
const STEP = 0.008; // seconds

const MOUTHS: Record<Face, string> = {
  calm: 'M-9 80q9 6 18 0',
  happy: 'M-12 77h24q-3 11 -12 11t-12 -11z',
  ouch: 'M-14 84q5 -7 9.3 0t9.3 0t9.3 0',
  wide: 'M0 77a5 5 0 1 0 .1 0z'
};

// Held in both hands. Its rim is where the game counts a thing as caught.
export const Basket = (
  <g transform={`translate(0 ${BASKET.rim})`}>
    <ellipse rx={BASKET.width / 2} ry={9} fill="#5b3a17" stroke="#d6a45c" strokeWidth={4} />
    <path d="M-57 2q57 16 114 0l-12 40q-45 10-90 0z" fill="#b97a34" stroke="#7c4a17" strokeWidth={2.5} strokeLinejoin="round" />
    <path d="M-53 16q53 14 106 0M-49 29q49 13 98 0M-37 9l7 35M-13 11l3 36M13 11l-3 36M37 9l-7 35" fill="none" stroke="#7c4a17" strokeWidth={2.5} />
    <path d="M-58 0q58 19 116 0" fill="none" stroke="#e9c07f" strokeWidth={6.5} strokeLinecap="round" />
  </g>
);

const Arm: React.FC<{ side: 'L' | 'R'; metal: string }> = ({ side, metal }) => (
  <g data-part={`arm${side}`}>
    <rect x={-6.5} y={0} width={13} height={UPPER_ARM} rx={4} fill={metal} stroke={DARK} strokeWidth={2} />
    <circle r={10} fill={metal} stroke={DARK} strokeWidth={2.5} />
    <circle r={4.5} fill="#d1d5db" />
    <g data-part={`fore${side}`}>
      <rect x={-5.5} y={0} width={11} height={FOREARM - 12} rx={3} fill={metal} stroke={DARK} strokeWidth={2} />
      <circle r={7.5} fill={LIGHT} stroke="#4b5563" strokeWidth={2.5} />
      <path d={`M-5 ${FOREARM - 5}q-8 7 -2 15M5 ${FOREARM - 5}q8 7 2 15`} fill="none" stroke={LIGHT} strokeWidth={4.5} strokeLinecap="round" />
      <rect x={-9} y={FOREARM - 14} width={18} height={11} rx={4} fill={DARK} stroke="#6b7280" strokeWidth={1.5} />
    </g>
  </g>
);

const Leg: React.FC<{ side: 'L' | 'R'; metal: string }> = ({ side, metal }) => (
  <g data-part={`leg${side}`}>
    <rect x={-7} y={-2} width={14} height={THIGH + 2} rx={4} fill={metal} stroke={DARK} strokeWidth={2} />
    <g data-part={`shin${side}`}>
      <rect x={-6.5} y={0} width={13} height={SHIN - 10} fill={metal} stroke={DARK} strokeWidth={2} />
      <circle r={8.5} fill={LIGHT} stroke="#4b5563" strokeWidth={2.5} />
      <g data-foot>
        <rect x={-15} y={SHIN - 14} width={30} height={14} rx={5.5} fill={DARK} stroke="#6b7280" strokeWidth={2} />
        <path d={`M-9 ${SHIN - 6}h18`} stroke="#6b7280" strokeWidth={2.5} strokeLinecap="round" />
      </g>
    </g>
  </g>
);

const RobotFigure: React.FC<RobotFigureProps> = ({ poseAt, face, isSpeaking = false, isResting = false, basket, cart, className = '' }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const id = useId();
  const metal = `url(#${id}metal)`;
  const latest = useRef(poseAt);
  latest.current = poseAt;
  const hasBasket = Boolean(basket);

  useLayoutEffect(() => {
    if (isResting) return;
    const svg = svgRef.current!;
    const all = (selector: string) => [...svg.querySelectorAll(selector)];
    const [figure, body, chest, head, screen, earL, earR, eyes, shadow, held, pushed] =
      ['figure', 'body', 'chest', 'head', 'screen', 'earL', 'earR', 'eyes', 'shadow', 'held', 'pushed'].map(name => all(`[data-part="${name}"]`));
    const limbs = (['armL', 'armR', 'legL', 'legR', 'foreL', 'foreR', 'shinL', 'shinR'] as const).map(name => [name, all(`[data-part="${name}"]`)] as const);
    const feet = all('[data-foot]');
    const wheels = all('[data-wheel]');
    const [farArm] = all('[data-far]');
    const [nearArm] = all('[data-near]');
    const set = (elements: Element[], transform: string) => elements.forEach(element => element.setAttribute('transform', transform));
    const n = (value: number) => value.toFixed(2);

    const seconds = () => performance.now() / 1000;
    let before = seconds();
    const start = before;
    const now = latest.current(before, {} as Pose);
    let direction = now.turn < 0 ? -1 : 1;
    const speed = Object.fromEntries(PARTS.map(part => [part, 0])) as unknown as Pose;

    // Drawing costs a phone more than thinking. At rest most frames would change
    // less than anybody can see, and are left out.
    const drawn = { ...now, isBlinking: false };
    const isBlinking = (time: number) => (time - start) % 3.7 < 0.12;
    const looksDifferent = (time: number) =>
      isBlinking(time) !== drawn.isBlinking ||
      svg.querySelector('[data-bar]') !== null ||
      PARTS.some(part => Math.abs(now[part] - drawn[part]) > (part === 'turn' || part === 'back' || part === 'size' ? 0.004 : 0.25));

    const draw = (time: number) => {
      Object.assign(drawn, now, { isBlinking: isBlinking(time) });
      // Turned to the left it is drawn as in a mirror. That swaps its hands, so
      // swaying a little to and fro must not do it.
      if (now.turn * direction < (hasBasket ? 0 : -0.15)) direction = -direction;
      const side = Math.min(1, Math.max(0, now.turn * direction));
      const around = Math.cos((now.spin * Math.PI) / 180);
      const width = direction * (Math.sign(around) || 1) * Math.max(0.06, Math.abs(around));
      const scale = now.size * (1 - 0.13 * now.back);
      const ground = GROUND - 10 * now.back;
      const x = 100 + now.x - (hasBasket ? BASKET.x * now.turn : 0);

      set(figure, `translate(${n(x)} ${n(ground + sinking(now) * scale)}) scale(${n(scale * width)} ${n(scale)}) rotate(${n(now.flip)} 0 -100) translate(-100 ${-GROUND})`);
      set(shadow, `translate(${n(x)} ${ground}) scale(${n(scale * (1 - now.lift / 90))})`);
      set(body, `rotate(${n(now.lean)} 100 ${HIP.y})`);
      set(chest, `translate(${n(100 + 9 * side)} 0) scale(${n(1 - 0.2 * side)} 1)`);
      set(head, `translate(0 ${n(now.nod)}) rotate(${n(now.head)} 100 ${NECK})`);
      set(screen, `translate(${n(100 + 17 * side)} 0) scale(${n(1 - 0.16 * side)} 1)`);
      set(earL, `translate(${n(48 + 14 * side)} 0)`);
      set(earR, `translate(${n(152 - 14 * side)} 0)`);
      set(held, `rotate(${n(-now.lean)} 100 ${HIP.y}) translate(${n(100 + BASKET.x * side)} ${n(-sinking(now))})`);
      for (const [name, element] of limbs) {
        const angle = n(-now[name]);
        const sign = name.endsWith('L') ? -1 : 1;
        if (name.startsWith('arm')) set(element, `translate(${n(100 + sign * apart(SHOULDER.apart, side))} ${SHOULDER.y}) rotate(${angle})`);
        else if (name.startsWith('leg')) set(element, `translate(${n(100 + sign * apart(HIP.apart, side))} ${HIP.y}) rotate(${angle})`);
        else set(element, `translate(0 ${name.startsWith('fore') ? UPPER_ARM : THIGH}) rotate(${angle})`);
      }
      set(feet, `translate(${n(5 * side)} 0)`);
      farArm.setAttribute('display', side > 0.5 ? 'inline' : 'none');
      nearArm.setAttribute('display', side > 0.5 ? 'none' : 'inline');
      set(pushed, `translate(${n(now.x)} 0)`);
      wheels.forEach(wheel => set([wheel], `rotate(${n((now.x / Number(wheel.getAttribute('data-wheel'))) * (180 / Math.PI))})`));

      const blink = drawn.isBlinking ? 0.12 : 1;
      set(eyes, `translate(0 ${n(62 * (1 - blink))}) scale(1 ${blink})`);
      all('[data-bar]').forEach((bar, i) => {
        const height = 5 + 10 * Math.abs(Math.sin(time * (11 + i * 2.3) + i));
        bar.setAttribute('height', n(height));
        bar.setAttribute('y', n(82 - height / 2));
      });
    };

    let frame = requestAnimationFrame(function tick() {
      const time = seconds();
      const target = latest.current(time, now);
      const passed = Math.min(0.1, time - before);
      before = time;
      const steps = Math.ceil(passed / STEP);
      for (let i = 0; i < steps; i++) {
        for (const part of PARTS) {
          const [pull, brake] = part === 'back' ? [130, 21] : [900, 46]; // steps back softly
          speed[part] += ((target[part] - now[part]) * pull - speed[part] * brake) * (passed / steps);
          now[part] += speed[part] * (passed / steps);
        }
      }
      // Whole turns are not undone by turning back.
      for (const part of ['spin', 'flip'] as const) {
        const rounds = Math.round((now[part] - target[part]) / 360) * 360;
        now[part] -= rounds;
      }
      if (looksDifferent(time)) draw(time);
      frame = requestAnimationFrame(tick);
    });
    draw(before);
    return () => cancelAnimationFrame(frame);
  }, [isResting, hasBasket]);

  const wide = face === 'wide';
  return (
    <svg ref={svgRef} aria-hidden="true" viewBox={`0 0 ${FIGURE.width} ${FIGURE.height}`} preserveAspectRatio="xMidYMax meet" className={`overflow-visible ${className}`}>
      <defs>
        <linearGradient id={`${id}metal`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b6bcc8" />
          <stop offset="1" stopColor="#5b6472" />
        </linearGradient>
        <linearGradient id={`${id}chest`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7f9be6" />
          <stop offset="0.5" stopColor="#1d4ed8" />
          <stop offset="1" stopColor="#0b2a9c" />
        </linearGradient>
      </defs>

      <ellipse data-part="shadow" rx={42} ry={5} fill="#000" opacity={0.45} />

      <g data-part="figure">
        {/* The far side first. Seen from the front, both arms are before the body. */}
        <Leg side="R" metal={metal} />
        <g data-part="body" data-far>
          <Arm side="R" metal={metal} />
        </g>
        <Leg side="L" metal={metal} />
        <g data-part="body">
          <rect x={76} y={158} width={48} height={18} rx={7} fill="#4b5563" stroke={DARK} strokeWidth={2} />
          <g data-part="chest">
            <rect x={-34} y={112} width={68} height={52} rx={12} fill={`url(#${id}chest)`} stroke="#6b7280" strokeWidth={3} />
            <circle cy={133} r={13} fill="#3b82f6" stroke="#4b5563" strokeWidth={3} />
            <path d="M3 124l-9 11h6l-3 8 9-11h-6z" fill="#fff" />
            <rect x={-22} y={152} width={11} height={5} rx={1.5} fill="#ef4444" />
            <rect x={-5.5} y={152} width={11} height={5} rx={1.5} fill="#eab308" />
            <rect x={11} y={152} width={11} height={5} rx={1.5} fill="#22c55e" />
          </g>
          <g data-part="head">
            <rect x={89} y={98} width={22} height={16} fill="#4b5563" stroke={DARK} strokeWidth={2} />
            <path d="M100 38V22" stroke="#6b7280" strokeWidth={4} />
            <circle cx={100} cy={18} r={6.5} fill="#ef4444" stroke="#b91c1c" strokeWidth={2} />
            <g data-part="earL"><rect x={-7} y={54} width={12} height={24} rx={4} fill="#4b5563" stroke="#6b7280" strokeWidth={2} /></g>
            <g data-part="earR"><rect x={-5} y={54} width={12} height={24} rx={4} fill="#4b5563" stroke="#6b7280" strokeWidth={2} /></g>
            <rect x={52} y={36} width={96} height={66} rx={13} fill={metal} stroke="#4b5563" strokeWidth={3} />
            <g data-part="screen">
              <rect x={-38} y={44} width={76} height={50} rx={9} fill="#05060d" stroke={DARK} strokeWidth={3} />
              <g data-part="eyes">
                {face === 'happy' && <path d="M-26 66q8-13 16 0M10 66q8-13 16 0" fill="none" stroke="#EFEFBB" strokeWidth={5} strokeLinecap="round" />}
                {face === 'ouch' && <path d="M-25 54l13 7-13 7M25 54l-13 7 13 7" fill="none" stroke="#f87171" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />}
                {(face === 'calm' || wide) && [-18, 18].map(x => (
                  <g key={x}>
                    <circle cx={x} cy={62} r={wide ? 11 : 8.5} fill="#EFEFBB" />
                    {wide && <circle cx={x} cy={62} r={4} fill="#05060d" />}
                    <circle cx={x + 3} cy={59} r={2} fill="#fff" />
                  </g>
                ))}
              </g>
              {isSpeaking && [-14, -7, 0, 7, 14].map(x => <rect key={x} data-bar x={x - 2} width={4} rx={2} fill="#EFEFBB" />)}
              {!isSpeaking && <path d={MOUTHS[face]} fill={face === 'happy' ? '#EFEFBB' : 'none'} stroke="#EFEFBB" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />}
            </g>
          </g>
          {basket && <g data-part="held">{basket}</g>}
          <g data-near><Arm side="R" metal={metal} /></g>
          <Arm side="L" metal={metal} />
        </g>
      </g>
      {cart && <g data-part="pushed">{cart}</g>}
    </svg>
  );
};

// The game draws itself anew on every frame; the robot need not be.
export default React.memo(RobotFigure);
