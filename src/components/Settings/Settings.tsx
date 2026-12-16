import React from "react";
import { focusAfterSettle } from "../../hooks/settleFocus";
import type { Language } from "../../game/braille";
import {
  Accent,
  ACCENTS,
  DotEntry,
  DOT_ENTRIES,
  Settings as SettingsType,
} from "../../game/settings";
import { BackIcon } from "../Icons/Icons";
import { LanguagePicker } from "../Practice/LanguagePicker";
import { ThemeSwitcher } from "../ThemeSwitcher/ThemeSwitcher";
import "./Settings.css";

const KeysPicture = () => (
  <span className="entry-picture keys-picture" aria-hidden="true">
    <span /><span /><span /><i /><span /><span /><span />
  </span>
);

const CellPicture = () => (
  <span className="entry-picture cell-picture" aria-hidden="true">
    <span /><span /><span /><span /><span /><span />
  </span>
);

const CheckMark = () => (
  <svg className="accent-check" viewBox="0 0 16 16" focusable="false">
    <path d="M3 8.5l3.25 3.25L13 5" fill="none" stroke="currentColor" strokeWidth="2.5" />
  </svg>
);

const ACCENT_NAMES: Record<Accent, string> = {
  orange: "Orange",
  cobalt: "Cobalt",
  mint: "Mint",
};

const DOT_ENTRY_OPTIONS: Record<
  DotEntry,
  { name: string; hint: string; picture: React.ReactNode }
> = {
  keys: {
    name: "Brailler keys",
    hint: "Six keys, like a real braille typewriter",
    picture: <KeysPicture />,
  },
  cell: {
    name: "Tap the cell",
    hint: "Tap each dot of one big cell",
    picture: <CellPicture />,
  },
};

type ComfortSetting = "keyLetters" | "lessMotion" | "biggerText";

const COMFORT: { key: ComfortSetting; name: string }[] = [
  { key: "keyLetters", name: "Show key letters on keys" },
  { key: "lessMotion", name: "Less motion" },
  { key: "biggerText", name: "Bigger text" },
];

/** What to focus on opening: the course, or the link back from a page. */
export type SettingsFocus = "course" | "account" | "accessibility" | "privacy";

type SettingsProps = {
  settings: SettingsType;
  onChange: (next: SettingsType) => void;
  language: Language;
  onLanguageChange: (language: Language) => void;
  /** Opens the Accessibility page. */
  onAccessibility: () => void;
  onPrivacy: () => void;
  /** Opens the Account screen; undefined when accounts are off. */
  onAccount?: () => void;
  /** Where focus goes when the screen opens, such as from "Change course". */
  focus?: SettingsFocus;
  /** Back to the screen Settings was opened from. */
  onBack: () => void;
};

/**
 * Its own screen, reached from the gear on Home (and "Change course"), never
 * shown inside a lesson. Every setting takes effect and is saved as soon as
 * it changes, so there is no Save button. Radios and switches announce their
 * own new state; nothing else is said.
 */
export const Settings = ({
  settings,
  onChange,
  language,
  onLanguageChange,
  onAccessibility,
  onPrivacy,
  onAccount,
  focus,
  onBack,
}: SettingsProps) => {
  const id = React.useId();
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const courseRef = React.useRef<HTMLFieldSetElement>(null);
  const linksRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(
    () =>
      focusAfterSettle(() => {
        if (focus === "course") {
          // The chosen radio, so a screen reader says "Course, grouping,
          // English, radio button, checked" and the arrows work straight away.
          courseRef.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
        } else if (focus) {
          // Back from a page opened here: the link that opened it.
          linksRef.current?.querySelector<HTMLElement>(`[data-return="${focus}"]`)?.focus();
        } else {
          headingRef.current?.focus();
        }
      }),
    [focus]
  );

  return (
    <div className="screen settings">
      <header className="frame">
        <button type="button" className="round-button" aria-label="Back" onClick={onBack}>
          <BackIcon />
        </button>
      </header>
      <div className="prompt-block">
        <p className="eyebrow">Saved on this device</p>
        <h2 ref={headingRef} tabIndex={-1} className="task">
          Settings
        </h2>
      </div>

      <fieldset className="setting">
        <legend className="setting-legend">Entering dots</legend>
        {DOT_ENTRIES.map((option) => {
          const { name, hint, picture } = DOT_ENTRY_OPTIONS[option];
          return (
            // The whole card is the target; the hint is a description, so
            // the radio's name stays short. Hidden as text inside the label,
            // or Safari folds it into the name and VoiceOver says it twice.
            <label key={option} className="option-card">
              <input
                type="radio"
                name="dot-entry"
                value={option}
                checked={settings.dotEntry === option}
                aria-labelledby={`${id}-${option}-name`}
                aria-describedby={`${id}-${option}-hint`}
                onChange={() => onChange({ ...settings, dotEntry: option })}
              />
              <span className="option-text">
                <span id={`${id}-${option}-name`} className="option-name">
                  {name}
                </span>
                <span id={`${id}-${option}-hint`} className="option-hint" aria-hidden="true">
                  {hint}
                </span>
              </span>
              {picture}
            </label>
          );
        })}
      </fieldset>

      <ThemeSwitcher />

      {/* Each swatch carries its own data-accent, so tokens.css paints it in
          that accent for the current theme. The chosen one gets a tick, a
          second ring and an underlined name, not only a colour. */}
      <fieldset className="setting" aria-describedby={`${id}-accent-hint`}>
        <legend className="setting-legend">Accent</legend>
        <div className="accent-options">
          {ACCENTS.map((option) => (
            <label key={option} className="accent-option">
              <input
                type="radio"
                name="accent"
                value={option}
                className="sr-only"
                checked={settings.accent === option}
                onChange={() => onChange({ ...settings, accent: option })}
              />
              <span className="accent-swatch" data-accent={option} aria-hidden="true">
                <CheckMark />
              </span>
              <span className="accent-name">{ACCENT_NAMES[option]}</span>
            </label>
          ))}
        </div>
        <p id={`${id}-accent-hint`} className="option-hint accent-hint">
          High vis keeps its own black and yellow.
        </p>
      </fieldset>

      <fieldset className="setting comfort">
        <legend className="setting-legend">Comfort</legend>
        {COMFORT.map(({ key, name }) => (
          <label key={key} className="switch-row">
            <span>{name}</span>
            <input
              type="checkbox"
              role="switch"
              checked={settings[key]}
              onChange={(event) =>
                onChange({ ...settings, [key]: event.currentTarget.checked })
              }
            />
          </label>
        ))}
      </fieldset>

      <fieldset className="setting comfort">
        <legend className="setting-legend">Keyboard</legend>
        <label className="switch-row">
          <span className="option-text">
            <span>Keyboard shortcuts</span>
            {/* Read once, as the description: hidden as label text. */}
            <span
              id={`${id}-shortcuts-hint`}
              className="option-hint switch-hint"
              aria-hidden="true"
            >
              Type dots with F D S J K L and 1 to 6, and jump to a card by
              typing its letter. Turn off if these keys clash with your screen
              reader.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.keyShortcuts}
            aria-describedby={`${id}-shortcuts-hint`}
            onChange={(event) =>
              onChange({ ...settings, keyShortcuts: event.currentTarget.checked })
            }
          />
        </label>
      </fieldset>

      <LanguagePicker ref={courseRef} language={language} onChange={onLanguageChange} />

      <div ref={linksRef} className="settings-links">
        {onAccount && (
          <button
            type="button"
            className="quiet-button settings-link"
            data-return="account"
            onClick={onAccount}
          >
            Account
          </button>
        )}
        <button
          type="button"
          className="quiet-button settings-link"
          data-return="accessibility"
          onClick={onAccessibility}
        >
          Accessibility
        </button>
        <button
          type="button"
          className="quiet-button settings-link"
          data-return="privacy"
          onClick={onPrivacy}
        >
          Privacy
        </button>
      </div>
    </div>
  );
};
