import { BadRequestException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { TtsController } from "./tts.controller";

function controllerWith(synthesize: jest.Mock, verify: jest.Mock = jest.fn()) {
  return new TtsController({ synthesize } as any, { verify } as any);
}

function fakeResponse() {
  return { setHeader: jest.fn(), send: jest.fn() } as any;
}

describe("TtsController", () => {
  it("sends trimmed speech with its type and cache headers", async () => {
    const synthesize = jest.fn().mockResolvedValue({ audio: Buffer.from("wav"), mimeType: "audio/wav", wordStarts: [] });
    const response = fakeResponse();
    await controllerWith(synthesize).synthesize({ text: " hello " }, response);
    expect(synthesize).toHaveBeenCalledWith({ text: "hello", mayRecordPaidVoice: false });
    expect(response.setHeader).toHaveBeenCalledWith("Content-Type", "audio/wav");
    expect(response.setHeader).not.toHaveBeenCalledWith("X-Word-Starts", expect.anything());
    expect(response.send).toHaveBeenCalledWith(Buffer.from("wav"));
  });

  it("lets a signed-in student record the paid voice and passes word timings on", async () => {
    const synthesize = jest.fn().mockResolvedValue({ audio: Buffer.from("mp3"), mimeType: "audio/mpeg", wordStarts: [0, 0.42] });
    const verify = jest.fn().mockReturnValue({ studentId: "s1", username: "molly" });
    const response = fakeResponse();
    await controllerWith(synthesize, verify).synthesize({ text: "Hi Molly" }, response, "Bearer good-token");
    expect(verify).toHaveBeenCalledWith("good-token");
    expect(synthesize).toHaveBeenCalledWith({ text: "Hi Molly", mayRecordPaidVoice: true });
    expect(response.setHeader).toHaveBeenCalledWith("Content-Type", "audio/mpeg");
    expect(response.setHeader).toHaveBeenCalledWith("X-Word-Starts", "0,0.42");
  });

  it("still speaks, on the free voice only, when the sign-in is invalid", async () => {
    const synthesize = jest.fn().mockResolvedValue({ audio: Buffer.from("wav"), mimeType: "audio/wav", wordStarts: [] });
    const verify = jest.fn().mockImplementation(() => { throw new Error("expired"); });
    await controllerWith(synthesize, verify).synthesize({ text: "Hi" }, fakeResponse(), "Bearer old-token");
    expect(synthesize).toHaveBeenCalledWith({ text: "Hi", mayRecordPaidVoice: false });
  });

  it("rejects blank and oversized requests before any voice runs", async () => {
    const synthesize = jest.fn();
    const controller = controllerWith(synthesize);
    await expect(controller.synthesize({ text: " " }, {} as any)).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.synthesize({ text: "a".repeat(1001) }, {} as any)).rejects.toBeInstanceOf(BadRequestException);
    expect(synthesize).not.toHaveBeenCalled();
  });

  it("lists the ten vowel sounds and plays one, recording only for a signed-in student", async () => {
    const vowelSoundClip = jest.fn().mockResolvedValue({ audio: Buffer.from("mp3"), mimeType: "audio/mpeg", wordStarts: [0] });
    const verify = jest.fn().mockReturnValue({ studentId: "s1", username: "molly" });
    const controller = new TtsController({ vowelSoundClip } as any, { verify } as any);
    expect(controller.listSounds()).toHaveLength(10);
    const response = fakeResponse();
    await controller.playSound("short-i", response, "Bearer good-token");
    expect(vowelSoundClip).toHaveBeenCalledWith("short-i", true);
    expect(response.send).toHaveBeenCalledWith(Buffer.from("mp3"));
    await expect(controller.playSound("long-z", fakeResponse())).rejects.toBeInstanceOf(NotFoundException);
    vowelSoundClip.mockResolvedValue(undefined);
    await expect(controller.playSound("long-a", fakeResponse())).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("passes the words around a row of sounds on, and rejects a context that is not text", async () => {
    const synthesize = jest.fn().mockResolvedValue({ audio: Buffer.from("mp3"), mimeType: "audio/mpeg", wordStarts: [] });
    const controller = controllerWith(synthesize);
    await controller.synthesize({ text: "kuh, iii, tuh", context: " Which sounds are in kite? " }, fakeResponse());
    expect(synthesize).toHaveBeenCalledWith({ text: "kuh, iii, tuh", context: "Which sounds are in kite?", mayRecordPaidVoice: false });
    await expect(controller.synthesize({ text: "hi", context: 5 }, fakeResponse())).rejects.toBeInstanceOf(BadRequestException);
  });
});
