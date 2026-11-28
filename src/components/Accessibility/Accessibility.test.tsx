import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../App";
import { TEST_RESULTS, WHAT_IT_TEACHES } from "./content";

beforeEach(() => localStorage.clear());

const expectPage = async () => {
  await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Accessibility" })).toHaveFocus());
  expect(
    screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)
  ).toEqual([
    "What Braille Buddy teaches",
    "Our goal",
    "What is built in",
    "Screen reader test results",
    "Known gaps",
    "Report a problem",
  ]);
};

test("opens from the footer on Home, and Back returns to Home", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Accessibility" }));
  await expectPage();
  expect(screen.getByText(/WCAG 2\.2/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("heading", { level: 1, name: "Braille Buddy" })).toBeInTheDocument();
});

test("opens from Settings, and Back returns to Settings", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Settings" }));
  await user.click(screen.getByRole("button", { name: "Accessibility" }));
  await expectPage();
  await user.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("heading", { level: 2, name: "Settings" })).toBeInTheDocument();
});

test("the results table lists every setup, with the one tested so far", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Accessibility" }));
  const table = screen.getByRole("table");
  const rows = within(table).getAllByRole("row").slice(1);
  expect(rows).toHaveLength(TEST_RESULTS.length);
  expect(TEST_RESULTS).toHaveLength(6);
  const voiceOver = within(table).getByRole("rowheader", { name: "VoiceOver with Safari" }).closest("tr")!;
  expect(voiceOver).toHaveTextContent(/Works Tested 28 November 2026/);
  rows
    .filter((row) => row !== voiceOver)
    .forEach((row) => expect(row).toHaveTextContent("Not tested yet"));
  // On a narrow screen the table scrolls: its wrapper is a named Tab stop.
  expect(screen.getByRole("region", { name: "Test results table" })).toHaveAttribute(
    "tabindex",
    "0"
  );
  expect(within(table).getByRole("rowheader", { name: "JAWS with Chrome" })).toBeInTheDocument();
  expect(within(table).getByRole("rowheader", { name: "VoiceOver" })).toBeInTheDocument();
});

test("links to report a problem on GitHub", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Accessibility" }));
  expect(screen.getByRole("link", { name: /Report a problem on\sGitHub/ })).toHaveAttribute(
    "href",
    "https://github.com/Krispy2009/braille-buddy/issues/new"
  );
});

test("says plainly what the app teaches: dot patterns, not reading by touch", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Accessibility" }));
  const section = screen.getByRole("region", { name: "What Braille Buddy teaches" });
  WHAT_IT_TEACHES.forEach((line) => expect(section).toHaveTextContent(line));
  expect(section).toHaveTextContent(/dot patterns of braille/);
  expect(section).toHaveTextContent(/does not teach you to read braille with your fingers/);
  expect(section).toHaveTextContent(/braille teacher or a local blindness organisation/);
});

test("after a first lesson, the note leaves Home and stays on this page", async () => {
  localStorage.setItem(
    "braille-buddy:progress",
    JSON.stringify({
      version: 1,
      points: 100,
      streak: 1,
      bestStreak: 1,
      lastPlayed: null,
      letters: {},
      completedLessons: { english: ["a-e"] },
    })
  );
  const user = userEvent.setup();
  render(<App />);
  expect(screen.queryByText(/teaches the dot patterns of braille/)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Accessibility" }));
  expect(
    screen.getByRole("region", { name: "What Braille Buddy teaches" })
  ).toHaveTextContent(/teaches the dot patterns of braille/);
});
