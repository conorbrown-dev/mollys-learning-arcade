import { DEFAULT_DAILY_CHARACTER_LIMIT, DEFAULT_MODEL_ID, DEFAULT_SPEED, DEFAULT_VOICE_ID, paidVoiceSettingsFrom } from "./voice-settings";

describe("paidVoiceSettingsFrom", () => {
  it("stays on the free voice without an API key", () => {
    expect(paidVoiceSettingsFrom({})).toBeUndefined();
    expect(paidVoiceSettingsFrom({ ELEVENLABS_API_KEY: "  " })).toBeUndefined();
  });

  it("uses a friendly default voice and a small daily budget", () => {
    expect(paidVoiceSettingsFrom({ ELEVENLABS_API_KEY: "key" })).toEqual({
      apiKey: "key",
      voiceId: DEFAULT_VOICE_ID,
      modelId: DEFAULT_MODEL_ID,
      speed: DEFAULT_SPEED,
      dailyCharacterLimit: DEFAULT_DAILY_CHARACTER_LIMIT,
    });
  });

  it("keeps speed within the range ElevenLabs accepts", () => {
    expect(paidVoiceSettingsFrom({ ELEVENLABS_API_KEY: "key", ELEVENLABS_SPEED: "3" })?.speed).toBe(1.2);
    expect(paidVoiceSettingsFrom({ ELEVENLABS_API_KEY: "key", ELEVENLABS_SPEED: "fast" })?.speed).toBe(DEFAULT_SPEED);
  });
});
