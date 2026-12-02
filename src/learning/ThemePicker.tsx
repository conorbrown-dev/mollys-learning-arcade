import { LEARNING_THEMES, type LearningThemeId } from "./learningTheme";

type ThemePickerProps = {
  theme: LearningThemeId;
  onChange: (theme: LearningThemeId) => void;
};

/** Three round buttons that switch the look of the learning pages. */
export function ThemePicker({ theme, onChange }: ThemePickerProps): JSX.Element {
  return (
    <div className="theme-picker" role="group" aria-label="Pick a theme">
      {LEARNING_THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          className="theme-choice"
          aria-pressed={theme === option.id}
          aria-label={`${option.label} theme`}
          title={`${option.label} theme`}
          onClick={() => onChange(option.id)}
        >
          <span aria-hidden="true">{option.icon}</span>
        </button>
      ))}
    </div>
  );
}
