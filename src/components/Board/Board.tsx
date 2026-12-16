import React from "react";
import { useFocusOnOpen } from "../../hooks/settleFocus";
import { BraillerKeys, BraillerKeysHelp } from "../BraillerKeys/BraillerKeys";
import { Cell } from "../Cell/Cell";
import { ChordPad } from "../ChordPad/ChordPad";
import { ClearButton } from "../ClearButton/ClearButton";
import { useBrailleKeys } from "../../hooks/useBrailleKeys";
import { COURSES, Course } from "../../courses";
import {
  CellType,
  CLEAR_CELL,
  letterForCell,
  raisedDots,
  spokenLetter,
} from "../../game/braille";
import type { DotEntry } from "../../game/settings";
import { BackIcon } from "../Icons/Icons";
import "./Board.css";

type Reading = { course: Course; letter?: string };

const describeCell = (cells: CellType, readings: Reading[]): string => {
  const raised = raisedDots(cells);
  if (raised.length === 0) {
    return "Cell is empty.";
  }
  // Never end a sentence on a single letter: screen readers read "w." as an
  // abbreviation and run straight into the next sentence without a pause.
  const parts = readings.map(({ course, letter }) =>
    letter
      ? `${spokenLetter(letter, course.id)} in ${course.name}.`
      : `No ${course.name} letter.`
  );
  return `Dots ${raised.join(", ")} raised. ${parts.join(" ")}`;
};

type ResultProps = {
  label: string;
  lang: string;
  letter?: string;
  spoken?: string;
  /** No dots raised yet. */
  blank?: boolean;
};

const Result = ({ label, lang, letter, spoken, blank }: ResultProps) => (
  <div className="result" data-found={letter ? "" : undefined}>
    <dt>{label}</dt>
    <dd>
      {letter && spoken ? (
        <>
          <span className="letter" lang={lang} aria-hidden="true">
            {letter}
          </span>
          <span className="sr-only">{spoken}</span>
        </>
      ) : letter ? (
        <span className="letter" lang={lang}>
          {letter}
        </span>
      ) : (
        // Nothing raised yet is a dash; dots that spell nothing say so.
        blank ? (
          <>
            <span className="letter" aria-hidden="true">
              –
            </span>
            <span className="sr-only">No letter</span>
          </>
        ) : (
          <span className="letter none">not a letter</span>
        )
      )}
    </dd>
  </div>
);

type BoardProps = {
  dotEntry: DotEntry;
  /** Print key letters on the brailler keys. */
  showKeyLetters?: boolean;
  /** Letter and number keys type dots (Settings > Keyboard). */
  keyShortcuts?: boolean;
  /** Back to Home. */
  onHome: () => void;
};

/** Explore: free play with one cell, every course's letter shown at once. */
export const Board = ({
  dotEntry,
  showKeyLetters = true,
  keyShortcuts = true,
  onHome,
}: BoardProps) => {
  const [positions, setPositions] = React.useState<CellType>(CLEAR_CELL);

  // One result per course, so a new course file shows up here on its own.
  const readings: Reading[] = COURSES.map((course) => ({
    course,
    letter: letterForCell(positions, course.id),
  }));

  const toggleDot = React.useCallback((dot: keyof CellType) => {
    setPositions((current) => ({ ...current, [dot]: !current[dot] }));
  }, []);

  const clearCell = React.useCallback(() => setPositions(CLEAR_CELL), []);

  // Listens on the document while Explore is open, so the keys work without
  // clicking into the pad first.
  useBrailleKeys({
    onToggleDot: toggleDot,
    onChord: setPositions,
    onClear: clearCell,
    keyShortcuts,
  });

  const headingRef = React.useRef<HTMLHeadingElement>(null);
  useFocusOnOpen(headingRef);

  const helpId = React.useId();
  const withKeys = dotEntry === "keys";

  return (
    <div className={withKeys ? "screen board board-keys" : "screen board"}>
      <header className="frame">
        <button type="button" className="round-button" aria-label="Home" onClick={onHome}>
          <BackIcon />
        </button>
      </header>

      <div className="prompt-block board-prompt">
        <p className="eyebrow">Explore</p>
        <h2 ref={headingRef} tabIndex={-1} className="task">
          Raise dots, see the letter
        </h2>
        <p className="board-intro">Every alphabet reads the cell at once.</p>
      </div>

      <div className="board-stage">
        {withKeys ? (
          // Read-only: the keys below are the buttons, and the status
          // region says the dots in words.
          <Cell positions={positions} size="medium" />
        ) : (
          <Cell positions={positions} onClick={toggleDot} describedBy={helpId} />
        )}

        <dl className="results" aria-label="Translation">
          {readings.map(({ course, letter }) => {
            const spoken = letter && spokenLetter(letter, course.id);
            return (
              <Result
                key={course.id}
                label={course.name}
                lang={course.lang}
                letter={letter}
                spoken={spoken !== letter ? spoken : undefined}
                blank={raisedDots(positions).length === 0}
              />
            );
          })}
        </dl>
      </div>

      {/* On screen only while keyboard focus is in the keys. */}
      {withKeys && <BraillerKeysHelp id={helpId} shortcuts={keyShortcuts} />}

      {withKeys ? (
        <div className="action base brailler-base">
          <BraillerKeys
            positions={positions}
            onToggleDot={toggleDot}
            onChord={setPositions}
            describedBy={helpId}
            showLetters={showKeyLetters}
            shortcuts={keyShortcuts}
          />
          <ClearButton onClick={clearCell} />
        </div>
      ) : (
        <>
          <div className="board-clear">
            <ClearButton onClick={clearCell} />
          </div>
          {/* Keyboard help: quiet, at the foot of the screen. */}
          <div className="board-keyboard">
            <p id={helpId} className="sr-only">
              Select a dot to raise or lower it.
              {keyShortcuts && (
                <>
                  {" "}
                  On a keyboard, press <kbd>1</kbd> to <kbd>6</kbd>, or type a
                  whole letter as a chord in the braille keyboard below.
                </>
              )}
            </p>
            {keyShortcuts && <ChordPad />}
          </div>
        </>
      )}

      <p className="sr-only" role="status">
        {describeCell(positions, readings)}
      </p>
    </div>
  );
};
