import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import type { Language } from "../../game/braille";
import { loadProgress, saveProgress } from "../../game/progress";
import type { DotEntry } from "../../game/settings";
import { Practice } from "./Practice";

// In the first English lesson (a to e), random() = 0 asks "letter to dots":
// a, then b. random() = 0.5 asks "dots to letter" for c (dots 1 and 4).
const DAY = new Date(2026, 10, 11, 12);
const STORAGE_KEY = "braille-buddy:progress";

type Options = { language?: Language; dotEntry?: DotEntry };

// The course and the entry mode come from Settings, and progress from App,
// which loads and saves it as this harness does.
type HarnessProps = {
  random: () => number;
  now: () => Date;
  options: Options;
  onChangeCourse: () => void;
  onHome: () => void;
};

const Harness = ({ random, now, options, onChangeCourse, onHome }: HarnessProps) => {
  const { language = "english", dotEntry = "cell" } = options;
  const [progress, setProgress] = React.useState(() => loadProgress());
  return (
    <Practice
      language={language}
      dotEntry={dotEntry}
      progress={progress}
      onProgress={(next) => {
        setProgress(next);
        saveProgress(next);
      }}
      onChangeCourse={onChangeCourse}
      onHome={onHome}
      random={random}
      now={now}
    />
  );
};

const practice = (
  random: () => number,
  now: () => Date,
  options: Options = {},
  onChangeCourse = () => {},
  onHome = () => {}
) => (
  <Harness
    random={random}
    now={now}
    options={options}
    onChangeCourse={onChangeCourse}
    onHome={onHome}
  />
);

const setup = (value = 0, now = () => DAY, options: Options = {}) => {
  const random = vi.fn(() => value);
  const onChangeCourse = vi.fn();
  const onHome = vi.fn();
  const user = userEvent.setup();
  const view = render(practice(random, now, options, onChangeCourse, onHome));
  const switchTo = (next: Options) =>
    view.rerender(practice(random, now, { ...options, ...next }, onChangeCourse, onHome));
  return { user, random, onChangeCourse, onHome, switchTo, ...view };
};

const startButton = (name: string) => screen.getByRole("button", { name });
const start = async (
  user: ReturnType<typeof userEvent.setup>,
  name = "Start Letters a to e"
) => {
  await user.click(startButton(name));
  await passIntro(user);
  // The lesson's heading takes focus once the screen has settled.
  await waitFor(() => expect(screenHeading()).toHaveFocus());
};
/**
 * New letters show their cards first, and practising starts after the last
 * one: Next card through them, then Start practising.
 */
const passIntro = async (user: ReturnType<typeof userEvent.setup>) => {
  if (!screen.queryByRole("heading", { level: 3, name: /^Meet the new card/ })) return;
  while (!screen.queryByRole("button", { name: "Start practising" })) {
    await user.click(screen.getByRole("button", { name: "Next card" }));
  }
  await user.click(screen.getByRole("button", { name: "Start practising" }));
};

const status = () => screen.getByRole("status");
/** What a screen reader hears about the last answer: the result that names
 * the focused answer sheet once answered, the status region's hint before. */
const feedback = () => document.querySelector<HTMLElement>("[data-result]") ?? status();
/** The answer sheet, which takes focus once answered and is named by the result. */
const answerSheet = () =>
  screen.getByRole("group", { name: document.querySelector("[data-result]")?.textContent ?? "" });
const screenHeading = () => screen.getByRole("heading", { level: 2 });
const prompt = () => screen.getByRole("heading", { level: 3 });
// The marked dots of the wrong answer's compare cells, as "4:extra".
const compareMarks = () => {
  const [given, answer] = [...document.querySelectorAll(".compare-side")].map((side) =>
    [...side.querySelectorAll<HTMLElement>(".dot-slot[data-mark]")].map(
      (slot) => `${slot.dataset.dot}:${slot.dataset.mark}`
    )
  );
  return { given, answer };
};
const markKey = () =>
  [...document.querySelectorAll(".compare-key .mark-icon")].map((icon) =>
    icon.getAttribute("data-mark")
  );
/** How many of the lesson's letters are learnt, shown as a progress bar. */
const learnt = () => screen.getByRole("progressbar", { name: "Letters learnt" });
/** The lesson list's totals, typed as "120 points" and "4 days in a row". */
const score = () => document.querySelector(".score");
const stat = (pattern: RegExp) =>
  [...document.querySelectorAll(".score > span:not(.sr-only)")].find((span) =>
    pattern.test(span.textContent ?? "")
  );
/** One points line until a second course has points, then "in all". */
const points = () => stat(/points in all$/) ?? stat(/^\d+ points$/);
const englishPoints = () => stat(/English points$/);
const streak = () => stat(/in a row$/);
/** Saved progress: the score is not shown while a question is on screen. */
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");

type Saved = {
  points?: number;
  streak?: number;
  bestStreak?: number;
  lastPlayed?: string | null;
  letters?: Record<string, { correct: number; wrong: number; box: number }>;
  completedLessons?: Record<string, string[]>;
};

const save = (data: Saved) =>
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      points: 0,
      streak: 0,
      bestStreak: 0,
      lastPlayed: null,
      letters: {},
      completedLessons: {},
      ...data,
    })
  );

const boxes = (course: string, letters: string[], box: number) =>
  Object.fromEntries(
    letters.map((letter) => [`${course}:${letter}`, { correct: box, wrong: 0, box }])
  );

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("lesson list", () => {
  test("first visit: the first lesson is open and the rest are locked", () => {
    setup();
    expect(screenHeading()).toHaveAccessibleName("English lessons");
    expect(screen.getByText("0 of 9 lessons done.")).toBeInTheDocument();

    const list = screen.getByRole("list", { name: "English lessons" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(9);
    expect(
      within(list)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "Letters a to e",
      "Letters f to j",
      "Letters k to o",
      "Letters p to t",
      "Letters u to z",
      "Numbers 1 to 5",
      "Numbers 6 to 0",
      "Full stop to apostrophe",
      "Hyphen to brackets",
    ]);

    const first = startButton("Start Letters a to e");
    expect(first).not.toHaveAttribute("aria-disabled");
    expect(first).toHaveAccessibleDescription("Next. 0 of 5 letters learnt.");
    expect(startButton("Start Letters f to j")).toHaveAttribute(
      "aria-disabled",
      "true"
    );
    // Nothing to mix before a lesson is done.
    expect(
      screen.queryByRole("button", { name: "Practise everything so far" })
    ).not.toBeInTheDocument();
    // No timers, no live region on the list.
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("a locked lesson stays in the Tab order, explains why, and does not start", async () => {
    const { user } = setup();
    const locked = startButton("Start Letters f to j");
    expect(locked).toHaveAccessibleDescription(
      "Locked. Finish Letters a to e first."
    );
    expect(screen.getByText("Finish Letters a to e first.")).toBeVisible();

    // From the list's heading, once the screen has settled.
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    await user.tab();
    await user.tab();
    await user.tab();
    await waitFor(() => expect(locked).toHaveFocus());
    await user.keyboard("{Enter}");
    await user.click(locked);
    expect(screenHeading()).toHaveAccessibleName("English lessons");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("lists the letters of each lesson, Greek ones by name", () => {
    const { switchTo } = setup();
    expect(
      screen.getAllByRole("listitem")[0].querySelector(".lesson-letters")
    ).toHaveTextContent("Letters: a, b, c, d, e");

    switchTo({ language: "greek" });
    const letters = screen.getAllByRole("listitem")[0].querySelector(".lesson-letters");
    expect(letters).toHaveTextContent(/alpha, β?beta/);
    expect(within(letters as HTMLElement).getByText("α")).toHaveAttribute("lang", "el");
  });

  test("shows course points next to total points and streak, quietly", () => {
    save({
      points: 80,
      lastPlayed: "2026-11-11",
      streak: 2,
      bestStreak: 2,
      letters: {
        "english:a": { correct: 3, wrong: 0, box: 3 },
        "greek:α": { correct: 5, wrong: 0, box: 4 },
      },
    });
    setup();
    expect(englishPoints()).toHaveTextContent("30");
    expect(points()).toHaveTextContent("80");
    expect(stat(/^\d+ points$/)).toBeUndefined();
    expect(streak()).toHaveTextContent("2 days in a row");
    // Said as one sentence, not piece by piece.
    expect(score()?.querySelector(".sr-only")).toHaveTextContent(
      /^30 English points, 80 points in all, 2 days in a row\.$/
    );
    score()
      ?.querySelectorAll(":scope > span:not(.sr-only)")
      .forEach((span) => expect(span).toHaveAttribute("aria-hidden", "true"));
    expect(score()?.closest("[aria-live], [role=status]")).toBeNull();
  });

  test("with points from one course only, shows one points line", () => {
    save({
      points: 30,
      lastPlayed: "2026-11-11",
      streak: 1,
      bestStreak: 1,
      letters: { "english:a": { correct: 3, wrong: 0, box: 3 } },
    });
    setup();
    expect(points()).toHaveTextContent("30 points");
    expect(stat(/points in all$/)).toBeUndefined();
    expect(englishPoints()).toBeUndefined();
  });
});

const KEY_LETTERS = ["F", "D", "S", "J", "K", "L"];
/** The button that raises a dot: a brailler key, or a dot of the cell. */
const dotName = (dotEntry: DotEntry, dot: number) =>
  dotEntry === "keys" ? `Dot ${dot}, key ${KEY_LETTERS[dot - 1]}` : `Dot ${dot}`;
const dotButton = (dotEntry: DotEntry, dot: number) =>
  screen.getByRole("button", { name: dotName(dotEntry, dot) });

describe("letter to dots", () => {
  test("entering a lesson focuses its heading, then asks from its letters", async () => {
    const { user } = setup();
    await start(user);

    expect(screenHeading()).toHaveAccessibleName("English: Letters a to e");
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    expect(learnt()).toHaveAttribute("aria-valuetext", "0 of 5 letters learnt");
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
    // A new player taps the cell's dots.
    expect(
      screen.getByRole("group", { name: /braille cell/i })
    ).toHaveAccessibleDescription("Write the letter a in braille");
    expect(screen.queryByRole("application", { name: "Brailler keys" })).not.toBeInTheDocument();
    expect(feedback()).toHaveTextContent("");
    // Points and streak stay on the lesson list, away from the question.
    expect(score()).toBeNull();
    expect(screen.queryByText(/in a row/)).not.toBeInTheDocument();
  });

  test("Brailler keys: the keys are the buttons, the cell only shows", async () => {
    const { user } = setup(0, undefined, { dotEntry: "keys" });
    await start(user);
    // The question is in the name, which VoiceOver reads as focus arrives;
    // the description is the help.
    const keys = screen.getByRole("application", { name: /^Brailler keys/ });
    expect(keys).toHaveAccessibleName("Brailler keys Write the letter a in braille");
    expect(keys).toHaveAccessibleDescription(/^On a keyboard/);
    expect(
      screen.queryByRole("group", { name: /braille cell/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("application", { name: "Braille keyboard" })).not.toBeInTheDocument();
  });

  describe.each(["keys", "cell"] as const)("with %s", (dotEntry) => {
    const setupMode = () => setup(0, undefined, { dotEntry });

    test("keyboard works from the first moment, with focus on the heading", async () => {
      const { user } = setupMode();
      await start(user);
      await waitFor(() => expect(screenHeading()).toHaveFocus());

      await user.keyboard("{f>}{/f}");
      expect(dotButton(dotEntry, 1)).toHaveAttribute("aria-pressed", "true");
      await user.keyboard("{Control>}2{/Control}");
      expect(dotButton(dotEntry, 2)).toHaveAttribute("aria-pressed", "false");
      await user.keyboard("{Enter}");
      expect(feedback()).toHaveTextContent("Correct, plus 10 points.");
    });

    test("keyboard: number keys raise dots, Enter checks and Enter moves on", async () => {
      const { user } = setupMode();
      await start(user);

      await user.keyboard("1");
      expect(dotButton(dotEntry, 1)).toHaveAttribute("aria-pressed", "true");
      await user.keyboard("{Enter}");

      expect(feedback()).toHaveTextContent(
        "Correct, plus 10 points. Dot 1 makes the letter a in English. " +
          "One more right answer for the letter a to learn it."
      );
      // A lone a or i is named as a letter, never left to read as a word.
      expect(feedback().textContent).not.toMatch(/(?<!letters?)\s[ai][\s.]/);
      // The progress shows the rule: a is halfway, nothing learnt yet.
      expect(learnt()).toHaveAttribute(
        "aria-valuetext",
        "0 of 5 letters learnt. The letter\u00a0a needs one more right answer."
      );
      // The sentence is spoken only; the sheet shows the points, which the
      // stamp and the pip don't.
      expect(status()).toHaveClass("sr-only");
      expect(screen.getByText("points")).toHaveTextContent("+10 points");
      // Focus is on the sheet the result names, so the result is read as
      // focus arrives, not by a live region racing the focus move.
      await waitFor(() => expect(answerSheet()).toHaveFocus());
      expect(status()).toHaveTextContent("");
      expect(saved()).toMatchObject({ points: 10, streak: 1 });
      await user.tab();
      await waitFor(() => expect(screen.getByRole("button", { name: "Next question" })).toHaveFocus());

      await user.keyboard("{Enter}");
      expect(prompt()).toHaveAccessibleName("Write the letter b in braille");
      await waitFor(() => expect(prompt()).toHaveFocus());
      expect(feedback()).toHaveTextContent("");
      expect(dotButton(dotEntry, 1)).toHaveAttribute("aria-pressed", "false");
    });

    test("clicks: a wrong answer shows and announces the right dots", async () => {
      const { user } = setupMode();
      await start(user);

      await user.click(dotButton(dotEntry, 1));
      await user.click(dotButton(dotEntry, 4));
      await user.click(screen.getByRole("button", { name: "Check" }));

      expect(feedback()).toHaveTextContent(
        "Not quite. Dot 1 makes the letter a in English. You raised dots 1 and 4. Dot 4 is extra."
      );
      expect(screen.getByText("Answer")).toBeInTheDocument();
      // The compare cells cross the extra dot on what was written; nothing
      // was missed, so the answer's cell has no ring.
      expect(compareMarks()).toEqual({ given: ["4:extra"], answer: [] });
      expect(markKey()).toEqual(["extra"]);
      // Spoken only: the stamp, the pip and the compare cells show it all.
      expect(status()).toHaveClass("sr-only");
      expect(screen.queryByText(/points/)).not.toBeInTheDocument();
      expect(saved().points).toBe(0);
      // The cell is frozen: no dot buttons, and keys do nothing.
      expect(screen.queryByRole("button", { name: /^Dot 1/ })).not.toBeInTheDocument();
      await user.keyboard("2");
      expect(feedback()).toHaveTextContent("You raised dots 1 and 4.");

      await user.click(screen.getByRole("button", { name: "Next question" }));
      await waitFor(() => expect(prompt()).toHaveFocus());
      expect(screen.queryByText("Answer")).not.toBeInTheDocument();
    });

    test("clicks: a right answer, b with dots 1 and 2", async () => {
      const { user } = setupMode();
      await start(user);
      await user.keyboard("1{Enter}{Enter}");
      expect(prompt()).toHaveAccessibleName("Write the letter b in braille");

      await user.click(dotButton(dotEntry, 2));
      await user.click(dotButton(dotEntry, 1));
      expect(dotButton(dotEntry, 1)).toHaveAttribute("aria-pressed", "true");
      expect(dotButton(dotEntry, 2)).toHaveAttribute("aria-pressed", "true");
      await user.click(screen.getByRole("button", { name: "Check" }));
      expect(feedback()).toHaveTextContent(
        "Correct, plus 10 points. Dots 1 and 2 make the letter b in English."
      );
      expect(saved().points).toBe(20);
    });

    test("Clear and Backspace empty the cell before checking", async () => {
      const { user } = setupMode();
      await start(user);
      const dot1 = dotButton(dotEntry, 1);

      await user.keyboard("12");
      await user.click(screen.getByRole("button", { name: "Clear dots" }));
      expect(dot1).toHaveAttribute("aria-pressed", "false");

      await user.keyboard("1{Backspace}");
      expect(dot1).toHaveAttribute("aria-pressed", "false");
    });
  });

  test("checking an empty cell asks for a dot instead of marking it wrong", async () => {
    const { user } = setup();
    await start(user);
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(feedback()).toHaveTextContent(
      "Raise at least one dot, then check your answer."
    );
    // A hint before the answer is shown as well as spoken.
    expect(status()).not.toHaveClass("sr-only");
    expect(screen.getByRole("button", { name: "Check" })).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  test("Tap the cell: a chord typed in the braille keyboard answers, and focus returns there", async () => {
    const { user } = setup(0, undefined, { dotEntry: "cell" });
    await start(user);
    const pad = screen.getByRole("application", { name: /^Braille keyboard/ });

    await user.click(pad);
    await user.keyboard("{f>}{/f}{Enter}");
    expect(feedback()).toHaveTextContent("Correct, plus 10 points.");
    await waitFor(() => expect(answerSheet()).toHaveFocus());

    await user.keyboard("{Enter}");
    const nextPad = screen.getByRole("application", { name: /^Braille keyboard/ });
    await waitFor(() => expect(nextPad).toHaveFocus());
    // Focus skips the heading, so the pad's name says the new question.
    expect(nextPad).toHaveAccessibleName("Braille keyboard Write the letter b in braille");
    expect(nextPad).toHaveAccessibleDescription(/^Hold F D S/);

    // b is dots 1 and 2.
    await user.keyboard("{f>}{d>}{/d}{/f}{Enter}");
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Dots 1 and 2 make the letter b in English."
    );
    expect(saved().points).toBe(20);
  });

  test("Brailler keys: a chord typed in the keys answers, and focus returns there", async () => {
    const { user } = setup(0, undefined, { dotEntry: "keys" });
    await start(user);
    const keys = screen.getByRole("application", { name: /^Brailler keys/ });

    // The keys area is the first Tab stop after the heading.
    await user.tab();
    await waitFor(() => expect(keys).toHaveFocus());
    await user.keyboard("{f>}{/f}{Enter}");
    expect(feedback()).toHaveTextContent("Correct, plus 10 points.");
    await waitFor(() => expect(answerSheet()).toHaveFocus());

    await user.keyboard("{Enter}");
    const nextKeys = screen.getByRole("application", { name: /^Brailler keys/ });
    await waitFor(() => expect(nextKeys).toHaveFocus());
    expect(nextKeys).toHaveAccessibleName("Brailler keys Write the letter b in braille");
    expect(nextKeys).toHaveAccessibleDescription(/^On a keyboard, hold/);

    await user.keyboard("{f>}{d>}{/d}{/f}{Enter}");
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Dots 1 and 2 make the letter b in English."
    );
    expect(saved().points).toBe(20);
  });

  test("raising dots from the keyboard says the dots, never the letter they make", async () => {
    const { user } = setup(0, undefined, { dotEntry: "cell" });
    await start(user);
    await user.keyboard("1");
    expect(status()).toHaveTextContent(/^Dot 1 raised\.$/);
    await user.keyboard("{f>}{j>}{/j}{/f}");
    expect(status()).toHaveTextContent(/^Dots 1 and 4 raised\.$/);
    await user.keyboard("{Backspace}");
    expect(status()).toHaveTextContent(/^No dots raised\.$/);
    // A hint replaces it.
    await user.keyboard("{Enter}");
    expect(status()).toHaveTextContent(/^Raise at least one dot/);
  });

  test("Brailler keys: Tab, Space and Enter on the keys, then Check", async () => {
    const { user } = setup(0, undefined, { dotEntry: "keys" });
    await start(user);
    await user.tab(); // the keys area
    await user.tab(); // dot 3, the first key in Perkins order
    await waitFor(() => expect(dotButton("keys", 3)).toHaveFocus());
    await user.tab();
    await user.tab();
    await waitFor(() => expect(dotButton("keys", 1)).toHaveFocus());
    // On a single key Enter toggles it, once, and does not check.
    await user.keyboard("{Enter}");
    expect(dotButton("keys", 1)).toHaveAttribute("aria-pressed", "true");
    // Not checked: the status says only the dot raised.
    expect(feedback()).toHaveTextContent(/^Dot 1 raised\.$/);
    await user.keyboard(" ");
    expect(dotButton("keys", 1)).toHaveAttribute("aria-pressed", "false");
    await user.keyboard(" ");
    expect(dotButton("keys", 1)).toHaveAttribute("aria-pressed", "true");

    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await waitFor(() => expect(screen.getByRole("button", { name: "Check" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(feedback()).toHaveTextContent("Correct, plus 10 points.");
    // Answered from the Check button, so the next question focuses the prompt.
    await user.keyboard("{Enter}");
    await waitFor(() => expect(prompt()).toHaveFocus());
  });
});

describe("dots to letter", () => {
  test("offers four choices from the lesson's letters", async () => {
    const { user } = setup(0.5);
    await start(user);
    expect(prompt()).toHaveAccessibleName("Which letter has dots 1 and 4?");
    // Shown without the dots, which would give the answer away: the cell is
    // the question. Screen readers hear the dots instead, as one name.
    expect(within(prompt()).getByText("Which letter is this?")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    expect(within(prompt()).getByText("Which letter has dots 1 and 4?")).toHaveClass(
      "sr-only"
    );
    expect(screen.queryByText(/dots? \d/, { ignore: ".sr-only, [role=status]" })).toBeNull();
    const choices = screen.getByRole("group", {
      name: "Which letter has dots 1 and 4?",
    });
    const letters = within(choices)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(letters).toHaveLength(4);
    expect(letters).toContain("c");
    for (const letter of letters) {
      expect(["a", "b", "c", "d", "e"]).toContain(letter);
    }
    // The picture is hidden from screen readers: the words describe it.
    expect(screen.queryByRole("button", { name: /^Dot/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
  });

  test("a later lesson mixes in a letter met earlier", async () => {
    save({ completedLessons: { english: ["a-e"] } });
    const { user } = setup(0.5);
    await start(user, "Start Letters f to j");
    const letters = within(screen.getByRole("group", { name: /^Which letter/ }))
      .getAllByRole("button")
      .map((button) => button.textContent ?? "");
    expect(letters.filter((letter) => "abcde".includes(letter))).toHaveLength(1);
    expect(letters.filter((letter) => "fghij".includes(letter))).toHaveLength(3);
  });

  test("clicks: a right answer earns points and marks the choice", async () => {
    const { user } = setup(0.5);
    await start(user);

    await user.click(screen.getByRole("button", { name: "c" }));
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Dots 1 and 4 make the letter c in English."
    );
    // Answered: only the chosen letter keeps a Tab stop, and it does nothing now.
    expect(screen.getByRole("button", { name: "c" })).toHaveAttribute("data-shut", "true");
    expect(screen.getByRole("button", { name: "a" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("button", { name: "c" })).toHaveAttribute(
      "data-mark",
      "right"
    );
    await waitFor(() => expect(answerSheet()).toHaveFocus());
    expect(saved().points).toBe(10);
  });

  test("an answered choice does nothing, and Enter on it goes on to the next question", async () => {
    const { user } = setup(0.5);
    await start(user);
    await user.tab();
    const first = within(screen.getByRole("group", { name: /^Which letter/ }))
      .getAllByRole("button")[0];
    await user.keyboard("{Enter}");
    const said = feedback().textContent;
    // A click on the answered letter changes nothing, and Enter on it moves
    // on, as Next question would.
    first.focus();
    await user.click(first);
    expect(feedback().textContent).toBe(said);
    first.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(prompt()).toHaveFocus());
    expect(feedback()).toHaveTextContent("");
  });

  test("keyboard: a wrong answer names the right letter and the chosen one", async () => {
    const { user } = setup(0.5);
    await start(user);

    // From the lesson heading straight to the first choice.
    await user.tab();
    const first = within(screen.getByRole("group", { name: /^Which letter/ }))
      .getAllByRole("button")[0];
    await waitFor(() => expect(first).toHaveFocus());
    const chosen = first.textContent;
    expect(chosen).not.toBe("c");
    await user.keyboard("{Enter}");

    expect(feedback()).toHaveTextContent(
      new RegExp(`^Not quite\\. Dots 1 and 4 make the letter c in English\\. You chose the letter\\s${chosen}, which is`)
    );
    expect(first).toHaveAttribute("data-mark", "wrong");
    expect(screen.getByRole("button", { name: "c" })).toHaveAttribute(
      "data-mark",
      "right"
    );
    expect(saved().points).toBe(0);

    await user.keyboard("{Enter}");
    await waitFor(() => expect(prompt()).toHaveFocus());
    expect(prompt()).toHaveAccessibleName(/^Which letter has/);
  });
});

test("a wrong choice marks the dots it has extra and the ones it misses", async () => {
  const { user } = setup(0.5);
  await start(user);
  // e (dots 1 and 5) for c (dots 1 and 4).
  await user.click(screen.getByRole("button", { name: "e" }));
  expect(compareMarks()).toEqual({ given: ["5:extra"], answer: ["4:missed"] });
  expect(markKey()).toEqual(["extra", "missed"]);
  // The compare is a picture: the same is said in words.
  expect(document.querySelector(".compare")).toHaveAttribute("aria-hidden", "true");
  expect(feedback()).toHaveTextContent("Dot 4 is missing. Dot 5 is extra.");
});

test("mixes both kinds of question", async () => {
  let value = 0;
  const user = userEvent.setup();
  render(practice(() => value, () => DAY));
  await start(user);

  expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
  await user.keyboard("1{Enter}");
  value = 0.5;
  await user.keyboard("{Enter}");
  expect(prompt()).toHaveAccessibleName(/^Which letter has/);
});

test("never ends an announcement sentence on a single letter", async () => {
  const { user } = setup(0.5);
  await start(user);
  await user.click(screen.getByRole("button", { name: "e" }));
  const text = feedback().textContent ?? "";
  expect(text).toMatch(
    /You chose the letter\se, which is dots 1 and 5\. Dot 4 is missing\. Dot 5 is extra\. Get the letter\sc right twice to learn it\.$/
  );
  expect(text).not.toMatch(/(^|\s)\p{L}\./u);
});

describe("Greek", () => {
  test("choices are marked as Greek and named for screen readers", async () => {
    const { user } = setup(0.5, undefined, { language: "greek" });
    expect(screenHeading()).toHaveAccessibleName("Greek lessons");
    await start(user, "Start Alpha to zeta");

    expect(prompt()).toHaveAccessibleName("Which letter has dots 1, 4 and 5?");
    const choice = screen.getByRole("button", { name: "delta" });
    const glyph = within(choice).getByText("δ");
    expect(glyph).toHaveAttribute("lang", "el");
    expect(glyph).toHaveAttribute("aria-hidden", "true");

    await user.click(choice);
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Dots 1, 4 and 5 make the letter delta in Greek."
    );
  });

  test("letter to dots names the Greek letter", async () => {
    const { user } = setup(0, undefined, { language: "greek" });
    await start(user, "Start Alpha to zeta");
    expect(prompt()).toHaveAccessibleName("Write the letter alpha in braille");
    expect(within(prompt()).getByText("α")).toHaveAttribute("lang", "el");

    await user.keyboard("2");
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(feedback()).toHaveTextContent(
      "Not quite. Dot 1 makes the letter alpha in Greek. You raised dot 2."
    );
  });
});

describe("learning a letter", () => {
  test("the second right answer in a row says the letter is learnt", async () => {
    save({ letters: boxes("english", ["a"], 1) });
    const { user } = setup(0);
    await start(user);
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
    await user.keyboard("1{Enter}");
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Dot 1 makes the letter a in English. The letter a is learnt now."
    );
    expect(learnt()).toHaveAttribute("aria-valuetext", "1 of 5 letters learnt");
  });

  test("a miss keeps the right answer already earned, and says so", async () => {
    save({ letters: boxes("english", ["a"], 1) });
    const { user } = setup(0);
    await start(user);
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
    await user.keyboard("2{Enter}");

    expect(feedback()).toHaveTextContent(
      "Not quite. Dot 1 makes the letter a in English. You raised dot 2. " +
        "You missed dot 1. Dot 2 is extra. " +
        "Your right answer still counts. Get the letter a right once more to learn it."
    );
    // The sheet shows a's pip still half raised, and the frame agrees.
    const note = screen.getByText(/Still one more for/);
    expect(note).toHaveTextContent("Still one more for a");
    expect(note.parentElement?.querySelector(".pip-dots")).toHaveAttribute(
      "data-state",
      "half"
    );
    expect(learnt()).toHaveAttribute(
      "aria-valuetext",
      "0 of 5 letters learnt. The letter a needs one more right answer."
    );
    expect(saved().letters["english:a"]).toEqual({ correct: 1, wrong: 1, box: 1 });
  });

  test("a first miss says the letter needs two right answers", async () => {
    const { user } = setup(0);
    await start(user);
    await user.keyboard("2{Enter}");
    expect(feedback()).toHaveTextContent(
      "You raised dot 2. You missed dot 1. Dot 2 is extra. Get the letter a right twice to learn it."
    );
    expect(screen.getByText(/Two more for/)).toHaveTextContent("Two more for a");
  });

  test("a learnt letter stays learnt after a miss", async () => {
    save({
      completedLessons: { english: ["a-e"] },
      letters: boxes("english", ["a", "b", "c", "d", "e"], 2),
    });
    const { user } = setup(0);
    await start(user, "Practise again Letters a to e");
    await user.keyboard("2{Enter}");
    expect(feedback()).toHaveTextContent("Dot 2 is extra. The letter a is still learnt.");
    expect(document.querySelector(".mastery-note")).toHaveTextContent("a still learnt");
    expect(learnt()).toHaveAttribute("aria-valuetext", "5 of 5 letters learnt");
  });

  test("learnt letters are not asked again, so the lesson ends when the last is learnt", async () => {
    save({ letters: { ...boxes("english", ["a", "b", "c", "d"], 2) } });
    const { user } = setup(0);
    await start(user, "Continue Letters a to e");
    // Only e is left: every question is about it, until it is learnt.
    expect(prompt()).toHaveAccessibleName("Write the letter e in braille");
    await user.keyboard("2{Enter}");
    await user.keyboard("{Enter}");
    expect(prompt()).toHaveAccessibleName("Write the letter e in braille");
    await user.keyboard("15{Enter}{Enter}");
    expect(prompt()).toHaveAccessibleName("Write the letter e in braille");
    await user.keyboard("15{Enter}");
    expect(feedback()).toHaveTextContent("Lesson done.");
    await waitFor(() => expect(answerSheet()).toHaveFocus());
  });

  test("a lesson answered right every time takes two questions per letter", async () => {
    const dots: Record<string, string> = { a: "1", b: "12", c: "14", d: "145", e: "15" };
    const { user } = setup(0);
    await start(user);
    let asked = 0;
    while (!screen.queryByRole("button", { name: "Next lesson" }) && asked < 20) {
      const name = prompt().textContent ?? "";
      const letter = /Write the letter (\S) in braille/.exec(name)?.[1] ?? "";
      expect(dots[letter]).toBeDefined();
      asked++;
      await user.keyboard(`${dots[letter]}{Enter}`);
      if (!screen.queryByRole("button", { name: "Next lesson" })) {
        await user.keyboard("{Enter}");
      }
    }
    expect(asked).toBe(10);
    expect(learnt()).toHaveAttribute("aria-valuetext", "5 of 5 letters learnt");
  });
});

describe("lesson intro", () => {
  test("states the rule: right twice, and a miss takes nothing away", async () => {
    const { user } = setup();
    await user.click(startButton("Start Letters a to e"));
    expect(
      screen.getByText(
        "Look at each one first. Then get each letter right twice to finish the lesson. " +
          "A wrong answer never takes away a right one."
      )
    ).toBeInTheDocument();
  });

  const next = () => screen.getByRole("button", { name: "Next card" });
  const previous = () => screen.getByRole("button", { name: "Previous card" });
  const go = () => screen.queryByRole("button", { name: "Start practising" });
  const slide = () => screen.getByRole("group", { name: /^\d+ of \d+$/ });

  test("every card is seen before practising: Next card turns into Start practising", async () => {
    const { user } = setup();
    await user.click(startButton("Start Letters a to e"));
    // Opening says nothing: the heading takes focus, and the card is there
    // to read. Each turn after that is said.
    expect(feedback()).toBeEmptyDOMElement();
    expect(slide()).toHaveAccessibleName("1 of 5");
    expect(slide()).toHaveTextContent("a, dot 1.");
    expect(go()).not.toBeInTheDocument();
    expect(previous()).toBeDisabled();

    for (const card of [2, 3, 4]) {
      await user.click(next());
      expect(feedback()).toHaveTextContent(`Card ${card} of 5`);
      expect(go()).not.toBeInTheDocument();
    }
    // The same button, so focus stays on it when its label changes.
    const main = next();
    await user.click(main);
    expect(feedback()).toHaveTextContent("Card 5 of 5: e, dots 1 and 5. That's the last new card.");
    expect(main).toHaveAccessibleName("Start practising");
    await waitFor(() => expect(main).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Next card" })).not.toBeInTheDocument();

    await user.click(main);
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
  });

  test("the arrow keys turn the cards as soon as the screen opens", async () => {
    const { user } = setup();
    await user.click(startButton("Start Letters a to e"));
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    await user.keyboard("{ArrowRight}");
    expect(feedback()).toHaveTextContent("Card 2 of 5: b");
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(feedback()).toHaveTextContent("Card 5 of 5: e");
    await user.keyboard("{ArrowLeft}");
    expect(feedback()).toHaveTextContent("Card 4 of 5: d");
    // Not with a modifier: those belong to the browser.
    await user.keyboard("{Alt>}{ArrowLeft}{/Alt}");
    expect(feedback()).toHaveTextContent("Card 4 of 5: d");
    await waitFor(() => expect(screenHeading()).toHaveFocus());
  });

  test("once every card is seen, going back keeps Start practising", async () => {
    const { user } = setup();
    await user.click(startButton("Start Letters a to e"));
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");
    await user.click(previous());
    expect(feedback()).toHaveTextContent("Card 4 of 5: d");
    expect(next()).toBeInTheDocument();
    expect(go()).toBeInTheDocument();

    // Back to the first card: Previous card goes, and focus moves to the
    // main button instead of being lost.
    await user.click(previous());
    await user.click(previous());
    await user.click(previous());
    expect(previous()).toBeDisabled();
    await waitFor(() => expect(next()).toHaveFocus());

    // The quiet Start practising goes on the last card; focus moves to the
    // main button, which now says the same.
    go()!.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(screen.getAllByRole("button", { name: "Start practising" })).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Start practising" })).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Start practising" }));
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
  });

  test("the cards are a stack: a flick and the buttons move together", async () => {
    const { user } = setup();
    await user.click(startButton("Start Letters a to e"));
    const stack = screen.getByRole("region", { name: "New cards" });
    expect(stack).toHaveAttribute("aria-roledescription", "carousel");
    // Only the front card is there for a screen reader.
    expect(within(stack).getAllByRole("group")).toEqual([slide()]);
    const pager = () =>
      Array.from(document.querySelectorAll(".stack-pager > span")).findIndex((dot) =>
        dot.hasAttribute("data-current")
      );

    // A button turns the card.
    await user.click(next());
    expect(slide()).toHaveAccessibleName("2 of 5");
    expect(feedback()).toHaveTextContent("Card 2 of 5: b, dots 1 and 2.");
    expect(pager()).toBe(1);
    expect(previous()).toBeEnabled();

    // Flicks to the left take it to the fifth card: the main button starts
    // practising, as Next card would have made it.
    const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get: () => 180,
    });
    try {
      for (let turn = 0; turn < 3; turn++) {
        const front = slide();
        fireEvent.pointerDown(front, { pointerId: 1, button: 0, clientX: 300 });
        fireEvent.pointerMove(front, { pointerId: 1, clientX: 200 });
        fireEvent.pointerUp(front, { pointerId: 1, button: 0, clientX: 200 });
      }
    } finally {
      if (width) Object.defineProperty(HTMLElement.prototype, "offsetWidth", width);
    }
    expect(slide()).toHaveAccessibleName("5 of 5");
    expect(feedback()).toHaveTextContent("Card 5 of 5: e, dots 1 and 5. That's the last new card.");
    expect(pager()).toBe(4);
    expect(screen.getByRole("button", { name: "Start practising" })).toBeInTheDocument();

    // Previous card goes back to the fourth.
    await user.click(previous());
    expect(slide()).toHaveAccessibleName("4 of 5");
    expect(pager()).toBe(3);
  });

  test("a single new card can be practised straight away", async () => {
    save({ letters: boxes("english", ["a", "b", "c", "d"], 1) });
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Letters a to e$/ }));
    expect(prompt()).toHaveTextContent("Meet the new card");
    expect(screen.queryByRole("button", { name: "Previous card" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start practising" }));
    expect(prompt()).toHaveAccessibleName(/^Write the letter . in braille$/);
  });

  test("a lesson whose letters have all been met starts practising at once", async () => {
    save({ letters: boxes("english", ["a", "b", "c", "d", "e"], 1) });
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Letters a to e$/ }));
    expect(screen.queryByText(/Meet the new/)).not.toBeInTheDocument();
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
  });
});

describe("finishing a lesson", () => {
  // a to d are learnt and e needs one more right answer. With random() = 0.5
  // the question is "which letter has dots 1 and 5?", whose answer is e.
  const nearlyDone = () =>
    save({
      letters: { ...boxes("english", ["a", "b", "c", "d"], 4), ...boxes("english", ["e"], 1) },
    });

  test("announces it once, opens the next lesson and keeps it after a remount", async () => {
    nearlyDone();
    const { user, unmount } = setup(0.5);
    await start(user, "Continue Letters a to e");
    expect(learnt()).toHaveAttribute(
      "aria-valuetext",
      "4 of 5 letters learnt. The letter\u00a0e needs one more right answer."
    );

    await user.click(screen.getByRole("button", { name: "e" }));
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Dots 1 and 5 make the letter e in English. " +
        "Lesson done. You learnt the letters a, b, c, d and e in this lesson, and Letters f to j is now open. " +
        "You have 10 points, 1 day in a row."
    );
    // The lesson's letters land as cards, and the heading says what was learnt.
    expect(prompt()).toHaveAccessibleName("You learnt 5 new letters");
    expect(feedback().textContent).not.toMatch(/(^|\s)\p{L}\./u);
    expect(learnt()).toHaveAttribute("aria-valuetext", "5 of 5 letters learnt");
    await waitFor(() => expect(answerSheet()).toHaveFocus());
    expect(screen.getByRole("button", { name: "Close lesson" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to lessons" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep practising" })).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").completedLessons
    ).toEqual({ english: ["a-e"] });

    // Keeping on in the same lesson doesn't announce it again.
    await user.click(screen.getByRole("button", { name: "Keep practising" }));
    await waitFor(() => expect(prompt()).toHaveFocus());
    await user.click(
      within(screen.getByRole("group", { name: /^Which letter/ })).getAllByRole("button")[0]
    );
    expect(feedback()).not.toHaveTextContent("finished");
    expect(screen.queryByRole("button", { name: "Next lesson" })).not.toBeInTheDocument();

    unmount();
    setup();
    expect(screen.getByText("1 of 9 lessons done.")).toBeInTheDocument();
    // Done stays done, even if the answer after it was a slip.
    expect(startButton("Practise again Letters a to e")).toHaveAccessibleDescription(
      /^Done\. [45] of 5 letters learnt\.$/
    );
    const second = startButton("Start Letters f to j");
    expect(second).not.toHaveAttribute("aria-disabled");
    expect(second).toHaveAccessibleDescription("Next. 0 of 5 letters learnt.");
    expect(startButton("Start Letters k to o")).toHaveAccessibleDescription(
      "Locked. Finish Letters f to j first."
    );
  });

  test("Next lesson opens it with focus on its heading", async () => {
    nearlyDone();
    const { user } = setup(0.5);
    await start(user, "Continue Letters a to e");
    await user.click(screen.getByRole("button", { name: "e" }));
    await user.keyboard("{Enter}");

    // The new letters are met on their cards first.
    expect(screenHeading()).toHaveAccessibleName("English: Letters f to j");
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    expect(prompt()).toHaveTextContent("Meet the new cards");
    // The front card is the only slide a screen reader finds.
    expect(screen.getByRole("group", { name: "1 of 5" })).toHaveTextContent(
      "f, dots 1, 2 and 4."
    );
    await user.click(screen.getByRole("button", { name: "Next card" }));
    expect(screen.getByRole("status")).toHaveTextContent("Card 2 of 5: g");
    await passIntro(user);
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    expect(feedback()).toHaveTextContent("");
    expect(learnt()).toHaveAttribute("aria-valuetext", "0 of 5 letters learnt");
  });

  test("Back to lessons puts focus on the lesson just finished", async () => {
    nearlyDone();
    const { user } = setup(0.5);
    await start(user, "Continue Letters a to e");
    await user.click(screen.getByRole("button", { name: "e" }));
    await user.click(screen.getByRole("button", { name: "Back to lessons" }));

    expect(screenHeading()).toHaveAccessibleName("English lessons");
    await waitFor(() => expect(startButton("Practise again Letters a to e")).toHaveFocus());
  });

  test("finishing the letters opens the numbers", async () => {
    save({
      completedLessons: { english: ["a-e", "f-j", "k-o", "p-t"] },
      letters: {
        ...boxes("english", ["u", "v", "w", "x", "y"], 4),
        ...boxes("english", ["z"], 1),
      },
    });
    const { user } = setup(0.5);
    await start(user, "Continue Letters u to z");
    // z is dots 1, 3, 5 and 6.
    await user.click(screen.getByRole("button", { name: "z" }));

    expect(feedback()).toHaveTextContent(
      "Lesson done. You learnt the letters u, v, w, x, y and z in this lesson, and Numbers 1 to 5 is now open."
    );
    await waitFor(() => expect(answerSheet()).toHaveFocus());
    // Enter on the sheet does what its main button does: the next lesson.
    await user.keyboard("{Enter}");
    expect(screen.getByText(/Numbers 1 to 5/, { selector: "h2 *, h2" })).toBeInTheDocument();
  });

  test("the last lesson of a course ends with plain congratulations", async () => {
    save({
      completedLessons: {
        english: ["a-e", "f-j", "k-o", "p-t", "u-z", "numbers-1-5", "numbers-6-0", "punctuation-1"],
      },
      letters: {
        ...boxes("english", ["-", ":", ";", "–", "("], 4),
        ...boxes("english", [")"], 1),
      },
    });
    const { user } = setup(0.5);
    await start(user, "Continue Hyphen to brackets");
    expect(prompt()).toHaveAccessibleName(
      "Which sign has 2 cells, dot 5, then dots 3, 4 and 5?"
    );
    await user.click(screen.getByRole("button", { name: "closing bracket" }));

    expect(feedback()).toHaveTextContent(
      "Closing bracket is written with dot 5, then dots 3, 4 and 5, in English. " +
        "Lesson done. You learnt hyphen, colon, semicolon, dash, opening bracket and closing bracket in this lesson, the last one in the English course. " +
        "Congratulations, you have learnt everything it teaches."
    );
    expect(screen.queryByRole("button", { name: "Next lesson" })).not.toBeInTheDocument();
    const back = screen.getByRole("button", { name: "Back to lessons" });
    await waitFor(() => expect(answerSheet()).toHaveFocus());

    await user.click(back);
    expect(screen.getByText("9 of 9 lessons done.")).toBeInTheDocument();
    await waitFor(() => expect(startButton("Practise again Hyphen to brackets")).toHaveFocus());
  });
});

describe("going back and replaying", () => {
  test("Closing a lesson focuses that lesson's button", async () => {
    const { user } = setup();
    await start(user);
    await user.click(screen.getByRole("button", { name: "Close lesson" }));
    expect(screenHeading()).toHaveAccessibleName("English lessons");
    await waitFor(() => expect(startButton("Start Letters a to e")).toHaveFocus());
  });

  test("a done lesson can be played again", async () => {
    save({ completedLessons: { english: ["a-e"] } });
    const { user } = setup();
    await start(user, "Practise again Letters a to e");
    expect(screenHeading()).toHaveAccessibleName("English: Letters a to e");
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    expect(prompt()).toHaveAccessibleName("Write the letter a in braille");
  });

  test("practise everything mixes every letter met so far", async () => {
    save({ completedLessons: { english: ["a-e"] } });
    const { user } = setup(0.99);
    const everything = screen.getByRole("button", {
      name: "Practise everything so far",
    });
    expect(everything).toHaveAccessibleDescription(
      "Mix the 10 letters from your finished lessons and the next one."
    );

    await user.click(everything);
    expect(screenHeading()).toHaveAccessibleName("English: Everything so far");
    await waitFor(() => expect(screenHeading()).toHaveFocus());
    expect(learnt()).toHaveAttribute("aria-valuetext", "0 of 10 letters learnt");
    // random() = 0.99 picks the last letter met: j, dots 2, 4 and 5.
    expect(prompt()).toHaveAccessibleName("Which letter has dots 2, 4 and 5?");

    await user.click(screen.getByRole("button", { name: "Close lesson" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Practise everything so far" })).toHaveFocus()
    );
  });
});

test("each course keeps its own lesson progress", () => {
  save({ completedLessons: { english: ["a-e"] } });
  const { switchTo } = setup();
  expect(screen.getByText("1 of 9 lessons done.")).toBeInTheDocument();

  switchTo({ language: "greek" });
  expect(screenHeading()).toHaveAccessibleName("Greek lessons");
  expect(screen.getByText("0 of 10 lessons done.")).toBeInTheDocument();
  expect(startButton("Start Alpha to zeta")).not.toHaveAttribute("aria-disabled");
  expect(startButton("Start Eta to mu")).toHaveAttribute("aria-disabled", "true");

  switchTo({ language: "english" });
  expect(screen.getByText("1 of 9 lessons done.")).toBeInTheDocument();
});

test("the lesson list names its course and offers to change it", async () => {
  const { user, onChangeCourse } = setup();
  // The course is chosen in Settings, not here.
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(screenHeading()).toHaveAccessibleName("English lessons");
  await user.click(screen.getByRole("button", { name: "Change course" }));
  expect(onChangeCourse).toHaveBeenCalledTimes(1);
});

test("keeps points and streak across a remount", async () => {
  const { user, unmount } = setup();
  expect(points()).toHaveTextContent("0");
  expect(streak()).toHaveTextContent("0 days");

  await start(user);
  await user.keyboard("1{Enter}");
  unmount();

  setup();
  expect(points()).toHaveTextContent("10");
  expect(streak()).toHaveTextContent("1 day");
  expect(startButton("Start Letters a to e")).toHaveAccessibleDescription(
    "Next. 0 of 5 letters learnt."
  );
});

test("loads progress saved before lessons existed", async () => {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      points: 40,
      streak: 3,
      bestStreak: 3,
      lastPlayed: "2026-11-10",
      letters: { "english:a": { correct: 2, wrong: 0, box: 2 } },
    })
  );
  const { user } = setup();
  expect(points()).toHaveTextContent("40");
  expect(englishPoints()).toHaveTextContent("20");
  expect(streak()).toHaveTextContent("3 days");
  expect(startButton("Continue Letters a to e")).toHaveAccessibleDescription(
    "Next. 1 of 5 letters learnt."
  );

  await start(user, "Continue Letters a to e");
  // a is learnt already, so the lesson starts on b (dots 1 and 2).
  expect(prompt()).toHaveAccessibleName("Write the letter b in braille");
  await user.keyboard("12{Enter}");
  // Totals are shown on the lesson list, not announced.
  expect(feedback()).not.toHaveTextContent(/50|4 days/);
  await user.click(screen.getByRole("button", { name: "Close lesson" }));
  expect(points()).toHaveTextContent("50");
  expect(streak()).toHaveTextContent("4 days");
});

test("still works when storage throws", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const { user } = setup();
  expect(screenHeading()).toHaveAccessibleName("English lessons");

  await start(user);
  await user.keyboard("1{Enter}");
  expect(feedback()).toHaveTextContent("Correct, plus 10 points.");

  await user.click(screen.getByRole("button", { name: "Close lesson" }));
  expect(screenHeading()).toHaveAccessibleName("English lessons");
  expect(points()).toHaveTextContent("10");
});

test("passes its random source to the review picker", async () => {
  const { user, random } = setup();
  expect(random).not.toHaveBeenCalled();
  await start(user);
  expect(random).toHaveBeenCalled();
});

describe("numbers and punctuation: signs of several cells", () => {
  const LETTER_LESSONS = ["a-e", "f-j", "k-o", "p-t", "u-z"];
  const cellButton = (name: RegExp) =>
    within(screen.getByRole("group", { name: "Cells of your answer" })).getByRole(
      "button",
      { name }
    );

  test("letter lessons show no cell counter and no Next cell button", async () => {
    const { user } = setup();
    await start(user);
    expect(screen.queryByText(/^Cell 1 of/)).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Cells of your answer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next cell" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Previous cell" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check" })).toBeInTheDocument();
  });

  test("the numbers open after the letters, named for screen readers", () => {
    save({ completedLessons: { english: LETTER_LESSONS } });
    setup();
    const lesson = startButton("Start Numbers 1 to 5");
    expect(lesson).not.toHaveAttribute("aria-disabled");
    expect(lesson).toHaveAccessibleDescription("Next. 0 of 5 numbers learnt.");
    expect(
      screen.getAllByRole("listitem")[5].querySelector(".lesson-letters")
    ).toHaveTextContent(/number 1.*number 5/);
  });

  test("write a number cell by cell: number sign, then the digit", async () => {
    save({ completedLessons: { english: LETTER_LESSONS } });
    const { user } = setup();
    await start(user, "Start Numbers 1 to 5");

    const bar = screen.getByRole("progressbar", { name: "Numbers learnt" });
    expect(bar).toHaveAttribute("aria-valuetext", "0 of 5 numbers learnt");
    expect(prompt()).toHaveAccessibleName("Write number 1 in braille");
    expect(screen.getByText("Cell 1 of 2")).toBeVisible();
    // The dots say which cell they write.
    expect(
      screen.getByRole("group", { name: /braille cell/i })
    ).toHaveAccessibleDescription("Write number 1 in braille Cell 1 of 2");
    expect(cellButton(/^Cell 1 of 2/)).toHaveAttribute("aria-current", "true");

    // An empty cell can't be skipped.
    await user.click(screen.getByRole("button", { name: "Next cell" }));
    expect(feedback()).toHaveTextContent("Raise at least one dot in cell 1 first.");

    for (const dot of [3, 4, 5, 6]) await user.click(dotButton("cell", dot));
    await user.click(screen.getByRole("button", { name: "Next cell" }));
    expect(feedback()).toHaveTextContent("Cell 2 of 2, no dots raised.");
    expect(screen.getByText("Cell 2 of 2")).toBeVisible();
    expect(cellButton(/^Cell 1 of 2, dots 3, 4, 5 and 6$/)).not.toHaveAttribute("aria-current");
    expect(cellButton(/^Cell 2 of 2, no dots$/)).toHaveAttribute("aria-current", "true");
    expect(dotButton("cell", 3)).toHaveAttribute("aria-pressed", "false");

    // Back to cell 1 keeps what was written there.
    const previous = screen.getByRole("button", { name: "Previous cell" });
    await user.click(previous);
    expect(feedback()).toHaveTextContent("Cell 1 of 2, dots 3, 4, 5 and 6 raised.");
    expect(dotButton("cell", 6)).toHaveAttribute("aria-pressed", "true");
    // On the first cell it stays, shut, while it has focus, so focus isn't lost.
    await waitFor(() => expect(previous).toHaveFocus());
    expect(previous).toHaveAttribute("aria-disabled", "true");
    await user.click(cellButton(/^Cell 2 of 2/));
    expect(screen.queryByRole("button", { name: "Next cell" })).not.toBeInTheDocument();

    await user.click(dotButton("cell", 1));
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Number 1 is written with dots 3, 4, 5 and 6, then dot 1, in English."
    );
    expect(saved().letters["english:1"]).toEqual({ correct: 1, wrong: 0, box: 1 });
    expect(screen.queryByRole("group", { name: "Cells of your answer" })).not.toBeInTheDocument();
  });

  test("keyboard: Enter moves to the next cell, then checks", async () => {
    save({ completedLessons: { english: LETTER_LESSONS } });
    const { user } = setup();
    await start(user, "Start Numbers 1 to 5");

    await user.keyboard("3456");
    await user.keyboard("{Enter}");
    expect(screen.getByText("Cell 2 of 2")).toBeVisible();
    // Forgot the number sign's partner: the digit 2 is dots 1 and 2.
    await user.keyboard("2");
    await user.keyboard("{Enter}");
    expect(feedback()).toHaveTextContent(
      "Not quite. Number 1 is written with dots 3, 4, 5 and 6, then dot 1, in English. " +
        "You raised dots 3, 4, 5 and 6, then dot 2. In cell 2, you missed dot 1 and dot 2 is extra."
    );
    // Each cell is marked on its own: only the second differs.
    expect(compareMarks()).toEqual({ given: ["2:extra"], answer: ["1:missed"] });
    await waitFor(() => expect(answerSheet()).toHaveFocus());
    expect(saved().letters["english:1"]).toEqual({ correct: 0, wrong: 1, box: 0 });
  });

  test("checking with an empty cell goes to that cell", async () => {
    save({ completedLessons: { english: LETTER_LESSONS } });
    const { user } = setup();
    await start(user, "Start Numbers 1 to 5");
    await user.click(cellButton(/^Cell 2 of 2/));
    await user.click(dotButton("cell", 1));
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(feedback()).toHaveTextContent(
      "Raise at least one dot in cell 1, then check your answer."
    );
    expect(screen.getByText("Cell 1 of 2")).toBeVisible();
  });

  test("dots to sign: every cell is described, choices are named", async () => {
    save({ completedLessons: { english: LETTER_LESSONS } });
    const { user } = setup(0.5);
    await start(user, "Start Numbers 1 to 5");
    // random() = 0.5 asks about 3: number sign, then c.
    expect(prompt()).toHaveAccessibleName(
      "Which sign has 2 cells, dots 3, 4, 5 and 6, then dots 1 and 4?"
    );
    expect(within(prompt()).getByText("Which sign is this?")).toBeInTheDocument();
    const choices = within(screen.getByRole("group", { name: /^Which sign/ }));
    await user.click(choices.getByRole("button", { name: "number 3" }));
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Number 3 is written with dots 3, 4, 5 and 6, then dots 1 and 4, in English."
    );
  });

  test("Greek punctuation: the question mark is ; in print", async () => {
    save({
      completedLessons: {
        greek: ["alpha-zeta", "eta-mu", "nu-sigma", "tau-omega", "pairs-1", "pairs-2", "numbers-1-5", "numbers-6-0"],
      },
      letters: boxes("greek", [".", ",", "!", "’"], 4),
    });
    // random() = 0.5 asks which sign has the question mark's dots.
    const { user } = setup(0.5, undefined, { language: "greek" });
    await start(user, "Continue Full stop to apostrophe");
    expect(screen.getByRole("progressbar", { name: "Signs learnt" })).toBeInTheDocument();
    expect(prompt()).toHaveAccessibleName("Which sign has dots 2 and 6?");
    const choices = within(screen.getByRole("group", { name: /^Which sign/ }));
    const mark = choices.getByRole("button", { name: "question mark" });
    expect(within(mark).getByText(";")).toHaveAttribute("lang", "el");
    await user.click(mark);
    expect(feedback()).toHaveTextContent(
      "Correct, plus 10 points. Question mark is written with dots 2 and 6, in Greek."
    );
  });
});
