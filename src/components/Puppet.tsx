import React from "react";
import { PIVOT } from "../robotPose";

// The full-size robot, drawn so that every joint can turn: each group with a
// data-joint is rotated around its pivot by RobotRoom, many times a second and
// without going through React. data-grab names what a finger there takes hold of.

export type Face = 'calm' | 'happy' | 'ouch' | 'listening';

interface PuppetProps {
  face: Face;
}

const METAL = 'url(#metal)';
const DARK = '#374151';
const LIGHT = '#9ca3af';

const Arm: React.FC<{ side: 'L' | 'R' }> = ({ side }) => {
  const [x, y] = PIVOT.shoulder;
  const [, elbow] = PIVOT.elbow;
  return (
    <g data-joint={`shoulder${side}`}>
      <g data-grab={`shoulder${side}`}>
        <rect x={x - 26} y={y - 26} width={52} height={90} fill="transparent" />
        <rect x={x - 13} y={y} width={26} height={78} rx={8} fill={METAL} stroke={DARK} strokeWidth={3} />
        <path d={`M${x - 12} ${y + 40}h24M${x - 12} ${y + 48}h24`} stroke="#0004" strokeWidth={3} />
        <circle cx={x} cy={y} r={22} fill={METAL} stroke={DARK} strokeWidth={4} />
        <circle cx={x} cy={y} r={11} fill="#d1d5db" stroke="#6b7280" strokeWidth={2} />
      </g>
      <g data-joint={`elbow${side}`}>
        <g data-grab={`elbow${side}`}>
          <rect x={x - 26} y={elbow - 18} width={52} height={76} fill="transparent" />
          <rect x={x - 11} y={elbow} width={22} height={66} rx={6} fill={METAL} stroke={DARK} strokeWidth={3} />
          <circle cx={x} cy={elbow} r={17} fill={LIGHT} stroke="#4b5563" strokeWidth={4} />
          <circle cx={x} cy={elbow} r={7} fill="#4b5563" />
        </g>
        <g data-grab={`hand${side}`}>
          <circle cx={x} cy={elbow + 86} r={34} fill="transparent" />
          <path d={`M${x - 11} ${elbow + 78}q-16 14 -5 34M${x + 11} ${elbow + 78}q16 14 5 34`} fill="none" stroke={LIGHT} strokeWidth={9} strokeLinecap="round" />
          <rect x={x - 18} y={elbow + 60} width={36} height={24} rx={8} fill={DARK} stroke="#6b7280" strokeWidth={3} />
        </g>
      </g>
    </g>
  );
};

const Leg: React.FC<{ side: 'L' | 'R' }> = ({ side }) => {
  const [x, y] = PIVOT.hip;
  const [, knee] = PIVOT.knee;
  return (
    <g data-joint={`hip${side}`}>
      <g data-grab={`hip${side}`}>
        <rect x={x - 27} y={y - 6} width={54} height={84} fill="transparent" />
        <rect x={x - 14} y={y - 6} width={28} height={96} rx={8} fill={METAL} stroke={DARK} strokeWidth={3} />
      </g>
      <g data-joint={`knee${side}`}>
        <g data-grab={`knee${side}`}>
          <rect x={x - 27} y={knee - 18} width={54} height={90} fill="transparent" />
          <rect x={x - 13} y={knee} width={26} height={88} fill={METAL} stroke={DARK} strokeWidth={3} />
          <circle cx={x} cy={knee} r={19} fill={LIGHT} stroke="#4b5563" strokeWidth={4} />
          <circle cx={x} cy={knee} r={8} fill="#4b5563" />
        </g>
        <g data-grab={`foot${side}`}>
          <rect x={x - 38} y={knee + 72} width={76} height={52} fill="transparent" />
          <rect x={x - 28} y={knee + 82} width={56} height={30} rx={9} fill={DARK} stroke="#6b7280" strokeWidth={3} />
          <path d={`M${x - 17} ${knee + 98}h34`} stroke="#6b7280" strokeWidth={6} strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
};

// The part of the drawing that always has to fit: the robot with its arms down.
export const VIEW = { left: -25, top: -10, width: 450, height: 600 };

const MIRROR = 'translate(400 0) scale(-1 1)';

const Puppet = React.forwardRef<SVGSVGElement, PuppetProps>(({ face }, ref) => {
  const eye = face === 'listening' ? '#4ade80' : '#EFEFBB';
  return (
    <svg ref={ref} aria-hidden="true" viewBox={`${VIEW.left} ${VIEW.top} ${VIEW.width} ${VIEW.height}`} className="w-full h-full overflow-visible touch-none">
      <defs>
        <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9ca3af" />
          <stop offset="1" stopColor="#4b5563" />
        </linearGradient>
        <linearGradient id="chest" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6B88D3" />
          <stop offset="0.5" stopColor="#1d4ed8" />
          <stop offset="1" stopColor="#00008B" />
        </linearGradient>
      </defs>

      <ellipse data-shadow cx={200} cy={572} rx={110} ry={11} fill="#000" opacity={0.45} />

      <g data-body>
        <Leg side="L" />
        <g transform={MIRROR}><Leg side="R" /></g>
        <rect x={140} y={334} width={120} height={36} rx={14} fill="#4b5563" stroke={DARK} strokeWidth={4} />

        <g data-joint="waist">
          <g data-grab="waist">
            <rect x={176} y={164} width={48} height={30} fill={DARK} stroke="#4b5563" strokeWidth={3} />
            <rect x={122} y={186} width={156} height={152} rx={24} fill="url(#chest)" stroke="#6b7280" strokeWidth={5} />
            <rect x={143} y={202} width={114} height={92} rx={12} fill="#0003" stroke="#fff2" />
            <circle cx={200} cy={233} r={25} fill="#3b82f6" stroke="#4b5563" strokeWidth={5} />
            <path d="M205 216l-15 20h10l-5 15 15-20h-10z" fill="#fff" />
            <path d="M160 272h80M160 283h80" stroke="#1f2937" strokeWidth={5} strokeLinecap="round" />
            <rect x={146} y={306} width={26} height={14} rx={4} fill="#ef4444" />
            <rect x={187} y={306} width={26} height={14} rx={4} fill="#eab308" />
            <rect x={228} y={306} width={26} height={14} rx={4} fill="#22c55e" />
          </g>

          <Arm side="L" />
          <g transform={MIRROR}><Arm side="R" /></g>

          <g data-joint="neck">
            <g data-grab="neck">
              <rect x={118} y={0} width={164} height={170} fill="transparent" />
              <path d="M200 16v36" stroke="#6b7280" strokeWidth={6} />
              <circle cx={200} cy={12} r={9} fill="#ef4444" stroke="#b91c1c" strokeWidth={3} />
              <rect x={180} y={46} width={40} height={8} rx={4} fill="#4b5563" />
              <rect x={117} y={84} width={18} height={44} rx={7} fill="#4b5563" stroke="#6b7280" strokeWidth={3} />
              <rect x={265} y={84} width={18} height={44} rx={7} fill="#4b5563" stroke="#6b7280" strokeWidth={3} />
              <rect x={130} y={52} width={140} height={114} rx={18} fill={METAL} stroke="#4b5563" strokeWidth={5} />
              <rect x={145} y={66} width={110} height={84} rx={13} fill="#000" stroke={DARK} strokeWidth={5} />
              {face === 'happy' && <path d="M163 102q12 -18 24 0M213 102q12 -18 24 0" fill="none" stroke={eye} strokeWidth={7} strokeLinecap="round" />}
              {face === 'ouch' && <path d="M164 86l20 10l-20 10M236 86l-20 10l20 10" fill="none" stroke="#fca5a5" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />}
              {(face === 'calm' || face === 'listening') && [175, 225].map(cx => (
                <g key={cx}>
                  <circle cx={cx} cy={95} r={14} fill={eye} />
                  <circle cx={cx + 5} cy={90} r={4} fill="#fff" />
                </g>
              ))}
              {[0, 1, 2, 3, 4].map(i => (
                <rect key={i} data-mouth={i} x={176 + i * 11} y={122} width={5} height={12} rx={2.5} fill={eye} />
              ))}
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
});

export default React.memo(Puppet);
