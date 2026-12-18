import { Module } from "@nestjs/common";
import { StudentsModule } from "../students/students.module";
import { ElevenLabsClient } from "./infrastructure/elevenlabs.client";
import { PiperSynthesizer } from "./infrastructure/piper.synthesizer";
import { PronunciationDictionary } from "./infrastructure/pronunciation-dictionary";
import { TtsClipRepository } from "./infrastructure/tts-clip.repository";
import { TtsController } from "./tts.controller";
import { TtsService } from "./tts.service";

@Module({
  imports: [StudentsModule],
  controllers: [TtsController],
  providers: [TtsService, ElevenLabsClient, PiperSynthesizer, TtsClipRepository, PronunciationDictionary],
})
export class TtsModule {}
