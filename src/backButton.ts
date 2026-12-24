import { useEffect, useRef } from "react";

// Android's back button. The part of the screen that registered last (the panel
// on top) gets the press; the others wait until it is gone.
const handlers: Array<() => void> = [];

// Cordova hands over the back button only after "deviceready".
document.addEventListener('deviceready', () => {
  document.addEventListener('backbutton', () => handlers[handlers.length - 1]?.());
});

export function useBackButton(onBack: () => void, active = true): void {
  const latest = useRef(onBack);
  latest.current = onBack;

  useEffect(() => {
    if (!active) return;
    const handler = () => latest.current();
    handlers.push(handler);
    return () => {
      handlers.splice(handlers.indexOf(handler), 1);
    };
  }, [active]);
}

export function exitApp(): void {
  (navigator as any).app?.exitApp();
}
