import { spokenText } from "./pronunciation";

describe("spokenText", () => {
  it("leaves ordinary text alone", () => {
    expect(spokenText("Uh oh, germs! Fish swim in water.")).toBe("Uh oh, germs! Fish swim in water.");
  });

  it("respells the short i in a stretched lesson sound", () => {
    expect(spokenText("Fff. Iii. Shh.")).toBe("Fff. Ihh. Shh.");
    expect(spokenText("fff, iii, shh")).toBe("fff, ihh, shh");
  });

  it("respells short e, o and u, keeping the case", () => {
    expect(spokenText("Eee, Ooo, uuu, III")).toBe("Ehh, Ahh, uhh, IHH");
  });

  it("keeps the same length so word timings still line up", () => {
    const text = "Listen. Sss. Www. Iii. Mmm. B. Eee. Sss. T.";
    expect(spokenText(text)).toHaveLength(text.length);
  });

  it("leaves short a, longer stretches and vowels inside words alone", () => {
    expect(spokenText("Aaa. Baaa. Moooo. Iiii.")).toBe("Aaa. Baaa. Moooo. Iiii.");
  });
});
