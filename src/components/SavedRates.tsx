import React, { useState } from "react";
import { useBackButton } from "../backButton";
import type { Words } from "../language";
import { SavedRate, rateKey, rateText } from "../savedRates";

interface SavedRatesProps {
  t: Words;
  rates: SavedRate[];
  onSelect: (rate: SavedRate) => void;
  onDelete: (rate: SavedRate) => void;
}

const SavedRates: React.FC<SavedRatesProps> = ({ t, rates, onSelect, onDelete }) => {
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  useBackButton(() => setConfirmingKey(null), confirmingKey !== null);

  return (
    <div className="space-y-2">
      {rates.map(rate => {
        const key = rateKey(rate);
        const title = rate.name || t.lastRate;

        if (confirmingKey === key) {
          return (
            <div key={key} className="rounded-lg border-2 border-red-500 bg-bg-dark p-3">
              <div className="text-white text-base font-bold break-words mb-2">{t.deleteQuestion(title)}</div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setConfirmingKey(null);
                    onDelete(rate);
                  }}
                  className="flex-1 h-12 rounded-lg bg-red-600 text-white text-base font-bold"
                >
                  {t.delete}
                </button>
                <button
                  onClick={() => setConfirmingKey(null)}
                  className="flex-1 h-12 rounded-lg border-2 border-primary text-white text-base font-bold"
                >
                  {t.keep}
                </button>
              </div>
            </div>
          );
        }

        return (
          <div key={key} className="flex rounded-lg border-2 border-primary bg-bg-dark overflow-hidden">
            <button
              onClick={() => onSelect(rate)}
              className="flex-1 min-w-0 min-h-[3.5rem] px-3 py-2 text-left active:bg-primary/30 transition-colors flex items-center justify-between gap-3"
            >
              <span className="text-white text-lg font-bold break-words min-w-0">{title}</span>
              <span className="text-accent text-base text-right flex-shrink-0">{rateText(rate, t.units)}</span>
            </button>
            <button
              onClick={() => setConfirmingKey(key)}
              aria-label={t.deleteItem(title)}
              className="w-12 flex-shrink-0 border-l border-primary/40 text-gray-300 active:text-red-500 transition-colors"
            >
              <i aria-hidden="true" className="fas fa-trash text-base"></i>
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default SavedRates;
