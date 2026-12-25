import React, { useEffect, useRef, useState } from "react";
import RobotFigure from "./RobotFigure";
import { useBackButton } from "../backButton";
import { FIGURE, Pose, actAt, push } from "../robotActs";

// The opening of the app: the robot pushes a cart full of goods in, stops and
// waves. The calculator is ready underneath, and a touch goes there at once.

interface OpeningProps {
  title: string;
  skipLabel: string;
  onDone: () => void;
}

// Seconds
const WALK = 1.7;
const STAY = 1.0;
const FADE = 0.25;

const HEIGHT_REM = 14;
const ASIDE_REM = 6; // the drawing is as wide as the robot; the cart stands out to the right
const CART_END = 324; // in units of the drawing
const STRIDE = 105; // units for two steps

// While the app is starting, the phone is busy and Android still shows its icon.
// The robot sets off when that is over: once so many pictures in a row came
// without a long gap, or at the latest after this time.
const STEADY_PICTURES = 8;
const LONG_GAP = 60; // milliseconds
const LONGEST_WAIT = 2500; // milliseconds

// Walks steadily, and slows down over the last part of the way.
function way(time: number): number {
  const done = Math.min(1, time / WALK);
  const slow = 0.3;
  const speed = 1 / (1 - slow / 2);
  return done < 1 - slow ? speed * done : 1 - (speed * (1 - done) ** 2) / (2 * slow);
}

const WHEEL = 17;
const Wheel: React.FC<{ x: number }> = ({ x }) => (
  <g transform={`translate(${x} ${228 - WHEEL})`}>
    <g data-wheel={WHEEL}>
      <circle r={WHEEL - 2} fill="#1f2937" stroke="#9ca3af" strokeWidth={4} />
      <path d="M-13 0h26M0-13v26M-9-9l18 18M9-9l-18 18" stroke="#9ca3af" strokeWidth={2} />
      <circle r={4} fill="#EFEFBB" />
    </g>
  </g>
);

const Apple: React.FC<{ x: number; y: number; color?: string }> = ({ x, y, color = '#ef4444' }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={12} fill={color} />
    <circle cx={-4} cy={-4} r={3} fill="#fff" opacity={0.5} />
    <path d="M0-11q1-6 6-7" fill="none" stroke="#4ade80" strokeWidth={3} strokeLinecap="round" />
  </g>
);

// A thela: the hand cart of a fruit seller.
const Cart = (
  <g>
    <ellipse cx={248} cy={229} rx={78} ry={5} fill="#000" opacity={0.45} />
    {/* goods */}
    <Apple x={200} y={148} />
    <Apple x={222} y={146} color="#f97316" />
    <Apple x={211} y={130} />
    <Apple x={244} y={148} color="#facc15" />
    <Apple x={233} y={129} color="#facc15" />
    <path d="M268 160c-8-26 0-42 6-46h32c6 4 14 20 6 46z" fill="#d6b88a" stroke="#8b6b3e" strokeWidth={2.5} />
    <path d="M272 114q18 8 36 0l4-12q-22 8-44 0z" fill="#c9a673" stroke="#8b6b3e" strokeWidth={2.5} strokeLinejoin="round" />
    <text x={290} y={150} textAnchor="middle" fontSize={26} fontWeight={900} fill="#5b4320">₹</text>
    {/* cart */}
    <path d="M151 134h12l16 34" fill="none" stroke="#9ca3af" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M200 176v26M296 176v26" stroke="#6b7280" strokeWidth={6} />
    <rect x={172} y={158} width={152} height={22} rx={4} fill="#b45309" stroke="#78350f" strokeWidth={3} />
    <path d="M178 169h140" stroke="#78350f" strokeWidth={2} />
    <Wheel x={200} />
    <Wheel x={296} />
  </g>
);

const Opening: React.FC<OpeningProps> = ({ title, skipLabel, onDone }) => {
  const [hasArrived, setHasArrived] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isWalking, setIsWalking] = useState(false);
  const start = useRef(0);

  useBackButton(onDone);

  useEffect(() => {
    const mounted = performance.now();
    let before = mounted;
    let steady = 0;
    let frame = requestAnimationFrame(function look() {
      const now = performance.now();
      steady = document.readyState === 'complete' && now - before < LONG_GAP ? steady + 1 : 0;
      before = now;
      if (steady >= STEADY_PICTURES || now - mounted > LONGEST_WAIT) setIsWalking(true);
      else frame = requestAnimationFrame(look);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!isWalking) return;
    const timers = [
      setTimeout(() => setHasArrived(true), WALK * 1000),
      setTimeout(() => setIsLeaving(true), (WALK + STAY) * 1000),
      setTimeout(onDone, (WALK + STAY + FADE) * 1000)
    ];
    return () => timers.forEach(clearTimeout);
  }, [isWalking]);

  // Where it starts, in units of the drawing: at first only the end of the cart
  // is on the screen.
  const from = useRef(0);
  const comesFrom = () => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const unit = (HEIGHT_REM * rem) / FIGURE.height;
    return FIGURE.width / 2 + (ASIDE_REM * rem - window.innerWidth / 2) / unit - CART_END + 25;
  };

  const poseAt = (seconds: number): Pose => {
    if (!from.current) from.current = comesFrom();
    if (!isWalking) return push(0, from.current - 40);
    start.current ||= seconds;
    const time = seconds - start.current;
    const x = from.current * (1 - way(time));
    if (time < WALK) return push((x / STRIDE) * 2 * Math.PI, x);
    return { ...actAt('wave', time - WALK, true), back: 0 };
  };

  return (
    <button
      data-opening
      aria-label={skipLabel}
      onClick={onDone}
      className={`fixed inset-0 z-[60] w-full bg-bg-dark overflow-hidden flex flex-col items-center justify-center transition-opacity ${isLeaving ? 'opacity-0' : ''}`}
      style={{ transitionDuration: `${FADE}s` }}
    >
      <span className={`text-accent text-3xl font-black px-4 mb-6 transition-all duration-300 ${hasArrived ? '' : 'opacity-0 translate-y-3'}`}>{title}</span>
      <span className="block" style={{ height: `${HEIGHT_REM}rem`, aspectRatio: `${FIGURE.width}/${FIGURE.height}`, transform: `translateX(-${ASIDE_REM}rem)` }}>
        <RobotFigure poseAt={poseAt} face="happy" cart={Cart} className="h-full w-full" />
      </span>
      <span aria-hidden="true" className="block w-full h-0.5 bg-primary/60"></span>
    </button>
  );
};

export default Opening;
