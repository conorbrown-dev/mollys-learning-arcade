import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { spokenText } from "./domain/pronunciation";
import { readMp3, silentMp3, trimMp3, type Mp3Audio } from "./domain/mp3";
import { splitAtPauses } from "./domain/pauses";
import type { SpeechClip } from "./domain/speech-clip";
import { splitAtVowelSounds, vowelSound, type SpeechPart, type VowelSound } from "./domain/vowel-sounds";
import { paidVoiceSettingsFrom, type PaidVoiceSettings } from "./domain/voice-settings";
import { ElevenLabsClient, type RecordedSpeech } from "./infrastructure/elevenlabs.client";
import { PiperSynthesizer } from "./infrastructure/piper.synthesizer";
import { PronunciationDictionary } from "./infrastructure/pronunciation-dictionary";
import { TtsClipRepository } from "./infrastructure/tts-clip.repository";

const PAID_PROVIDER = "elevenlabs";
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SynthesizeRequest {
  text: string;
  /**
   * Words around the text that say which word is being sounded out, like the
   * question for an answer choice, or the answer choices for a question.
   */
  context?: string;
  /** Only signed-in students may spend money on new recordings. */
  mayRecordPaidVoice: boolean;
}

/**
 * Picks the clearest voice available: a saved ElevenLabs recording, then a new
 * one (signed-in students, within the daily budget), then the free Piper voice.
 * When none works the browser falls back to its own voice.
 */
@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name);

  constructor(
    private readonly elevenLabs: ElevenLabsClient,
    private readonly piper: PiperSynthesizer,
    private readonly clips: TtsClipRepository,
    private readonly dictionary: PronunciationDictionary,
  ) {}

  async synthesize(request: SynthesizeRequest): Promise<SpeechClip> {
    const paid = await this.paidSpeech(request).catch((error: unknown) => {
      this.logger.warn(`Saved voice lookup failed (${error instanceof Error ? error.name : "unknown"}); using the free voice.`);
      return undefined;
    });
    if (paid) return paid;
    const free = await this.piper.synthesize(request.text);
    if (free) return free;
    throw new ServiceUnavailableException("Natural speech is not available.");
  }

  /**
   * One vowel sound from the library, recorded the first time a signed-in
   * student needs it. Undefined when it is not recorded and cannot be yet.
   */
  async vowelSoundClip(id: string, mayRecordPaidVoice: boolean): Promise<SpeechClip | undefined> {
    const settings = paidVoiceSettingsFrom(process.env);
    const sound = vowelSound(id);
    if (!settings || !sound) return undefined;
    return this.libraryClip(sound, settings, mayRecordPaidVoice);
  }

  private async paidSpeech({ text, context, mayRecordPaidVoice }: SynthesizeRequest): Promise<SpeechClip | undefined> {
    const settings = paidVoiceSettingsFrom(process.env);
    if (!settings) return undefined;
    // A vowel said alone ("fff, iii, shh") plays the library recording of
    // that sound, short or long to match the word being sounded out, with
    // the words around it recorded as speech.
    // A "..." becomes a set silence between separately recorded parts.
    const options = { context, lookup: this.dictionary.vowelsOf };
    const paused = splitAtPauses(text, options);
    const parts = paused.length > 0 ? paused : splitAtVowelSounds(text, options);
    if (parts.length > 0) {
      const joined = await this.joinedClip(parts, settings, mayRecordPaidVoice);
      if (joined) return joined;
    }
    return this.recordedClip(text, settings, mayRecordPaidVoice);
  }

  private async recordedClip(text: string, settings: PaidVoiceSettings, mayRecordPaidVoice: boolean): Promise<SpeechClip | undefined> {
    // Keying on the respelled text means a better spelling never reuses an old recording.
    const sent = spokenText(text);
    const key = clipKey(settings, sent);
    const saved = await this.clips.find(key);
    if (saved) return saved;
    if (!mayRecordPaidVoice || !(await this.withinDailyBudget(settings, sent))) return undefined;

    const clip = await this.elevenLabs.synthesize(text, sent, settings);
    if (!clip) return undefined;
    await this.clips.save({ key, provider: PAID_PROVIDER, voiceId: settings.voiceId, modelId: settings.modelId, text: sent, billedCharacters: sent.length }, clip);
    return clip;
  }

  private async libraryClip(sound: VowelSound, settings: PaidVoiceSettings, mayRecordPaidVoice: boolean): Promise<SpeechClip | undefined> {
    const key = soundKey(settings, sound);
    const saved = await this.clips.find(key);
    if (saved) return saved;
    // No capital or full stop, so the voice says the sound flatly rather than as an exclamation.
    const sent = sound.spelling;
    if (!mayRecordPaidVoice || !(await this.withinDailyBudget(settings, sent))) return undefined;

    const recorded = await this.elevenLabs.synthesize(sent, sent, settings, SOUND_DELIVERY);
    if (!recorded) return undefined;
    const clip = shortSound(recorded, sound.keepLetters);
    await this.clips.save({ key, provider: PAID_PROVIDER, voiceId: settings.voiceId, modelId: settings.modelId, text: `${sound.id}: ${sent}`, billedCharacters: sent.length }, clip);
    return clip;
  }

  /** Records or finds every part, then plays them one after another as one clip. */
  private async joinedClip(parts: readonly SpeechPart[], settings: PaidVoiceSettings, mayRecordPaidVoice: boolean): Promise<SpeechClip | undefined> {
    const clips = await Promise.all(parts.map((part) => part.kind === "sound"
      ? this.libraryClip(part.sound, settings, mayRecordPaidVoice)
      : part.kind === "words" ? this.recordedClip(part.text, settings, mayRecordPaidVoice) : Promise.resolve(undefined)));
    const audio: Array<Mp3Audio | undefined> = [];
    for (const [index, part] of parts.entries()) {
      const clip = clips[index];
      const mp3 = clip && clip.mimeType === "audio/mpeg" ? readMp3(clip.audio) : undefined;
      if (part.kind !== "pause" && !mp3) return undefined;
      audio.push(mp3);
    }
    const spoken = audio.filter((mp3): mp3 is Mp3Audio => mp3 !== undefined);
    if (spoken.length === 0 || spoken.some((mp3) => mp3.sampleRate !== spoken[0].sampleRate)) return undefined;

    const frames: Buffer[] = [];
    const wordStarts: number[] = [];
    let timingsMatch = true;
    let offset = 0;
    for (const [index, part] of parts.entries()) {
      if (part.kind === "pause") {
        const silence = silentMp3(spoken[0], part.seconds);
        frames.push(silence);
        offset += readMp3(silence)?.seconds ?? part.seconds;
        continue;
      }
      const mp3 = audio[index]!;
      const clip = clips[index]!;
      if (part.kind === "sound") wordStarts.push(roundSeconds(offset));
      else if (clip.wordStarts.length === part.wordCount) wordStarts.push(...clip.wordStarts.map((start) => roundSeconds(offset + start)));
      else timingsMatch = false;
      frames.push(mp3.frames);
      offset += mp3.seconds;
    }
    return { audio: Buffer.concat(frames), mimeType: "audio/mpeg", wordStarts: timingsMatch ? wordStarts : [] };
  }

  private async withinDailyBudget(settings: PaidVoiceSettings, text: string): Promise<boolean> {
    const used = await this.clips.charactersSince(new Date(Date.now() - DAY_MS));
    const allowed = used + text.length <= settings.dailyCharacterLimit;
    if (!allowed) this.logger.warn(`Daily ElevenLabs budget reached (${used} characters); using the free voice.`);
    return allowed;
  }
}

/** Same words, voice, model and speed always map to the same saved recording. */
export function clipKey(settings: PaidVoiceSettings, text: string): string {
  return createHash("sha256")
    .update([PAID_PROVIDER, settings.voiceId, settings.modelId, settings.speed.toFixed(2), text].join("\u0000"))
    .digest("hex");
}

/** A sound said alone: as steady as the voice allows, and a little quicker than reading. */
const SOUND_DELIVERY = { stability: 1, speed: 1.1 } as const;
/** Kept around the voiced part so the start and end of the sound are not clipped. */
const SOUND_LEAD_IN_SECONDS = 0.02;
const SOUND_TAIL_SECONDS = 0.05;
/** The longest a single sound may play; a vowel said alone needs no more. */
export const MAX_SOUND_SECONDS = 0.6;

/** Cuts the silence around a recorded sound and keeps it short. */
function shortSound(recorded: RecordedSpeech, keepLetters?: number): SpeechClip {
  const mp3 = recorded.mimeType === "audio/mpeg" ? readMp3(recorded.audio) : undefined;
  if (!mp3) return { audio: recorded.audio, mimeType: recorded.mimeType, wordStarts: [0] };
  const from = Math.max(0, (recorded.voicedFrom ?? 0) - SOUND_LEAD_IN_SECONDS);
  const to = Math.min(keepLetters ? keptLettersEnd(recorded, keepLetters) ?? mp3.seconds : recorded.voicedTo !== undefined ? recorded.voicedTo + SOUND_TAIL_SECONDS : mp3.seconds, from + MAX_SOUND_SECONDS);
  return { audio: trimMp3(mp3, from, to), mimeType: "audio/mpeg", wordStarts: [0] };
}

/** Where the kept letters stop: the earlier of their end and the next letter's start, with no tail. */
function keptLettersEnd(recorded: RecordedSpeech, keepLetters: number): number | undefined {
  const end = recorded.letterEnds?.[keepLetters - 1];
  const next = recorded.letterStarts?.[keepLetters];
  if (end === undefined) return undefined;
  return next === undefined ? end : Math.min(end, next);
}

/**
 * A library sound is saved once per voice, spelling and way of saying it,
 * apart from ordinary speech. Bump the delivery tag to record them all again.
 */
const SOUND_DELIVERY_TAG = "short-flat-v2";
export function soundKey(settings: PaidVoiceSettings, sound: VowelSound): string {
  return clipKey(settings, `\u0000vowel-sound\u0000${SOUND_DELIVERY_TAG}\u0000${sound.id}\u0000${sound.spelling}`);
}

function roundSeconds(seconds: number): number {
  return Math.round(seconds * 1000) / 1000;
}
