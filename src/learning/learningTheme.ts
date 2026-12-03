import { useCallback, useEffect, useState } from "react";

/** The looks a learner can pick for the arcade: home, games, sign in and the /learning pages. */
export const LEARNING_THEMES = [
  { id: "sunshine", label: "Sunshine", icon: "☀️" },
  { id: "galaxy", label: "Galaxy", icon: "🚀" },
  { id: "fantasy", label: "Dragons and castles", icon: "🐉" },
  { id: "lab", label: "Science lab", icon: "🧪" },
] as const;

export type LearningThemeId = (typeof LEARNING_THEMES)[number]["id"];

export const DEFAULT_LEARNING_THEME: LearningThemeId = "sunshine";
const STORAGE_KEY = "learning-theme";
const CHANGE_EVENT = "learning-theme:change";

export function isLearningTheme(value: unknown): value is LearningThemeId {
  return LEARNING_THEMES.some((theme) => theme.id === value);
}

/** The theme saved on this device, or sunshine when none is saved or storage is unavailable. */
export function loadLearningTheme(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): LearningThemeId {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    return isLearningTheme(saved) ? saved : DEFAULT_LEARNING_THEME;
  } catch {
    return DEFAULT_LEARNING_THEME;
  }
}

export function saveLearningTheme(
  theme: LearningThemeId,
  storage: Pick<Storage, "setItem"> | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(STORAGE_KEY, theme);
  } catch {
    // A full or blocked storage only means the choice is not remembered.
  }
}

/** The current theme and a setter that also remembers the choice on this device. */
export function useLearningTheme(): [LearningThemeId, (theme: LearningThemeId) => void] {
  const [theme, setTheme] = useState<LearningThemeId>(() => loadLearningTheme());
  // Every page that shows a theme follows a change made on any other page.
  useEffect(() => {
    const follow = () => setTheme(loadLearningTheme());
    window.addEventListener(CHANGE_EVENT, follow);
    window.addEventListener("storage", follow);
    return () => {
      window.removeEventListener(CHANGE_EVENT, follow);
      window.removeEventListener("storage", follow);
    };
  }, []);
  const choose = useCallback((next: LearningThemeId) => {
    setTheme(next);
    saveLearningTheme(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return [theme, choose];
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
