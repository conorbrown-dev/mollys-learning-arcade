import { describe, expect, it } from "vitest";
import { splitPrompt } from "./promptParts";

describe("splitPrompt", () => {
  it("separates a word problem from its question", () => {
    expect(splitPrompt("Molly has 9 shells and finds 2 more. How many shells does she have?")).toEqual({
      statement: "Molly has 9 shells and finds 2 more.",
      question: "How many shells does she have?",
    });
  });

  it("keeps a multi-sentence statement together and lifts a Read: label", () => {
    expect(splitPrompt("Read: Tim dropped his crayons. He picked them up and put them away. What happened last?")).toEqual({
      label: "Read",
      statement: "Tim dropped his crayons. He picked them up and put them away.",
      question: "What happened last?",
    });
  });

  it("splits after a quoted sentence", () => {
    expect(splitPrompt("Read: “Yippee!” shouted Jo when she found her lost puppy. How does Jo feel?")).toEqual({
      label: "Read",
      statement: "“Yippee!” shouted Jo when she found her lost puppy.",
      question: "How does Jo feel?",
    });
  });

  it("does not split inside a row of emoji after a colon", () => {
    expect(splitPrompt("Count the apples in the row: 🍎🍎🍎. How many apples are there?")).toEqual({
      statement: "Count the apples in the row: 🍎🍎🍎.",
      question: "How many apples are there?",
    });
  });

  it("splits a lead-in that ends with a colon", () => {
    expect(splitPrompt("Answer this question by remembering something you did: What did you do outside today?")).toEqual({
      statement: "Answer this question by remembering something you did:",
      question: "What did you do outside today?",
    });
  });

  it("leaves a single question whole", () => {
    expect(splitPrompt("Which lowercase letter matches L?")).toEqual({ question: "Which lowercase letter matches L?" });
  });

  it("leaves prompts that do not end in a question whole", () => {
    expect(splitPrompt("A fish is in the pond and a bird is in the sky. The fish is ___ the bird.")).toEqual({
      question: "A fish is in the pond and a bird is in the sky. The fish is ___ the bird.",
    });
    expect(splitPrompt("Read the sentence yourself. Then choose the matching picture.")).toEqual({
      question: "Read the sentence yourself. Then choose the matching picture.",
    });
  });
});
