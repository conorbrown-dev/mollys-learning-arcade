/**
 * Which paid voice reads to students, and how much it may record per day.
 * Read from the environment so the voice or budget can change without a release.
 */
export interface PaidVoiceSettings {
  apiKey: string;
  voiceId: string;
  modelId: string;
  speed: number;
  dailyCharacterLimit: number;
}

/** Matilda: a friendly, clear American narration voice from the ElevenLabs default set. */
export const DEFAULT_VOICE_ID = "XrExE9yKIg1WjnnlVkGX";
/** Flash v2.5 costs half the credits of Multilingual v2 per character. */
export const DEFAULT_MODEL_ID = "eleven_flash_v2_5";
/** A little slower than normal speech for a young reader. */
export const DEFAULT_SPEED = 0.9;
/** About 20 cents a day at pay-as-you-go Flash prices; a cap on surprises, not a target. */
export const DEFAULT_DAILY_CHARACTER_LIMIT = 5_000;

function numberFrom(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!value?.trim() || !Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** Undefined when no API key is configured, so speech stays on the free voices. */
export function paidVoiceSettingsFrom(env: NodeJS.ProcessEnv): PaidVoiceSettings | undefined {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) return undefined;
  return {
    apiKey,
    voiceId: env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID,
    modelId: env.ELEVENLABS_MODEL_ID?.trim() || DEFAULT_MODEL_ID,
    speed: numberFrom(env.ELEVENLABS_SPEED, DEFAULT_SPEED, 0.7, 1.2),
    dailyCharacterLimit: Math.round(numberFrom(env.ELEVENLABS_DAILY_CHARACTER_LIMIT, DEFAULT_DAILY_CHARACTER_LIMIT, 0, 1_000_000)),
  };
}
