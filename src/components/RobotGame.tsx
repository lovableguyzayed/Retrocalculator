import React, { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import RobotFigure, { Basket } from "./RobotFigure";
import type { RetroSound } from "./LogicCalculation";
import { useBackButton } from "../backButton";
import type { Words } from "../language";
import { BASKET, FIGURE, Pose, actAt, carry } from "../robotActs";
import { loadSetting, saveSetting } from "../settings";

// "Catch the goods": things fall, and the robot runs after the finger and
// catches them in the basket in its hands. The game lies over the calculator,
// which stays as it was.

interface RobotGameProps {
  t: Words;
  onClose: () => void;
  playRetroSound: (type: RetroSound) => void;
  triggerHaptic: (intensity?: 'light' | 'medium' | 'heavy') => void;
}

type Phase = 'ready' | 'playing' | 'paused' | 'over';
type Kind = 'goods' | 'coin' | 'bomb';
type Mood = 'calm' | 'ouch' | 'dancing';

// x runs from 0 (left edge) to 1 (right edge), y from 0 (top) to 1 (basket).
interface Item { id: number; kind: Kind; icon: string; x: number; y: number; settled: boolean }
interface Pop { id: number; text: string; x: number; age: number }

const GOODS = [
  'fa-apple-whole text-red-400',
  'fa-carrot text-orange-400',
  'fa-lemon text-yellow-300',
  'fa-pepper-hot text-green-400',
  'fa-egg text-orange-100'
];
const HEARTS = 3;
const POINTS = { goods: 1, coin: 5 };
const CATCH_DEPTH = 0.07; // how far below the rim a thing can still be caught
const POP_SECONDS = 0.7;

const ROBOT_REM = 7; // height of the robot
const STRIDE = 200; // how far two steps go, in units of the drawing of the robot
const FASTEST = 26; // of the legs, in radians a second

const newGame = () => ({
  items: [] as Item[],
  pops: [] as Pop[],
  robotX: 0.5, // the middle of the basket
  fingerX: 0.5,
  side: 1, // 1 to the right, -1 to the left
  speed: 0, // 0 to 1
  stride: 0,
  score: 0,
  hearts: HEARTS,
  seconds: 0,
  untilNext: 0.3,
  dropped: 0,
  last: { kind: 'goods' as Kind, x: 0.5 }
});

// Seconds a thing takes to fall: slow at first, then faster for 80 seconds.
const fallSeconds = (seconds: number) => Math.max(1.2, 3.2 - seconds * 0.025);

function nextItem(game: ReturnType<typeof newGame>): Item {
  const luck = Math.random();
  // The first things are always goods, so that a beginner sees what to do.
  const kind: Kind = game.dropped < 3 || luck > 0.35 ? 'goods' : luck > 0.22 ? 'coin' : 'bomb';
  // Every thing can be reached in time, and no bomb falls next to something
  // that has to be caught.
  const nearest = kind === 'bomb' || game.last.kind === 'bomb' ? 0.32 : 0;
  let x: number;
  do {
    x = 0.1 + Math.random() * 0.8;
  } while (Math.abs(x - game.last.x) > 0.6 || Math.abs(x - game.last.x) < nearest);
  game.last = { kind, x };
  return { id: game.dropped++, kind, icon: GOODS[Math.floor(Math.random() * GOODS.length)], x, y: -0.08, settled: false };
}

const Thing: React.FC<{ kind: Kind; icon: string }> = ({ kind, icon }) => {
  if (kind === 'goods') return <i aria-hidden="true" className={`fas ${icon} text-3xl`}></i>;
  return (
    <span
      aria-hidden="true"
      className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-base font-black ${kind === 'coin' ? 'bg-yellow-400 border-yellow-100 text-yellow-900' : 'bg-red-600 border-red-300 text-black'}`}
    >
      {kind === 'coin' ? '₹' : <i className="fas fa-bomb"></i>}
    </span>
  );
};

// Fills the area it is in, so that the percentages are of that area.
const at = (x: number, y: number): React.CSSProperties => ({ transform: `translate3d(${x * 100}%, ${y * 100}%, 0)` });

const RobotGame: React.FC<RobotGameProps> = ({ t, onClose, playRetroSound, triggerHaptic }) => {
  const [phase, setPhase] = useState<Phase>('ready');
  const [best, setBest] = useState(() => Number(loadSetting('best-score')) || 0);
  const [isRecord, setIsRecord] = useState(false);
  const [mood, setMood] = useState<Mood>('calm');
  const game = useRef(newGame());
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const fieldRef = useRef<HTMLDivElement>(null);
  const robotRef = useRef<HTMLDivElement>(null);

  useBackButton(onClose);

  // A phone call or a locked screen must not cost a heart.
  useEffect(() => {
    const pause = () => setPhase(now => (now === 'playing' ? 'paused' : now));
    document.addEventListener('visibilitychange', pause);
    document.addEventListener('pause', pause); // Cordova's own signal
    return () => {
      document.removeEventListener('visibilitychange', pause);
      document.removeEventListener('pause', pause);
    };
  }, []);

  useEffect(() => {
    if (mood !== 'ouch') return;
    const timer = setTimeout(() => setMood('calm'), 800);
    return () => clearTimeout(timer);
  }, [mood]);

  const finish = () => {
    const { score } = game.current;
    const record = score > best;
    if (record) {
      setBest(score);
      saveSetting('best-score', String(score));
    }
    setIsRecord(record);
    setMood(record ? 'dancing' : 'calm');
    playRetroSound(record ? 'success' : 'reset');
    setPhase('over');
  };

  // Moves everything on by `passed` seconds.
  const step = (passed: number) => {
    const g = game.current;
    const unit = robotRef.current!.offsetHeight / FIGURE.height / fieldRef.current!.clientWidth;
    const reach = (BASKET.width / 2 + 14) * unit; // a thing half over the edge falls in
    const fall = fallSeconds(g.seconds);
    g.seconds += passed;

    const way = (g.fingerX - g.robotX) * Math.min(1, passed * 14);
    const speed = passed && Math.abs(way) / passed; // the first moment can have no length
    g.robotX += way;
    // It keeps running for a moment after the last touch.
    g.speed = Math.max(Math.min(1, speed / 0.7), g.speed - passed * 3.5);
    // It runs behind the basket. At rest beside the edge it stands on the inside,
    // where all of it can be seen.
    const outside = (BASKET.x + 50) * unit;
    if (speed > 0.05) g.side = Math.sign(way);
    else if (g.speed <= 0 && g.robotX < outside) g.side = -1;
    else if (g.speed <= 0 && g.robotX > 1 - outside) g.side = 1;
    g.stride += Math.min(FASTEST * passed, (Math.abs(way) / unit / STRIDE) * 2 * Math.PI + g.speed * 9 * passed);

    g.untilNext -= passed;
    if (g.untilNext <= 0) {
      g.items.push(nextItem(g));
      g.untilNext += fall * 0.4;
    }

    for (const item of g.items) {
      item.y += passed / fall;
      if (item.settled || item.y < 1) continue;
      const isCaught = Math.abs(item.x - g.robotX) <= reach;
      // Goods can still be caught a moment late. A bomb counts only as it lands:
      // one that has already gone past must not cost a heart.
      if (!isCaught && item.kind !== 'bomb' && item.y < 1 + CATCH_DEPTH) continue;
      item.settled = true;
      if (isCaught && item.kind !== 'bomb') {
        const points = POINTS[item.kind];
        g.score += points;
        g.pops.push({ id: item.id, text: `+${points}`, x: item.x, age: 0 });
        playRetroSound(item.kind === 'coin' ? 'coin' : 'select');
        item.y = 2; // into the basket
      } else if (isCaught || item.kind === 'goods') {
        g.hearts--;
        playRetroSound('error');
        triggerHaptic('medium');
        setMood('ouch');
        if (isCaught) item.y = 2;
        if (g.hearts === 0) return;
      }
    }
    g.items = g.items.filter(item => item.y < 1.5);
    g.pops.forEach(pop => { pop.age += passed; });
    g.pops = g.pops.filter(pop => pop.age < POP_SECONDS);
  };

  // A layout effect, so that it stops in the same moment as the game is closed.
  useLayoutEffect(() => {
    if (phase !== 'playing') return;
    let before = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // A slow phone gets a slower game, not things that jump past the basket.
      step(Math.min(0.05, Math.max(0, (now - before) / 1000)));
      before = now;
      redraw();
      if (game.current.hearts === 0) finish();
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  const start = () => {
    playRetroSound('confirm');
    game.current = newGame();
    setMood('calm');
    setPhase('playing');
  };

  const moveRobot = (e: React.PointerEvent) => {
    if (phase !== 'playing') return;
    const box = fieldRef.current!.getBoundingClientRect();
    game.current.fingerX = Math.min(0.9, Math.max(0.1, (e.clientX - box.left) / box.width));
  };

  const poseAt = useRef((_seconds: number, _now: Pose): Pose => actAt('idle', 0, false));
  poseAt.current = (seconds, now) => {
    if (mood === 'dancing') return actAt('dancing', seconds, true);
    const { side, speed, stride } = game.current;
    const pose = carry(seconds, side, now.turn ?? side, phase === 'playing' ? speed : 0, stride);
    return mood === 'ouch' ? { ...pose, head: 11 * Math.sin(seconds * 38) } : pose;
  };
  const robotPose = useCallback((seconds: number, now: Pose) => poseAt.current(seconds, now), []);

  const g = game.current;

  const mainButton = (label: string, onClick: () => void) => (
    <button onClick={onClick} className="w-full h-14 rounded-lg border-2 border-accent bg-primary text-bg-dark text-xl font-bold">
      {label}
    </button>
  );

  const rule = (thing: React.ReactNode, text: string) => (
    <div className="flex items-center gap-3">
      <span className="w-10 h-10 flex-shrink-0 flex items-center justify-center">{thing}</span>
      <span className="text-white text-base text-left">{text}</span>
    </div>
  );

  return (
    <div role="dialog" aria-label={t.gameTitle} className="absolute inset-0 z-50 bg-bg-dark flex flex-col select-none">
      <div className="h-14 flex-shrink-0 flex items-center justify-between px-3 border-b-2 border-primary bg-bg-card">
        <div role="img" aria-label={t.heartsLeft(g.hearts)} className="w-24 flex gap-1.5 text-xl">
          {Array.from({ length: HEARTS }, (_, i) => (
            <i key={i} aria-hidden="true" className={`fas fa-heart ${i < g.hearts ? 'text-red-500' : 'text-gray-700'}`}></i>
          ))}
        </div>
        <div data-score className="text-accent text-3xl font-black">{g.score}</div>
        <div className="w-24 flex justify-end">
          <button onClick={onClose} aria-label={t.close} className="w-11 h-11 -mr-2 text-white text-xl">
            <i aria-hidden="true" className="fas fa-times"></i>
          </button>
        </div>
      </div>

      <div
        ref={fieldRef}
        onPointerDown={moveRobot}
        onPointerMove={moveRobot}
        className="relative flex-1 min-h-0 overflow-hidden touch-none bg-gradient-to-b from-bg-dark to-bg-card"
      >
        {/* From the top down to the rim of the basket */}
        <div className="absolute inset-x-0 top-0 pointer-events-none" style={{ bottom: `${ROBOT_REM * (1 - BASKET.rim / FIGURE.height)}rem` }}>
          {g.items.map(item => (
            <div key={item.id} data-thing={item.kind} className="absolute inset-0 will-change-transform" style={at(item.x, item.y)}>
              <div className="absolute -translate-x-1/2 -translate-y-1/2">
                <Thing kind={item.kind} icon={item.icon} />
              </div>
            </div>
          ))}
          {g.pops.map(pop => (
            <div key={pop.id} className="absolute inset-0" style={{ ...at(pop.x, 0.94 - pop.age * 0.15), opacity: 1 - pop.age / POP_SECONDS }}>
              <div className="absolute -translate-x-1/2 -translate-y-1/2 text-green-300 text-2xl font-black">{pop.text}</div>
            </div>
          ))}
        </div>

        <div className="absolute inset-0 pointer-events-none will-change-transform" style={at(g.robotX, 0)}>
          <div ref={robotRef} data-robot className="absolute bottom-0 -translate-x-1/2" style={{ height: `${ROBOT_REM}rem`, aspectRatio: `${FIGURE.width}/${FIGURE.height}` }}>
            <RobotFigure
              poseAt={robotPose}
              face={mood === 'ouch' ? 'ouch' : 'happy'}
              basket={mood === 'dancing' ? undefined : Basket}
              className="w-full h-full"
            />
          </div>
        </div>

        {phase !== 'playing' && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-sm max-h-full overflow-y-auto touch-pan-y rounded-xl border-2 border-accent bg-bg-card p-4 text-center modal-enter">
              {phase === 'ready' && (
                <>
                  <h2 className="text-accent text-2xl font-bold mb-3">{t.gameTitle}</h2>
                  <div className="space-y-2 mb-3">
                    {rule(<i aria-hidden="true" className="fas fa-hand-pointer text-3xl text-primary"></i>, t.gameMove)}
                    {rule(<Thing kind="goods" icon={GOODS[0]} />, t.gameGoods)}
                    {rule(<Thing kind="coin" icon="" />, t.gameCoin)}
                    {rule(<Thing kind="bomb" icon="" />, t.gameBomb)}
                    {rule(<i aria-hidden="true" className="fas fa-heart text-3xl text-red-500"></i>, t.gameHearts)}
                  </div>
                  {best > 0 && <p className="text-accent text-base font-bold mb-3">{t.bestScore(best)}</p>}
                  {mainButton(t.start, start)}
                </>
              )}
              {phase === 'paused' && (
                <>
                  <h2 className="text-accent text-2xl font-bold mb-4">{t.gamePaused}</h2>
                  {mainButton(t.resume, () => setPhase('playing'))}
                </>
              )}
              {phase === 'over' && (
                <>
                  <h2 className="text-white text-xl font-bold">{t.gameOver}</h2>
                  <div className="text-accent text-6xl font-black my-2">{g.score}</div>
                  <p className={`text-base font-bold mb-4 ${isRecord ? 'text-green-300' : 'text-gray-200'}`}>{isRecord ? t.newBest : t.bestScore(best)}</p>
                  {mainButton(t.playAgain, start)}
                  <button onClick={onClose} className="w-full h-12 mt-2 rounded-lg border-2 border-primary text-white text-base font-bold">{t.backToCalculator}</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RobotGame;
