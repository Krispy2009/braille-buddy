import React from "react";
import { DailyPuzzle, hintText, letterMarks, MAX_TRIES, wordCells, wordLetters } from "../../daily/daily";
import { LANGUAGE_TAGS } from "../../game/braille";
import { dotsInWords } from "../../game/cells";
import { CellRow } from "../Cell/CellRow";
import { LetterLookup } from "./LetterLookup";
import { Tries, TryRow } from "./Tries";
import { Word } from "./Word";

type ReadHalfProps = {
  puzzle: DailyPuzzle;
  /** Normalised words typed so far. */
  tries: readonly string[];
  solved: boolean;
  finished: boolean;
  status: string;
  /** Returns true when the guess was taken as a try. */
  onGuess: (text: string) => boolean;
  headingRef: React.Ref<HTMLHeadingElement>;
};

/** Part 1: the word in braille cells; the player types it in print. */
/** How long after Check the hint goes to the live region. */
export const SAY_AFTER_MS = 500;

export const ReadHalf = ({
  puzzle,
  tries,
  solved,
  finished,
  status,
  onGuess,
  headingRef,
}: ReadHalfProps) => {
  const language = puzzle.course;
  const [text, setText] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const inputId = React.useId();
  const promptId = React.useId();
  const statusId = React.useId();
  // The hint is put in the live region a moment after Check, not at once.
  // Pressing Enter makes VoiceOver say the typed word, and a hint posted
  // while it did so was dropped.
  const [ready, setReady] = React.useState(status);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setReady(status), SAY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [status]);
  const said = ready === status ? status : "";
  const cells = wordCells(puzzle.read, language);
  const answer = wordLetters(puzzle.read);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    // Kept to edit for the next try, and the first letter typed replaces
    // it. Not selected now: selecting makes a screen reader read the field
    // out, over the hint the status region is saying.
    replaceNext.current = onGuess(text);
  };

  const replaceNext = React.useRef(false);
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!replaceNext.current) return;
    replaceNext.current = false;
    const typing =
      [...event.key].length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (typing) event.currentTarget.select();
  };

  const rows: TryRow[] = tries.map((guess) => {
    const marks = letterMarks(guess, puzzle.read);
    const guessed = wordLetters(guess);
    const length = Math.max(guessed.length, answer.length);
    return {
      places: Array.from({ length }, (_, at) => guessed[at] ?? "_"),
      marks: Array.from({ length }, (_, at) => marks[at] ?? false),
      text: (
        <>
          <span lang={LANGUAGE_TAGS[language]}>{guess}</span>.{" "}
          {guess === puzzle.read ? "Right." : hintText(marks, guessed.length)}
        </>
      ),
    };
  });

  return (
    <div className="daily-half">
      <h3 ref={headingRef} tabIndex={-1} className="task">
        Read it
      </h3>
      <p className="eyebrow">
        Part 1 of 2
        {!finished && ` · try ${tries.length + 1} of ${MAX_TRIES}`}
      </p>
      <p id={promptId} className="daily-prompt">
        What word do these {cells.length} braille cells spell?
      </p>
      <CellRow cells={cells} size="medium" />
      <ol className="sr-only" aria-label="The cells in words">
        {cells.map((cell, index) => (
          <li key={index}>
            Cell {index + 1}: {dotsInWords(cell)}
          </li>
        ))}
      </ol>

      <Tries rows={rows} label="Your tries" />
      {!finished && <LetterLookup language={language} />}

      {finished ? (
        <p className="daily-answer">
          {solved ? "Yes! " : "The word is "}
          <Word word={puzzle.read} language={language} />
        </p>
      ) : (
        <form className="daily-form" onSubmit={submit}>
          <label htmlFor={inputId} className="daily-label">
            Type the word in print
          </label>
          <div className="daily-input-row">
            <input
              ref={inputRef}
              id={inputId}
              className="daily-input"
              type="text"
              lang={LANGUAGE_TAGS[language]}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={`${promptId} ${statusId}`}
              value={text}
              onKeyDown={onKeyDown}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" className="primary-button daily-check">
              Check
            </button>
          </div>
        </form>
      )}
      <p id={statusId} role="status" className={finished ? "sr-only" : "feedback daily-status"}>
        {said}
      </p>
    </div>
  );
};
