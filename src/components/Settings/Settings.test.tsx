import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../App";

const SETTINGS_KEY = "braille-buddy:settings";

beforeEach(() => localStorage.clear());

afterEach(() => {
  vi.restoreAllMocks();
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.text;
  delete document.documentElement.dataset.accent;
});

/** Settings is reached from the gear on Home. */
const openSettings = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Settings" }));

const back = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Back" }));

/** A lesson's new cards come first: Next card through them, then practise. */
const meetTheCards = async (user: ReturnType<typeof userEvent.setup>) => {
  while (!screen.queryByRole("button", { name: "Start practising" })) {
    await user.click(screen.getByRole("button", { name: "Next card" }));
  }
  await user.click(screen.getByRole("button", { name: "Start practising" }));
};

const entryGroup = () => screen.getByRole("group", { name: "Entering dots" });
const courseGroup = () => screen.getByRole("group", { name: "Course" });
const comfortGroup = () => screen.getByRole("group", { name: "Comfort" });

const saved = () => JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");

test("Settings is its own screen with dot entry, theme, comfort and course", async () => {
  const user = userEvent.setup();
  render(<App />);
  await openSettings(user);

  await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Settings" })).toHaveFocus());
  // Nothing from Home comes along.
  expect(screen.queryByRole("button", { name: "Start lesson" })).not.toBeInTheDocument();

  const radios = within(entryGroup()).getAllByRole("radio");
  expect(radios.map((radio) => radio.getAttribute("value"))).toEqual(["cell", "keys"]);
  // A new player taps the cell.
  expect(within(entryGroup()).getByRole("radio", { name: "Tap the cell" })).toBeChecked();
  expect(
    within(entryGroup()).getByRole("radio", { name: "Brailler keys" })
  ).toHaveAccessibleDescription("Six keys, like a real braille typewriter");
  expect(
    within(entryGroup()).getByRole("radio", { name: "Tap the cell" })
  ).toHaveAccessibleDescription("Tap each dot of one big cell");

  expect(screen.getByRole("group", { name: "Theme" })).toBeInTheDocument();

  expect(
    within(comfortGroup())
      .getAllByRole("switch")
      .map((toggle) => [toggle.closest("label")?.textContent, (toggle as HTMLInputElement).checked])
  ).toEqual([
    ["Show key letters on keys", true],
    ["Less motion", false],
    ["Bigger text", false],
  ]);

  // Each course in its own language, named in English for screen readers.
  expect(within(courseGroup()).getByRole("radio", { name: "English" })).toBeChecked();
  const greek = within(courseGroup()).getByRole("radio", { name: "Greek" });
  expect(within(greek.closest("label") as HTMLElement).getByText("Ελληνικά")).toHaveAttribute(
    "lang",
    "el"
  );

  // Changes apply at once: there is nothing to save, and nothing announced.
  expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("choosing Brailler keys changes Explore and lessons at once and is saved", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  await openSettings(user);

  const keys = screen.getByRole("radio", { name: "Brailler keys" });
  await user.click(keys);
  expect(keys).toBeChecked();
  await waitFor(() => expect(keys).toHaveFocus());
  expect(saved()).toMatchObject({ version: 1, dotEntry: "keys" });

  await back(user);
  await user.click(screen.getByRole("button", { name: "Explore the cell" }));
  expect(screen.getByRole("application", { name: /^Brailler keys/ })).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: /braille cell/i })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Home" }));

  // random() = 0 asks "write the letter a".
  vi.spyOn(Math, "random").mockReturnValue(0);
  await user.click(screen.getByRole("button", { name: "Start lesson" }));
  await meetTheCards(user);
  expect(screen.getByRole("heading", { level: 3 })).toHaveAccessibleName(
    "Write the letter a in braille"
  );
  await user.click(screen.getByRole("button", { name: "Dot 1, key F" }));
  await user.click(screen.getByRole("button", { name: "Check" }));
  await waitFor(() =>
    expect(screen.getByRole("group", { name: /^Correct, plus 10 points\./ })).toHaveFocus()
  );

  // Remembered after a reload.
  unmount();
  render(<App />);
  await openSettings(user);
  expect(screen.getByRole("radio", { name: "Brailler keys" })).toBeChecked();

  // And back again.
  await user.click(screen.getByRole("radio", { name: "Tap the cell" }));
  await back(user);
  await user.click(screen.getByRole("button", { name: "Explore the cell" }));
  expect(screen.getByRole("group", { name: /braille cell/i })).toBeInTheDocument();
  expect(screen.queryByRole("application", { name: "Brailler keys" })).not.toBeInTheDocument();
});

test("Change course opens Settings at the course, and Back returns to the lessons", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  await user.click(screen.getByRole("button", { name: "Lessons" }));
  expect(screen.getByRole("heading", { level: 2, name: "English lessons" })).toBeInTheDocument();
  // The course is not picked from the lesson list.
  expect(screen.queryByRole("radio", { name: "Greek" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Change course" }));
  const english = within(courseGroup()).getByRole("radio", { name: "English" });
  await waitFor(() => expect(english).toHaveFocus());

  // Arrow keys move straight on to the other course.
  await user.keyboard("{ArrowDown}");
  const greek = within(courseGroup()).getByRole("radio", { name: "Greek" });
  expect(greek).toBeChecked();
  await waitFor(() => expect(greek).toHaveFocus());
  expect(localStorage.getItem("braille-buddy:practice-language")).toBe("greek");

  await back(user);
  expect(screen.getByRole("heading", { level: 2, name: "Greek lessons" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Change course" })).toHaveFocus());
  await user.click(screen.getByRole("button", { name: "Start Alpha to zeta" }));
  expect(
    screen.getByRole("heading", { level: 2, name: "Greek: Alpha to zeta" })
  ).toBeInTheDocument();

  // Remembered after a reload.
  unmount();
  render(<App />);
  expect(screen.getByText("Greek · 0 of 32 letters learnt")).toBeInTheDocument();
});

test("the comfort switches take effect at once and are saved", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, dotEntry: "keys" }));
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  const root = document.documentElement;
  expect(root.dataset.motion).toBe("full");
  expect(root.dataset.text).toBe("normal");

  await openSettings(user);
  await user.click(screen.getByRole("switch", { name: "Bigger text" }));
  expect(root.dataset.text).toBe("bigger");
  await user.click(screen.getByRole("switch", { name: "Less motion" }));
  expect(root.dataset.motion).toBe("less");
  await user.click(screen.getByRole("switch", { name: "Show key letters on keys" }));
  expect(screen.getByRole("switch", { name: "Show key letters on keys" })).not.toBeChecked();
  expect(saved()).toEqual({
    version: 1,
    dotEntry: "keys",
    keyLetters: false,
    lessMotion: true,
    biggerText: true,
    keyShortcuts: true,
    accent: "orange",
  });

  // The key letters go from the keys, but stay in their names.
  await back(user);
  await user.click(screen.getByRole("button", { name: "Start lesson" }));
  await meetTheCards(user);
  const keys = screen.getByRole("application", { name: /^Brailler keys/ });
  expect(keys).toHaveClass("no-letters");
  expect(screen.getByRole("button", { name: "Dot 1, key F" })).toBeInTheDocument();

  unmount();
  render(<App />);
  expect(root.dataset.text).toBe("bigger");
  expect(root.dataset.motion).toBe("less");
});

test("Less motion follows the device until the player chooses", () => {
  window.matchMedia = (query: string) =>
    ({ matches: query === "(prefers-reduced-motion: reduce)" }) as MediaQueryList;
  render(<App />);
  expect(document.documentElement.dataset.motion).toBe("less");
  // @ts-expect-error removing the stub again
  delete window.matchMedia;
});

test("settings still change when storage throws", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const user = userEvent.setup();
  render(<App />);
  await openSettings(user);
  await user.click(screen.getByRole("radio", { name: "Brailler keys" }));
  await user.click(screen.getByRole("radio", { name: "Greek" }));
  await back(user);

  await user.click(screen.getByRole("button", { name: "Explore the cell" }));
  expect(screen.getByRole("application", { name: /^Brailler keys/ })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Home" }));
  await user.click(screen.getByRole("button", { name: "Lessons" }));
  expect(screen.getByRole("heading", { level: 2, name: "Greek lessons" })).toBeInTheDocument();
});

test("Keyboard shortcuts is on by default, described, and saved when switched off", async () => {
  const user = userEvent.setup();
  render(<App />);
  await openSettings(user);
  const toggle = within(screen.getByRole("group", { name: "Keyboard" })).getByRole("switch", {
    name: /Keyboard shortcuts/,
  });
  expect(toggle).toBeChecked();
  // The hint is said once, as the description, not in the name as well.
  expect(toggle).toHaveAccessibleName("Keyboard shortcuts");
  expect(toggle).toHaveAccessibleDescription(
    "Type dots with F D S J K L and 1 to 6, and jump to a card by typing its letter. Turn off if these keys clash with your screen reader."
  );
  await user.click(toggle);
  expect(toggle).not.toBeChecked();
  expect(saved()).toMatchObject({ keyShortcuts: false });
});

test("with shortcuts off, F and 1 do nothing on Explore but the brailler keys work", async () => {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({ version: 1, dotEntry: "keys", keyShortcuts: false })
  );
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Explore the cell" }));
  expect(screen.getByRole("application", { name: /^Brailler keys/ })).toHaveClass("no-letters");
  const dot1 = screen.getByRole("button", { name: "Dot 1" });
  await user.keyboard("f1");
  expect(dot1).toHaveAttribute("aria-pressed", "false");
  await user.click(dot1);
  expect(dot1).toHaveAttribute("aria-pressed", "true");
  dot1.focus();
  await user.keyboard(" ");
  expect(dot1).toHaveAttribute("aria-pressed", "false");
});

test("with shortcuts off, Tap the cell has no keyboard pad and number keys do nothing", async () => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, keyShortcuts: false }));
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Explore the cell" }));
  expect(screen.queryByRole("application", { name: "Braille keyboard" })).not.toBeInTheDocument();
  await user.keyboard("1");
  expect(screen.queryAllByRole("button", { pressed: true })).toHaveLength(0);
});

test("Accent is three labelled swatches; choosing one sets data-accent and is saved", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  const root = document.documentElement;
  // Orange until the player chooses.
  expect(root.dataset.accent).toBe("orange");

  await openSettings(user);
  const group = screen.getByRole("group", { name: "Accent" });
  expect(group).toHaveAccessibleDescription("High vis keeps its own black and yellow.");
  const radios = within(group).getAllByRole("radio");
  expect(radios.map((radio) => radio.getAttribute("value"))).toEqual(["orange", "cobalt", "mint"]);
  expect(within(group).getByRole("radio", { name: "Orange" })).toBeChecked();

  await user.click(within(group).getByRole("radio", { name: "Cobalt" }));
  expect(within(group).getByRole("radio", { name: "Cobalt" })).toBeChecked();
  expect(root.dataset.accent).toBe("cobalt");
  expect(saved()).toMatchObject({ accent: "cobalt" });

  // Arrow keys move between swatches, as in any radio group.
  await user.keyboard("{ArrowRight}");
  await waitFor(() => expect(within(group).getByRole("radio", { name: "Mint" })).toHaveFocus());
  expect(within(group).getByRole("radio", { name: "Mint" })).toBeChecked();
  expect(root.dataset.accent).toBe("mint");

  unmount();
  delete root.dataset.accent;
  render(<App />);
  expect(root.dataset.accent).toBe("mint");
});

test.each(["Accessibility", "Privacy"])(
  "Back from %s returns focus to the link in Settings that opened it",
  async (name) => {
    const user = userEvent.setup();
    render(<App />);
    await openSettings(user);
    await user.click(screen.getByRole("button", { name }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { level: 2, name: "Settings" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name })).toHaveFocus());
  }
);
