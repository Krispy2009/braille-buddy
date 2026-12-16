import React from "react";
import { OWNS_ARROWS } from "../../hooks/ownsArrows";
import type { Course } from "../../courses";
import {
  cellsForLetter,
  CLEAR_CELL,
  DOT_KEYS,
  LANGUAGE_TAGS,
  raisedDots,
  spokenLetter,
} from "../../game/braille";
import { cellsInWords } from "../../game/cells";
import "./Cards.css";

type CardDeckProps = {
  course: Course;
  /** The entries to flick through, by their print form. */
  letters: string[];
  index: number;
  onIndex: (index: number) => void;
  /** On the card, so the screen can move focus to it. */
  ref?: React.Ref<HTMLDivElement>;
};

type CardFaceProps = {
  course: Course;
  letter: string;
  /** Where the card sits in its deck, from 0. */
  index: number;
  total: number;
};

/**
 * What a flash card shows: its number, the letter beside its dots, and the
 * dots in type. All of it is hidden from screen readers, which get the card
 * in words from whoever shows it.
 */
export const CardFace = ({ course, letter, index, total }: CardFaceProps) => {
  const cells = cellsForLetter(letter, course.id) ?? [CLEAR_CELL];
  return (
    <>
      <span className="deck-card-top" aria-hidden="true">
        <span>card {String(index + 1).padStart(2, "0")}</span>
        <span>
          {index + 1} of {total}
        </span>
      </span>
      {/* A sign of two or more cells stacks under its letter: side by side
          they would not fit the card's width. */}
      <span
        className="deck-card-middle"
        data-stack={cells.length > 1 || undefined}
        aria-hidden="true"
      >
        <span
          className="deck-letter flash-letter"
          data-long={[...letter].length > 1 || undefined}
          lang={LANGUAGE_TAGS[course.id]}
        >
          {letter}
        </span>
        <span className="flash-cells">
          {cells.map((cell, position) => (
            <span key={position} className="deck-dots">
              {DOT_KEYS.map((dot) => (
                <span key={dot} className={cell[dot] ? "deck-dot raised" : "deck-dot"} />
              ))}
            </span>
          ))}
        </span>
      </span>
      <span className="deck-card-bottom" aria-hidden="true">
        dots {cells.map((each) => raisedDots(each).join(" ")).join(", ")}
      </span>
    </>
  );
};

/** The card in words: the letter, then where its dots are. */
export const cardInWords = (course: Course, letter: string): string =>
  `${spokenLetter(letter, course.id)}, ${cellsInWords(
    cellsForLetter(letter, course.id) ?? [CLEAR_CELL]
  )}.`;

/** How far a finger has to travel sideways to turn the card. */
const SWIPE = 40;

/**
 * One big card at a time: the letter, its cell, and its dots in words, with
 * Previous and Next. Arrow keys and a swipe turn the card as well, so there
 * are three ways to flick and none of them is the only one.
 */
export const CardDeck = ({
  course,
  letters,
  index,
  onIndex,
  ref,
}: CardDeckProps) => {
  const swipeFrom = React.useRef<number | null>(null);
  const letter = letters[index];
  const first = index === 0;
  const last = index === letters.length - 1;
  const previousRef = React.useRef<HTMLButtonElement>(null);
  const nextRef = React.useRef<HTMLButtonElement>(null);
  const refocus = React.useRef<React.RefObject<HTMLButtonElement | null> | null>(null);

  const go = (to: number) => {
    const next = Math.min(Math.max(to, 0), letters.length - 1);
    // A button about to be disabled (Previous on the first card, Next on the
    // last) would drop focus to the page, so it hands focus to the other one.
    const active = document.activeElement;
    if (next === 0 && active === previousRef.current) refocus.current = nextRef;
    if (next === letters.length - 1 && active === nextRef.current) refocus.current = previousRef;
    onIndex(next);
  };

  React.useEffect(() => {
    const target = refocus.current;
    refocus.current = null;
    target?.current?.focus();
  }, [index]);

  // Left and right turn the card from anywhere on the screen, as in a
  // lesson's intro: the card itself can't be reached with Tab. They aren't
  // character keys, so the Keyboard shortcuts switch doesn't cover them.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(OWNS_ARROWS)) return;
      event.preventDefault();
      go(index + (event.key === "ArrowRight" ? 1 : -1));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="card-deck">
      <div
        ref={ref}
        className="flash-card"
        onPointerDown={(event) => (swipeFrom.current = event.clientX)}
        onPointerUp={(event) => {
          if (swipeFrom.current === null) return;
          const moved = event.clientX - swipeFrom.current;
          swipeFrom.current = null;
          if (Math.abs(moved) >= SWIPE) go(index + (moved < 0 ? 1 : -1));
        }}
        onPointerCancel={() => (swipeFrom.current = null)}
      >
        <CardFace course={course} letter={letter} index={index} total={letters.length} />
        {/* Said once per card: the letter, then where its dots are. */}
        <span className="sr-only" role="status">
          Card {index + 1} of {letters.length}: {cardInWords(course, letter)}
        </span>
      </div>
      <div className="card-turn">
        <button
          ref={previousRef}
          type="button"
          className="outline-button"
          disabled={first}
          onClick={() => go(index - 1)}
        >
          Previous card
        </button>
        <button
          ref={nextRef}
          type="button"
          className="outline-button"
          disabled={last}
          onClick={() => go(index + 1)}
        >
          Next card
        </button>
      </div>
    </div>
  );
};
