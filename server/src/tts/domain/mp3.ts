/**
 * Just enough MP3 reading to join recordings end to end: find the audio
 * frames, drop tags and the header frame some encoders add, and work out how
 * long each recording plays, so word timings can be moved along.
 */

const BITRATES_KBPS = {
  mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const;
const SAMPLE_RATES = { 3: [44_100, 48_000, 32_000], 2: [22_050, 24_000, 16_000], 0: [11_025, 12_000, 8_000] } as const;

export interface Mp3Audio {
  /** The audio frames only, ready to be joined to other frames of the same kind. */
  frames: Buffer;
  /** Where each frame starts in `frames`, in bytes. */
  frameOffsets: number[];
  /** Sound samples in each frame. */
  samplesPerFrame: number;
  sampleRate: number;
  /** How long the audio plays, in seconds. */
  seconds: number;
}

interface FrameHeader {
  length: number;
  samples: number;
  sampleRate: number;
}

function readFrameHeader(data: Buffer, offset: number): FrameHeader | undefined {
  if (offset + 4 > data.length) return undefined;
  if (data[offset] !== 0xff || (data[offset + 1] & 0xe0) !== 0xe0) return undefined;
  const version = (data[offset + 1] >> 3) & 0x03;
  const layer = (data[offset + 1] >> 1) & 0x03;
  const bitrateIndex = (data[offset + 2] >> 4) & 0x0f;
  const rateIndex = (data[offset + 2] >> 2) & 0x03;
  const padding = (data[offset + 2] >> 1) & 0x01;
  if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return undefined;
  const isMpeg1 = version === 3;
  const bitrate = (isMpeg1 ? BITRATES_KBPS.mpeg1 : BITRATES_KBPS.mpeg2)[bitrateIndex] * 1000;
  const sampleRate = SAMPLE_RATES[version as 0 | 2 | 3][rateIndex];
  const samples = isMpeg1 ? 1152 : 576;
  const length = Math.floor(((samples / 8) * bitrate) / sampleRate) + padding;
  return { length, samples, sampleRate };
}

function id3Length(data: Buffer): number {
  if (data.length < 10 || data.toString("latin1", 0, 3) !== "ID3") return 0;
  const size = ((data[6] & 0x7f) << 21) | ((data[7] & 0x7f) << 14) | ((data[8] & 0x7f) << 7) | (data[9] & 0x7f);
  const hasFooter = (data[5] & 0x10) !== 0;
  return 10 + size + (hasFooter ? 10 : 0);
}

/** The Xing/Info/VBRI frame carries no sound; it only describes the file it started. */
function isHeaderFrame(frame: Buffer): boolean {
  const text = frame.toString("latin1", 0, Math.min(frame.length, 64));
  return text.includes("Xing") || text.includes("Info") || text.includes("VBRI");
}

/** Undefined when the data holds no MP3 frames or mixes sample rates. */
export function readMp3(data: Buffer): Mp3Audio | undefined {
  let offset = id3Length(data);
  const kept: Buffer[] = [];
  let samples = 0;
  let sampleRate: number | undefined;
  let first = true;
  while (offset < data.length) {
    const header = readFrameHeader(data, offset);
    if (!header) {
      // Stop at a trailing tag or junk once real frames have been found.
      if (kept.length > 0 || !first) break;
      offset += 1;
      continue;
    }
    if (sampleRate !== undefined && header.sampleRate !== sampleRate) return undefined;
    const frame = data.subarray(offset, Math.min(data.length, offset + header.length));
    offset += header.length;
    if (first && isHeaderFrame(frame)) { first = false; continue; }
    first = false;
    sampleRate = header.sampleRate;
    samples += header.samples;
    kept.push(frame);
  }
  if (!sampleRate || kept.length === 0) return undefined;
  const frameOffsets: number[] = [];
  kept.reduce((offset, frame) => { frameOffsets.push(offset); return offset + frame.length; }, 0);
  return { frames: Buffer.concat(kept), frameOffsets, samplesPerFrame: samples / kept.length, sampleRate, seconds: samples / sampleRate };
}

/**
 * Keeps only the frames that play between two times, so a recording of one
 * sound has no silence before or after it. Frames are about 26 ms each.
 */
export function trimMp3(audio: Mp3Audio, fromSeconds: number, toSeconds: number): Buffer {
  const frameSeconds = audio.samplesPerFrame / audio.sampleRate;
  const count = audio.frameOffsets.length;
  const first = Math.min(count - 1, Math.max(0, Math.floor(fromSeconds / frameSeconds)));
  const last = Math.min(count - 1, Math.max(first, Math.ceil(toSeconds / frameSeconds) - 1));
  const end = last + 1 < count ? audio.frameOffsets[last + 1] : audio.frames.length;
  return audio.frames.subarray(audio.frameOffsets[first], end);
}

/**
 * Frames of silence in the same format as `like`: each is one of its frames
 * with everything after the header zeroed, which a player decodes as quiet.
 */
export function silentMp3(like: Mp3Audio, seconds: number): Buffer {
  const frameSeconds = like.samplesPerFrame / like.sampleRate;
  const count = Math.max(1, Math.round(seconds / frameSeconds));
  const end = like.frameOffsets.length > 1 ? like.frameOffsets[1] : like.frames.length;
  const frame = Buffer.from(like.frames.subarray(like.frameOffsets[0], end));
  // Without a CRC (protection bit set) the side information starts right after the 4-byte header.
  const headerBytes = (frame[1] & 0x01) === 1 ? 4 : 6;
  frame.fill(0, headerBytes);
  return Buffer.concat(Array.from({ length: count }, () => frame));
}
