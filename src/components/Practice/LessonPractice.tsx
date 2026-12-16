import React from "react";
import { focusAfterSettle } from "../../hooks/settleFocus";
import type { Course, Lesson } from "../../courses";
import {
  cellsForLetter,
  CellType,
  CLEAR_CELL,
  DotKey,
  itemId,
  ItemId,
  kindOfLetter,
  LANGUAGE_TAGS,
  parseItemId,
  raisedDots,
} from "../../game/braille";
import {
  CellEntry,
  clearCurrentCell,
  currentCell,
  dotsInWords,
  entryLabel,
  firstEmptyCell,
  isLastCell,
  moveToCell,
  nextCell,
  previousCell,
  setCurrentCell,
  startEntry,
  toggleEntryDot,
} from "../../game/cells";
import {
  completeLesson,
  entriesNoun,
  LEARNT_BOX,
  lessonStates,
  metLetters,
} from "../../game/lessons";
import {
  currentStreak,
  POINTS_PER_CORRECT,
  Progress,
  recordAnswer,
} from "../../game/progress";
import type { DotEntry } from "../../game/settings";
import { useBrailleKeys } from "../../hooks/useBrailleKeys";
import { useEscape } from "../../hooks/useEscape";
import { BraillerKeys, BraillerKeysHelp } from "../BraillerKeys/BraillerKeys";
import { Cell, MarkIcon } from "../Cell/Cell";
import { CellRow } from "../Cell/CellRow";
import { ChordPad } from "../ChordPad/ChordPad";
import { ClearButton } from "../ClearButton/ClearButton";
import { CloseIcon } from "../Icons/Icons";
import { Choices } from "./Choices";
import { FinishDeck } from "./FinishDeck";
import { Letter } from "./Letter";
import { daysInARow, daysWord } from "./Score";
import {
  Answer,
  answerCells,
  choicePrompt,
  choiceTask,
  dotMarks,
  Finished,
  finishedText,
  isRightCells,
  makeQuestion,
  masteryText,
  missText,
  namedLetters,
  Question,
  QuestionSource,
  resultText,
} from "./question";

type LessonPracticeProps = {
  course: Course;
  /** Leave out to practise every letter met so far. */
  lesson?: Lesson;
  dotEntry: DotEntry;
  showKeyLetters: boolean;
  keyShortcuts: boolean;
  progress: Progress;
  onProgress: (next: Progress) => void;
  onBack: () => void;
  /** The finished lesson's "Back to lessons". Leave out to use onBack. */
  onLessons?: () => void;
  onStartLesson: (lesson: Lesson) => void;
  random: () => number;
  now: () => Date;
};

/** More letters than this get a plain bar instead of one pip each. */
const MAX_PIPS = 8;
const PIP_STATES = ["new", "half", "learnt"] as const;

/** The dots raised in words, for the status region: "Dots 1 and 4 raised." */
const dotsText = (cell: CellType) => {
  if (raisedDots(cell).length === 0) return "No dots raised.";
  const words = dotsInWords(cell);
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} raised.`;
};

type FocusTarget = "heading" | "prompt" | "result" | "pad" | "finish";

// Fixed when the screen opens: a lesson finished halfway through "everything
// so far" must not slip letters the player hasn't been taught into the mix.
const sourceFor = (
  course: Course,
  lesson: Lesson | undefined,
  progress: Progress
): QuestionSource => {
  const met = metLetters(course, progress);
  return lesson
    ? { language: course.id, letters: lesson.letters, others: met, untilLearnt: true }
    : { language: course.id, letters: met, others: [] };
};

/** Checks whether this answer finished the lesson the letter belongs to. */
const finishLesson = (
  course: Course,
  letter: string,
  progress: Progress
): { progress: Progress; finished?: Finished } => {
  const index = course.lessons.findIndex((lesson) =>
    lesson.letters.includes(letter)
  );
  if (index < 0) return { progress };
  const lesson = course.lessons[index];
  const next = completeLesson(course, lesson, progress);
  if (next === progress) return { progress };
  return {
    progress: next,
    finished: {
      lesson,
      next: course.lessons[index + 1],
      courseDone: lessonStates(course, next).every((state) => state === "done"),
    },
  };
};

export const LessonPractice = ({
  course,
  lesson,
  dotEntry,
  showKeyLetters,
  keyShortcuts,
  progress,
  onProgress,
  onBack,
  onLessons = onBack,
  onStartLesson,
  random,
  now,
}: LessonPracticeProps) => {
  const language = course.id;
  const [source] = React.useState(() => sourceFor(course, lesson, progress));
  const [question, setQuestion] = React.useState<Question>(() =>
    makeQuestion(source, progress, undefined, random)
  );
  // What the player is writing: one cell for a letter, more for a number
  // or a two-cell sign.
  const [entry, setEntry] = React.useState<CellEntry>(() =>
    startEntry(answerCells(question.item).length)
  );
  const [answer, setAnswer] = React.useState<Answer | null>(null);
  const [finished, setFinished] = React.useState<Finished | null>(null);
  const [status, setStatus] = React.useState("");
  // Whether the status region says the dots raised, after a dot changed.
  const [dotsSaid, setDotsSaid] = React.useState(false);
  // The result of the last answer, in words. Not a live region: focus moves
  // to the answer sheet it names, so it is read once, as part of that move.
  // A live region announced at the same moment as a focus move was dropped
  // by VoiceOver for most answers.
  const [result, setResult] = React.useState("");
  // Letters missed in this run and not answered right since: they come up
  // more often, since a miss doesn't lower a letter that isn't learnt yet.
  const [missed, setMissed] = React.useState<ItemId[]>([]);
  // On the first cell there is no Previous cell. When it was used to get
  // there, it stays (shut) until focus leaves it, so focus isn't lost and a
  // screen reader still hears which cell it is on.
  const [holdPrevious, setHoldPrevious] = React.useState(false);
  // Opening the screen moves focus to its heading, so a screen reader says
  // which lesson this is before anything else.
  const [focusRequest, setFocusRequest] = React.useState<{
    target: FocusTarget;
  }>({ target: "heading" });

  const promptId = React.useId();
  const resultId = React.useId();
  const keysHelpId = React.useId();
  const cellLabelId = React.useId();
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const promptRef = React.useRef<HTMLHeadingElement>(null);
  const nextRef = React.useRef<HTMLButtonElement>(null);
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const finishRef = React.useRef<HTMLButtonElement>(null);
  const padRef = React.useRef<HTMLDivElement>(null);
  // Chord typists who answered from the pad (or the brailler keys) go back
  // to it, so they don't have to Tab past six dots and two buttons for
  // every question.
  const returnToPad = React.useRef(false);

  React.useEffect(() => {
    const refs = {
      heading: headingRef,
      prompt: promptRef,
      result: sheetRef,
      pad: padRef,
      finish: finishRef,
    };
    const focus = () => (refs[focusRequest.target].current ?? promptRef.current)?.focus();
    // The screen's heading, the answer sheet and the pad for a new question
    // are new to the page, so focus waits for them to settle (in VoiceOver
    // testing, the pad straight away was often silent). The next question's
    // prompt was read reliably at once.
    if (focusRequest.target !== "prompt") return focusAfterSettle(focus);
    focus();
  }, [focusRequest]);

  const { letter } = parseItemId(question.item);
  const asking = answer === null;
  const writing = asking && question.kind === "dots";
  const withKeys = writing && dotEntry === "keys";
  const title = lesson ? lesson.title : "Everything so far";
  // Right answers per letter, up to the two that make it learnt: the rule
  // itself, drawn as the progress. A miss never takes one away.
  const inARow = source.letters.map((entry) =>
    Math.min(progress.letters[itemId(language, entry)]?.box ?? 0, LEARNT_BOX)
  );
  const learnt = inARow.filter((count) => count === LEARNT_BOX).length;
  const halfway = source.letters.filter(
    (_, index) => inARow[index] === LEARNT_BOX - 1
  );
  const halfwayNames = namedLetters(halfway, language);
  const noun = entriesNoun(course, source.letters);
  const answerDots = answerCells(question.item);
  // Numbers and two-cell signs are written one cell at a time.
  const multi = answerDots.length > 1;
  const positions = currentCell(entry);

  const finish = (result: Answer) => {
    const answered = recordAnswer(progress, question.item, result.correct, now());
    const outcome = finishLesson(course, letter, answered);
    onProgress(outcome.progress);
    setAnswer(result);
    setFinished(outcome.finished ?? null);
    setMissed((current) => [
      ...current.filter((item) => item !== question.item),
      ...(result.correct ? [] : [question.item]),
    ]);
    const box = answered.letters[question.item]?.box ?? 0;
    const mastery = result.correct
      ? masteryText(question.item, box)
      : missText(question.item, box);
    const said = outcome.finished
      ? `${resultText(question.item, result)} ${finishedText(course, outcome.finished)} You have ${outcome.progress.points} points, ${daysInARow(currentStreak(outcome.progress, now()))}.`
      : [resultText(question.item, result), mastery].filter(Boolean).join(" ");
    setResult(said);
    setStatus("");
    setFocusRequest({ target: "result" });
  };

  // Moving between cells is said in the live region, since focus stays on
  // the dots: "Cell 2 of 2, no dots raised."
  const goToCell = (next: CellEntry) => {
    setEntry(next);
    const cell = currentCell(next);
    setDotsSaid(false);
    setStatus(
      `${entryLabel(next)}, ${
        raisedDots(cell).length === 0 ? "no dots raised" : `${dotsInWords(cell)} raised`
      }.`
    );
  };

  const check = () => {
    if (!writing) return;
    const empty = firstEmptyCell(entry);
    if (empty >= 0) {
      if (multi) {
        setEntry(moveToCell(entry, empty));
        setDotsSaid(false);
        setStatus(
          `Raise at least one dot in cell ${empty + 1}, then check your answer.`
        );
      } else {
        setDotsSaid(false);
        setStatus("Raise at least one dot, then check your answer.");
      }
      return;
    }
    returnToPad.current = !!padRef.current?.contains(document.activeElement);
    finish({
      kind: "dots",
      correct: isRightCells(question.item, entry.cells),
      cells: [...entry.cells],
    });
  };

  /** Enter and the main button: the next cell, or check on the last one. */
  const submit = () => {
    if (!writing) return;
    if (isLastCell(entry)) {
      check();
      return;
    }
    if (raisedDots(positions).length === 0) {
      setDotsSaid(false);
      setStatus(`Raise at least one dot in cell ${entry.current + 1} first.`);
      return;
    }
    goToCell(nextCell(entry));
  };

  const choose = (choice: string) => {
    if (!asking) return;
    finish({ kind: "letter", correct: choice === letter, choice });
  };

  const goNext = () => {
    const next = makeQuestion(source, progress, question.item, random, missed);
    setQuestion(next);
    setEntry(startEntry(answerCells(next.item).length));
    setAnswer(null);
    setFinished(null);
    setStatus("");
    setDotsSaid(false);
    setResult("");
    // The question is read by moving focus to it, not by the live region.
    setFocusRequest({
      target: next.kind === "dots" && returnToPad.current ? "pad" : "prompt",
    });
  };

  // A dot changed from the keys, a chord or a click: the status region says
  // the dots now raised (not the letter they make, which would give the
  // answer away), as Explore does. Focus stays put, so it is heard.
  const changedDots = () => {
    setStatus("");
    setDotsSaid(true);
  };

  const toggleDot = (dot: DotKey) => {
    if (writing) {
      setEntry((current) => toggleEntryDot(current, dot));
      changedDots();
    }
  };

  const setPositions = (cell: CellType) => {
    setEntry((current) => setCurrentCell(current, cell));
    changedDots();
  };

  useBrailleKeys({
    onToggleDot: toggleDot,
    onChord: (cell) => writing && setPositions(cell),
    onClear: () => {
      if (!writing) return;
      setEntry(clearCurrentCell);
      changedDots();
    },
    // Once answered, Enter does what the sheet's main button does.
    onSubmit: () => (asking ? submit() : finished ? finishRef.current?.click() : goNext()),
    keyShortcuts,
    // Escape closes the lesson, like the close button; Backspace clears.
    escapeClears: false,
  });
  useEscape(onBack);

  const nextLesson = finished && !finished.courseDone ? finished.next : undefined;
  const total = source.letters.length;
  // One pip per letter while they fit in the frame; "Everything so far" can
  // hold a whole alphabet, so it keeps a plain bar.
  const pips = total <= MAX_PIPS;
  const answeredBox = progress.letters[question.item]?.box ?? 0;
  const right = answer?.correct === true;
  const kind = kindOfLetter(letter, language);
  const finishedCount = finished?.lesson.letters.length ?? 0;
  const finishedNoun = finished ? entriesNoun(course, finished.lesson.letters) : noun;
  const streak = currentStreak(progress, now());
  // The cell label is part of what the dots describe, so a screen reader
  // hears "Cell 1 of 2" with the question.
  const describedBy = multi ? `${promptId} ${cellLabelId}` : promptId;
  // A miss compares what was given with the answer, dot by dot: extra dots
  // crossed on the given side, missed ones ringed on the answer's.
  const givenCells =
    answer?.kind === "dots"
      ? answer.cells
      : answer?.kind === "letter"
        ? (cellsForLetter(answer.choice, language) ?? [CLEAR_CELL])
        : [];
  const marks = dotMarks(givenCells, answerDots);
  const marked = (kind: "extra" | "missed") =>
    (kind === "extra" ? marks.given : marks.answer).some(
      (cell) => Object.keys(cell).length > 0
    );

  // The action area is one element throughout, so the live region inside it
  // is never remounted: while writing it is the brailler base (or a plain
  // row), once answered it becomes the feedback sheet.
  const sheetFocus = answer !== null;
  const actionClass = answer
    ? `action sheet ${right ? "sheet-right" : "sheet-wrong"}${finished ? " sheet-finish" : ""}`
    : withKeys
      ? "action base brailler-base"
      : "action";

  // Both sheets are paper, so the main button is the black one on either.
  const mainButton = "primary-button";

  return (
    <div className="screen lesson">
      <header className="frame">
        <button
          type="button"
          className="round-button"
          aria-label="Close lesson"
          onClick={onBack}
        >
          <CloseIcon />
        </button>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`${noun.charAt(0).toUpperCase()}${noun.slice(1)} learnt`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={learnt}
          aria-valuetext={
            pips && halfway.length > 0
              ? `${learnt} of ${total} ${noun} learnt. ${halfwayNames.charAt(0).toUpperCase()}${halfwayNames.slice(1)} ${
                  halfway.length === 1 ? "needs" : "need"
                } one more right answer.`
              : `${learnt} of ${total} ${noun} learnt`
          }
          data-pips={pips || undefined}
        >
          {pips ? (
            source.letters.map((entry, index) => (
              <span key={entry} className="pip" aria-hidden="true">
                <span className="pip-letter" lang={LANGUAGE_TAGS[language]}>
                  {entry}
                </span>
                <span className="pip-dots" data-state={PIP_STATES[inARow[index]]}>
                  <span className="pip-dot" />
                  <span className="pip-dot" />
                </span>
              </span>
            ))
          ) : (
            <span
              className="progress-fill"
              style={{ width: `${total ? (learnt / total) * 100 : 0}%` }}
            />
          )}
        </div>
        <span className="progress-count" aria-hidden="true">
          {learnt}/{total}
        </span>
      </header>

      {/* A plain div, not a labelled section: a region named after the heading
          would have its name read twice when focus lands on the heading. */}
      <div className="prompt-block">
        <h2 ref={headingRef} tabIndex={-1} className="eyebrow lesson-heading">
          <span>
            {course.name}
            <span className="sr-only">:</span>
          </span>{" "}
          <span aria-hidden="true">· </span>
          {title}
        </h2>
        <h3 id={promptId} ref={promptRef} tabIndex={-1} className="task prompt">
          {finished ? (
            `You learnt ${finishedCount} new ${
              finishedCount === 1 ? finishedNoun.slice(0, -1) : finishedNoun
            }`
          ) : question.kind === "dots" ? (
            kind === "letter" ? (
              <>
                Write the {[...letter].length > 1 ? "letters" : "letter"}{" "}
                <Letter letter={letter} language={language} className="letter-chip" />{" "}
                in braille
              </>
            ) : (
              // Read as "Write number 7 in braille" or "Write the question
              // mark in braille": the spoken name says what it is.
              <>
                Write {kind === "punctuation" && "the "}
                <Letter letter={letter} language={language} className="letter-chip" />{" "}
                in braille
              </>
            )
          ) : (
            // The cell is the question, so the dots aren't printed: shown
            // "Which letter is this?", heard "Which letter has dots 1 and
            // 4?" (the cell is hidden from screen readers). One name, so
            // the heading and the choices it labels are read as one question.
            <>
              <span aria-hidden="true">{choiceTask(question.item)}</span>
              <span className="sr-only">{choicePrompt(question.item)}</span>
            </>
          )}
        </h3>
      </div>

      {finished ? (
        <div className="hero">
          <FinishDeck letters={finished.lesson.letters} language={language} />
        </div>
      ) : (
        <div className="hero">
          {writing && multi && (
            <>
              <p id={cellLabelId} className="eyebrow cell-position">
                {entryLabel(entry)}
              </p>
              <CellRow
                cells={entry.cells}
                current={entry.current}
                onSelect={(index) => goToCell(moveToCell(entry, index))}
                label="Cells of your answer"
              />
            </>
          )}
          {writing && !withKeys ? (
            <Cell positions={positions} onClick={toggleDot} describedBy={describedBy} />
          ) : writing ? (
            <Cell positions={positions} size="medium" />
          ) : (
            <CellRow
              cells={question.kind === "dots" ? entry.cells : answerDots}
              // After the answer the cells make room for the feedback sheet.
              size="medium"
            />
          )}
          {question.kind === "letter" && (
            <Choices
              choices={question.choices}
              language={language}
              answer={letter}
              chosen={answer?.kind === "letter" ? answer.choice : undefined}
              labelledBy={promptId}
              onChoose={choose}
            />
          )}
          {writing && !withKeys && keyShortcuts && (
            <ChordPad ref={padRef} canSubmit labelledBy={describedBy} />
          )}
          {withKeys && (
            <>
              <p className="eyebrow keys-hint" aria-hidden="true">
                tap one key, or several at once
              </p>
              <BraillerKeysHelp id={keysHelpId} canSubmit shortcuts={keyShortcuts} />
            </>
          )}
        </div>
      )}

      {/* After a written answer the sheet takes focus, named by the result.
          After a chosen letter focus stays on it and the live region below
          says the result, so the sheet stays plain: turning it into a group
          at that moment made VoiceOver skip the live region inside it. */}
      <div
        ref={sheetRef}
        className={actionClass}
        role={sheetFocus ? "group" : undefined}
        aria-labelledby={sheetFocus ? resultId : undefined}
        tabIndex={sheetFocus ? -1 : undefined}
      >
        {withKeys && (
          <BraillerKeys
            ref={padRef}
            positions={positions}
            onToggleDot={toggleDot}
            onChord={setPositions}
            labelledBy={describedBy}
            describedBy={keysHelpId}
            showLetters={showKeyLetters}
            shortcuts={keyShortcuts}
          />
        )}
        {/* Shown, not announced: the result in words follows. */}
        {answer && (
          <div className="sheet-head" aria-hidden="true">
            {finished ? (
              <span className="stamp stamp-done">Lesson done</span>
            ) : (
              <span className={right ? "stamp" : "stamp stamp-miss"}>
                {right ? "Got it" : "Not quite"}
              </span>
            )}
            {/* What the answer did for its letter. A miss shows the pip
                unchanged: nothing earned is taken away. */}
            {!finished && (!right || answeredBox <= LEARNT_BOX) && (
              <span className="mastery-note">
                <span
                  className="pip-dots"
                  data-state={PIP_STATES[Math.min(answeredBox, LEARNT_BOX)]}
                >
                  <span className="pip-dot" />
                  <span className="pip-dot" />
                </span>
                <span>
                  {answeredBox >= LEARNT_BOX ? (
                    <>
                      <Letter letter={letter} language={language} className="letter-chip" />{" "}
                      {right ? "learnt!" : "still learnt"}
                    </>
                  ) : (
                    <>
                      {right ? "One" : answeredBox === 0 ? "Two" : "Still one"} more for{" "}
                      <Letter letter={letter} language={language} className="letter-chip" />
                    </>
                  )}
                </span>
              </span>
            )}
          </div>
        )}
        {/* The points are the one thing the stamp and the pip don't show. */}
        {right && !finished && (
          <p className="sheet-points" aria-hidden="true">
            <b>+{POINTS_PER_CORRECT}</b> points
          </p>
        )}
        {/* The result in full is for screen readers only: the stamp, the pip
            and the compare cells show it. It names the sheet, which takes
            focus. */}
        {answer && (
          <p id={resultId} className="sr-only" data-result="">
            {result}
          </p>
        )}
        {/* Hints such as "Raise at least one dot", said while focus stays
            put. It stays the same element throughout, so it is never
            remounted. */}
        <p role="status" className={answer ? "feedback sr-only" : "feedback"}>
          {status}
          {writing && dotsSaid && <span className="sr-only">{dotsText(positions)}</span>}
        </p>
        {answer && !answer.correct && (
          <div className="compare" aria-hidden="true">
            <div className="compare-cells">
              <div className="compare-side">
                <span className="compare-label">
                  {answer.kind === "dots" ? (
                    "You wrote"
                  ) : (
                    // Each letter set as a chip, so a lone a or i never reads
                    // as a word: the choice flat and dashed, as it lies in the
                    // row above, the answer raised.
                    <>
                      You chose{" "}
                      <Letter
                        letter={answer.choice}
                        language={language}
                        className="letter-chip compare-chip compare-chip-miss"
                      />
                    </>
                  )}
                </span>
                <CellRow cells={givenCells} size="small" marks={marks.given} />
              </div>
              <div className="compare-side">
                <span className="compare-label">
                  Answer{" "}
                  <Letter letter={letter} language={language} className="letter-chip compare-chip" />
                </span>
                <CellRow cells={answerDots} size="small" marks={marks.answer} />
              </div>
            </div>
            {/* A key to the marks, only those shown. */}
            {(marked("extra") || marked("missed")) && (
              <p className="compare-key">
                {marked("extra") && (
                  <span>
                    <MarkIcon mark="extra" /> extra
                  </span>
                )}
                {marked("missed") && (
                  <span>
                    <MarkIcon mark="missed" /> missed
                  </span>
                )}
              </p>
            )}
          </div>
        )}
        {finished && (
          <p className="finish-totals" aria-hidden="true">
            <span>
              <b>{progress.points}</b> points
            </span>
            <span>
              <b>{streak}</b> {daysWord(streak)}
            </span>
            {nextLesson && (
              <span>
                <b>{nextLesson.title}</b> open
              </span>
            )}
          </p>
        )}
        {finished && nextLesson && (
          <button
            ref={finishRef}
            type="button"
            className={mainButton}
            onClick={() => onStartLesson(nextLesson)}
          >
            Next lesson
          </button>
        )}
        {answer ? (
          <div className={finished ? "sheet-links" : "sheet-next"}>
            {finished && (
              <button
                ref={nextLesson ? undefined : finishRef}
                type="button"
                className={nextLesson ? "quiet-button" : mainButton}
                onClick={onLessons}
              >
                Back to lessons
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              className={finished ? "quiet-button" : mainButton}
              onClick={goNext}
            >
              {finished ? "Keep practising" : "Next question"}
            </button>
          </div>
        ) : (
          question.kind === "dots" && (
            <>
              <button
                type="button"
                className={withKeys ? "key-button" : "primary-button"}
                onClick={submit}
              >
                {isLastCell(entry) ? "Check" : "Next cell"}
              </button>
              {multi && (entry.current > 0 || holdPrevious) && (
                <button
                  type="button"
                  className={withKeys ? "quiet-button" : "outline-button"}
                  aria-disabled={entry.current === 0 || undefined}
                  onClick={() => {
                    if (entry.current === 0) return;
                    if (entry.current === 1) setHoldPrevious(true);
                    goToCell(previousCell(entry));
                  }}
                  onBlur={() => setHoldPrevious(false)}
                >
                  Previous cell
                </button>
              )}
              <ClearButton onClick={() => setPositions(CLEAR_CELL)} />
            </>
          )
        )}
      </div>
    </div>
  );
};
