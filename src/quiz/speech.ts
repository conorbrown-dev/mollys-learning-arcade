import shortAUrl from "../game/assets/audio/phonemes/a-near-open-front-unrounded-vowel.ogg?url";
import kUrl from "../game/assets/audio/phonemes/k-voiceless-velar-plosive.ogg?url";
import mUrl from "../game/assets/audio/phonemes/m-bilabial-nasal.ogg?url";
import nUrl from "../game/assets/audio/phonemes/n-alveolar-nasal.ogg?url";
import pUrl from "../game/assets/audio/phonemes/p-voiceless-bilabial-plosive.ogg?url";
import sUrl from "../game/assets/audio/phonemes/s-voiceless-alveolar-sibilant.ogg?url";
import tUrl from "../game/assets/audio/phonemes/t-voiceless-alveolar-plosive.ogg?url";
import { loadStudentSession } from "../game/utils/studentSession";
import { isReadAloudOn } from "./readAloud";
import { beginReadAlong, endReadAlong, moveReadAlong, readAlongSnapshot, wordAtCharacter, wordAtShare, wordStartShares } from "./readAlong";

const PREFERRED_VOICE_NAMES = ["Microsoft Aria", "Microsoft Jenny", "Google US English", "Samantha", "Ava", "Karen", "Moira"];
let activeAudio: HTMLAudioElement | undefined;
let resolveActiveAudio: (() => void) | undefined;
let resolveBrowserSpeech: ((completed: boolean) => void) | undefined;
let speechRequest = 0;
let pendingHoverSpeech: number | undefined;
/** A recording from the speech service, with word timings when the voice gives them. */
interface ModelAudio {
  blob: Blob;
  /** Seconds at which each read-along word starts; empty when unknown. */
  wordStarts: number[];
}
const modelAudioCache = new Map<string, ModelAudio>();
const pendingModelAudio = new Map<string, Promise<ModelAudio | undefined>>();
export const CURRICULUM_CUE_IDS = [
  "phoneme.m.continuous",
  "phoneme.s.continuous",
  "phoneme.t.stop",
  "phoneme.p.stop",
  "phoneme.n.continuous",
  "phoneme.k.stop",
  "phoneme.a.short",
] as const;
export type CurriculumCueId = (typeof CURRICULUM_CUE_IDS)[number];

// These licensed IPA samples are a private-use bridge, not qualified curriculum recordings.
// A missing isolated phoneme must never fall through to model or browser TTS.
const curriculumCueSources: Readonly<Record<CurriculumCueId, string>> = {
  "phoneme.m.continuous": mUrl,
  "phoneme.s.continuous": sUrl,
  "phoneme.t.stop": tUrl,
  "phoneme.p.stop": pUrl,
  "phoneme.n.continuous": nUrl,
  "phoneme.k.stop": kUrl,
  "phoneme.a.short": shortAUrl,
};

function cacheModelAudio(text: string, audio: ModelAudio): void {
  if (modelAudioCache.size >= 100) {
    const oldest = modelAudioCache.keys().next().value;
    if (oldest) modelAudioCache.delete(oldest);
  }
  modelAudioCache.set(text, audio);
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  return PREFERRED_VOICE_NAMES.map((name) => voices.find((voice) => voice.name.includes(name))).find(Boolean) ?? voices.find((voice) => voice.localService) ?? voices[0];
}

/** Reads the "X-Word-Starts" header: comma-separated seconds, one per word. */
export function parseWordStarts(header: string | null): number[] {
  if (!header) return [];
  const starts = header.split(",").map(Number);
  return starts.every((start) => Number.isFinite(start) && start >= 0) ? starts : [];
}

function speechHeaders(): Record<string, string> {
  // A signed-in student may get new recordings in the clearer paid voice.
  const session = loadStudentSession();
  return { "Content-Type": "application/json", ...(session && !session.demo ? { Authorization: `Bearer ${session.token}` } : {}) };
}

async function loadModelAudio(text: string, context?: string): Promise<ModelAudio | undefined> {
  // The same sounds can be said differently for another word ("iii" in fish or kite).
  const key = context ? `${text}\u0000${context}` : text;
  const cached = modelAudioCache.get(key);
  if (cached) return cached;

  const pending = pendingModelAudio.get(key);
  if (pending) return pending;

  const request = fetch("/api/tts", {
    method: "POST",
    headers: speechHeaders(),
    body: JSON.stringify(context ? { text, context } : { text })
  }).then(async (response) => {
    if (!response.ok || !response.headers.get("content-type")?.includes("audio/")) return undefined;
    const audio: ModelAudio = { blob: await response.blob(), wordStarts: parseWordStarts(response.headers.get("x-word-starts")) };
    cacheModelAudio(key, audio);
    return audio;
  }).catch(() => undefined).finally(() => pendingModelAudio.delete(key));

  pendingModelAudio.set(key, request);
  return request;
}

export interface SpeakOptions {
  /**
   * The student asked for this (a speaker, "Hear it" or repeat button), or the
   * sound itself is the lesson (a word to find by ear, a sound to pick). These
   * still play when the student has turned read-aloud off. Everything else is
   * automatic narration and stays quiet for students who read for themselves.
   */
  requested?: boolean;
  /**
   * Light up each word on screen as it is said (easy reading). On by default;
   * hover labels turn it off so pointing at a button never lights up the lesson.
   */
  readAlong?: boolean;
  /**
   * Words that say which word a row of sounds spells, so a vowel said alone
   * plays short or long to match: the question for an answer choice, or the
   * answer choices for a question. Never shown or read aloud.
   */
  context?: string;
}

/**
 * Follows a model recording as it plays and reports the word being said: from
 * the voice's own word timings when it gives them, otherwise from an estimate.
 */
function followModelAudio(audio: HTMLAudioElement, text: string, wordStarts: readonly number[], readAlongId: number): void {
  const estimatedShares = wordStartShares(text);
  const hasTimings = wordStarts.length === estimatedShares.length;
  const tick = (): void => {
    if (readAlongSnapshot()?.id !== readAlongId) return;
    if (activeAudio !== audio) { endReadAlong(readAlongId); return; }
    if (hasTimings) {
      moveReadAlong(readAlongId, wordAtShare(wordStarts, audio.currentTime));
    } else if (Number.isFinite(audio.duration) && audio.duration > 0) {
      moveReadAlong(readAlongId, wordAtShare(estimatedShares, audio.currentTime / audio.duration));
    }
    window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

function mayAutoSpeak(options: SpeakOptions): boolean {
  return options.requested === true || isReadAloudOn();
}

/** Preloads model speech for controls that are likely to be used next. */
export async function warmSpeech(texts: readonly string[], options: SpeakOptions = {}): Promise<void> {
  if (!mayAutoSpeak(options)) return;
  await Promise.all(texts.map((text) => loadModelAudio(text, options.context)));
}

/**
 * Announces a control only after hover settles, preventing rapid pointer
 * movement from creating a stream of competing labels.
 */
export function speakOnHover(text: string): void {
  if (!isReadAloudOn()) return;
  if (pendingHoverSpeech !== undefined) window.clearTimeout(pendingHoverSpeech);
  stopSpeaking();
  pendingHoverSpeech = window.setTimeout(() => {
    pendingHoverSpeech = undefined;
    void speak(text, { readAlong: false });
  }, 180);
}

export async function speak(text: string, options: SpeakOptions = {}): Promise<boolean> {
  if (!mayAutoSpeak(options)) return false;
  const request = ++speechRequest;
  try {
    const recording = await loadModelAudio(text, options.context);
    if (recording) {
      stopActiveAudio();
      const audio = new Audio(URL.createObjectURL(recording.blob));
      activeAudio = audio;
      const completed = new Promise<void>((resolve) => {
        resolveActiveAudio = resolve;
        audio.onended = () => {
          URL.revokeObjectURL(audio.src);
          if (activeAudio === audio) activeAudio = undefined;
          if (resolveActiveAudio === resolve) resolveActiveAudio = undefined;
          resolve();
        };
      });
      if (request !== speechRequest) return false;
      const readAlongId = options.readAlong === false ? undefined : beginReadAlong(text);
      if (readAlongId !== undefined) {
        void completed.then(() => endReadAlong(readAlongId));
        followModelAudio(audio, text, recording.wordStarts, readAlongId);
      }
      await audio.play();
      await completed;
      return true;
    }
  } catch {
    // Use the installed browser voice while the speech service is unavailable.
  }
  if (!("speechSynthesis" in window) || request !== speechRequest) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = pickVoice() ?? null;
  utterance.lang = "en-US";
  utterance.rate = 0.82;
  utterance.pitch = 1.04;
  const readAlongId = options.readAlong === false ? undefined : beginReadAlong(text);
  if (readAlongId !== undefined) {
    utterance.onboundary = (event) => {
      if (event.name === "word") moveReadAlong(readAlongId, wordAtCharacter(text, event.charIndex));
    };
  }
  return new Promise<boolean>((resolve) => {
    const complete = (completed: boolean) => {
      if (resolveBrowserSpeech === complete) resolveBrowserSpeech = undefined;
      if (readAlongId !== undefined) endReadAlong(readAlongId);
      resolve(completed);
    };
    resolveBrowserSpeech = complete;
    utterance.onend = () => {
      if (resolveBrowserSpeech === complete) complete(true);
    };
    utterance.onerror = () => {
      if (resolveBrowserSpeech === complete) complete(false);
    };
    window.speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking(): void {
  speechRequest += 1;
  if (pendingHoverSpeech !== undefined) {
    window.clearTimeout(pendingHoverSpeech);
    pendingHoverSpeech = undefined;
  }
  stopActiveAudio();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  resolveBrowserSpeech?.(false);
  endReadAlong();
}

export function isCurriculumCueAvailable(cueId: string): cueId is CurriculumCueId {
  return (CURRICULUM_CUE_IDS as readonly string[]).includes(cueId) && Boolean(curriculumCueSources[cueId as CurriculumCueId]);
}

export async function playCurriculumCue(cueId: CurriculumCueId): Promise<boolean> {
  const source = curriculumCueSources[cueId];
  if (!source) return false;
  stopSpeaking();
  return playOnce(new Audio(source), speechRequest);
}

/** One of the ten vowel sounds, as the sound check page lists them. */
export interface VowelSoundInfo {
  id: string;
  label: string;
  example: string;
}

export async function loadVowelSounds(): Promise<VowelSoundInfo[]> {
  const response = await fetch("/api/tts/sounds");
  if (!response.ok) throw new Error(`Could not load the vowel sounds (HTTP ${response.status}).`);
  return (await response.json()) as VowelSoundInfo[];
}

/** "not-recorded" means the sound has no recording yet and this visitor cannot make one. */
export type VowelSoundResult = "played" | "not-recorded" | "failed";

/** Plays the saved recording of one vowel sound; a signed-in student records it the first time. */
export async function playVowelSound(id: string): Promise<VowelSoundResult> {
  stopSpeaking();
  const request = speechRequest;
  const response = await fetch(`/api/tts/sounds/${encodeURIComponent(id)}`, { method: "POST", headers: speechHeaders() }).catch(() => undefined);
  if (!response) return "failed";
  if (response.status === 503) return "not-recorded";
  if (!response.ok || !response.headers.get("content-type")?.includes("audio/")) return "failed";
  const blob = await response.blob();
  if (request !== speechRequest) return "failed";
  return (await playOnce(new Audio(URL.createObjectURL(blob)), request)) ? "played" : "failed";
}

async function playOnce(audio: HTMLAudioElement, request: number): Promise<boolean> {
  activeAudio = audio;
  const completed = new Promise<void>((resolve) => {
    resolveActiveAudio = resolve;
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = undefined;
      if (resolveActiveAudio === resolve) resolveActiveAudio = undefined;
      resolve();
    };
  });
  if (request !== speechRequest) return false;
  try {
    await audio.play();
    await completed;
    return true;
  } catch {
    if (activeAudio === audio) activeAudio = undefined;
    return false;
  }
}

function stopActiveAudio(): void {
  if (activeAudio) {
    activeAudio.pause();
    URL.revokeObjectURL(activeAudio.src);
    activeAudio = undefined;
  }
  resolveActiveAudio?.();
  resolveActiveAudio = undefined;
}
