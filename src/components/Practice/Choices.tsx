import { Language } from "../../game/braille";
import { Letter } from "./Letter";

type ChoicesProps = {
  choices: string[];
  language: Language;
  answer: string;
  /** The letter the player picked, once they have answered. */
  chosen?: string;
  labelledBy: string;
  onChoose: (letter: string) => void;
};

export const Choices = ({
  choices,
  language,
  answer,
  chosen,
  labelledBy,
  onChoose,
}: ChoicesProps) => {
  const answered = chosen !== undefined;
  return (
    <div className="choices" role="group" aria-labelledby={labelledBy}>
      {choices.map((letter) => {
        const mark = !answered
          ? undefined
          : letter === answer
            ? "right"
            : letter === chosen
              ? "wrong"
              : undefined;
        return (
          <button
            key={letter}
            type="button"
            className="choice"
            data-mark={mark}
            // Not disabled, nor aria-disabled: the chosen letter keeps focus
            // while the result is said, and VoiceOver announcing it "dimmed"
            // drowned the result out. Once answered a choice does nothing,
            // and only the chosen one stays in the Tab order, so the next
            // stop is the button to go on.
            data-shut={answered || undefined}
            tabIndex={answered && letter !== chosen ? -1 : undefined}
            onClick={() => {
              if (!answered) onChoose(letter);
            }}
          >
            <Letter letter={letter} language={language} />
            {/* The result is announced in words, the marks are for sight. */}
            {mark && (
              <span className="choice-mark" aria-hidden="true">
                {mark === "right" ? "✓" : "✗"}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
