import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { focusAfterSettle, SETTLE_MS } from "./settleFocus";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

const button = (name: string) => {
  const element = document.createElement("button");
  element.textContent = name;
  document.body.append(element);
  return element;
};

test("focuses once the page has settled, not at once", () => {
  const heading = button("heading");
  focusAfterSettle(() => heading.focus());
  expect(heading).not.toHaveFocus();
  vi.advanceTimersByTime(SETTLE_MS);
  expect(heading).toHaveFocus();
});

test("leaves focus where the player moved it in the meantime", () => {
  const heading = button("heading");
  const other = button("other");
  focusAfterSettle(() => heading.focus());
  other.focus();
  vi.advanceTimersByTime(SETTLE_MS);
  expect(other).toHaveFocus();
});

test("can be cancelled, as when the screen closes first", () => {
  const heading = button("heading");
  const cancel = focusAfterSettle(() => heading.focus());
  cancel();
  vi.advanceTimersByTime(SETTLE_MS);
  expect(heading).not.toHaveFocus();
});
