import React from "react";

/**
 * How long a screen, or a part of one, settles before focus moves into it.
 * VoiceOver with Safari often missed a focus move made in the same frame as
 * a large change to the page, and said nothing; a moment later it is read.
 */
export const SETTLE_MS = 100;

/**
 * Moves focus with `focus` once the page has settled. If the player moved
 * focus themselves in the meantime (a quick Tab), it is left where they put
 * it. Returns a cleanup that cancels the move, for an effect to return.
 */
export const focusAfterSettle = (focus: () => void): (() => void) => {
  const before = document.activeElement;
  const timer = window.setTimeout(() => {
    const now = document.activeElement;
    const moved = now !== before && now !== null && now !== document.body;
    if (!moved) focus();
  }, SETTLE_MS);
  return () => window.clearTimeout(timer);
};

/** Focuses `ref` once a screen has opened and settled: its heading, usually. */
export const useFocusOnOpen = (ref: React.RefObject<HTMLElement | null>) =>
  React.useEffect(() => focusAfterSettle(() => ref.current?.focus()), [ref]);
