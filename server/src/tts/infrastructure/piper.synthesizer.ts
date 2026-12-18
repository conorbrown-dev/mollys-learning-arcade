import { Injectable } from "@nestjs/common";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SpeechClip } from "../domain/speech-clip";

const CACHE_LIMIT = 100;

/** The free voice that runs on the server itself (Piper). */
@Injectable()
export class PiperSynthesizer {
  private readonly cache = new Map<string, Buffer>();

  /** Undefined when Piper is not installed or fails. */
  async synthesize(text: string): Promise<SpeechClip | undefined> {
    const audio = this.cache.get(text) ?? await this.run(text);
    return audio ? { audio, mimeType: "audio/wav", wordStarts: [] } : undefined;
  }

  private async run(text: string): Promise<Buffer | undefined> {
    const model = process.env.PIPER_MODEL_PATH ?? "/app/en_US-hfc_female-medium.onnx";
    const command = process.env.PIPER_COMMAND ?? "piper";
    const directory = await mkdtemp(join(tmpdir(), "molly-tts-"));
    const output = join(directory, "speech.wav");
    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(command, ["--model", model, "--output_file", output], { stdio: ["pipe", "ignore", "pipe"] });
        let errorOutput = "";
        child.stderr.on("data", (chunk: Buffer) => { errorOutput += chunk.toString(); });
        child.once("error", reject);
        child.once("close", (code) => code === 0 ? resolve() : reject(new Error(errorOutput || `Piper exited with code ${code}`)));
        child.stdin.end(text);
      });
      const audio = await readFile(output);
      const oldest = this.cache.keys().next().value;
      if (this.cache.size >= CACHE_LIMIT && oldest !== undefined) this.cache.delete(oldest);
      this.cache.set(text, audio);
      return audio;
    } catch {
      return undefined;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
