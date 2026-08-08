import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

/**
 * App i18n setup.
 *
 * - Languages: English (default), Tamil, Hindi.
 * - Namespaces are lazy-loaded on demand from src/i18n/<lng>/<ns>.json via dynamic import.
 * - Selected language persists in localStorage (key: "apm.lang").
 * - RTL-ready: use getDir(lng) / useDirection() — no RTL languages enabled today.
 */

export const SUPPORTED_LANGUAGES = ["en", "ta", "hi"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  ta: "தமிழ்",
  hi: "हिन्दी",
};

const RTL_LANGUAGES = new Set<string>([
  // Future: "ar", "he", "fa", "ur"
]);

export function getDir(lng: string | undefined): "ltr" | "rtl" {
  if (!lng) return "ltr";
  return RTL_LANGUAGES.has(lng.split("-")[0]) ? "rtl" : "ltr";
}

const NAMESPACES = [
  "common",
  "sidebar",
  "auth",
  "employees",
  "attendance",
  "leaves",
  "payroll",
  "admin",
  "onboarding",
  "leaderboard",
  "dashboard",
  "sop",
  "misc",
] as const;

/** Lazy backend: dynamically import the JSON namespace for the requested language. */
const lazyBackend = {
  type: "backend" as const,
  init: () => {},
  read: async (
    language: string,
    namespace: string,
    callback: (err: unknown, data: Record<string, unknown> | null) => void,
  ) => {
    try {
      const lng = (SUPPORTED_LANGUAGES as readonly string[]).includes(language) ? language : "en";
      const mod = await import(`./${lng}/${namespace}.json`);
      callback(null, mod.default ?? mod);
    } catch (err) {
      callback(err, null);
    }
  },
};

if (!i18n.isInitialized) {
  i18n
    .use(lazyBackend)
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      fallbackLng: "en",
      supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
      ns: NAMESPACES as unknown as string[],
      defaultNS: "common",
      load: "languageOnly",
      partialBundledLanguages: true,
      interpolation: { escapeValue: false },
      returnNull: false,
      detection: {
        order: ["localStorage", "navigator"],
        lookupLocalStorage: "apm.lang",
        caches: ["localStorage"],
      },
      react: {
        useSuspense: false,
        bindI18n: "languageChanged loaded",
        bindI18nStore: "added removed",
      },
    });



  // Keep <html lang> and dir in sync.
  const apply = (lng: string) => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lng;
      document.documentElement.dir = getDir(lng);
    }
  };
  apply(i18n.language || "en");
  i18n.on("languageChanged", apply);
}

export default i18n;
