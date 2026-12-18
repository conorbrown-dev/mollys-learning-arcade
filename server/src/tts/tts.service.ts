import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { paidSpeechRequest } from "./domain/pronunciation";
import type { SpeechClip } from "./domain/speech-clip";
import { paidVoiceSettingsFrom, type PaidVoiceSettings } from "./domain/voice-settings";
import { ElevenLabsClient } from "./infrastructure/elevenlabs.client";
import { PiperSynthesizer } from "./infrastructure/piper.synthesizer";
import { TtsClipRepository } from "./infrastructure/tts-clip.repository";

const PAID_PROVIDER = "elevenlabs";
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SynthesizeRequest {
  text: string;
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
  ) {}

  async synthesize(request: SynthesizeRequest): Promise<SpeechClip> {
    const paid = await this.paidClip(request).catch((error: unknown) => {
      this.logger.warn(`Saved voice lookup failed (${error instanceof Error ? error.name : "unknown"}); using the free voice.`);
      return undefined;
    });
    if (paid) return paid;
    const free = await this.piper.synthesize(request.text);
    if (free) return free;
    throw new ServiceUnavailableException("Natural speech is not available.");
  }

  private async paidClip({ text, mayRecordPaidVoice }: SynthesizeRequest): Promise<SpeechClip | undefined> {
    const configured = paidVoiceSettingsFrom(process.env);
    if (!configured) return undefined;
    const request = paidSpeechRequest(text, configured.modelId);
    // Lesson sounds like "Iii" go to the model that reads phoneme tags, so they get their own saved clip.
    const settings = { ...configured, modelId: request.modelId };
    const key = clipKey(settings, text);
    const saved = await this.clips.find(key);
    if (saved) return saved;
    if (!mayRecordPaidVoice || !(await this.withinDailyBudget(settings, request.text))) return undefined;

    const clip = await this.elevenLabs.synthesize(text, request, settings);
    if (!clip) return undefined;
    await this.clips.save({ key, provider: PAID_PROVIDER, voiceId: settings.voiceId, modelId: settings.modelId, text, billedCharacters: request.text.length }, clip);
    return clip;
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
