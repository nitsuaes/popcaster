import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { IntlProvider, useIntl } from "react-intl";
import en, { type MessageKey } from "./messages/en";
import es from "./messages/es";

export type { MessageKey };

/** Values accepted by ICU interpolation (counts, names, timestamps, …). */
export type MessageValues = Record<string, string | number | boolean | Date | null | undefined>;

/** Locales the UI ships with. Add an entry here (plus a catalog) to support more. */
export const SUPPORTED_LOCALES = [
  { code: "en", label: "English", messages: en },
  { code: "es", label: "Español", messages: es },
] as const;

export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]["code"];

const STORAGE_KEY = "popcaster:locale";
const DEFAULT_LOCALE: LocaleCode = "en";

function isSupported(code: string): code is LocaleCode {
  return SUPPORTED_LOCALES.some((l) => l.code === code);
}

/**
 * Resolve the starting locale: an explicit user choice wins, otherwise the
 * browser/system language, otherwise English.
 */
export function detectLocale(): LocaleCode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && isSupported(stored)) return stored;
  } catch {
    // localStorage can throw in private mode / sandboxed frames — fall through.
  }
  const nav = typeof navigator !== "undefined" ? navigator.language?.slice(0, 2).toLowerCase() : "";
  return nav && isSupported(nav) ? nav : DEFAULT_LOCALE;
}

interface LocaleContextValue {
  locale: LocaleCode;
  setLocale: (code: LocaleCode) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/** Access the active locale and switch it (persists the choice). */
export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within a LocaleProvider");
  return ctx;
}

/**
 * Typed translate helper. `t("home.library")` resolves the active locale's
 * string, falling back to the English catalog value as `defaultMessage` so a
 * missing translation never renders a raw key. Keys are checked at build time.
 */
export function useT() {
  const intl = useIntl();
  return (key: MessageKey, values?: MessageValues): string =>
    intl.formatMessage({ id: key, defaultMessage: en[key] }, values);
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(detectLocale);

  // Keep <html lang> in sync so screen readers and hyphenation follow the UI.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (code: LocaleCode) => {
    setLocaleState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Non-fatal: the switch still applies for this session.
    }
  };

  const entry = SUPPORTED_LOCALES.find((l) => l.code === locale) ?? SUPPORTED_LOCALES[0];

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <IntlProvider locale={locale} messages={entry.messages} defaultLocale={DEFAULT_LOCALE}>
        {children}
      </IntlProvider>
    </LocaleContext.Provider>
  );
}

/** Compact language picker for the app header. */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useLocale();
  const t = useT();
  return (
    <label className={`language-switcher ${className}`.trim()}>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value as LocaleCode)}
        aria-label={t("language.label")}
      >
        {SUPPORTED_LOCALES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
