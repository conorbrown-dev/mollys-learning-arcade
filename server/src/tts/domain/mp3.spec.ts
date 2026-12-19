import { FRAME_SECONDS, fakeMp3 } from "../testing/fake-mp3";
import { readMp3, silentMp3, trimMp3 } from "./mp3";

describe("readMp3", () => {
  it("finds the audio frames and how long they play", () => {
    const audio = readMp3(fakeMp3(10))!;
    expect(audio.frames.length).toBe(10 * 208);
    expect(audio.sampleRate).toBe(44_100);
    expect(audio.seconds).toBeCloseTo(10 * FRAME_SECONDS, 6);
  });

  it("drops the tag and the silent header frame so joined clips stay one stream", () => {
    const audio = readMp3(fakeMp3(4, { id3: true, headerFrame: true }))!;
    expect(audio.frames.length).toBe(4 * 208);
    expect(audio.frames[4]).toBe(1);
  });

  it("returns nothing for data that is not MP3", () => {
    expect(readMp3(Buffer.from("not audio"))).toBeUndefined();
  });
});

describe("trimMp3", () => {
  it("keeps only the frames that play between two times", () => {
    const audio = readMp3(fakeMp3(20))!;
    expect(trimMp3(audio, 0.1, 0.2).length / 208).toBe(5);
    expect(trimMp3(audio, 0, 99).length).toBe(audio.frames.length);
    expect(trimMp3(audio, 99, 100).length / 208).toBe(1);
  });
});

describe("silentMp3", () => {
  it("makes quiet frames in the same format, about as long as asked", () => {
    const like = readMp3(fakeMp3(5))!;
    const silence = readMp3(silentMp3(like, 1))!;
    expect(silence.sampleRate).toBe(like.sampleRate);
    expect(Math.abs(silence.seconds - 1)).toBeLessThan(0.03);
    expect(silence.frames.subarray(4, 208).every((byte) => byte === 0)).toBe(true);
  });
});
