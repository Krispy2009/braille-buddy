import React from "react";
import { getCourse } from "../../courses";
import {
  cellsForLetter,
  kindOfLetter,
  Language,
} from "../../game/braille";
import { dotsInWords } from "../../game/cells";
import { Cell } from "../Cell/Cell";
import { Letter } from "../Practice/Letter";

/**
 * The course's alphabet on small cards, folded away in the puzzle. The puzzle
 * is open to everyone, so a player who has not met every letter yet can look
 * one up here instead of guessing.
 */
export const LetterLookup = ({ language }: { language: Language }) => {
  const course = getCourse(language);
  const letters = course.lessons
    .flatMap((lesson) => lesson.letters)
    .filter((letter) => kindOfLetter(letter, language) === "letter");
  // The cards are only drawn once the list is opened.
  const [open, setOpen] = React.useState(false);
  return (
    <details
      className="daily-lookup"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{open ? "Hide the letters" : "Look up a letter's dots"}</summary>
      {open && (
        <ul className="daily-lookup-list">
          {letters.map((letter) => {
            const cell = cellsForLetter(letter, language)?.[0];
            if (!cell) return null;
            return (
              <li key={letter} className="daily-lookup-letter">
                {/* Greek letters are said by name, as everywhere else. */}
                <Letter letter={letter} language={language} className="daily-lookup-print" />
                <Cell positions={cell} size="small" />
                <span className="sr-only">: {dotsInWords(cell)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
};
