import { ServiceUnavailableException } from "@nestjs/common";
import { TtsService, clipKey } from "./tts.service";
import { paidVoiceSettingsFrom } from "./domain/voice-settings";

const paidClip = { audio: Buffer.from("mp3"), mimeType: "audio/mpeg", wordStarts: [0, 0.3] };
const freeClip = { audio: Buffer.from("wav"), mimeType: "audio/wav", wordStarts: [] };

function setup(options: { saved?: unknown; usedToday?: number; recorded?: unknown; free?: unknown } = {}) {
  const elevenLabs = { synthesize: jest.fn().mockResolvedValue("recorded" in options ? options.recorded : paidClip) };
  const piper = { synthesize: jest.fn().mockResolvedValue("free" in options ? options.free : freeClip) };
  const clips = {
    find: jest.fn().mockResolvedValue(options.saved),
    save: jest.fn().mockResolvedValue(undefined),
    charactersSince: jest.fn().mockResolvedValue(options.usedToday ?? 0),
  };
  return { service: new TtsService(elevenLabs as any, piper as any, clips as any), elevenLabs, piper, clips };
}

describe("TtsService", () => {
  const originalEnv = process.env;
  beforeEach(() => { process.env = { ...originalEnv, ELEVENLABS_API_KEY: "test-key", ELEVENLABS_DAILY_CHARACTER_LIMIT: "100" }; });
  afterAll(() => { process.env = originalEnv; });

  it("uses the free voice when no ElevenLabs key is set", async () => {
    delete process.env.ELEVENLABS_API_KEY;
    const { service, elevenLabs, clips } = setup();
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: true })).resolves.toBe(freeClip);
    expect(elevenLabs.synthesize).not.toHaveBeenCalled();
    expect(clips.find).not.toHaveBeenCalled();
  });

  it("serves a saved recording to anyone without paying again", async () => {
    const { service, elevenLabs } = setup({ saved: paidClip });
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: false })).resolves.toBe(paidClip);
    expect(elevenLabs.synthesize).not.toHaveBeenCalled();
  });

  it("records and saves new words for a signed-in student", async () => {
    const { service, clips } = setup();
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: true })).resolves.toBe(paidClip);
    const settings = paidVoiceSettingsFrom(process.env)!;
    expect(clips.save).toHaveBeenCalledWith(expect.objectContaining({ key: clipKey(settings, "Hello"), text: "Hello", provider: "elevenlabs" }), paidClip);
  });

  it("respells lesson sounds for the voice and keys the recording on the respelling", async () => {
    const { service, elevenLabs, clips } = setup();
    await service.synthesize({ text: "Fff. Iii. Shh.", mayRecordPaidVoice: true });
    expect(elevenLabs.synthesize).toHaveBeenCalledWith("Fff. Iii. Shh.", "Fff. Ihh. Shh.", expect.objectContaining({ modelId: "eleven_flash_v2_5" }));
    const settings = paidVoiceSettingsFrom(process.env)!;
    expect(clips.save).toHaveBeenCalledWith(expect.objectContaining({ key: clipKey(settings, "Fff. Ihh. Shh."), text: "Fff. Ihh. Shh." }), paidClip);
  });

  it("does not pay for new words without a sign-in", async () => {
    const { service, elevenLabs } = setup();
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: false })).resolves.toBe(freeClip);
    expect(elevenLabs.synthesize).not.toHaveBeenCalled();
  });

  it("stops paying once the daily character budget is used", async () => {
    const { service, elevenLabs } = setup({ usedToday: 98 });
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: true })).resolves.toBe(freeClip);
    expect(elevenLabs.synthesize).not.toHaveBeenCalled();
  });

  it("falls back to the free voice when ElevenLabs fails, and reports when nothing works", async () => {
    const { service } = setup({ recorded: undefined });
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: true })).resolves.toBe(freeClip);
    const broken = setup({ recorded: undefined, free: undefined });
    await expect(broken.service.synthesize({ text: "Hello", mayRecordPaidVoice: true })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("keeps speaking when the saved-recording store is unreachable", async () => {
    const { service, clips } = setup();
    clips.find.mockRejectedValue(new Error("db down"));
    await expect(service.synthesize({ text: "Hello", mayRecordPaidVoice: true })).resolves.toBe(freeClip);
  });

  it("gives a different saved recording for a different voice or speed", () => {
    const settings = paidVoiceSettingsFrom(process.env)!;
    expect(clipKey(settings, "Hello")).not.toBe(clipKey({ ...settings, voiceId: "other" }, "Hello"));
    expect(clipKey(settings, "Hello")).not.toBe(clipKey({ ...settings, speed: 1 }, "Hello"));
  });
});
