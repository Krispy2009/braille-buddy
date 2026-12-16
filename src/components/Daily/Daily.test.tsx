import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { getCourse } from "../../courses";
import {
  hintText,
  letterMarks,
  puzzleForDay,
  shareMessage,
  spellWord,
  wordCells,
} from "../../daily/daily";
import { loadDaily } from "../../daily/storage";
import { Language, raisedDots } from "../../game/braille";
import { emptyProgress, Progress } from "../../game/progress";
import type { DotEntry } from "../../game/settings";
import { Daily } from "./Daily";

const DAY = new Date(2026, 10, 15, 12);
const now = () => DAY;
const english = puzzleForDay("english", "2026-11-15")!;

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

type Options = { language?: Language; dotEntry?: DotEntry; onProgress?: (next: Progress) => void };

const Harness = ({ language = "english", dotEntry = "cell", onProgress }: Options) => {
  const [progress, setProgress] = React.useState(emptyProgress);
  return (
    <Daily
      course={getCourse(language)}
      dotEntry={dotEntry}
      showKeyLetters
      keyShortcuts
      progress={progress}
      onProgress={(next) => {
        setProgress(next);
        onProgress?.(next);
      }}
      onBack={() => {}}
      now={now}
    />
  );
};

const open = (options: Options = {}) => {
  const user = userEvent.setup();
  const view = render(<Harness {...options} />);
  return { user, ...view };
};

/** The word with one letter changed, so the rest are still right. */
const misspell = (word: string, at: number, by = "q") => {
  const letters = [...word];
  letters[at] = letters[at] === by ? "z" : by;
  return letters.join("");
};

const input = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Type the word in print" });
const status = () => screen.getByRole("status");
/** How a finished half went: focus moves to it, so it is read once. */
const outcome = () => document.querySelector<HTMLElement>(".daily-outcome")?.parentElement ?? null;

const typeWord = async (user: ReturnType<typeof userEvent.setup>, word: string) => {
  await user.clear(input());
  await user.type(input(), word);
  await user.click(screen.getByRole("button", { name: "Check" }));
};

const dotsOf = (word: string, language: Language = "english") =>
  wordCells(word, language).map(raisedDots);

/** Writes cells by clicking: each cell's button, Clear dots, then its dots. */
const writeCells = async (user: ReturnType<typeof userEvent.setup>, cells: number[][]) => {
  for (const [index, dots] of cells.entries()) {
    await user.click(
      screen.getByRole("button", { name: new RegExp(`^Cell ${index + 1} of ${cells.length},`) })
    );
    await user.click(screen.getByRole("button", { name: "Clear dots" }));
    for (const dot of dots) {
      await user.click(screen.getByRole("button", { name: new RegExp(`^Dot ${dot}\\b`) }));
    }
  }
  await user.click(screen.getByRole("button", { name: "Check word" }));
};

const finishRead = async (user: ReturnType<typeof userEvent.setup>) => {
  await typeWord(user, english.read);
  await user.click(screen.getByRole("button", { name: "Go on to Write it" }));
};

describe("Read it", () => {
  test("opens with focus on the heading and shows the word as cells, said in words", async () => {
    open();
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: /^Daily puzzle: English, / })).toHaveFocus());
    expect(screen.getByRole("heading", { level: 2 })).toHaveAccessibleName(
      "Daily puzzle: English, 15 Nov 2026"
    );
    expect(screen.getByRole("heading", { level: 3, name: "Read it" })).toBeInTheDocument();
    expect(screen.getByText("Part 1 of 2 · try 1 of 3")).toBeInTheDocument();
    const words = screen.getByRole("list", { name: "The cells in words" });
    const cells = dotsOf(english.read);
    expect(within(words).getAllByRole("listitem")).toHaveLength(cells.length);
    expect(within(words).getAllByRole("listitem")[0]).toHaveTextContent(/^Cell 1: dots? /);
    // The cells themselves are hidden; the list says them (for screen readers only).
    expect(words).toHaveClass("sr-only");
    expect(document.querySelector(".cell-row")).toHaveAttribute("aria-hidden", "true");
  });

  test("the right word on the first try", async () => {
    const { user } = open();
    await typeWord(user, english.read.toUpperCase());
    expect(outcome()).toHaveTextContent(
      `Yes! The word is ${english.read} (${spellWord(english.read, "english")}).`
    );
    await waitFor(() => expect(outcome()).toHaveFocus());
    // Not also said by the live region, and the way on is the next Tab stop.
    await waitFor(() => expect(status()).toHaveTextContent(""));
    await user.tab();
    await waitFor(() => expect(screen.getByRole("button", { name: "Go on to Write it" })).toHaveFocus());
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(loadDaily("2026-11-15", "english").read).toEqual([english.read]);
  });

  test("a wrong try says which letters are right and keeps the word to edit", async () => {
    const { user } = open();
    const guess = misspell(english.read, 1);
    await typeWord(user, guess);
    const hint = hintText(letterMarks(guess, english.read), guess.length);
    await waitFor(() => expect(status()).toHaveTextContent(`Not quite. ${hint} Two more tries.`));
    expect(input()).toHaveValue(guess);
    expect(screen.getByText("Part 1 of 2 · try 2 of 3")).toBeInTheDocument();
    const tries = screen.getByRole("list", { name: "Your tries" });
    expect(within(tries).getByRole("listitem")).toHaveTextContent(`${guess}. ${hint}`);
    // Shape and mark, not only colour.
    expect(tries.querySelectorAll('[data-mark="right"]')).toHaveLength(english.read.length - 1);
    expect(tries.querySelector('[data-mark="other"]')).toHaveTextContent("·");
  });

  test("after a wrong try the field keeps focus and the word, and typing replaces it", async () => {
    const { user } = open();
    await user.type(input(), "zzz");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(status()).toHaveTextContent("Not quite."));
    await waitFor(() => expect(input()).toHaveFocus());
    // Not selected straight away: that would make a screen reader read the
    // field over the hint.
    expect(input().selectionStart).toBe(input().selectionEnd);
    await user.keyboard("q");
    expect(input()).toHaveValue("q");
  });

  test("the same word twice is not counted, and an empty one asks for a word", async () => {
    const { user } = open();
    await user.click(screen.getByRole("button", { name: "Check" }));
    await waitFor(() => expect(status()).toHaveTextContent("Type the word first, then check it."));
    await typeWord(user, "zzz");
    await typeWord(user, "zzz");
    await waitFor(() => expect(status()).toHaveTextContent("You tried that word already."));
    expect(loadDaily("2026-11-15", "english").read).toEqual(["zzz"]);
  });

  test("three misses show the answer", async () => {
    const { user } = open();
    await typeWord(user, "zzz");
    await typeWord(user, "zzzz");
    await waitFor(() => expect(status()).toHaveTextContent("One more try."));
    await typeWord(user, "zzzzz");
    expect(outcome()).toHaveTextContent(
      `Not this time. The word is ${english.read} (${spellWord(english.read, "english")}).`
    );
    expect(screen.getByText(/The word is/, { selector: ".daily-answer" })).toHaveTextContent(
      english.read
    );
    await waitFor(() => expect(outcome()).toHaveFocus());
  });
});

describe("Write it", () => {
  test("shows the word in print, letter by letter, with focus on its heading", async () => {
    const { user } = open();
    await finishRead(user);
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "Write it" })).toHaveFocus());
    const letters = [...english.write];
    expect(screen.getByText(`Letter 1 of ${letters.length}:`, { exact: false })).toHaveTextContent(
      `Letter 1 of ${letters.length}: ${letters[0]}`
    );
    expect(screen.getByRole("group", { name: "Letters of your answer" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /braille cell/i })).toBeInTheDocument();
    expect(screen.getByRole("application", { name: /^Braille keyboard/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dot 1" }));
    await user.click(screen.getByRole("button", { name: "Next letter" }));
    expect(status()).toHaveTextContent(`Letter 2 of ${letters.length}, ${letters[1]}: no dots raised.`);
    const previous = screen.getByRole("button", { name: "Previous letter" });
    await user.click(previous);
    expect(status()).toHaveTextContent(`Letter 1 of ${letters.length}, ${letters[0]}: dot 1 raised.`);
    // On the first letter it stays, shut, while it has focus, so focus isn't lost.
    await waitFor(() => expect(previous).toHaveFocus());
    expect(previous).toHaveAttribute("aria-disabled", "true");
    await user.click(previous);
    expect(status()).toHaveTextContent(`Letter 1 of ${letters.length}`);
    await user.tab();
    expect(screen.queryByRole("button", { name: "Previous letter" })).not.toBeInTheDocument();
  });

  test("the right word finishes the puzzle and gives points and the streak", async () => {
    const onProgress = vi.fn();
    const { user } = open({ onProgress });
    await finishRead(user);
    await writeCells(user, dotsOf(english.write));
    expect(outcome()).toHaveTextContent(`Yes! You wrote ${english.write}`);
    // Solved, the screen is short: one confirmation line and the tries. The
    // dots in words and the answer cells are for screen readers only.
    const answer = document.querySelector(".daily-answer") as HTMLElement;
    expect(answer.querySelector("p:not(.sr-only)")).toHaveTextContent(new RegExp(`^Yes! ${english.write}`));
    expect(answer.querySelector("p.sr-only")).toHaveTextContent(/in braille: .*dots?/);
    expect(answer.querySelector(".cell-row")).toBeNull();
    expect(document.querySelector(".daily-try-number")).toBeNull();
    // The outcome line (.daily-outcome) also carries .daily-status, so the
    // half's own status line is the one that must be gone.
    expect(document.querySelector(".daily-status:not(.daily-outcome)")).toBeNull();
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress.mock.calls[0][0]).toMatchObject({ points: 50, streak: 1, lastPlayed: "2026-11-15" });
    await user.click(screen.getByRole("button", { name: "See today's result" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "Today's result" })).toHaveFocus());
    // One row per half: its word, the tries in words, and its row of the
    // share grid (hidden from screen readers, which hear the words).
    const [readRow, writeRow] = screen.getAllByRole("listitem");
    expect(readRow).toHaveTextContent(new RegExp(`^Read it${english.read}, spelled .+in 1 try⠿⠀⠀$`));
    expect(writeRow).toHaveTextContent(new RegExp(`^Write it${english.write}, spelled .+in 1 try⠿⠀⠀$`));
    expect(readRow.querySelector(".daily-tally-cells")).toHaveAttribute("aria-hidden", "true");
    // The date and course are in the eyebrow, not said again.
    expect(screen.queryByText(/Braille Buddy daily/)).not.toBeInTheDocument();
    expect(screen.getByText("+50 points today · 1 day in a row")).toBeInTheDocument();
  });

  test("a wrong try says which letters are right and goes to the first wrong one", async () => {
    const { user } = open();
    await finishRead(user);
    const cells = dotsOf(english.write);
    const wrong = cells.map((dots, index) => (index === 1 ? (dots.join() === "6" ? [5] : [6]) : dots));
    await writeCells(user, wrong);
    const marks = cells.map((_, index) => index !== 1);
    expect(status()).toHaveTextContent(`Not quite. ${hintText(marks)} Two more tries.`);
    expect(screen.getByText(`Letter 2 of ${cells.length}:`, { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Your tries" })).toHaveTextContent(hintText(marks));
    // The same cells again are not counted.
    await user.click(screen.getByRole("button", { name: new RegExp(`^Cell ${cells.length} of`) }));
    await user.click(screen.getByRole("button", { name: "Check word" }));
    expect(status()).toHaveTextContent("You tried those cells already.");
  });

  test("three misses show the answer in cells and in words", async () => {
    const onProgress = vi.fn();
    const { user } = open({ onProgress });
    await finishRead(user);
    const count = [...english.write].length;
    for (const dot of [[6], [5], [4, 6]]) {
      await writeCells(user, Array.from({ length: count }, () => dot));
    }
    expect(outcome()).toHaveTextContent(`Not this time. In braille, ${english.write}`);
    expect(screen.getByText(/in braille:/, { selector: ".daily-answer p" })).toBeInTheDocument();
    // Unsolved, the answer cells are shown as well.
    expect(document.querySelector(".daily-answer .cell-row")).not.toBeNull();
    // Finishing counts, even without the word: points for playing and the read word.
    expect(onProgress.mock.calls[0][0]).toMatchObject({ points: 30, streak: 1 });
    await user.click(screen.getByRole("button", { name: "See today's result" }));
    const writeRow = screen.getAllByRole("listitem")[1];
    expect(writeRow).toHaveTextContent("answer shown after 3 tries");
    expect(writeRow.querySelector(".daily-tally-cells")).toHaveTextContent("⠤⠤⠤");
  });

  test("works from the keyboard alone: number keys and Enter", async () => {
    const { user } = open();
    await finishRead(user);
    for (const dots of dotsOf(english.write)) {
      await user.keyboard(dots.join(""));
      await user.keyboard("{Enter}");
    }
    expect(outcome()).toHaveTextContent(`Yes! You wrote ${english.write}`);
  });

  test("brailler keys when the player chose them", async () => {
    const { user } = open({ dotEntry: "keys" });
    await finishRead(user);
    expect(screen.getByRole("application", { name: /^Brailler keys/ })).toBeInTheDocument();
    await writeCells(user, dotsOf(english.write));
    expect(outcome()).toHaveTextContent("Yes!");
  });
});

describe("looking up a letter", () => {
  test("the alphabet is folded away under each part, with every letter's dots", async () => {
    const { user } = open();
    const summary = screen.getByText("Look up a letter's dots");
    const lookup = summary.closest("details")!;
    expect(lookup).not.toHaveAttribute("open");
    await user.click(summary);
    expect(lookup).toHaveAttribute("open");
    expect(summary).toHaveTextContent("Hide the letters");
    const letters = within(lookup).getAllByRole("listitem");
    expect(letters).toHaveLength(26);
    // The print letter, its cell (hidden from screen readers), its dots in words.
    expect(letters[1]).toHaveTextContent(/^b.*: dots 1 and 2$/);

    await finishRead(user);
    expect(screen.getByText("Look up a letter's dots")).toBeInTheDocument();
  });
  test("Greek letters in the lookup are said by name", async () => {
    const { user } = open({ language: "greek" });
    await user.click(screen.getByText("Look up a letter's dots"));
    const lookup = screen.getByText("Hide the letters").closest("details")!;
    const beta = within(lookup).getAllByRole("listitem")[1];
    expect(beta).toHaveTextContent(/beta/);
    expect(within(beta).getByText("β")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("the result", () => {
  const finish = async (user: ReturnType<typeof userEvent.setup>) => {
    await finishRead(user);
    await writeCells(user, dotsOf(english.write));
    await user.click(screen.getByRole("button", { name: "See today's result" }));
  };
  const message = shareMessage(english, "English", [true], [true]);

  test("Share copies the result when there is no share sheet", async () => {
    const { user } = open();
    await finish(user);
    await user.click(screen.getByRole("button", { name: "Share result" }));
    expect(await screen.findByText("Result copied. Paste it anywhere to share it.")).toHaveAttribute(
      "role",
      "status"
    );
    expect(await navigator.clipboard.readText()).toBe(message);
    expect(message).toContain("https://braille-buddy.krispytech.workers.dev/");
  });

  test("Share uses the share sheet where there is one", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    try {
      const { user } = open();
      await finish(user);
      await user.click(screen.getByRole("button", { name: "Share result" }));
      expect(await screen.findByText("Result shared.")).toBeInTheDocument();
      expect(share).toHaveBeenCalledWith({ text: message });
    } finally {
      delete (navigator as { share?: unknown }).share;
    }
  });

  test("reopening shows the finished result and gives no points again", async () => {
    const first = open();
    await finish(first.user);
    first.unmount();
    const onProgress = vi.fn();
    open({ onProgress });
    expect(screen.getByRole("heading", { level: 3, name: "Today's result" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: /^Daily puzzle: English, / })).toHaveFocus());
    expect(onProgress).not.toHaveBeenCalled();
  });

  test("reopening halfway carries on with Write it", async () => {
    const first = open();
    await typeWord(first.user, english.read);
    first.unmount();
    open();
    expect(screen.getByRole("heading", { level: 3, name: "Write it" })).toBeInTheDocument();
  });
});

describe("Greek", () => {
  const greek = puzzleForDay("greek", "2026-11-15")!;

  test("follows the course: Greek words, typed with or without accents", async () => {
    const { user } = open({ language: "greek" });
    expect(screen.getByRole("heading", { level: 2 })).toHaveAccessibleName(
      "Daily puzzle: Greek, 15 Nov 2026"
    );
    expect(input()).toHaveAttribute("lang", "el");
    // An accent on the first vowel, as a player might type it.
    const accented = greek.read.replace(/[αεηιουω]/, (vowel) => `${vowel}́`).normalize("NFC");
    await typeWord(user, accented);
    expect(outcome()).toHaveTextContent(`Yes! The word is ${greek.read} (${spellWord(greek.read, "greek")}).`);
    await user.click(screen.getByRole("button", { name: "Go on to Write it" }));
    expect(screen.getByText(greek.write, { selector: ".daily-word" })).toHaveAttribute("lang", "el");
    await writeCells(user, dotsOf(greek.write, "greek"));
    expect(outcome()).toHaveTextContent("Yes!");
  });
});
