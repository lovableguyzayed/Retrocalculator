import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Puppet, { Face, VIEW } from "./Puppet";
import { useBackButton } from "../backButton";
import { BEAT, newRoutine, playEighth, stepAt } from "../dance";
import type { Words } from "../language";
import { Joint, JOINTS, LIMBS, Limb, PIVOT_OF, Part, Pose, STRAIGHT, dropToGround, limit, reach, shortest } from "../robotPose";
import { Echo, EchoPhase, startEcho } from "../robotVoice";

// The robot full size: it dances, can be bent at every joint, and repeats in its
// own voice what it hears. It lies over the calculator, which stays as it was.

interface RobotRoomProps {
  t: Words;
  isSoundOn: boolean;
  onSwitchSound: () => void;
  onClose: () => void;
}

type Mode = 'still' | 'dance' | 'talk';
type Problem = 'sound-off' | 'refused' | 'no-microphone' | null;

interface Grab {
  pointer: number;
  what: Joint | Limb;
  offset: number; // between the finger's direction and the joint's angle
}

const PARTS = Object.keys(STRAIGHT) as Part[];
const DANCE_WIDTH = 620; // with the arms spread, in units of the drawing
const now = () => performance.now() / 1000;

const RobotRoom: React.FC<RobotRoomProps> = ({ t, isSoundOn, onSwitchSound, onClose }) => {
  const [mode, setMode] = useState<Mode>('still');
  const [echoPhase, setEchoPhase] = useState<EchoPhase | 'asking'>('asking');
  const [problem, setProblem] = useState<Problem>(null);
  const [isTwisted, setIsTwisted] = useState(false);
  const [isHolding, setIsHolding] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const pose = useRef<Pose>({ ...STRAIGHT });
  const speed = useRef<Pose>(Object.fromEntries(PARTS.map(part => [part, 0])) as Pose);
  const kept = useRef<Pose>({ ...STRAIGHT }); // the way the user bent it
  const grabs = useRef<Grab[]>([]);
  const echo = useRef<Echo | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  useBackButton(onClose);

  // Made on the first press: phones allow sound only after a touch.
  const audio = () => {
    audioRef.current ??= new AudioContext();
    if (audioRef.current.state === 'suspended') audioRef.current.resume();
    return audioRef.current;
  };

  useEffect(() => () => {
    audioRef.current?.close();
  }, []);

  // Nothing keeps playing or listening when the app is not in front.
  useEffect(() => {
    const rest = () => setMode(current => (current === 'talk' && !echo.current ? current : 'still'));
    document.addEventListener('visibilitychange', rest);
    document.addEventListener('pause', rest); // Cordova's own signal
    return () => {
      document.removeEventListener('visibilitychange', rest);
      document.removeEventListener('pause', rest);
    };
  }, []);

  // The microphone is open only while this mode is on.
  useEffect(() => {
    if (mode !== 'talk') return;
    let isOver = false;
    setEchoPhase('asking');
    startEcho(audio(), phase => { if (!isOver) setEchoPhase(phase); })
      .then(started => {
        if (isOver) {
          started.close();
        } else if (document.hidden) {
          started.close();
          setMode('still');
        } else {
          echo.current = started;
        }
      })
      .catch(error => {
        if (isOver) return;
        setProblem(error?.name === 'NotAllowedError' ? 'refused' : 'no-microphone');
        setMode('still');
      });
    return () => {
      isOver = true;
      echo.current?.close();
      echo.current = null;
    };
  }, [mode]);

  // Where the pose goes at this moment, if nobody is holding the robot.
  const scene = useRef<(time: number) => Pose>(() => kept.current);
  const routine = useRef({ start: 0, moves: [0], eighth: 0 });

  scene.current = (time) => {
    if (mode === 'dance') {
      const { start, moves } = routine.current;
      const beat = Math.max(0, Math.floor((time - start) / BEAT));
      return stepAt(moves, beat);
    }
    if (mode === 'talk' && echoPhase === 'hearing') {
      return { ...kept.current, shoulderR: 124, elbowR: 98, neck: 12 }; // a hand to its ear
    }
    if (mode === 'talk' && echoPhase === 'speaking') {
      const level = echo.current?.level() ?? 0;
      const sway = Math.sin(time * 5);
      return { ...kept.current, neck: sway * 7, shoulderL: 28 + level * 45, elbowL: 40, shoulderR: 28 + level * 45, elbowR: 40, lift: level * 7 };
    }
    return kept.current;
  };

  const soundOn = useRef(isSoundOn);
  soundOn.current = isSoundOn;

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const find = (name: string) => svg.querySelector<SVGGElement>(`[${name}]`)!;
    const joints = JOINTS.map(joint => [joint, find(`data-joint="${joint}"`)] as const);
    const mouth = [...svg.querySelectorAll('[data-mouth]')];
    const body = find('data-body');
    const shadow = find('data-shadow');

    const draw = () => {
      const p = pose.current;
      for (const [joint, element] of joints) {
        const [x, y] = PIVOT_OF[joint];
        element.setAttribute('transform', `rotate(${p[joint].toFixed(2)} ${x} ${y})`);
      }
      const turn = Math.cos((p.spin * Math.PI) / 180);
      const width = Math.sign(turn || 1) * Math.max(0.08, Math.abs(turn));
      const y = dropToGround(p) - Math.max(0, p.lift);
      body.setAttribute('transform', `translate(${(200 + p.x - 200 * width).toFixed(2)} ${y.toFixed(2)}) scale(${width.toFixed(3)} 1)`);
      shadow.setAttribute('transform', `translate(${p.x.toFixed(2)} 0)`);
      const level = echo.current?.level() ?? 0;
      mouth.forEach((bar, i) => {
        const height = 6 + level * (i === 2 ? 26 : i % 2 ? 19 : 11);
        bar.setAttribute('height', height.toFixed(1));
        bar.setAttribute('y', (128 - height / 2).toFixed(1));
      });
    };

    const isHeld = (part: Part) => grabs.current.some(({ what }) =>
      what in LIMBS ? LIMBS[what as Limb].root === part || LIMBS[what as Limb].middle === part : what === part);

    let before = now();
    const tick = () => {
      const time = now();
      // Joints swing to their place like springs, in small steps so that they
      // stay calm on a slow phone.
      const target = scene.current(time);
      const passed = Math.min(0.1, time - before);
      before = time;
      const steps = Math.ceil(passed / 0.012);
      for (let step = 0; step < steps; step++) {
        const dt = passed / steps;
        for (const part of PARTS) {
          if (isHeld(part)) {
            speed.current[part] = 0;
            continue;
          }
          speed.current[part] += ((target[part] - pose.current[part]) * 210 - speed.current[part] * 17) * dt;
          pose.current[part] += speed.current[part] * dt;
        }
      }
      draw();
      frame = requestAnimationFrame(tick);
    };
    draw();
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // The music is planned a moment ahead, so that a slow frame is not heard.
  useEffect(() => {
    if (mode !== 'dance') return;
    const context = audio();
    const out = context.createGain();
    out.gain.value = 0.5;
    out.connect(context.destination);
    const music = routine.current;
    const timer = setInterval(() => {
      const ahead = now() + 0.25;
      for (;;) {
        const when = music.start + (music.eighth * BEAT) / 2;
        if (when > ahead) break;
        const wait = when - now();
        if (soundOn.current && wait > -0.05) playEighth(context, out, music.eighth, context.currentTime + Math.max(0, wait));
        music.eighth++;
      }
    }, 60);
    return () => {
      clearInterval(timer);
      out.disconnect();
      // Turns made while dancing are not undone one by one.
      pose.current.spin = shortest(pose.current.spin);
    };
  }, [mode]);

  // A muted robot cannot repeat anything.
  useEffect(() => {
    if (!isSoundOn && mode === 'talk') {
      setMode('still');
      setProblem('sound-off');
    } else if (isSoundOn) {
      setProblem(current => (current === 'sound-off' ? null : current));
    }
  }, [isSoundOn, mode]);

  const click = (frequency: number) => {
    if (!isSoundOn) return;
    const context = audio();
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = 'square';
    source.frequency.value = frequency;
    gain.gain.setValueAtTime(0.06, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.05);
    source.connect(gain).connect(context.destination);
    source.start();
    source.stop(context.currentTime + 0.05);
  };

  const choose = (next: Mode) => {
    setProblem(null);
    if (next === mode) {
      setMode('still');
      return;
    }
    if (next === 'talk' && !isSoundOn) {
      setMode('still');
      setProblem('sound-off');
      return;
    }
    if (next === 'dance') {
      straighten();
      routine.current = { start: now() + 0.3, moves: newRoutine(), eighth: 0 };
    }
    setMode(next);
  };

  const straighten = () => {
    for (const joint of JOINTS) pose.current[joint] = shortest(pose.current[joint]);
    kept.current = { ...STRAIGHT };
    setIsTwisted(false);
  };

  // Where the finger is, in the drawing's units, seen from the part of the robot
  // that the given joint hangs on.
  const finger = (e: React.PointerEvent, joint: Joint) => {
    const parent = svgRef.current!.querySelector(`[data-joint="${joint}"]`)!.parentNode as SVGGraphicsElement;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(parent.getScreenCTM()!.inverse());
    return { dx: point.x - PIVOT_OF[joint][0], dy: point.y - PIVOT_OF[joint][1] };
  };
  const direction = (e: React.PointerEvent, joint: Joint) => {
    const { dx, dy } = finger(e, joint);
    return (Math.atan2(-dx, dy) * 180) / Math.PI;
  };

  const bend = (joint: Joint, wanted: number) => {
    const from = pose.current[joint];
    const to = limit(joint, from + shortest(wanted - from));
    if (Math.floor(from / 18) !== Math.floor(to / 18)) click(90 + Math.abs(to));
    pose.current[joint] = to;
    kept.current = { ...kept.current, [joint]: to };
  };

  const grab = (e: React.PointerEvent) => {
    const what = (e.target as Element).closest('[data-grab]')?.getAttribute('data-grab') as Joint | Limb | null | undefined;
    if (!what) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const offset = what in LIMBS ? 0 : pose.current[what as Joint] - direction(e, what as Joint);
    grabs.current = [...grabs.current.filter(g => g.what !== what), { pointer: e.pointerId, what, offset }];
    setIsHolding(true);
    setProblem(null);
    setIsTwisted(true);
    click(320);
  };

  const pull = (e: React.PointerEvent) => {
    const held = grabs.current.find(g => g.pointer === e.pointerId);
    if (!held) return;
    if (held.what in LIMBS) {
      const limb = held.what as Limb;
      const { root, middle } = LIMBS[limb];
      const { dx, dy } = finger(e, root);
      const angles = reach(limb, dx, dy, pose.current[middle]);
      bend(root, angles.root);
      bend(middle, angles.middle);
    } else {
      bend(held.what as Joint, direction(e, held.what as Joint) + held.offset);
    }
  };

  const letGo = (e: React.PointerEvent) => {
    grabs.current = grabs.current.filter(g => g.pointer !== e.pointerId);
    if (grabs.current.length === 0) setIsHolding(false);
  };

  let message: string;
  if (problem === 'sound-off') message = t.roomSoundOff;
  else if (problem === 'refused') message = t.roomRefused;
  else if (problem === 'no-microphone') message = t.roomNoMicrophone;
  else if (mode === 'dance') message = t.roomDancing;
  else if (mode === 'talk') message = t.roomTalk[echoPhase];
  else message = t.roomHint;

  let face: Face = 'calm';
  if (isHolding) face = 'ouch';
  else if (mode === 'dance' || (mode === 'talk' && echoPhase === 'speaking')) face = 'happy';
  else if (mode === 'talk') face = 'listening';

  const action = (icon: string, label: string, isOn: boolean, onClick: () => void, disabled = false) => (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={isOn}
      className={`h-16 rounded-lg border-2 text-base font-bold flex flex-col items-center justify-center gap-0.5 disabled:opacity-40 ${isOn ? 'bg-accent border-accent text-bg-dark' : 'bg-bg-dark border-primary text-white'}`}
    >
      <i aria-hidden="true" className={`fas ${icon} text-xl`}></i>
      {label}
    </button>
  );

  // With its arms spread it is wider than most phones, so it steps back to dance.
  const danceSize = () => {
    const { clientWidth, clientHeight } = svgRef.current!.parentElement!;
    const near = Math.min(clientWidth / VIEW.width, clientHeight / VIEW.height);
    return Math.min(1, clientWidth / DANCE_WIDTH / near);
  };

  return (
    <div role="dialog" aria-label={t.roomTitle} className="absolute inset-0 z-50 bg-bg-dark flex flex-col select-none">
      <div className="h-14 flex-shrink-0 flex items-center gap-2 px-3 border-b-2 border-primary bg-bg-card">
        <div className="flex-1 min-w-0 text-accent text-lg font-bold truncate">{t.roomTitle}</div>
        <button
          onClick={onSwitchSound}
          aria-label={isSoundOn ? t.soundOff : t.soundOn}
          className={`w-11 h-11 rounded-lg border-2 bg-bg-dark text-lg ${isSoundOn ? 'border-primary text-white' : 'border-red-500 text-red-400'}`}
        >
          <i aria-hidden="true" className={`fas ${isSoundOn ? 'fa-volume-up' : 'fa-volume-mute'}`}></i>
        </button>
        <button onClick={onClose} aria-label={t.close} className="w-11 h-11 -mr-2 text-white text-xl">
          <i aria-hidden="true" className="fas fa-times"></i>
        </button>
      </div>

      <div className="flex-shrink-0 h-14 px-3 flex items-center justify-center">
        <div aria-live="polite" data-room-message className={`text-center text-base font-medium leading-snug ${problem ? 'text-amber-300' : 'text-white'}`}>{message}</div>
      </div>

      <div
        className="flex-1 min-h-0 overflow-hidden touch-none"
        onPointerDown={grab}
        onPointerMove={pull}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      >
        <div className="h-full transition-transform duration-500" style={{ transform: `scale(${mode === 'dance' ? danceSize() : 1})` }}>
          <Puppet ref={svgRef} face={face} />
        </div>
      </div>

      <div className="flex-shrink-0 grid grid-cols-3 gap-2 p-3 border-t-2 border-primary bg-bg-card">
        {action(mode === 'dance' ? 'fa-stop' : 'fa-music', mode === 'dance' ? t.roomStop : t.roomDance, mode === 'dance', () => choose('dance'))}
        {action('fa-person', t.roomStraighten, false, () => { click(500); straighten(); }, !isTwisted || mode === 'dance')}
        {action(mode === 'talk' ? 'fa-stop' : 'fa-microphone', mode === 'talk' ? t.roomStop : t.roomSpeak, mode === 'talk', () => choose('talk'))}
      </div>
    </div>
  );
};

export default RobotRoom;
