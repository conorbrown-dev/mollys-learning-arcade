import { ServiceUnavailableException } from "@nestjs/common";
import { MAX_SOUND_SECONDS, TtsService, clipKey, soundKey } from "./tts.service";
import { FRAME_SECONDS, fakeMp3 } from "./testing/fake-mp3";
import { vowelSound } from "./domain/vowel-sounds";
import { PAUSE_SECONDS } from "./domain/pauses";
import { PronunciationDictionary } from "./infrastructure/pronunciation-dictionary";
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
  return { service: new TtsService(elevenLabs as any, piper as any, clips as any, new PronunciationDictionary()), elevenLabs, piper, clips };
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

  it("plays the saved vowel sound in place of a stretched vowel and moves word timings along", async () => {
    const settings = paidVoiceSettingsFrom(process.env)!;
    const before = { audio: fakeMp3(10), mimeType: "audio/mpeg", wordStarts: [0, 0.1, 0.2] };
    const sound = { audio: fakeMp3(5, { headerFrame: true }), mimeType: "audio/mpeg", wordStarts: [0] };
    const after = { audio: fakeMp3(4), mimeType: "audio/mpeg", wordStarts: [0, 0.05] };
    const { service, elevenLabs, clips } = setup();
    clips.find.mockImplementation(async (key: string) =>
      key === clipKey(settings, "Fish is fff,") ? before
      : key === soundKey(settings, vowelSound("short-i")!) ? sound
      : key === clipKey(settings, "shh. Fish!") ? after
      : undefined);
    const clip = await service.synthesize({ text: "Fish is fff, iii, shh. Fish!", mayRecordPaidVoice: false });
    expect(elevenLabs.synthesize).not.toHaveBeenCalled();
    expect(clip.audio.length).toBe((10 + 5 + 4) * 208);
    const at = (frames: number, plus = 0): number => Math.round((frames * FRAME_SECONDS + plus) * 1000) / 1000;
    expect(clip.wordStarts).toEqual([0, 0.1, 0.2, at(10), at(15), at(15, 0.05)]);
  });

  it("records a missing vowel sound once, on its own, for a signed-in student", async () => {
    const settings = paidVoiceSettingsFrom(process.env)!;
    const { service, elevenLabs, clips } = setup({ recorded: { audio: fakeMp3(3), mimeType: "audio/mpeg", wordStarts: [0] } });
    await service.vowelSoundClip("short-i", true);
    expect(elevenLabs.synthesize).toHaveBeenCalledWith("it", "it", expect.anything(), expect.objectContaining({ stability: 1 }));
    expect(clips.save).toHaveBeenCalledWith(expect.objectContaining({ key: soundKey(settings, vowelSound("short-i")!), billedCharacters: 2 }), expect.anything());
    await expect(service.vowelSoundClip("short-i", false)).resolves.toBeUndefined();
  });

  it("cuts the silence around a recorded sound and keeps it short", async () => {
    const { service, clips } = setup({ recorded: { audio: fakeMp3(60), mimeType: "audio/mpeg", wordStarts: [0], voicedFrom: 0.3, voicedTo: 0.5 } });
    const clip = await service.vowelSoundClip("long-e", true);
    const frames = clip!.audio.length / 208;
    // 0.28 s to 0.55 s is frames 10 to 21.
    expect(frames).toBe(12);
    expect(clips.save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ audio: clip!.audio }));
  });

  it("keeps only the i from the recorded word it, cutting before the t", async () => {
    const { service } = setup({ recorded: { audio: fakeMp3(60), mimeType: "audio/mpeg", wordStarts: [0], voicedFrom: 0.3, voicedTo: 0.6, letterStarts: [0.3, 0.45], letterEnds: [0.46, 0.6] } });
    const clip = await service.vowelSoundClip("short-i", true);
    // 0.28 s to 0.45 s is frames 10 to 17.
    expect(clip!.audio.length / 208).toBe(8);
  });

  it("never keeps more than the longest single sound", async () => {
    const { service } = setup({ recorded: { audio: fakeMp3(100), mimeType: "audio/mpeg", wordStarts: [0], voicedFrom: 0.1, voicedTo: 2 } });
    const clip = await service.vowelSoundClip("long-o", true);
    expect((clip!.audio.length / 208) * FRAME_SECONDS).toBeLessThanOrEqual(MAX_SOUND_SECONDS + 2 * FRAME_SECONDS);
  });

  it("records each side of a ... on its own and puts a set silence between them", async () => {
    const { service, elevenLabs } = setup();
    elevenLabs.synthesize.mockImplementation(async (shown: string) => ({ audio: fakeMp3(10), mimeType: "audio/mpeg", wordStarts: shown.split(" ").map((_, index) => index * 0.1) }));
    const clip = await service.synthesize({ text: "Say it: net... Which one?", mayRecordPaidVoice: true });
    expect(elevenLabs.synthesize.mock.calls.map((call) => call[0])).toEqual(["Say it: net.", "Which one?"]);
    const pauseFrames = Math.round(PAUSE_SECONDS / FRAME_SECONDS);
    expect(clip.audio.length / 208).toBe(20 + pauseFrames);
    expect(clip.wordStarts.slice(3)[0]).toBeCloseTo((10 + pauseFrames) * FRAME_SECONDS, 2);
  });

  it("records the whole sentence when the parts cannot be joined", async () => {
    const { service, elevenLabs } = setup();
    await service.synthesize({ text: "Fff. Iii. Shh.", mayRecordPaidVoice: true });
    expect(elevenLabs.synthesize).toHaveBeenCalledWith("Fff. Iii. Shh.", "Fff. Ihh. Shh.", expect.objectContaining({ modelId: "eleven_flash_v2_5" }));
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

  it("plays long i for fight and short i for fish when the word is sounded out", async () => {
    const settings = paidVoiceSettingsFrom(process.env)!;
    const clip = { audio: fakeMp3(2), mimeType: "audio/mpeg", wordStarts: [] };
    const { service, clips } = setup();
    clips.find.mockResolvedValue(clip);
    await service.synthesize({ text: "Fight stretches into fff, iii, tuh.", mayRecordPaidVoice: false });
    expect(clips.find).toHaveBeenCalledWith(soundKey(settings, vowelSound("long-i")!));
    clips.find.mockClear();
    await service.synthesize({ text: "Put these sounds together: fff, iii, shh.", context: "fish dish fin", mayRecordPaidVoice: false });
    expect(clips.find).toHaveBeenCalledWith(soundKey(settings, vowelSound("short-i")!));
    expect(clips.find).not.toHaveBeenCalledWith(soundKey(settings, vowelSound("long-i")!));
  });
});
