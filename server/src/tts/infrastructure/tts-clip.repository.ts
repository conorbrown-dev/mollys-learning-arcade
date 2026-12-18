import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { SpeechClip } from "../domain/speech-clip";

export interface StoredClipDetails {
  key: string;
  provider: string;
  voiceId: string;
  modelId: string;
  text: string;
  /** Characters sent to the voice, phoneme tags included. */
  billedCharacters: number;
}

function asNumbers(value: unknown): number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number") ? value : [];
}

/** Keeps paid recordings in Postgres so they survive restarts and redeploys. */
@Injectable()
export class TtsClipRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(key: string): Promise<SpeechClip | undefined> {
    const clip = await this.prisma.ttsClip.findUnique({ where: { key } });
    if (!clip) return undefined;
    return { audio: Buffer.from(clip.audio), mimeType: clip.mimeType, wordStarts: asNumbers(clip.wordStarts) };
  }

  async save(details: StoredClipDetails, clip: SpeechClip): Promise<void> {
    const { billedCharacters, ...stored } = details;
    const data = {
      ...stored,
      characters: billedCharacters,
      mimeType: clip.mimeType,
      audio: new Uint8Array(clip.audio),
      wordStarts: clip.wordStarts,
    };
    await this.prisma.ttsClip.upsert({ where: { key: details.key }, create: data, update: {} });
  }

  /** Characters sent to the paid voice in the last 24 hours. */
  async charactersSince(since: Date): Promise<number> {
    const result = await this.prisma.ttsClip.aggregate({ where: { createdAt: { gte: since } }, _sum: { characters: true } });
    return result._sum.characters ?? 0;
  }
}
