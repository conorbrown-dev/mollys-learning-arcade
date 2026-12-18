/** Builds a silent MPEG-1 Layer III file: 64 kbps, 44.1 kHz, 1152 samples (about 26 ms) per frame. */
export const FRAME_SECONDS = 1152 / 44_100;

export function fakeMp3(frameCount: number, options: { headerFrame?: boolean; id3?: boolean } = {}): Buffer {
  const frame = (fill: number, tag?: string): Buffer => {
    const bytes = Buffer.alloc(208, fill);
    bytes.set([0xff, 0xfb, 0x50, 0xc4], 0);
    if (tag) bytes.write(tag, 21, "latin1");
    return bytes;
  };
  const parts: Buffer[] = [];
  if (options.id3) parts.push(Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5]));
  if (options.headerFrame) parts.push(frame(0, "Info"));
  for (let index = 0; index < frameCount; index += 1) parts.push(frame(index + 1));
  return Buffer.concat(parts);
}
