import React, { useState } from "react";
import { SavedRate, rateKey, rateText } from "../savedRates";

interface SavedRatesProps {
  rates: SavedRate[];
  onSelect: (rate: SavedRate) => void;
  onDelete: (rate: SavedRate) => void;
}

const SavedRates: React.FC<SavedRatesProps> = ({ rates, onSelect, onDelete }) => {
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);

  return (
    <div>
      <div className="text-accent font-bold text-sm mb-3 flex items-center tracking-wide">
        <i className="fas fa-bookmark mr-2 text-base"></i>
        SAVED RATES
      </div>
      <div className="space-y-2 max-h-[36vh] overflow-y-auto">
        {rates.map(rate => {
          const key = rateKey(rate);
          const title = rate.name || 'Last rate';

          if (confirmingKey === key) {
            return (
              <div key={key} className="rounded-lg border-2 border-red-500 bg-bg-dark p-2">
                <div className="text-white text-sm font-bold break-words mb-2">Delete {title}?</div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setConfirmingKey(null);
                      onDelete(rate);
                    }}
                    className="flex-1 h-[44px] rounded-lg bg-red-600 text-white text-sm font-bold"
                  >
                    DELETE
                  </button>
                  <button
                    onClick={() => setConfirmingKey(null)}
                    className="flex-1 h-[44px] rounded-lg border-2 border-primary text-white text-sm font-bold"
                  >
                    KEEP
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div key={key} className="flex rounded-lg border-2 border-primary bg-bg-dark overflow-hidden">
              <button
                onClick={() => onSelect(rate)}
                className="flex-1 min-w-0 min-h-[48px] px-3 py-2 text-left active:bg-primary/30 transition-colors"
              >
                <div className="text-white text-base font-bold break-words leading-tight">{title}</div>
                <div className="text-accent text-sm break-words">{rateText(rate)}</div>
              </button>
              <button
                onClick={() => setConfirmingKey(key)}
                aria-label={`Delete ${title}`}
                className="w-[44px] flex-shrink-0 border-l border-primary/40 text-gray-400 active:text-red-500 transition-colors"
              >
                <i className="fas fa-trash text-sm"></i>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SavedRates;
