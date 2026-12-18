import { Injectable, Logger } from "@nestjs/common";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DICTIONARY_PATH = "data/pronunciation/cmudict-vowels.txt";

/** Finds the repository's data folder from the running code or the working folder. */
function findDictionary(): string | undefined {
  for (const start of [__dirname, process.cwd()]) {
    let folder = resolve(start);
    for (;;) {
      const candidate = resolve(folder, DICTIONARY_PATH);
      if (existsSync(candidate)) return candidate;
      const parent = dirname(folder);
      if (parent === folder) break;
      folder = parent;
    }
  }
  return undefined;
}

/**
 * The vowel sounds of about 124,000 English words, from the CMU Pronouncing
 * Dictionary, loaded the first time a lesson sounds a word out.
 */
@Injectable()
export class PronunciationDictionary {
  private readonly logger = new Logger(PronunciationDictionary.name);
  private words: Map<string, string> | undefined;

  readonly vowelsOf = (word: string): string | undefined => this.load().get(word.toLowerCase());

  private load(): Map<string, string> {
    if (this.words) return this.words;
    this.words = new Map();
    const path = findDictionary();
    if (!path) {
      this.logger.warn("Pronunciation dictionary not found; vowels said alone stay short.");
      return this.words;
    }
    for (const line of readFileSync(path, "utf8").split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const space = line.indexOf(" ");
      if (space > 0) this.words.set(line.slice(0, space), line.slice(space + 1).trim());
    }
    return this.words;
  }
}
