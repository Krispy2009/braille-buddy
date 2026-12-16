import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getCourse } from "../../courses";
import { Cards } from "./Cards";

const Harness = ({
  letter,
  course = "english",
  keyShortcuts,
}: {
  letter?: string;
  course?: string;
  keyShortcuts?: boolean;
}) => (
  <Cards course={getCourse(course)} letter={letter} keyShortcuts={keyShortcuts} onHome={() => {}} />
);

const card = () => screen.getByRole("status");

test("flicks through the alphabet card by card", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await waitFor(() => expect(screen.getByRole("heading", { level: 2 })).toHaveFocus());
  expect(card()).toHaveTextContent("Card 1 of 47: a, dot 1.");
  expect(screen.getByRole("button", { name: "Previous card" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Next card" }));
  expect(card()).toHaveTextContent("Card 2 of 47: b, dots 1 and 2.");
});

test("an arrow key turns the card, and a letter in the index jumps to it", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "z" }));
  expect(card()).toHaveTextContent("Card 26 of 47: z");
  expect(screen.getByRole("button", { name: "z" })).toHaveAttribute("aria-current", "true");
  await user.keyboard("{ArrowLeft}");
  expect(card()).toHaveTextContent("Card 25 of 47: y");
});

test("the arrow keys turn the card from anywhere on the screen, focus staying put", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  const heading = screen.getByRole("heading", { level: 2 });
  await waitFor(() => expect(heading).toHaveFocus());
  await user.keyboard("{ArrowRight}");
  expect(card()).toHaveTextContent("Card 2 of 47: b");
  await waitFor(() => expect(heading).toHaveFocus());
  await user.keyboard("k");
  expect(card()).toHaveTextContent("Card 11 of 47: k");
  await waitFor(() => expect(heading).toHaveFocus());
});

test("opens on the card it was given", () => {
  render(<Harness letter="g" />);
  expect(card()).toHaveTextContent("Card 7 of 47: g, dots 1, 2, 4 and 5.");
});

test("the same deck in Greek", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Greek" }));
  expect(card()).toHaveTextContent(/Card 1 of \d+: alpha, dot 1\./);
});

test("opens on the player's course, and the other deck is a look only", async () => {
  const user = userEvent.setup();
  render(<Harness course="greek" />);
  const deck = screen.getByRole("group", { name: "Deck" });
  expect(screen.getByRole("button", { name: "Greek" })).toHaveAttribute("aria-pressed", "true");
  expect(card()).toHaveTextContent(/: alpha, dot 1\./);
  await user.click(screen.getByRole("button", { name: "English" }));
  expect(deck).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Cards · English")).toBeInTheDocument();
  expect(card()).toHaveTextContent("Card 1 of 47: a, dot 1.");
});

test("typing a letter or digit opens its card", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.keyboard("m");
  expect(card()).toHaveTextContent("Card 13 of 47: m");
  expect(screen.getByRole("button", { name: "m" })).toHaveAttribute("aria-current", "true");
  await user.keyboard("T");
  expect(card()).toHaveTextContent("Card 20 of 47: t");
  await user.keyboard("7");
  expect(card()).toHaveTextContent(/of 47: number 7/);
});

test("typing Greek letters works, accents and final sigma included", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Greek" }));
  await user.keyboard("β");
  expect(card()).toHaveTextContent(/: beta,/);
  await user.keyboard("ά");
  expect(card()).toHaveTextContent(/: alpha,/);
  await user.keyboard("ς");
  expect(card()).toHaveTextContent(/: sigma,/);
});

test("keys with a modifier are left to the browser", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.keyboard("{Control>}m{/Control}");
  expect(card()).toHaveTextContent("Card 1 of 47");
});

test("with keyboard shortcuts off, typing a letter leaves the card, and the hint says so", async () => {
  const user = userEvent.setup();
  render(<Harness keyShortcuts={false} />);
  await user.keyboard("k");
  expect(card()).toHaveTextContent("Card 1 of 47: a, dot 1.");
  expect(screen.queryByText(/type a letter to jump/)).not.toBeInTheDocument();
  expect(screen.getByText("On a keyboard, use the left and right arrow keys.")).toBeInTheDocument();
});

const englishLetters = getCourse("english").letters.map((entry) => entry.letter);

test("Next card on the last card hands focus to Previous card, so focus isn't lost", async () => {
  const user = userEvent.setup();
  render(<Harness letter={englishLetters[englishLetters.length - 2]} />);
  await user.click(screen.getByRole("button", { name: "Next card" }));
  expect(screen.getByRole("button", { name: "Next card" })).toBeDisabled();
  await waitFor(() => expect(screen.getByRole("button", { name: "Previous card" })).toHaveFocus());
});

test("Previous card on the first card hands focus to Next card", async () => {
  const user = userEvent.setup();
  render(<Harness letter={englishLetters[1]} />);
  await user.click(screen.getByRole("button", { name: "Previous card" }));
  expect(screen.getByRole("button", { name: "Previous card" })).toBeDisabled();
  await waitFor(() => expect(screen.getByRole("button", { name: "Next card" })).toHaveFocus());
});
