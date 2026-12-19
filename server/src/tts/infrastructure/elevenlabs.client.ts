import { Injectable, Logger } from "@nestjs/common";
import { wordStartsFromAlignment, type SpeechClip } from "../domain/speech-clip";
import type { PaidVoiceSettings } from "../domain/voice-settings";

const API_ROOT = "https://api.elevenlabs.io/v1";
const OUTPUT_FORMAT = "mp3_44100_64";
const REQUEST_TIMEOUT_MS = 20_000;

interface TimestampResponse {
  audio_base64?: unknown;
  alignment?: { characters?: unknown; character_start_times_seconds?: unknown; character_end_times_seconds?: unknown } | null;
}

/** How to say a single sound: flatter and quicker than reading a sentence. */
export interface DeliveryOverrides {
  /** Higher is steadier and less emotional (0 to 1). */
  stability?: number;
  speed?: number;
}

/** A recording, with when the voice starts and stops making sound, when ElevenLabs reports it. */
export interface RecordedSpeech extends SpeechClip {
  voicedFrom?: number;
  voicedTo?: number;
  /** When each letter of the sent text starts and ends, in seconds. */
  letterStarts?: number[];
  letterEnds?: number[];
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number");
}

/** Records speech with ElevenLabs, with per-word timings for read-along. */
@Injectable()
export class ElevenLabsClient {
  private readonly logger = new Logger(ElevenLabsClient.name);

  /**
   * Records `sent`, which may respell a few sounds but always has the same
   * length as `shown`, so its timings line up with the words on screen.
   */
  async synthesize(shown: string, sent: string, settings: PaidVoiceSettings, delivery: DeliveryOverrides = {}): Promise<RecordedSpeech | undefined> {
    const url = `${API_ROOT}/text-to-speech/${encodeURIComponent(settings.voiceId)}/with-timestamps?output_format=${OUTPUT_FORMAT}`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": settings.apiKey },
        body: JSON.stringify({
          text: sent,
          model_id: settings.modelId,
          // Only the v2.5 models take a language; older models reject the field.
          ...(settings.modelId.endsWith("_v2_5") ? { language_code: "en" } : {}),
          voice_settings: { stability: delivery.stability ?? 0.6, similarity_boost: 0.75, style: 0, use_speaker_boost: true, speed: delivery.speed ?? settings.speed },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(`ElevenLabs refused speech (HTTP ${response.status}); using the free voice.`);
        return undefined;
      }
      const body = (await response.json()) as TimestampResponse;
      if (typeof body.audio_base64 !== "string" || !body.audio_base64) return undefined;
      const characters = body.alignment?.characters;
      const starts = body.alignment?.character_start_times_seconds;
      const wordStarts = isStringArray(characters) && isNumberArray(starts) && characters.join("") === sent && sent.length === shown.length
        ? wordStartsFromAlignment(shown, { characters: [...shown], characterStartTimesSeconds: starts })
        : [];
      const ends = body.alignment?.character_end_times_seconds;
      const voiced = isNumberArray(starts) && isNumberArray(ends) && starts.length > 0 && ends.length === starts.length
        ? { voicedFrom: Math.min(...starts), voicedTo: Math.max(...ends), letterStarts: starts, letterEnds: ends }
        : {};
      return { audio: Buffer.from(body.audio_base64, "base64"), mimeType: "audio/mpeg", wordStarts, ...voiced };
    } catch (error) {
      this.logger.warn(`ElevenLabs speech failed (${error instanceof Error ? error.name : "unknown"}); using the free voice.`);
      return undefined;
    }
  }
}
