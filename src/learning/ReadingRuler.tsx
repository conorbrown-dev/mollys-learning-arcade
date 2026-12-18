import { useEffect, useState, type CSSProperties } from "react";
import { subscribeReadAlong } from "../quiz/readAlong";
import { useReadingSupport } from "../quiz/readingSupport";

const READING_WORD = '.read-along-word[data-reading="true"]';

function clampToScreen(y: number): number {
  return Math.min(Math.max(y, 0), window.innerHeight);
}

/**
 * A reading ruler: everything but one line is dimmed. The line follows the
 * child's finger or mouse, the control they move to with the keyboard, and the
 * word being read aloud. It never takes a tap, so everything under it still works.
 */
export function ReadingRuler(): JSX.Element | null {
  const { easyReading, readingRuler } = useReadingSupport();
  const isActive = easyReading && readingRuler;
  const [lineY, setLineY] = useState(() => Math.round(window.innerHeight * 0.4));

  useEffect(() => {
    if (!isActive) return;
    let frame = 0;
    const moveTo = (y: number): void => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => setLineY(clampToScreen(y)));
    };
    const followPointer = (event: PointerEvent): void => moveTo(event.clientY);
    const followFocus = (event: FocusEvent): void => {
      if (!(event.target instanceof Element)) return;
      const box = event.target.getBoundingClientRect();
      moveTo(box.top + box.height / 2);
    };
    const followReading = (): void => {
      window.requestAnimationFrame(() => {
        const word = document.querySelector(READING_WORD);
        if (!word) return;
        const box = word.getBoundingClientRect();
        moveTo(box.top + box.height / 2);
      });
    };
    window.addEventListener("pointermove", followPointer, { passive: true });
    window.addEventListener("pointerdown", followPointer, { passive: true });
    document.addEventListener("focusin", followFocus);
    const stopFollowingReading = subscribeReadAlong(followReading);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", followPointer);
      window.removeEventListener("pointerdown", followPointer);
      document.removeEventListener("focusin", followFocus);
      stopFollowingReading();
    };
  }, [isActive]);

  if (!isActive) return null;
  return (
    <div className="reading-ruler" aria-hidden="true" style={{ "--ruler-y": `${lineY}px` } as CSSProperties}>
      <div className="reading-ruler-shade is-above" />
      <div className="reading-ruler-line" />
      <div className="reading-ruler-shade is-below" />
    </div>
  );
}
