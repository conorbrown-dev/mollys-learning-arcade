import { Injectable, Logger } from "@nestjs/common";
import { timingsForOriginal, type PaidSpeechRequest } from "../domain/pronunciation";
import { wordStartsFromAlignment, type SpeechClip } from "../domain/speech-clip";
import type { PaidVoiceSettings } from "../domain/voice-settings";

const API_ROOT = "https://api.elevenlabs.io/v1";
const OUTPUT_FORMAT = "mp3_44100_64";
const REQUEST_TIMEOUT_MS = 20_000;

interface TimestampResponse {
  audio_base64?: unknown;
  alignment?: { characters?: unknown; character_start_times_seconds?: unknown } | null;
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
   * Records the request's text with its model. Timings are traced back to the
   * original text so read-along lines up with the words on screen.
   */
  async synthesize(text: string, request: PaidSpeechRequest, settings: PaidVoiceSettings): Promise<SpeechClip | undefined> {
    const url = `${API_ROOT}/text-to-speech/${encodeURIComponent(settings.voiceId)}/with-timestamps?output_format=${OUTPUT_FORMAT}`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": settings.apiKey },
        body: JSON.stringify({
          text: request.text,
          model_id: request.modelId,
          // Only the v2.5 models take a language; older models reject the field.
          ...(request.modelId.endsWith("_v2_5") ? { language_code: "en" } : {}),
          voice_settings: { stability: 0.6, similarity_boost: 0.75, style: 0, use_speaker_boost: true, speed: settings.speed },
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
      const alignment = isStringArray(characters) && isNumberArray(starts)
        ? timingsForOriginal(text, request, characters, starts)
        : undefined;
      const wordStarts = alignment ? wordStartsFromAlignment(text, alignment) : [];
      return { audio: Buffer.from(body.audio_base64, "base64"), mimeType: "audio/mpeg", wordStarts };
    } catch (error) {
      this.logger.warn(`ElevenLabs speech failed (${error instanceof Error ? error.name : "unknown"}); using the free voice.`);
      return undefined;
    }
  }
}
