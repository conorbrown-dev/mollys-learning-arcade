import { BadRequestException, Body, Controller, Headers, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { StudentTokenService } from "../students/infrastructure/student-token.service";
import { TtsService } from "./tts.service";

const MAX_TEXT_LENGTH = 1_000;

@Controller("tts")
export class TtsController {
  constructor(private readonly tts: TtsService, private readonly tokens: StudentTokenService) {}

  @Post()
  async synthesize(
    @Body() body: { text?: unknown },
    @Res() response: Response,
    @Headers("authorization") authorization?: string,
  ): Promise<void> {
    if (typeof body.text !== "string" || !body.text.trim() || body.text.length > MAX_TEXT_LENGTH) {
      throw new BadRequestException(`text must be between 1 and ${MAX_TEXT_LENGTH} characters`);
    }
    const clip = await this.tts.synthesize({ text: body.text.trim(), mayRecordPaidVoice: this.isSignedIn(authorization) });
    response.setHeader("Content-Type", clip.mimeType);
    response.setHeader("Cache-Control", "private, max-age=86400");
    if (clip.wordStarts.length > 0) response.setHeader("X-Word-Starts", clip.wordStarts.join(","));
    response.send(clip.audio);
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
