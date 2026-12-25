import React, { useRef } from "react";
import RobotFigure from "./RobotFigure";
import { Pose, RobotState, actAt, actFace } from "../robotActs";

// The robot of the calculator. It stands near and at ease. When something
// happens it goes a few steps back, does its act with the whole body, and
// comes near again.

// A new object starts the act again, also if it is the same act.
export interface RobotAct { state: RobotState }

interface RobotProps {
  act: RobotAct;
  isResting?: boolean; // out of sight
  className?: string;
}

const Robot: React.FC<RobotProps> = ({ act, isResting, className = '' }) => {
  const current = useRef({ act: null as RobotAct | null, since: 0, wasBack: false });

  const poseAt = (seconds: number, now?: Pose) => {
    if (current.current.act !== act) {
      current.current = { act, since: seconds, wasBack: (now?.back ?? 0) > 0.5 };
    }
    const { since, wasBack } = current.current;
    return actAt(act.state, seconds - since, wasBack);
  };

  // As tall as its place. Only the arms, when it spreads them, need more width.
  return (
    <div data-robot-act={act.state} className={`flex justify-center ${className}`}>
      <RobotFigure poseAt={poseAt} face={actFace(act.state)} isSpeaking={act.state === 'speaking'} isResting={isResting} className="h-full w-auto flex-shrink-0" />
    </div>
  );
};

export default Robot;
