import type { QuestionTemplate } from "../domain/question-template";
import { advanceDiagnostic, buildDiagnosticReport, createDiagnosticBlueprint, recordDiagnosticProbe, selectNextDiagnosticSkill, startDiagnostic } from "./diagnostic-assessment";
import { buildDiagnosticParentReport, describeAnswer } from "./diagnostic-parent-report";

const domains = ["L", "RF", "RI", "RL"];
const template = (grade: "K" | "1" | "2", domain: string): QuestionTemplate => ({
  schemaVersion: 1, id: `${grade.toLowerCase()}.${domain.toLowerCase()}.probe`, version: 1, primaryStandardId: `${grade}.${domain}.1`, supportingStandardIds: [],
  subject: "ela", grade, responseType: "singleChoice", prompt: { text: "Question" }, generator: { kind: "test", parameters: {} }, difficulty: { band: 1 },
  gameModes: ["standaloneLearning"], modalities: { requiresReading: false, audioSupported: true, visualSupported: true }, diagnosticEligible: true,
  provenance: { origin: "original", license: "Project" }, review: { status: "reviewed", reviewer: "test", reviewedAt: "2026-01-01T00:00:00.000Z" }
});
const templates = (["K", "1", "2"] as const).flatMap((grade) => domains.map((domain) => template(grade, domain)));
const policy = { minimumEvidence: 2, maximumEvidence: 4, masteryThreshold: 0.75, requiredStandardsPerDomain: 1, domainMasteryThreshold: 1, criticalDomainMasteryThreshold: 1, gradeMasteryThreshold: 0.75, maximumItemsPerGrade: 20 };

/** Runs a diagnostic where the child knows all of Kindergarten and misses Grade 1 reading skills (RF) and language (L). */
function runDiagnostic() {
  let state = startDiagnostic(createDiagnosticBlueprint(templates, "ELA", "Reading & Language", 7, policy), "K");
  for (let item = 0; !state.isComplete && item < 100; item += 1) {
    const skill = selectNextDiagnosticSkill(state);
    if (!skill) { state = advanceDiagnostic(state); continue; }
    const grade = state.blueprint.grades[state.gradeIndex].grade;
    const correct = grade === "K" || (skill.domain !== "RF" && skill.domain !== "L");
    state = advanceDiagnostic(recordDiagnosticProbe(state, {
      standardId: skill.standardId, grade, domain: skill.domain, templateId: skill.templateIds[0], questionInstanceId: `question-${item}`,
      difficultyBand: 1, correct, independent: true,
      question: `Question ${item} about ${skill.standardId}`, givenAnswer: correct ? "cat" : "dog", correctAnswer: "cat"
    }));
  }
  return state;
}

describe("diagnostic parent report", () => {
  const state = runDiagnostic();
  const report = buildDiagnosticReport(state);
  const parent = buildDiagnosticParentReport(report, state.probes, {
    conceptFor: (standardId) => `Concept for ${standardId}`,
    howToHelpFor: (standardId) => `Tip for ${standardId}`,
    passingPercent: 75
  });

  it("suggests the lowest grade the child has not passed", () => {
    expect(parent.suggestedGrade).toBe("1");
    expect(parent.suggestedGradeName).toBe("Grade 1");
    expect(parent.grades.map((grade) => [grade.grade, grade.passed])).toEqual([["K", true], ["1", false]]);
    expect(parent.summary).toContain("Passed Kindergarten");
    expect(parent.summary).toContain("75% is needed");
    expect(parent.summary).toContain("Suggested level: Grade 1.");
  });

  it("lists strengths and each missed concept with the questions missed and a tip", () => {
    expect(parent.strengths.map((skill) => skill.standardId)).toEqual(expect.arrayContaining(["K.L.1", "K.RF.1", "K.RI.1", "K.RL.1", "1.RI.1", "1.RL.1"]));
    expect(parent.missedSkills.map((skill) => skill.standardId).sort()).toEqual(["1.L.1", "1.RF.1"]);
    const reading = parent.missedSkills.find((skill) => skill.standardId === "1.RF.1")!;
    expect(reading).toMatchObject({ concept: "Concept for 1.RF.1", howToHelp: "Tip for 1.RF.1", gradeName: "Grade 1", correct: 0 });
    expect(reading.missedQuestions.length).toBe(reading.total);
    expect(reading.missedQuestions[0]).toMatchObject({ childAnswer: "dog", rightAnswer: "cat" });
    expect(reading.missedQuestions[0].question).toContain("1.RF.1");
  });

  it("notes when every grade checked was passed", () => {
    let full = startDiagnostic(createDiagnosticBlueprint(templates, "ELA", "Reading & Language", 7, policy), "K");
    for (let item = 0; !full.isComplete && item < 100; item += 1) {
      const skill = selectNextDiagnosticSkill(full);
      if (!skill) { full = advanceDiagnostic(full); continue; }
      const grade = full.blueprint.grades[full.gradeIndex].grade;
      full = advanceDiagnostic(recordDiagnosticProbe(full, { standardId: skill.standardId, grade, domain: skill.domain, templateId: skill.templateIds[0], questionInstanceId: `all-${item}`, difficultyBand: 1, correct: true, independent: true }));
    }
    const allPassed = buildDiagnosticParentReport(buildDiagnosticReport(full), full.probes, { conceptFor: () => null, howToHelpFor: () => null, passingPercent: 75 });
    expect(allPassed.missedSkills).toEqual([]);
    expect(allPassed.suggestedGrade).toBe("2");
    expect(allPassed.summary).toContain("highest grade this check covers");
  });

  it("writes answers the way a parent reads them", () => {
    expect(describeAnswer(["b", "a", "t"])).toBe("b, a, t");
    expect(describeAnswer(7)).toBe("7");
    expect(describeAnswer("")).toBe("No answer");
  });
});
