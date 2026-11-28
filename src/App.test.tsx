import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { COURSES } from './courses';
import { cellsToGuess, puzzleForDay, wordCells } from './daily/daily';
import { saveDaily } from './daily/storage';
import { dayKey } from './game/progress';
import type { DotEntry } from './game/settings';

// Each test starts as a new player: Tap the cell, English, no progress.
beforeEach(() => localStorage.clear());

const chooseEntry = (dotEntry: DotEntry) =>
  localStorage.setItem(
    'braille-buddy:settings',
    JSON.stringify({ version: 1, dotEntry })
  );

/** Opens Explore from Home, as a player would. */
const renderExplore = async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Explore the cell' }));
  return user;
};

/** A lesson's new cards come first: Next card through them, then practise. */
const meetTheCards = async (user: ReturnType<typeof userEvent.setup>) => {
  while (!screen.queryByRole('button', { name: 'Start practising' })) {
    await user.click(screen.getByRole('button', { name: 'Next card' }));
  }
  await user.click(screen.getByRole('button', { name: 'Start practising' }));
};

const KEY_LETTERS = ['F', 'D', 'S', 'J', 'K', 'L'];
/** The button that raises a dot: a brailler key, or a dot of the cell. */
const dotButton = (dotEntry: DotEntry, dot: number) =>
  screen.getByRole('button', {
    name: dotEntry === 'keys' ? `Dot ${dot}, key ${KEY_LETTERS[dot - 1]}` : `Dot ${dot}`,
  });

test('Brailler keys mode has the keys and a read-only cell', async () => {
  chooseEntry('keys');
  await renderExplore();
  expect(
    screen.getByRole('heading', { level: 1, name: 'Braille Buddy' })
  ).toBeInTheDocument();
  const keys = screen.getByRole('application', { name: 'Brailler keys' });
  expect(within(keys).getAllByRole('button')).toHaveLength(6);
  expect(
    screen.queryByRole('group', { name: /braille cell/i })
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Dot 1' })).not.toBeInTheDocument();
  expect(document.querySelector('.cell')).toHaveAttribute('aria-hidden', 'true');
});

test('a new player gets the tappable braille cell', async () => {
  await renderExplore();
  expect(
    screen.getByRole('group', { name: /braille cell/i })
  ).toBeInTheDocument();
  expect(screen.queryByRole('application', { name: 'Brailler keys' })).not.toBeInTheDocument();
  expect(screen.getByRole('application', { name: 'Braille keyboard' })).toBeInTheDocument();
});

describe.each(['keys', 'cell'] as const)('Explore with %s', (dotEntry) => {
  beforeEach(() => chooseEntry(dotEntry));

  test('translates clicked dots to English and Greek letters', async () => {
    const user = await renderExplore();

    await user.click(dotButton(dotEntry, 1));
    await user.click(dotButton(dotEntry, 4));
    await user.click(dotButton(dotEntry, 5));

    expect(screen.getByText('d')).toBeInTheDocument();
    expect(screen.getByText('δ')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dots 1, 4, 5 raised. d in English. delta in Greek.'
    );
  });

  test('dots are toggle buttons that expose their pressed state', async () => {
    const user = await renderExplore();

    const dot1 = dotButton(dotEntry, 1);
    expect(dot1).toHaveAttribute('aria-pressed', 'false');
    await user.click(dot1);
    expect(dot1).toHaveAttribute('aria-pressed', 'true');
    await user.click(dot1);
    expect(dot1).toHaveAttribute('aria-pressed', 'false');
  });
});

test('keyboard toggles dots and Escape clears the cell', async () => {
  const user = await renderExplore();

  await user.keyboard('1');
  expect(screen.getByText('a')).toBeInTheDocument();
  expect(screen.getByText('α')).toBeInTheDocument();

  await user.keyboard('{Escape}');
  expect(screen.queryByText('a')).not.toBeInTheDocument();
});

test('Backspace and the clear button reset the cell', async () => {
  const user = await renderExplore();

  await user.keyboard('1');
  expect(screen.getByText('a')).toBeInTheDocument();
  await user.keyboard('{Backspace}');
  expect(screen.queryByText('a')).not.toBeInTheDocument();

  await user.keyboard('1');
  expect(screen.getByText('a')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear dots' }));
  expect(screen.queryByText('a')).not.toBeInTheDocument();
});

test('announces the result in a status region', async () => {
  const user = await renderExplore();

  const status = screen.getByRole('status');
  expect(status).toHaveTextContent('Cell is empty.');

  await user.keyboard('145');
  expect(status).toHaveTextContent('Dots 1, 4, 5 raised. d in English. delta in Greek.');

  await user.keyboard('{Backspace}');
  expect(status).toHaveTextContent('Cell is empty.');
});

test('marks the Greek result as Greek text', async () => {
  const user = await renderExplore();

  await user.keyboard('1');
  expect(screen.getByText('α').closest('[lang]')).toHaveAttribute('lang', 'el');
});

test('ignores number keys pressed with a modifier', async () => {
  const user = await renderExplore();

  await user.keyboard('{Control>}1{/Control}');
  expect(dotButton('cell', 1)).toHaveAttribute(
    'aria-pressed',
    'false'
  );
});

test('switches theme from the theme cards in Settings and remembers the choice', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Settings' }));

  const group = screen.getByRole('group', { name: 'Theme' });
  expect(within(group).getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual([
    'light',
    'dark',
    'high-visibility',
  ]);

  await user.click(screen.getByRole('radio', { name: 'Ink' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem('theme')).toBe('dark');

  await user.click(screen.getByRole('radio', { name: 'High vis' }));
  expect(document.documentElement.dataset.theme).toBe('high-visibility');
  expect(screen.getByRole('radio', { name: 'High vis' })).toBeChecked();
});

test('announces Greek letters and diphthongs by name', async () => {
  const user = await renderExplore();

  await user.keyboard('146');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Dots 1, 4, 6 raised. No English letter. epsilon iota in Greek.'
  );
  expect(screen.getByText('ει')).toHaveAttribute('aria-hidden', 'true');
  expect(screen.getByText('epsilon iota')).toBeInTheDocument();
});

test('shows one result for every course, in Explore and in the status', async () => {
  const user = await renderExplore();

  const results = screen.getByLabelText('Translation');
  expect(
    within(results).getAllByRole('term').map((term) => term.textContent)
  ).toEqual(COURSES.map((course) => course.name));

  await user.keyboard('1');
  for (const course of COURSES) {
    expect(screen.getByRole('status')).toHaveTextContent(` in ${course.name}.`);
  }
});

test('never ends an announcement sentence on a single letter', async () => {
  const user = await renderExplore();

  await user.keyboard('2456');
  const text = screen.getByRole('status').textContent ?? '';
  expect(text).toBe('Dots 2, 4, 5, 6 raised. w in English. No Greek letter.');
  expect(text).not.toMatch(/(^|\s)\S\./);
});

test('each screen has its own page title', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(document.title).toBe('Braille Buddy');
  await user.click(screen.getByRole('button', { name: 'Settings' }));
  expect(document.title).toBe('Settings – Braille Buddy');
  await user.click(screen.getByRole('button', { name: 'Back' }));
  expect(document.title).toBe('Braille Buddy');
  await user.click(screen.getByRole('button', { name: 'Explore the cell' }));
  expect(document.title).toBe('Explore – Braille Buddy');
});

test('footer credits and links to kristi.cy', () => {
  render(<App />);

  const footer = screen.getByRole('contentinfo');
  expect(footer).toHaveTextContent('made with');
  expect(screen.getByRole('link', { name: 'kristi.cy' })).toHaveAttribute(
    'href',
    'https://kristi.cy'
  );
});

test.each(['Accessibility', 'Privacy'])(
  'Back from the footer %s page focuses the footer button again',
  async (name) => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.getByRole('button', { name })).toHaveFocus());
  }
);

test('Home says honestly what the app can and cannot teach to a new player, until the first lesson is done', () => {
  render(<App />);
  const note = screen.getByText(/teaches the dot patterns of braille/);
  expect(note).toHaveTextContent(
    'Reading by touch takes practice with real embossed braille, ideally with a braille teacher or a local blindness organisation.'
  );
  // Near the intro, in the main content, not tucked into the footer.
  expect(screen.getByRole('main')).toContainElement(note);
});

test('types a whole letter as a chord in the brailler keys', async () => {
  chooseEntry('keys');
  const user = await renderExplore();

  await user.click(dotButton('keys', 1));
  await user.keyboard('{f>}{j>}{k>}{/k}{/j}{/f}');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Dots 1, 4, 5 raised. d in English. delta in Greek.'
  );
  // The chord replaces the cell, as on a brailler.
  expect(dotButton('keys', 1)).toHaveAttribute('aria-pressed', 'true');
});

test('types a whole letter as a chord in the braille keyboard', async () => {
  const user = await renderExplore();

  await user.click(screen.getByRole('application', { name: 'Braille keyboard' }));
  await user.keyboard('{f>}{j>}{k>}{/k}{/j}{/f}');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Dots 1, 4, 5 raised. d in English. delta in Greek.'
  );
  // Each dot is set once, not toggled by the old key handler as well.
  expect(screen.getByRole('button', { name: 'Dot 1' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

describe('Home and the screens it opens', () => {
  const shownStats = () =>
    screen.getByText((_, element) => element?.classList.contains('home-stats-shown') ?? false);
  const today = () => dayKey(new Date());
  const saveProgress = (data: object) =>
    localStorage.setItem(
      'braille-buddy:progress',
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

  test('Home marks the page for the phone overscroll colour by scroll position, and clears it on leaving', () => {
    const html = document.documentElement;
    const set = (key: string, value: number) =>
      Object.defineProperty(key === 'scrollY' ? window : html, key, { configurable: true, value });
    set('scrollHeight', 2000);
    set('scrollY', 0);
    const { unmount } = render(<App />);
    expect(html.dataset.overscroll).toBeUndefined();
    set('scrollY', 1000);
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    return waitFor(() => expect(html.dataset.overscroll).toBe('base')).then(() => {
      unmount();
      expect(html.dataset.overscroll).toBeUndefined();
      delete (html as unknown as Record<string, unknown>).scrollHeight;
      delete (window as unknown as Record<string, unknown>).scrollY;
    });
  });

  test('a new player sees the deck: the next card, the day, the points and one action', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Braille Buddy' })).toBeInTheDocument();
    // Nothing to count yet: no "0 points" or "0 days in a row".
    expect(shownStats()).toHaveTextContent(/^No points yet$/);
    expect(shownStats()).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('No points yet', { selector: '.sr-only' })).toBeInTheDocument();
    // The headline says where to start; the caption keeps the count.
    expect(screen.getByRole('heading', { level: 2, name: "Start with a. It's just one dot." })).toBeInTheDocument();
    expect(screen.getByText('English · 0 of 26 letters learnt')).toBeInTheDocument();
    // The card's key says exactly what the base says: one action, two ways in.
    expect(screen.getByRole('button', { name: 'Card 1, new: a, dot 1. Start lesson.' })).toHaveTextContent('Start lesson');
    // One dot is "dot 1", on the card as in its name.
    expect(screen.getByRole('button', { name: 'Card 1, new: a, dot 1. Start lesson.' })).toHaveTextContent(/dot 1(?!\d)/);
    expect(screen.getByRole('button', { name: 'Card 1, new: a, dot 1. Start lesson.' })).not.toHaveTextContent('dots');
    expect(screen.getByText(/new cards to learn today/)).toHaveTextContent(
      'Five new cards to learn today: a, b, c, d, e.'
    );
    expect(screen.getByRole('button', { name: 'Start lesson' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All the cards' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lessons' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explore the cell' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    // No tab row, no settings and no live region on Home.
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('shows the saved streak and points, and the next lesson after a finished one', () => {
    saveProgress({
      points: 120,
      streak: 4,
      bestStreak: 4,
      lastPlayed: today(),
      completedLessons: { english: ['a-e'] },
      letters: {
        'english:f': { correct: 2, wrong: 0, box: 2 },
        'english:g': { correct: 0, wrong: 1, box: 0 },
      },
    });
    render(<App />);
    expect(shownStats()).toHaveTextContent('120 points · 4 days in a row');
    expect(screen.getByText('120 points, 4 days in a row')).toBeInTheDocument();
    // The headline gives the count, so the caption says what is left.
    expect(screen.getByRole('heading', { level: 2, name: 'You know 1 letter. Next up: g.' })).toBeInTheDocument();
    expect(screen.getByText('English · 25 to go')).toBeInTheDocument();
    // f is learnt, so the next card is g, seen once already.
    expect(screen.getByRole('button', { name: 'Card 7, learning: g, dots 1, 2, 4 and 5. Keep going.' })).toHaveTextContent(
      'learning'
    );
    // The lesson is begun, so its cards are no longer all new.
    expect(screen.getByText(/left to learn/)).toHaveTextContent(
      'Four cards left to learn: g, h, i, j.'
    );
    expect(screen.getByRole('button', { name: 'Keep going' })).toBeInTheDocument();
    // After a first lesson the note lives on the Accessibility page, not Home.
    expect(screen.queryByText(/teaches the dot patterns of braille/)).not.toBeInTheDocument();
  });

  test('a lesson begun with nothing learnt yet says so, and what is next', () => {
    saveProgress({
      points: 10,
      streak: 1,
      bestStreak: 1,
      lastPlayed: '2020-01-01',
      completedLessons: {},
      letters: { 'english:a': { correct: 1, wrong: 0, box: 1 } },
    });
    render(<App />);
    expect(screen.getByRole('heading', { level: 2, name: "You've made a start. Next up: a." })).toBeInTheDocument();
  });

  test('Greek: the headline names the first letter for screen readers, and counts its dots', () => {
    localStorage.setItem('braille-buddy:practice-language', 'greek');
    render(<App />);
    expect(screen.getByRole('heading', { level: 2, name: "Start with alpha. It's just one dot." })).toBeInTheDocument();
  });

  test('a broken streak is not shown as "0 days in a row"', () => {
    saveProgress({
      points: 60,
      streak: 5,
      bestStreak: 5,
      lastPlayed: '2020-01-01',
      completedLessons: {},
      letters: {},
    });
    render(<App />);
    expect(shownStats()).toHaveTextContent(/^60 points$/);
    expect(screen.queryByText(/days? in a row/)).not.toBeInTheDocument();
  });

  test("after today's lesson, the next lesson's cards are up next, not today's", () => {
    saveProgress({
      points: 100,
      streak: 1,
      bestStreak: 1,
      lastPlayed: today(),
      completedLessons: { english: ['a-e'] },
      letters: Object.fromEntries(
        ['a', 'b', 'c', 'd', 'e'].map((letter) => [`english:${letter}`, { correct: 2, wrong: 0, box: 2 }])
      ),
    });
    render(<App />);
    expect(screen.getByRole('heading', { level: 2, name: 'Done for today. Next up: f.' })).toBeInTheDocument();
    expect(screen.getByText('English · 5 of 26 letters learnt')).toBeInTheDocument();
    expect(screen.getByText(/new cards up next/)).toHaveTextContent(
      'Five new cards up next: f, g, h, i, j.'
    );
    expect(screen.queryByText(/to learn today/)).not.toBeInTheDocument();
  });

  test('Start lesson opens the next lesson, and closing it goes back to Home', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start lesson' }));
    // New letters are met on their cards before any question.
    expect(screen.getByRole('heading', { level: 3, name: 'Meet the new cards' })).toBeInTheDocument();
    await meetTheCards(user);
    const heading = screen.getByRole('heading', { level: 2, name: 'English: Letters a to e' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('heading', { level: 3 })).toHaveAccessibleName(
      'Write the letter a in braille'
    );
    // The name stays the page's first heading, out of sight.
    expect(screen.getByRole('heading', { level: 1, name: 'Braille Buddy' })).toHaveClass('sr-only');
    // Points, streak and settings stay off the question screen.
    expect(screen.queryByText(/in a row/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(1);

    // Opened from Home, so closing it goes back to Home, on the button
    // that started it.
    await user.click(screen.getByRole('button', { name: 'Close lesson' }));
    expect(screen.queryByRole('heading', { level: 2, name: 'English lessons' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start lesson' })).toHaveFocus());
    vi.restoreAllMocks();
  });

  test('leaving the meet-the-cards screen of a lesson started on Home goes back to Home', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start lesson' }));
    await user.click(screen.getByRole('button', { name: 'Close lesson' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start lesson' })).toHaveFocus());
  });

  test('a lesson started from the lesson list closes back to the list', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Lessons' }));
    await user.click(screen.getByRole('button', { name: 'Start Letters a to e' }));
    await meetTheCards(user);
    await user.click(screen.getByRole('button', { name: 'Close lesson' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start Letters a to e' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lessons' })).toHaveFocus());
  });

  test('Escape leaves the new cards, a lesson and the daily puzzle like their way out', async () => {
    // The first question asks to write a letter.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start lesson' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start lesson' })).toHaveFocus());

    // In a lesson Backspace clears the dots and Escape closes, even with
    // dots raised: one key never means two things.
    await user.click(screen.getByRole('button', { name: 'Lessons' }));
    await user.click(screen.getByRole('button', { name: 'Start Letters a to e' }));
    await meetTheCards(user);
    await user.keyboard('1');
    expect(screen.getByRole('button', { name: 'Dot 1' })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Backspace}');
    expect(screen.getByRole('button', { name: 'Dot 1' })).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard('1{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start Letters a to e' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Home' }));

    // Escape never throws away a typed word: in the field it waits until
    // the field is empty.
    await user.click(screen.getByRole('button', { name: 'Daily puzzle, new today' }));
    const field = screen.getByRole('textbox', { name: 'Type the word in print' });
    await user.type(field, 'ca{Escape}');
    expect(field).toHaveValue('ca');
    expect(screen.getByRole('heading', { level: 3, name: 'Read it' })).toBeInTheDocument();
    await user.clear(field);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Daily puzzle, new today' })).toHaveFocus());
    vi.restoreAllMocks();
  });

  test('Back to lessons on a lesson finished from Home goes to the lesson list', async () => {
    // a to d learnt and e halfway, so one right answer finishes the lesson.
    const learnt = { correct: 2, wrong: 0, box: 2 };
    saveProgress({
      letters: {
        'english:a': learnt,
        'english:b': learnt,
        'english:c': learnt,
        'english:d': learnt,
        'english:e': { correct: 1, wrong: 0, box: 1 },
      },
    });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /^(Start lesson|Keep going)$/ }));
    expect(screen.getByRole('heading', { level: 3 })).toHaveAccessibleName(
      'Write the letter e in braille'
    );
    await user.keyboard('15{Enter}');
    await waitFor(() => expect(screen.getByRole('group', { name: /Lesson done\./ })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Back to lessons' }));
    expect(screen.getByRole('heading', { level: 2, name: 'English lessons' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Letters a to e/ })).toHaveFocus());
    vi.restoreAllMocks();
  });

  test('looking at the Greek cards leaves the course English', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'All the cards' }));
    await user.click(screen.getByRole('button', { name: 'Greek' }));
    expect(screen.getByText('Cards · Greek')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'All the cards' })).toHaveFocus());
    expect(screen.getByText('English · 0 of 26 letters learnt')).toBeInTheDocument();
    expect(localStorage.getItem('braille-buddy:practice-language')).toBeNull();
  });

  test('the front card starts the next lesson too', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Card 1, new: a, dot 1. Start lesson.' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Meet the new cards' })).toBeInTheDocument();
  });

  test('Lessons opens the lesson list with focus on its heading', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Lessons' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'English lessons' })).toHaveFocus());
    expect(screen.getByText(/^0 points, 0 days in a row\.$/)).toBeInTheDocument();
  });

  test('with every letter learnt, the headline says so and the caption has no count', () => {
    const english = COURSES.find((course) => course.id === 'english')!;
    saveProgress({
      completedLessons: { english: english.lessons.map((lesson) => lesson.id) },
      letters: Object.fromEntries(
        english.lessons.flatMap((lesson) => lesson.letters).map((letter) => [`english:${letter}`, { correct: 2, wrong: 0, box: 2 }])
      ),
    });
    render(<App />);
    expect(screen.getByRole('heading', { level: 2, name: 'You know all 26. Keep them fresh.' })).toBeInTheDocument();
    expect(screen.getByText('English · every letter learnt')).toBeInTheDocument();
  });

  test('when every lesson is done, Home offers to mix them all', async () => {
    saveProgress({
      completedLessons: {
        english: COURSES.find((course) => course.id === 'english')!.lessons.map(
          (lesson) => lesson.id
        ),
      },
    });
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText(/You have finished every lesson in English. Practise everything/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Every lesson done. Keep them fresh.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Practise everything' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'English: Everything so far' })).toHaveFocus()
    );
  });

  test('Greek cards are marked as Greek and named for screen readers', () => {
    localStorage.setItem('braille-buddy:practice-language', 'greek');
    render(<App />);
    expect(screen.getByRole('button', { name: 'Card 1, new: alpha, dot 1. Start lesson.' })).toBeInTheDocument();
    const today = screen.getByText(/new cards to learn today/);
    expect(within(today).getByText('β')).toHaveAttribute('lang', 'el');
    expect(today).toHaveTextContent(/alpha/);
  });

  test('Explore opens with focus on its heading and goes back to Home', async () => {
    const user = await renderExplore();
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Raise dots, see the letter' })).toHaveFocus());
    expect(screen.getAllByRole('status')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Explore the cell' })).toHaveFocus());
  });

  test('the gear opens Settings and Back returns to it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Settings' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus());
  });

  test('the Daily puzzle row opens the puzzle, and Back returns to the row', async () => {
    const user = userEvent.setup();
    render(<App />);
    const row = screen.getByRole('button', { name: 'Daily puzzle, new today' });
    expect(row).toHaveTextContent('Daily puzzleNew today');
    await user.click(row);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: /^Daily puzzle: English, / })).toHaveFocus());
    expect(screen.getByRole('heading', { level: 3, name: 'Read it' })).toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Daily puzzle, new today' })).toHaveFocus());
  });

  test('the row says when today is started but not done', () => {
    saveDaily(today(), 'english', { read: ['zzz'], write: [], rewarded: false });
    render(<App />);
    expect(screen.getByRole('button', { name: 'Daily puzzle, started' })).toHaveTextContent('Started');
  });

  test('the row says when today is done, and opens the result', async () => {
    const puzzle = puzzleForDay('english', today())!;
    saveDaily(today(), 'english', {
      read: [puzzle.read],
      write: ['100000 100000 100000', cellsToGuess(wordCells(puzzle.write, 'english'))],
      rewarded: true,
    });
    const user = userEvent.setup();
    render(<App />);
    const row = screen.getByRole('button', { name: 'Daily puzzle, done today' });
    expect(row).toHaveTextContent('Done today');
    await user.click(row);
    expect(screen.getByRole('heading', { level: 3, name: "Today's result" })).toBeInTheDocument();
  });

  test('a finished daily puzzle shows in the streak and points on Home', async () => {
    const puzzle = puzzleForDay('english', today())!;
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Daily puzzle, new today' }));
    await user.type(screen.getByRole('textbox', { name: 'Type the word in print' }), puzzle.read);
    await user.click(screen.getByRole('button', { name: 'Check' }));
    await user.click(screen.getByRole('button', { name: 'Go on to Write it' }));
    for (const cell of wordCells(puzzle.write, 'english')) {
      await user.keyboard(Object.entries(cell).filter(([, on]) => on).map(([dot]) => dot.slice(3)).join(''));
      await user.keyboard('{Enter}');
    }
    await user.click(screen.getByRole('button', { name: "See today's result" }));
    await user.click(screen.getByRole('button', { name: 'Back to Home' }));
    expect(screen.getByText('50 points, 1 day in a row')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Daily puzzle, done today' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('braille-buddy:progress')!)).toMatchObject({ points: 50, streak: 1 });
  });

  test('number keys do nothing on Home', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard('1{Enter}');
    expect(screen.getByRole('button', { name: 'Start lesson' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe.each(['keys', 'cell'] as const)('Explore keyboard with %s', (dotEntry) => {
  beforeEach(() => chooseEntry(dotEntry));
  const dotsRaised = 'Dots 1, 4, 5 raised. d in English. delta in Greek.';

  test('chords and number keys work as soon as the screen opens, with no click', async () => {
    const user = await renderExplore();
    // Focus is on the heading, not in the pad.
    expect(document.body).toContainElement(document.activeElement as HTMLElement);
    expect(screen.getByRole('application')).not.toContainElement(
      document.activeElement as HTMLElement
    );

    await user.keyboard('{f>}{j>}{k>}{/k}{/j}{/f}');
    expect(screen.getByRole('status')).toHaveTextContent(dotsRaised);
    await user.keyboard('{Backspace}');
    expect(screen.getByRole('status')).toHaveTextContent('Cell is empty.');
    await user.keyboard('2');
    expect(dotButton(dotEntry, 2)).toHaveAttribute('aria-pressed', 'true');
  });

  test('handles a chord once when focus is inside the pad', async () => {
    const user = await renderExplore();
    await user.click(screen.getByRole('application'));
    await user.keyboard('{f>}{j>}{k>}{/k}{/j}{/f}');
    expect(screen.getByRole('status')).toHaveTextContent(dotsRaised);
  });

  test('ignores the keys with Ctrl held', async () => {
    const user = await renderExplore();
    await user.keyboard('{Control>}{f>}{j>}{/j}{/f}1{/Control}');
    expect(screen.getByRole('status')).toHaveTextContent('Cell is empty.');
  });

  test('stops listening when Explore closes', async () => {
    const user = await renderExplore();
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await user.keyboard('1');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

test('Explore ignores the keys while typing in a field', async () => {
  const user = await renderExplore();
  const field = document.createElement('input');
  document.body.append(field);
  field.focus();
  await user.keyboard('{f>}{j>}{/j}{/f}12');
  expect(screen.getByRole('status')).toHaveTextContent('Cell is empty.');
  field.remove();
});
