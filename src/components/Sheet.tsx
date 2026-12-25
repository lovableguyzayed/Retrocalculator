import React from "react";
import { useBackButton } from "../backButton";

interface SheetProps {
  title: string;
  closeLabel: string;
  onClose: () => void;
  atTop?: boolean; // keeps a text box clear of the phone's keyboard
  children: React.ReactNode;
}

const Sheet: React.FC<SheetProps> = ({ title, closeLabel, onClose, atTop, children }) => {
  useBackButton(onClose);

  return (
    <div
      className={`absolute inset-0 z-50 bg-black/80 flex flex-col p-3 ${atTop ? 'justify-start' : 'justify-end'}`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        className="bg-bg-card border-2 border-accent rounded-xl max-h-full flex flex-col modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-shrink-0 flex items-center justify-between px-4 pt-3 pb-2">
          <div className="text-accent text-lg font-bold">{title}</div>
          <button onClick={onClose} aria-label={closeLabel} className="w-11 h-11 -mr-2 text-white text-xl">
            <i aria-hidden="true" className="fas fa-times"></i>
          </button>
        </div>
        <div className="fade-below min-h-0 overflow-y-auto px-4 pb-4">{children}</div>
      </div>
    </div>
  );
};

export default Sheet;
