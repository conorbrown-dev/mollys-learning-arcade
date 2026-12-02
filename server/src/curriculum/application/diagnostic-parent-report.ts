import type { DiagnosticGradeResult, DiagnosticProbe, DiagnosticReport, DiagnosticSkillEvidence } from "./diagnostic-assessment";

/** A plain description of one skill, for a parent or teacher. */
export interface ParentReportSkill {
  standardId: string;
  grade: string;
  gradeName: string;
  area: string;
  concept: string;
  correct: number;
  total: number;
}

export interface ParentReportMissedQuestion {
  question: string;
  childAnswer: string;
  rightAnswer: string;
}

export interface ParentReportMissedSkill extends ParentReportSkill {
  /** How an adult can help with this skill one on one. */
  howToHelp: string | null;
  missedQuestions: ParentReportMissedQuestion[];
  /** True when the skill is a foundation the grade builds on. */
  isFoundational: boolean;
}

export interface ParentReportGrade {
  grade: string;
  gradeName: string;
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
}

export interface DiagnosticParentReport {
  subject: string;
  suggestedGrade: string;
  suggestedGradeName: string;
  /** One or two sentences on why this grade is suggested. */
  summary: string;
  passingPercent: number;
  grades: ParentReportGrade[];
  strengths: ParentReportSkill[];
  missedSkills: ParentReportMissedSkill[];
  /** Skills the check could not finish measuring. */
  notYetChecked: ParentReportSkill[];
}

export interface ParentReportSources {
  /** The standard's statement for a parent or teacher to read, by standard ID. */
  conceptFor: (standardId: string) => string | null;
  /** A short tip on how to help with the skill, by standard ID. */
  howToHelpFor: (standardId: string) => string | null;
  passingPercent: number;
}

const gradeName = (grade: string) => (grade === "K" ? "Kindergarten" : `Grade ${grade}`);
const isMastered = (item: DiagnosticSkillEvidence) => item.status === "MASTERED" || item.status === "STRONG_MASTERY";
const isMissed = (item: DiagnosticSkillEvidence) => item.status === "EMERGING" || item.status === "DEVELOPING";
const isUnresolved = (item: DiagnosticSkillEvidence) => item.status === "UNASSESSED" || item.status === "INSUFFICIENT_EVIDENCE";

function gradeScore(result: DiagnosticGradeResult): ParentReportGrade {
  const evidence = result.domains.flatMap((domain) => domain.evidence);
  const correct = evidence.reduce((sum, item) => sum + item.correctCount, 0);
  const total = evidence.reduce((sum, item) => sum + item.attemptCount, 0);
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  return { grade: result.grade, gradeName: gradeName(result.grade), correct, total, percent, passed: result.isMastered };
}

function summaryFor(grades: ParentReportGrade[], suggested: string, passingPercent: number): string {
  const passed = grades.filter((grade) => grade.passed);
  const notPassed = grades.filter((grade) => !grade.passed);
  const parts: string[] = [];
  if (passed.length > 0) parts.push(`Passed ${passed.map((grade) => `${grade.gradeName} (${grade.correct} of ${grade.total} right, ${grade.percent}%)`).join(" and ")}.`);
  if (notPassed.length > 0) parts.push(`Got ${notPassed.map((grade) => `${grade.correct} of ${grade.total} right in ${grade.gradeName} (${grade.percent}%)`).join(" and ")}, and ${passingPercent}% is needed to move past a grade.`);
  const top = grades.at(-1);
  if (notPassed.length === 0 && top && top.grade === suggested) parts.push(`That is the highest grade this check covers, so ${gradeName(suggested)} is the suggested level.`);
  else parts.push(`Suggested level: ${gradeName(suggested)}.`);
  return parts.join(" ");
}

/**
 * Turns a finished diagnostic into a report a parent or teacher can act on:
 * the suggested level, the score for each grade checked, what the child
 * already knows, and each missed skill with the questions they missed and a
 * tip for working on it one on one.
 */
export function buildDiagnosticParentReport(report: DiagnosticReport, probes: readonly DiagnosticProbe[], sources: ParentReportSources): DiagnosticParentReport {
  const grades = report.gradeResults.map(gradeScore);
  const areaFor = new Map(report.gradeResults.flatMap((result) => result.domains.map((domain) => [`${result.grade}:${domain.domain}`, domain.label] as const)));
  const describe = (item: DiagnosticSkillEvidence): ParentReportSkill => ({
    standardId: item.standardId,
    grade: item.grade,
    gradeName: gradeName(item.grade),
    area: areaFor.get(`${item.grade}:${item.domain}`) ?? item.domain,
    concept: sources.conceptFor(item.standardId) ?? item.standardId,
    correct: item.correctCount,
    total: item.attemptCount
  });
  const evidence = report.gradeResults.flatMap((result) => result.domains.flatMap((domain) => domain.evidence));
  const missedQuestions = (item: DiagnosticSkillEvidence): ParentReportMissedQuestion[] => probes
    .filter((probe) => probe.grade === item.grade && probe.standardId === item.standardId && !probe.correct && probe.question)
    .map((probe) => ({ question: probe.question!, childAnswer: probe.givenAnswer ?? "No answer recorded", rightAnswer: probe.correctAnswer ?? "" }));
  return {
    subject: report.grouping,
    suggestedGrade: report.instructionalGrade,
    suggestedGradeName: gradeName(report.instructionalGrade),
    summary: summaryFor(grades, report.instructionalGrade, sources.passingPercent),
    passingPercent: sources.passingPercent,
    grades,
    strengths: evidence.filter(isMastered).map(describe),
    missedSkills: evidence.filter(isMissed).map((item) => ({ ...describe(item), howToHelp: sources.howToHelpFor(item.standardId), missedQuestions: missedQuestions(item), isFoundational: item.isCritical })),
    notYetChecked: evidence.filter(isUnresolved).map(describe)
  };
}

/** Writes an answer the way a parent would read it. */
export function describeAnswer(value: unknown): string {
  if (value === null || value === undefined || value === "") return "No answer";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(describeAnswer).join(", ");
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).map(([key, item]) => `${key}: ${describeAnswer(item)}`).join("; ");
  return String(value);
}
