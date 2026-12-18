import { BadRequestException, Body, Controller, Get, Headers, NotFoundException, Param, Post, Res, ServiceUnavailableException } from "@nestjs/common";
import type { Response } from "express";
import type { SpeechClip } from "./domain/speech-clip";
import { VOWEL_SOUNDS, vowelSound } from "./domain/vowel-sounds";
import { StudentTokenService } from "../students/infrastructure/student-token.service";
import { TtsService } from "./tts.service";

const MAX_TEXT_LENGTH = 1_000;

@Controller("tts")
export class TtsController {
  constructor(private readonly tts: TtsService, private readonly tokens: StudentTokenService) {}

  @Post()
  async synthesize(
    @Body() body: { text?: unknown; context?: unknown },
    @Res() response: Response,
    @Headers("authorization") authorization?: string,
  ): Promise<void> {
    if (typeof body.text !== "string" || !body.text.trim() || body.text.length > MAX_TEXT_LENGTH) {
      throw new BadRequestException(`text must be between 1 and ${MAX_TEXT_LENGTH} characters`);
    }
    if (body.context !== undefined && (typeof body.context !== "string" || body.context.length > MAX_TEXT_LENGTH)) {
      throw new BadRequestException(`context must be text of at most ${MAX_TEXT_LENGTH} characters`);
    }
    const context = typeof body.context === "string" && body.context.trim() ? body.context.trim() : undefined;
    const clip = await this.tts.synthesize({ text: body.text.trim(), ...(context ? { context } : {}), mayRecordPaidVoice: this.isSignedIn(authorization) });
    sendClip(response, clip);
  }

  /** The ten vowel sounds, for the sound check page. */
  @Get("sounds")
  listSounds(): Array<{ id: string; label: string; example: string }> {
    return VOWEL_SOUNDS.map(({ id, label, example }) => ({ id, label, example }));
  }

  /** One vowel sound from the library; a signed-in student records it the first time. */
  @Post("sounds/:id")
  async playSound(
    @Param("id") id: string,
    @Res() response: Response,
    @Headers("authorization") authorization?: string,
  ): Promise<void> {
    if (!vowelSound(id)) throw new NotFoundException("No such sound.");
    const clip = await this.tts.vowelSoundClip(id, this.isSignedIn(authorization));
    if (!clip) throw new ServiceUnavailableException("This sound is not recorded yet. Sign in as a student to record it.");
    sendClip(response, clip);
  }

  /** Speech works for everyone; only a valid student sign-in may pay for new recordings. */
  private isSignedIn(authorization: string | undefined): boolean {
    const [scheme, token, extra] = authorization?.split(" ") ?? [];
    if (scheme !== "Bearer" || !token || extra) return false;
    try {
      this.tokens.verify(token);
      return true;
    } catch {
      return false;
    }
  }
}

function sendClip(response: Response, clip: SpeechClip): void {
  response.setHeader("Content-Type", clip.mimeType);
  response.setHeader("Cache-Control", "private, max-age=86400");
  if (clip.wordStarts.length > 0) response.setHeader("X-Word-Starts", clip.wordStarts.join(","));
  response.send(clip.audio);
}
