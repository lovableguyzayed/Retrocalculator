import React from 'react';
import type { Words } from '../language';

interface NumberPadProps {
  t: Words;
  onInput: (value: string) => void;
  onDelete: () => void;
  onClear: () => void;
  onNext: () => void;
}

const DIGIT = 'bg-bg-dark border-primary text-white active:bg-primary active:text-bg-dark';

const NumberPad: React.FC<NumberPadProps> = ({ t, onInput, onDelete, onClear, onNext }) => {
  const key = (label: React.ReactNode, onPress: () => void, className: string, name?: string) => (
    <button
      key={name ?? String(label)}
      onClick={onPress}
      aria-label={name}
      className={`rounded-lg border-2 font-bold text-2xl transition-colors flex items-center justify-center ${className}`}
    >
      {label}
    </button>
  );
  const digit = (value: string) => key(value, () => onInput(value), DIGIT);

  return (
    <div className="flex-shrink-0 grid grid-cols-4 gap-1.5 tiny:gap-1 p-3 pt-2 tiny:p-2 bg-bg-card border-t-2 border-primary auto-rows-[minmax(2.75rem,7.2vh)]">
      {['1', '2', '3'].map(digit)}
      {key(<i aria-hidden="true" className="fas fa-backspace"></i>, onDelete, 'bg-bg-dark border-accent/60 text-accent active:bg-accent/30', t.deleteDigit)}
      {['4', '5', '6'].map(digit)}
      {key(<span className="text-base">{t.clear}</span>, onClear, 'bg-red-900/40 border-red-500 text-red-300 active:bg-red-500/50', t.clear)}
      {['7', '8', '9'].map(digit)}
      {key(<span className="text-lg">{t.next}</span>, onNext, 'row-span-2 bg-primary border-accent text-bg-dark active:bg-accent', t.next)}
      {['.', '0', '00'].map(digit)}
    </div>
  );
};

export default NumberPad;
