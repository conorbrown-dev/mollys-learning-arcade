import { useCallback, useState } from "react";

/** The looks a learner can pick for the /learning pages. */
export const LEARNING_THEMES = [
  { id: "sunshine", label: "Sunshine", icon: "☀️" },
  { id: "galaxy", label: "Galaxy", icon: "🚀" },
  { id: "fantasy", label: "Dragons and castles", icon: "🐉" },
] as const;

export type LearningThemeId = (typeof LEARNING_THEMES)[number]["id"];

export const DEFAULT_LEARNING_THEME: LearningThemeId = "sunshine";
const STORAGE_KEY = "learning-theme";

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
  const choose = useCallback((next: LearningThemeId) => {
    setTheme(next);
    saveLearningTheme(next);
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
