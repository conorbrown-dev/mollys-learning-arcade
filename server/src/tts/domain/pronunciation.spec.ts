import { PHONEME_MODEL_ID, paidSpeechRequest, timingsForOriginal } from "./pronunciation";
import { wordStartsFromAlignment } from "./speech-clip";

describe("paidSpeechRequest", () => {
  it("leaves ordinary text and its model alone", () => {
    const request = paidSpeechRequest("Uh oh, germs! Fish swim in water.", "eleven_flash_v2_5");
    expect(request.text).toBe("Uh oh, germs! Fish swim in water.");
    expect(request.modelId).toBe("eleven_flash_v2_5");
  });

  it("spells out the short i in a stretched lesson sound", () => {
    const request = paidSpeechRequest("Fff. Iii. Shh.", "eleven_flash_v2_5");
    expect(request.text).toBe('Fff. <phoneme alphabet="cmu-arpabet" ph="IH1">Iii</phoneme>. Shh.');
    expect(request.modelId).toBe(PHONEME_MODEL_ID);
  });

  it("gives every short vowel its own sound, whatever its case", () => {
    const { text } = paidSpeechRequest("aaa, Eee, iii, OOO, uuu", "m");
    expect(text.match(/ph="[A-Z]+1"/g)).toEqual(['ph="AE1"', 'ph="EH1"', 'ph="IH1"', 'ph="AA1"', 'ph="AH1"']);
  });

  it("does not touch vowels inside words", () => {
    expect(paidSpeechRequest("Baaa says the sheep. Moooo.", "m").text).toBe("Baaa says the sheep. Moooo.");
  });
});

describe("timingsForOriginal", () => {
  const original = "Fff. Iii. Shh.";
  const request = paidSpeechRequest(original, "m");

  it("traces timings for the tagged text back to the words on screen", () => {
    const characters = [...request.text];
    const starts = characters.map((_, index) => index / 10);
    const alignment = timingsForOriginal(original, request, characters, starts)!;
    expect(alignment.characters.join("")).toBe(original);
    expect(wordStartsFromAlignment(original, alignment)).toHaveLength(3);
  });

  it("accepts timings that already match the original text", () => {
    const characters = [...original];
    const alignment = timingsForOriginal(original, request, characters, characters.map(() => 0));
    expect(alignment?.characters.join("")).toBe(original);
  });

  it("gives up when the timings fit neither text", () => {
    expect(timingsForOriginal(original, request, ["x"], [0])).toBeUndefined();
  });
});
