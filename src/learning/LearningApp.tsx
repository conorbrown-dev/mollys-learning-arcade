import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { speak, stopSpeaking } from "../quiz/speech";
import { normalizeAnswer } from "../quiz/quizLogic";
import {
  clearStudentSession,
  loadStudentSession,
  saveStudentSession,
  type StudentSession,
} from "../game/utils/studentSession";
import {
  learningApplication,
  type AnswerResult,
  type HintResult,
  type LearningSubject,
  type LessonPlanActivity,
  type LessonPlanView,
  type LessonSupportLevel,
  type PlacementResult,
  type ResumableLearningSession,
  type SessionView,
} from "./learningApplication";
import { coreCourseRoadmap } from "./coreCourseRoadmaps";
import { KindergartenLessonActivity } from "./KindergartenLessonActivity";
import { GuidedLessonPlayer } from "./GuidedLessonPlayer";
import { QuestionPrompt } from "./QuestionPrompt";
import { ReadAloudToggle } from "./ReadAloudToggle";
import { EasyReadingToggle } from "./EasyReadingToggle";
import { ReadAlongText } from "./ReadAlongText";
import { ReadingRuler } from "./ReadingRuler";
import { ThemePicker } from "./ThemePicker";
import { earnRound, updatePass, useGamePass } from "../quiz/gamePass";
import { useLearningTheme } from "./learningTheme";
import { ScienceStoryLesson, ScienceStoryShelf } from "./science/ScienceStoryLesson";
import { SCIENCE_STORIES, scienceRoute } from "./science/scienceStories";
import { loadScienceScores, scoreStars, type ScienceScore } from "./science/scienceScore";
import "@fontsource/andika/400.css";
import "@fontsource/andika/700.css";
import "@fontsource-variable/fredoka/wght.css";
import "@fontsource-variable/lexend/wght.css";
import "./learning.css";

type ProgressAttempt = {
  sessionId: string;
  primaryStandardId: string;
  correct: boolean;
  usedHint: boolean;
  independent: boolean;
  purpose: string;
  submittedAnswer: unknown;
};
type Progress = {
  attempts: ProgressAttempt[];
  mastery: Array<{
    standardId: string;
    state: string;
    nextReviewAt: string | null;
  }>;
  skillProgress: Array<{
    skillId: string;
    skillName: string;
    domain: string;
    state: string;
  }>;
  latestDiagnosticPlacement: PlacementResult | null;
  latestDiagnosticPlacements?: PlacementResult[];
  latestAssessmentSessionId: string | null;
};
type Classification = Record<string, string>;
type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  onresult:
    | ((event: {
        results: {
          [index: number]: { [index: number]: { transcript: string } };
        };
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
type BrowserRecognitionConstructor = new () => BrowserRecognition;

const CORRECT_ANSWER_ADVANCE_MS = 2_200;
const confettiColors = [
  "#e76f51",
  "#f4c95d",
  "#4ca58c",
  "#7563a6",
  "#e88dac",
  "#3f87c5",
];
const confettiPieces = Array.from({ length: 28 }, (_, index) => ({
  color: confettiColors[index % confettiColors.length],
  delayMs: (index * 47) % 360,
  drift: ((index * 73) % 180) - 90,
  left: (index * 37) % 100,
  rotation: (index * 67) % 360,
}));

function CorrectAnswerConfetti({
  burstKey,
}: {
  burstKey: string;
}): JSX.Element {
  return (
    <div className="learning-confetti" aria-hidden="true" key={burstKey}>
      {confettiPieces.map((piece, index) => (
        <span
          className="learning-confetti-piece"
          key={`${burstKey}-${index}`}
          style={
            {
              left: `${piece.left}%`,
              "--confetti-color": piece.color,
              "--confetti-delay": `${piece.delayMs}ms`,
              "--confetti-drift": `${piece.drift}px`,
              "--confetti-rotation": `${piece.rotation}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function answerFromTranscript(
  transcript: string,
  choices: Array<{ label: string }>,
): string {
  const normalizedTranscript = normalizeAnswer(transcript);
  return (
    choices.find(
      (choice) => normalizeAnswer(choice.label) === normalizedTranscript,
    )?.label ?? transcript
  );
}

function classificationData(
  session: SessionView | null,
): { items: string[]; categories: string[] } | null {
  if (session?.question.responseType !== "classification") return null;
  const { items, categories } = session.question.interaction;
  return Array.isArray(items) && Array.isArray(categories)
    ? { items, categories }
    : null;
}

function sequenceData(session: SessionView | null): string[] | null {
  if (session?.question.responseType !== "sequence") return null;
  const { items } = session.question.interaction;
  return Array.isArray(items) ? items : null;
}

const phonemeAudio: Record<string, string> = {
  a: "aaa",
  b: "buh",
  c: "kuh",
  d: "duh",
  e: "eee",
  f: "fff",
  g: "guh",
  h: "huh",
  i: "iii",
  j: "juh",
  k: "kuh",
  l: "lll",
  m: "mmm",
  n: "nnn",
  o: "ooo",
  p: "puh",
  q: "kwuh",
  r: "rrr",
  s: "sss",
  t: "tuh",
  u: "uuu",
  v: "vvv",
  w: "wuh",
  x: "ks",
  y: "yuh",
  z: "zzz",
  sh: "shh",
  ch: "ch",
  th: "th",
};

function phonemeChoiceAudio(label: string): string {
  return label
    .split(",")
    .map((sound) => phonemeAudio[sound.trim().toLowerCase()] ?? sound.trim())
    .join(", ");
}

function isPhonemeChoiceQuestion(
  session: SessionView | null,
  choices: Array<{ id: string; label: string }>,
): boolean {
  return Boolean(
    session &&
    choices.length > 1 &&
    /\b(sound|phoneme)\b/i.test(session.question.prompt.text) &&
    choices.every((choice) =>
      choice.label.split(",").every((sound) => sound.trim().length <= 2),
    ),
  );
}

function adultEvidenceNote(answer: unknown): string | null {
  if (
    typeof answer !== "object" ||
    answer === null ||
    !("adultEvidence" in answer)
  )
    return null;
  const evidence = (answer as { adultEvidence?: unknown }).adultEvidence;
  return typeof evidence === "string" && evidence.trim() ? evidence : null;
}

type LearningPurpose =
  | "practice"
  | "diagnostic"
  | "placement"
  | "proctored"
  | "adultScored";
type LearningLevel = "K" | "GRADE_1" | "GRADE_2";

function gradeName(grade: string | undefined): string {
  if (grade === "GRADE_2") return "Grade 2";
  return grade === "GRADE_1" ? "Grade 1" : "Kindergarten";
}

function learningGrade(grade: string | undefined): "K" | "1" | "2" {
  if (grade === "GRADE_2") return "2";
  return grade === "GRADE_1" ? "1" : "K";
}

function placementGradeName(grade: string): string {
  if (grade === "2" || grade === "GRADE_2") return "Grade 2";
  if (grade === "1" || grade === "GRADE_1") return "Grade 1";
  return "Kindergarten";
}

function masteryLabel(
  state: string | undefined,
  attempts: ProgressAttempt[],
): string {
  const hasPractice = attempts.some((attempt) =>
    ["learning", "practice", "review"].includes(attempt.purpose),
  );
  if (
    !hasPractice &&
    attempts.some(
      (attempt) =>
        attempt.purpose === "diagnostic" || attempt.purpose === "placement",
    )
  )
    return "Diagnostic checked";
  if (
    !hasPractice &&
    attempts.some((attempt) => attempt.purpose === "adultScored")
  )
    return "Adult observation recorded";
  if (state === "mastered") return "Mastered";
  if (state === "reviewDue") return "Review due";
  if (state === "practicing") return "Practicing";
  if (state === "learning") return "Learning";
  return "Ready for practice";
}

type LevelControl = {
  currentLevelFor: (subject: "ELA" | "MATH") => string | undefined;
  verificationCode: string;
  setVerificationCode: (code: string) => void;
  apply: (subject: "ELA" | "MATH", level: LearningLevel) => Promise<void>;
  isSaving: boolean;
  savedMessage: string | null;
};

function levelFromGrade(grade: string): LearningLevel {
  if (grade === "2" || grade === "GRADE_2") return "GRADE_2";
  return grade === "1" || grade === "GRADE_1" ? "GRADE_1" : "K";
}

function SuggestedLevelAction({
  placement,
  levelControl,
}: {
  placement: PlacementResult;
  levelControl: LevelControl;
}): JSX.Element | null {
  const subject = placement.subject;
  if (!subject) return null;
  const suggested = levelFromGrade(placement.grade);
  const currentLevel = levelControl.currentLevelFor(subject);
  if (currentLevel && levelFromGrade(currentLevel) === suggested)
    return (
      <p className="session-note">
        {placement.grouping} is already set to{" "}
        {placementGradeName(placement.grade)}.
      </p>
    );
  return (
    <div className="level-row mt-3">
      {!levelControl.verificationCode && (
        <label>
          Adult verification code
          <input
            value={levelControl.verificationCode}
            onChange={(event) =>
              levelControl.setVerificationCode(event.target.value)
            }
            inputMode="numeric"
            type="password"
            autoComplete="one-time-code"
          />
        </label>
      )}
      <button
        disabled={levelControl.isSaving || !levelControl.verificationCode}
        onClick={() => void levelControl.apply(subject, suggested)}
      >
        Set {placement.grouping} to {placementGradeName(placement.grade)}
      </button>
      {levelControl.savedMessage && (
        <p className="session-note">{levelControl.savedMessage}</p>
      )}
    </div>
  );
}

function ParentReportDetails({
  report,
}: {
  report: NonNullable<PlacementResult["parentReport"]>;
}): JSX.Element {
  return (
    <>
      <ul className="mt-2 list-disc pl-6">
        {report.grades.map((grade) => (
          <li key={grade.grade}>
            <strong>{grade.gradeName}:</strong> {grade.correct} of{" "}
            {grade.total} right ({grade.percent}%) ·{" "}
            {grade.passed ? "passed" : `needs ${report.passingPercent}%`}
          </li>
        ))}
      </ul>
      <details className="mt-3" open={report.missedSkills.length > 0}>
        <summary>
          Concepts to work on one on one ({report.missedSkills.length})
        </summary>
        {report.missedSkills.length === 0 ? (
          <p className="mt-2">
            No skills were missed on this check. Regular practice will keep
            building them.
          </p>
        ) : (
          <ol className="mt-2 list-decimal pl-6">
            {report.missedSkills.map((skill) => (
              <li key={`${skill.grade}:${skill.standardId}`} className="mb-3">
                <strong>{skill.concept}</strong>
                <br />
                {skill.area} · {skill.gradeName} · {skill.correct} of{" "}
                {skill.total} right
                {skill.isFoundational ? " · foundational skill" : ""}
                {skill.howToHelp && (
                  <>
                    <br />
                    <em>How to help:</em> {skill.howToHelp}
                  </>
                )}
                {skill.missedQuestions.length > 0 && (
                  <ul className="mt-1 list-disc pl-6">
                    {skill.missedQuestions.map((missed, index) => (
                      <li key={index}>
                        &ldquo;{missed.question}&rdquo; Answered{" "}
                        <strong>{missed.childAnswer}</strong>; the right answer
                        is <strong>{missed.rightAnswer}</strong>.
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
        {report.missedSkills.some((skill) => skill.isFoundational) && (
          <p className="session-note mt-2">
            A missed foundational skill does not stop a move up a grade on its
            own. Practice works on every missed skill before new ones.
          </p>
        )}
      </details>
      <details className="mt-3">
        <summary>Strengths ({report.strengths.length})</summary>
        <ul className="mt-2 list-disc pl-6">
          {report.strengths.map((skill) => (
            <li key={`${skill.grade}:${skill.standardId}`}>
              <strong>{skill.concept}</strong> ({skill.area} ·{" "}
              {skill.gradeName} · {skill.correct} of {skill.total} right)
            </li>
          ))}
        </ul>
      </details>
      {report.notYetChecked.length > 0 && (
        <details className="mt-3">
          <summary>Not fully checked yet ({report.notYetChecked.length})</summary>
          <ul className="mt-2 list-disc pl-6">
            {report.notYetChecked.map((skill) => (
              <li key={`${skill.grade}:${skill.standardId}`}>
                {skill.concept} ({skill.area} · {skill.gradeName})
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function PlacementSummary({
  placement,
  title,
  levelControl,
}: {
  placement: PlacementResult;
  title: string;
  levelControl?: LevelControl;
}): JSX.Element {
  const report = placement.parentReport;
  return (
    <section className="level-panel my-5 rounded-2xl p-5" aria-live="polite">
      <p className="learning-step text-xs font-black tracking-[.16em]">
        {title.toUpperCase()}
      </p>
      <h2 className="!mb-2 !mt-1 !text-2xl">{placement.grouping}</h2>
      <p>
        {report ? "Suggested level" : "Recommended starting level"}:{" "}
        <strong>{placementGradeName(placement.grade)}</strong>
      </p>
      {report && <p>{report.summary}</p>}
      {levelControl && (
        <SuggestedLevelAction placement={placement} levelControl={levelControl} />
      )}
      {placement.placementConfidence && (
        <p>
          Placement confidence:{" "}
          <strong>{placement.placementConfidence.toLowerCase()}</strong>
          {typeof placement.totalItems === "number"
            ? ` · ${placement.totalItems} learning checks`
            : ""}
        </p>
      )}
      {report ? (
        <ParentReportDetails report={report} />
      ) : (
        <>
          <p>
            {placement.learningTargetIds.length > 0
              ? `${placement.learningTargetIds.length} skill ${placement.learningTargetIds.length === 1 ? "area is" : "areas are"} ready for focused practice.`
              : "No priority gaps were found in this check. Regular practice will build and confirm mastery."}
          </p>
          {placement.learningTargetIds.length > 0 && (
            <details className="mt-3">
              <summary>See skills to practice</summary>
              <ul className="mt-2 list-disc pl-6">
                {placement.learningTargetIds.map((standardId) => (
                  <li key={standardId}>{standardId}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {placement.strandPlacements && placement.strandPlacements.length > 0 && (
        <details className="mt-3">
          <summary>See skill-area placement</summary>
          <ul className="mt-2 list-disc pl-6">
            {placement.strandPlacements.map((strand) => (
              <li key={strand.domain}>
                <strong>{strand.label}:</strong>{" "}
                {placementGradeName(strand.instructionalGrade)} ·{" "}
                {strand.status === "ready"
                  ? "ready"
                  : strand.status === "unresolved"
                    ? "more evidence needed"
                    : "focused practice recommended"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function groupAttempts(
  attempts: ProgressAttempt[],
): Array<[string, ProgressAttempt[]]> {
  return Object.entries(
    attempts.reduce<Record<string, ProgressAttempt[]>>((all, attempt) => {
      all[attempt.primaryStandardId] = [
        ...(all[attempt.primaryStandardId] ?? []),
        attempt,
      ];
      return all;
    }, {}),
  );
}

function SkillProgressCards({
  groups,
  mastery,
  isDiagnostic = false,
}: {
  groups: Array<[string, ProgressAttempt[]]>;
  mastery: Progress["mastery"];
  isDiagnostic?: boolean;
}): JSX.Element {
  return (
    <div className="progress-grid">
      {groups.map(([standardId, attempts]) => {
        const correct = attempts.filter((attempt) => attempt.correct).length;
        const independent = attempts.filter(
          (attempt) => attempt.independent && !attempt.usedHint,
        ).length;
        return (
          <article key={standardId}>
            <strong>{standardId}</strong>
            <span>
              {attempts.length} {isDiagnostic ? "checked" : "practice"}{" "}
              {attempts.length === 1 ? "answer" : "answers"} ·{" "}
              {Math.round((correct / attempts.length) * 100)}% correct
            </span>
            <span>
              {independent} independent · {attempts.length - independent}{" "}
              supported
            </span>
            <b>
              {isDiagnostic
                ? "Diagnostic checked"
                : masteryLabel(
                    mastery.find((item) => item.standardId === standardId)
                      ?.state,
                    attempts,
                  )}
            </b>
          </article>
        );
      })}
    </div>
  );
}

function LessonActivitySection({
  title,
  activity,
}: {
  title: string;
  activity: LessonPlanActivity;
}): JSX.Element {
  return (
    <section className="lesson-activity">
      <h3>
        {title} <span>{activity.minutes} min</span>
      </h3>
      <ol>
        {activity.directions.map((direction) => (
          <li key={direction}>{direction}</li>
        ))}
      </ol>
    </section>
  );
}

function LessonPlanScreen({
  plan,
  onBack,
}: {
  plan: LessonPlanView;
  onBack: () => void;
}): JSX.Element {
  const spokenOverview = `${plan.title}. ${plan.summary}. This lesson has ${plan.days.length} days. Day 1: ${plan.days[0]?.objective ?? ""}`;
  return (
    <section className="learning-question lesson-plan">
      <button className="secondary lesson-back" onClick={onBack}>
        Back to learning
      </button>
      <p className="eyebrow">
        GUIDED LESSON ·{" "}
        {plan.grade === "K" ? "KINDERGARTEN" : `GRADE ${plan.grade}`}{" "}
        {plan.subject.toUpperCase()}
      </p>
      <div className="prompt">
        <h1><ReadAlongText text={plan.title} /></h1>
        <button
          className="speaker-button"
          onClick={() => void speak(spokenOverview, { requested: true })}
          aria-label="Listen to lesson overview"
        >
          🔊
        </button>
      </div>
      <p className="learning-card-note reading-text"><ReadAlongText text={plan.summary} /></p>
      <section
        className="lesson-materials"
        aria-labelledby="lesson-materials-heading"
      >
        <h2 id="lesson-materials-heading">Get ready</h2>
        <ul>
          {plan.materials.map((material) => (
            <li key={material.name}>
              <strong>{material.name}</strong>
              {material.alternatives.length > 0 && (
                <span> Try: {material.alternatives.join(", ")}.</span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="lesson-days-heading">
        <h2 id="lesson-days-heading">Your five-day plan</h2>
        {plan.days.map((day) => (
          <details className="lesson-day" key={day.day} open={day.day === 1}>
            <summary>
              <span>DAY {day.day}</span>
              <strong>{day.title}</strong>
              <small>{day.objective}</small>
            </summary>
            <div className="lesson-day-content">
              <p>
                <strong>Adult setup:</strong> {day.adultSetup.join(" ")}
              </p>
              <p>
                <strong>Book or text idea:</strong> {day.textRecommendation}
              </p>
              <LessonActivitySection title="Warm-up" activity={day.warmUp} />
              <LessonActivitySection
                title="Model it together"
                activity={day.explicitModel}
              />
              <LessonActivitySection
                title="Practice together"
                activity={day.guidedPractice}
              />
              <LessonActivitySection
                title={`Independent practice · ${day.independentPractice.itemCount} questions`}
                activity={day.independentPractice}
              />
              <LessonActivitySection
                title="Try more"
                activity={day.extension}
              />
              <LessonActivitySection
                title="If it feels tricky"
                activity={day.reteach}
              />
              <section className="lesson-activity">
                <h3>Look for</h3>
                <ul>
                  {day.masteryEvidence.map((evidence) => (
                    <li key={evidence}>{evidence}</li>
                  ))}
                </ul>
              </section>
            </div>
          </details>
        ))}
      </section>
      <details className="lesson-accommodations">
        <summary>Accessibility and accommodations</summary>
        <ul>
          {plan.accessibility.accommodationNotes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </details>
      <button className="secondary lesson-back" onClick={onBack}>
        Back to learning
      </button>
    </section>
  );
}

type SubjectDetails = {
  label: string;
  icon: string;
  /** Label for the adult-guided activity that starts from the parent tools. */
  adultActivity: string;
  /** Short note shown above the start buttons. */
  activityNote: string;
};

const SUBJECT_ORDER: readonly LearningSubject[] = [
  "ELA",
  "MATH",
  "SCIENCE",
  "SOCIAL_STUDIES",
  "HEALTH",
  "PHYSICAL_EDUCATION",
  "FINE_ARTS",
  "COMPUTER_SCIENCE",
  "INFORMATION_LITERACY",
];

const SUBJECT_DETAILS: Record<LearningSubject, SubjectDetails> = {
  ELA: {
    label: "Reading & Language",
    icon: "Aa",
    adultActivity: "Adult-scored ELA",
    activityNote:
      "Practice follows a small set of next skills. A diagnostic finds the best place to focus next.",
  },
  MATH: {
    label: "Math",
    icon: "1+2",
    adultActivity: "Hands-on math activity",
    activityNote:
      "Practice follows a small set of next number skills. Hands-on activities with an adult build mathematical reasoning with real objects and drawings.",
  },
  SCIENCE: {
    label: "Science",
    icon: "✦",
    adultActivity: "Science investigation",
    activityNote:
      "Oklahoma science is learned through hands-on investigations with an adult.",
  },
  SOCIAL_STUDIES: {
    label: "Social Studies",
    icon: "⌂",
    adultActivity: "Social studies inquiry",
    activityNote:
      "Oklahoma social studies is learned through conversations, maps, sources, and real-life inquiry with an adult.",
  },
  HEALTH: {
    label: "Health",
    icon: "♥",
    adultActivity: "Health activity",
    activityNote:
      "Oklahoma health is learned through safe, age-appropriate conversations and everyday healthy routines with an adult.",
  },
  PHYSICAL_EDUCATION: {
    label: "Physical Education",
    icon: "↟",
    adultActivity: "Movement activity",
    activityNote:
      "Physical education is guided movement. Choose a clear, safe space and complete each activity with an adult.",
  },
  FINE_ARTS: {
    label: "Fine Arts",
    icon: "✎",
    adultActivity: "Fine arts activity",
    activityNote:
      "Fine arts uses making, performing, noticing, and reflecting across dance, drama, media arts, music, and visual art with an adult.",
  },
  COMPUTER_SCIENCE: {
    label: "Computer Science",
    icon: "⌘",
    adultActivity: "Computer science activity",
    activityNote:
      "Computer science uses safe hands-on and unplugged investigations of data, algorithms, programming, networks, and computing systems with an adult.",
  },
  INFORMATION_LITERACY: {
    label: "Information Literacy",
    icon: "⌕",
    adultActivity: "Information literacy inquiry",
    activityNote:
      "Information literacy uses books, people, libraries, and safe supervised digital tools to ask questions, research, organize ideas, and share learning.",
  },
};

/** Subjects that are taught and scored with an adult rather than practiced on screen. */
const ADULT_OBSERVED_ONLY_SUBJECTS: readonly LearningSubject[] = [
  "SCIENCE",
  "SOCIAL_STUDIES",
  "HEALTH",
  "PHYSICAL_EDUCATION",
  "FINE_ARTS",
  "COMPUTER_SCIENCE",
  "INFORMATION_LITERACY",
];

function LearningDashboard({
  student,
  selectedSubject,
  setSelectedSubject,
  isLoading,
  proctorCode,
  setProctorCode,
  placementGrade,
  setPlacementGrade,
  resumableAssessment,
  resumeAssessment,
  start,
  updatePlacement,
  lessonPlan,
  openLesson,
  scienceScores,
  openScienceStory,
  error,
}: {
  student: StudentSession["student"] | undefined;
  selectedSubject: LearningSubject;
  setSelectedSubject: (subject: LearningSubject) => void;
  isLoading: boolean;
  proctorCode: string;
  setProctorCode: (code: string) => void;
  placementGrade: LearningLevel;
  setPlacementGrade: (grade: LearningLevel) => void;
  resumableAssessment: ResumableLearningSession | null;
  resumeAssessment: () => void;
  start: (purpose: LearningPurpose) => Promise<void>;
  updatePlacement: () => Promise<void>;
  lessonPlan: LessonPlanView | null;
  openLesson: (lessonPlanId: string) => void;
  scienceScores: Readonly<Record<string, ScienceScore>>;
  openScienceStory: (storyId: string) => void;
  error: string | null;
}): JSX.Element {
  const subject = SUBJECT_DETAILS[selectedSubject];
  const isAdultObservedOnly =
    ADULT_OBSERVED_ONLY_SUBJECTS.includes(selectedSubject);
  const selectedLevel =
    student?.curriculumLevels?.[selectedSubject] ?? student?.grade;
  const roadmap = coreCourseRoadmap(
    selectedSubject,
    learningGrade(selectedLevel),
  );
  const savedActivityName =
    resumableAssessment?.mode === "practice" ? "lesson" : "learning check";
  const resumeName =
    resumableAssessment?.mode === "practice"
      ? "lesson"
      : resumableAssessment?.mode === "placement"
        ? "placement"
        : "diagnostic";

  return (
    <section className="learning-dashboard">
      <div className="dash-intro">
        <p className="eyebrow">Oklahoma-aligned learning</p>
        <h1>Ready to learn something new?</h1>
        <p className="dash-lede">
          Choose one subject, then begin a focused activity at your current
          level.
        </p>
      </div>

      <div className="dash-grid">
        <section
          aria-labelledby="subject-heading"
          className="dash-card dash-subjects"
        >
          <div className="section-head">
            <div>
              <p className="learning-step">Step 1</p>
              <h2 id="subject-heading">Choose a subject</h2>
            </div>
            <span className="learning-card-note">
              You can learn at a different level in each subject.
            </span>
          </div>
          <div className="subject-grid">
            {SUBJECT_ORDER.map((subjectId) => {
              const details = SUBJECT_DETAILS[subjectId];
              return (
                <button
                  className="subject-tile"
                  data-subject={subjectId}
                  key={subjectId}
                  onClick={() => setSelectedSubject(subjectId)}
                  aria-pressed={selectedSubject === subjectId}
                >
                  <span aria-hidden="true" className="subject-icon">
                    {details.icon}
                  </span>
                  <span>
                    <span className="subject-name">{details.label}</span>
                    <span className="subject-level">
                      {gradeName(
                        student?.curriculumLevels?.[subjectId] ?? student?.grade,
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <aside aria-labelledby="activity-heading" className="dash-session">
          <p className="learning-step">Step 2</p>
          <h2 id="activity-heading">Start your activity</h2>
          <div className="session-subject">
            <span
              aria-hidden="true"
              className="subject-icon"
              data-subject={selectedSubject}
            >
              {subject.icon}
            </span>
            <span>
              <span className="session-subject-name">{subject.label}</span>
              <span className="session-subject-level">
                {gradeName(selectedLevel)}
              </span>
            </span>
          </div>
          <p className="learning-card-note session-intro">
            {subject.activityNote}
          </p>
          {resumableAssessment && (
            <div className="level-panel" role="status">
              <strong>Your {savedActivityName} is saved</strong>
              <p className="learning-card-note">
                Continue with activity {resumableAssessment.session.position + 1}{" "}
                right where you stopped.
              </p>
              <button disabled={isLoading} onClick={resumeAssessment}>
                Resume {resumeName} <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
          {selectedSubject === "SCIENCE" ? (
            <p className="session-note">
              Pick a science story to read, then play its game. Hands-on
              investigations with a grown-up start from Parent &amp; teacher
              tools.
            </p>
          ) : isAdultObservedOnly ? (
            <p className="session-note">
              Begin this subject from Parent &amp; teacher tools below. It
              needs your verification code.
            </p>
          ) : (
            <>
              <div className="session-actions">
                <button
                  disabled={isLoading}
                  onClick={() => void start("practice")}
                >
                  Start practice
                </button>
                <button
                  className="secondary"
                  disabled={isLoading}
                  onClick={() => void start("diagnostic")}
                >
                  {resumableAssessment
                    ? "Start new diagnostic"
                    : "Start diagnostic"}
                </button>
              </div>
              <p className="session-note">
                The learning check starts with Kindergarten skills and adapts
                through Grade 2. It checks each important skill area more than
                once and asks a few more activities when an answer pattern is
                unclear. You can take a break and continue later.
              </p>
            </>
          )}
        </aside>

        {selectedSubject === "SCIENCE" && (
          <section
            aria-labelledby="science-stories-heading"
            className="dash-card dash-science"
          >
            <p className="learning-step">Science stories</p>
            <h2 id="science-stories-heading">Read a comic, play its game</h2>
            <ScienceStoryShelf scores={scienceScores} onOpen={openScienceStory} />
          </section>
        )}

        {lessonPlan && (
          <section
            aria-labelledby="guided-lesson-heading"
            className="dash-card dash-lesson"
          >
            <p className="learning-step">Guided lesson</p>
            <h2 id="guided-lesson-heading">{lessonPlan.title}</h2>
            <p className="learning-card-note">{lessonPlan.summary}</p>
            <button className="secondary" onClick={() => openLesson(lessonPlan.id)}>
              Open {lessonPlan.days.length}-day lesson
            </button>
          </section>
        )}

        {roadmap && (
          <section
            aria-labelledby="roadmap-heading"
            className="dash-card dash-roadmap"
          >
            <p className="learning-step">Your roadmap</p>
            <h2 id="roadmap-heading">{roadmap.title}</h2>
            <p className="learning-card-note">{roadmap.introduction}</p>
            <ol className="roadmap-list" role="list">
              {roadmap.units.map((unit, index) => (
                <li className="roadmap-unit" key={unit.title}>
                  <span aria-hidden="true" className="unit-num">
                    {index + 1}
                  </span>
                  <span>
                    <span className="unit-title">{unit.title}</span>
                    <span className="unit-focus">{unit.focus}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <details className="adult-tools">
          <summary>
            <span>
              <span className="tools-title">Parent &amp; teacher tools</span>
              <span className="tools-subtitle">
                Placement, proctored checks, and levels
              </span>
            </span>
          </summary>
          <div className="adult-tools-content">
            <p className="learning-card-note">
              These tools require an adult verification code and should be
              completed with the student.
            </p>
            <label>
              Verification code
              <input
                value={proctorCode}
                onChange={(event) => setProctorCode(event.target.value)}
                inputMode="numeric"
                type="password"
                autoComplete="one-time-code"
              />
            </label>
            <div className="tool-actions">
              {!isAdultObservedOnly && (
                <button
                  className="secondary"
                  disabled={isLoading || !proctorCode}
                  onClick={() => void start("placement")}
                >
                  New-student placement
                </button>
              )}
              {!isAdultObservedOnly && (
                <button
                  className="secondary"
                  disabled={isLoading || !proctorCode}
                  onClick={() => void start("proctored")}
                >
                  Proctored check
                </button>
              )}
              <button
                className="secondary"
                disabled={isLoading || !proctorCode}
                onClick={() => void start("adultScored")}
              >
                {subject.adultActivity}
              </button>
            </div>
            <div className="level-panel">
              <h3>Set subject level</h3>
              <div className="level-row">
                <label>
                  Level for {subject.label}
                  <select
                    value={placementGrade}
                    onChange={(event) =>
                      setPlacementGrade(event.target.value as LearningLevel)
                    }
                  >
                    <option value="K">Kindergarten</option>
                    <option value="GRADE_1">Grade 1</option>
                    <option value="GRADE_2">Grade 2</option>
                  </select>
                </label>
                <button
                  className="secondary"
                  disabled={!proctorCode}
                  onClick={() => void updatePlacement()}
                >
                  Save level
                </button>
              </div>
            </div>
          </div>
        </details>
      </div>

      {error && (
        <p className="feedback" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export function LearningApp(): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const [theme, setTheme] = useLearningTheme();
  const [studentSession, setStudentSession] = useState<StudentSession | null>(
    () => loadStudentSession(),
  );
  const student = studentSession?.student;
  const hasAuthenticatedStudent = Boolean(
    studentSession && !studentSession.demo,
  );
  const { pass: gamePass } = useGamePass(
    hasAuthenticatedStudent && student ? student.id : null,
    false,
  );
  // A finished lesson earns one game round.
  const earnGameRound = () => {
    if (hasAuthenticatedStudent && student) updatePass(student.id, earnRound);
  };
  const curriculumSubject = useState<LearningSubject>("ELA");
  const selectedSubject = curriculumSubject[0];
  const setSelectedSubject = curriculumSubject[1];
  const curriculumGrade = learningGrade(
    student?.curriculumLevels?.[selectedSubject] ?? student?.grade,
  );
  const [session, setSession] = useState<SessionView | null>(null);
  const [resumableAssessment, setResumableAssessment] =
    useState<ResumableLearningSession | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState("");
  const [classification, setClassification] = useState<Classification>({});
  const [sequenceAnswer, setSequenceAnswer] = useState<string[]>([]);
  const [adultChecks, setAdultChecks] = useState<string[]>([]);
  const [adultEvidence, setAdultEvidence] = useState("");
  const [usedHint, setUsedHint] = useState(false);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const isAdvancingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [proctorCode, setProctorCode] = useState("");
  const [isSavingLevel, setIsSavingLevel] = useState(false);
  const [levelSavedMessage, setLevelSavedMessage] = useState<string | null>(
    null,
  );
  const [placementGrade, setPlacementGrade] = useState<LearningLevel>("K");
  const [progress, setProgress] = useState<Progress>({
    attempts: [],
    mastery: [],
    skillProgress: [],
    latestDiagnosticPlacement: null,
    latestAssessmentSessionId: null,
  });
  const [lessonPlans, setLessonPlans] = useState<LessonPlanView[]>([]);
  const [scienceScores, setScienceScores] = useState<
    Record<string, ScienceScore>
  >({});
  const scienceRouteMatch = scienceRoute(location.pathname);
  const sciencePage =
    scienceRouteMatch && scienceRouteMatch.part !== "game"
      ? { storyId: scienceRouteMatch.storyId, part: scienceRouteMatch.part }
      : null;
  const requestedSubject = (location.state as { subject?: unknown } | null)
    ?.subject;
  const isQuestion =
    location.pathname === "/learning/practice" ||
    location.pathname === "/learning/diagnostic" ||
    location.pathname === "/learning/placement" ||
    location.pathname === "/learning/proctored" ||
    location.pathname === "/learning/adult-scored";
  const activeLessonId =
    location.pathname.match(/^\/learning\/lessons\/([a-z0-9._-]+)$/)?.[1] ??
    null;
  const activeLessonPlan = activeLessonId
    ? (lessonPlans.find((plan) => plan.id === activeLessonId) ?? null)
    : null;
  const selectedLessonPlan =
    lessonPlans.find(
      (plan) =>
        plan.grade === curriculumGrade &&
        plan.subject === selectedSubject.toLowerCase(),
    ) ?? null;
  const sorting = classificationData(session);
  const sequence = sequenceData(session);
  const choices = session?.question.interaction.choices ?? [];
  const hasPhonemeChoices = isPhonemeChoiceQuestion(session, choices);
  const adultChecklist = session?.question.interaction.adultChecklist ?? [];
  const adultObservationNotes = progress.attempts.flatMap((attempt) => {
    const note =
      attempt.purpose === "adultScored"
        ? adultEvidenceNote(attempt.submittedAnswer)
        : null;
    return note ? [{ standardId: attempt.primaryStandardId, note }] : [];
  });
  const latestDiagnosticProgress = groupAttempts(
    progress.attempts.filter(
      (attempt) => attempt.sessionId === progress.latestAssessmentSessionId,
    ),
  );
  const practiceProgress = groupAttempts(
    progress.attempts.filter(
      (attempt) =>
        attempt.purpose !== "diagnostic" && attempt.purpose !== "placement",
    ),
  );
  const canSubmit = sorting
    ? sorting.items.every((item) => Boolean(classification[item]))
    : sequence
      ? sequenceAnswer.length === sequence.length
      : Boolean(selectedAnswer);
  const completedDiagnosticQuestions = session
    ? Math.min(session.position + (result ? 1 : 0), session.length)
    : 0;

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => {
    if (!isQuestion || !hasAuthenticatedStudent) return;
    let isActive = true;
    setIsLoadingSession(true);
    void learningApplication
      .restore()
      .then((restored) => {
        if (isActive) setSession(restored);
      })
      .catch((reason) => {
        if (isActive)
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to restore your learning session.",
          );
      })
      .finally(() => {
        if (isActive) setIsLoadingSession(false);
      });
    return () => {
      isActive = false;
    };
  }, [hasAuthenticatedStudent, isQuestion]);
  useEffect(() => {
    if (location.pathname !== "/learning" || !hasAuthenticatedStudent) return;
    let isActive = true;
    void learningApplication.resumableSession().then((saved) => {
      if (!isActive) return;
      setResumableAssessment(saved);
      if (saved?.subject && requestedSubject !== "SCIENCE")
        setSelectedSubject(saved.subject);
    });
    return () => {
      isActive = false;
    };
  }, [
    hasAuthenticatedStudent,
    location.pathname,
    requestedSubject,
    setSelectedSubject,
  ]);
  // "More science stories" comes back to Learning with Science picked.
  useEffect(() => {
    if (location.pathname === "/learning" && requestedSubject === "SCIENCE")
      setSelectedSubject("SCIENCE");
  }, [location.pathname, requestedSubject, setSelectedSubject]);
  useEffect(() => {
    if (
      !hasAuthenticatedStudent ||
      (location.pathname !== "/learning" &&
        location.pathname !== "/learning/progress")
    )
      return;
    let isActive = true;
    loadScienceScores()
      .then((scores) => {
        if (isActive) setScienceScores(scores);
      })
      .catch(() => {
        /* Story stars wait until scores can load. */
      });
    return () => {
      isActive = false;
    };
  }, [hasAuthenticatedStudent, location.pathname]);
  useEffect(() => {
    if (location.pathname === "/learning/progress" && hasAuthenticatedStudent) {
      void learningApplication
        .progress()
        .then(setProgress)
        .catch(() => setError("Progress is temporarily unavailable."));
    }
  }, [hasAuthenticatedStudent, location.pathname]);
  useEffect(() => {
    if (!hasAuthenticatedStudent) return;
    let isActive = true;
    void learningApplication
      .lessonPlans()
      .then((plans) => {
        if (isActive) setLessonPlans(plans);
      })
      .catch(() => {
        if (isActive)
          setError("Guided lesson plans are temporarily unavailable.");
      });
    return () => {
      isActive = false;
    };
  }, [hasAuthenticatedStudent]);

  const resetQuestionState = () => {
    isAdvancingRef.current = false;
    setIsAdvancing(false);
    setSelectedAnswer("");
    setClassification({});
    setSequenceAnswer([]);
    setAdultChecks([]);
    setAdultEvidence("");
    setUsedHint(false);
    setResult(null);
    setIsListening(false);
  };
  const start = async (
    purpose:
      | "practice"
      | "diagnostic"
      | "placement"
      | "proctored"
      | "adultScored",
  ) => {
    try {
      setIsLoadingSession(true);
      const next = await learningApplication.start(
        purpose,
        purpose === "proctored" ||
          purpose === "adultScored" ||
          purpose === "placement"
          ? proctorCode
          : undefined,
        curriculumGrade,
        selectedSubject,
      );
      setSession(next);
      setResumableAssessment(null);
      resetQuestionState();
      setError(null);
      navigate(
        purpose === "adultScored"
          ? "/learning/adult-scored"
          : `/learning/${purpose}`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to start learning.",
      );
    } finally {
      setIsLoadingSession(false);
    }
  };
  const submit = async (
    submittedAnswer: unknown = sorting
      ? classification
      : sequence
        ? sequenceAnswer
        : selectedAnswer,
  ) => {
    if (!session) return;
    try {
      setError(null);
      setResult(
        await learningApplication.submit(
          session.sessionId,
          submittedAnswer,
          usedHint,
        ),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to save your answer.",
      );
    }
  };
  const listenForAnswer = () => {
    const recognitionWindow = window as typeof window & {
      SpeechRecognition?: BrowserRecognitionConstructor;
      webkitSpeechRecognition?: BrowserRecognitionConstructor;
    };
    const SpeechRecognition =
      recognitionWindow.SpeechRecognition ??
      recognitionWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Voice answers are not available in this browser.");
      return;
    }
    stopSpeaking();
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      setIsListening(false);
      if (transcript) void submit(answerFromTranscript(transcript, choices));
    };
    recognition.onerror = () => {
      setIsListening(false);
      setError("I could not hear that. Please try the microphone again.");
    };
    recognition.onend = () => setIsListening(false);
    setError(null);
    setIsListening(true);
    recognition.start();
  };
  const advance = async () => {
    if (!session || isAdvancingRef.current) return;
    isAdvancingRef.current = true;
    setIsAdvancing(true);
    try {
      setError(null);
      stopSpeaking();
      const next = await learningApplication.next(session.sessionId);
      if (!next) {
        earnGameRound();
        navigate("/learning/progress");
        return;
      }
      setSession(next);
      resetQuestionState();
    } catch (reason) {
      isAdvancingRef.current = false;
      setIsAdvancing(false);
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to continue your learning session.",
      );
    }
  };
  const resumeAssessmentSession = () => {
    if (!resumableAssessment) return;
    stopSpeaking();
    setSession(resumableAssessment.session);
    setSelectedSubject(resumableAssessment.subject ?? selectedSubject);
    resetQuestionState();
    setError(null);
    navigate(`/learning/${resumableAssessment.mode}`);
  };
  const takeBreak = async () => {
    if (!session) return;
    stopSpeaking();
    try {
      await learningApplication.pause(session);
      navigate("/learning");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Your progress is not saved yet. Please try again.",
      );
    }
  };
  useEffect(() => {
    const canAutoAdvance = Boolean(
      !session?.activity &&
      result &&
      !result.complete &&
      !result.retry &&
      !result.placement,
    );
    if (!canAutoAdvance) return;
    const timeoutId = window.setTimeout(() => {
      void advance();
    }, CORRECT_ANSWER_ADVANCE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [result, session?.question.id]);
  const choosePhoneme = (choice: string) => {
    stopSpeaking();
    void submit(choice);
  };
  const completeLessonActivityAndAdvance = async (): Promise<void> => {
    if (!session?.activity) return;
    try {
      setIsAdvancing(true);
      const completion = await learningApplication.completeActivity(
        session.sessionId,
        session.activity.instanceId,
      );
      if (completion.complete) {
        earnGameRound();
        navigate("/learning/progress");
        return;
      }
      await advance();
    } catch (reason) {
      isAdvancingRef.current = false;
      setIsAdvancing(false);
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to save this lesson step.",
      );
    }
  };
  const requestLessonHint = async (
    level?: LessonSupportLevel,
  ): Promise<HintResult> => {
    if (!session?.activity)
      throw new Error("This lesson step is no longer active.");
    const hint = await learningApplication.hint(
      session.sessionId,
      session.activity.instanceId,
      level,
    );
    setSession((current) =>
      current?.activity
        ? {
            ...current,
            activity: {
              ...current.activity,
              highestSupport: hint.highestSupport,
              evidenceMode: hint.evidenceMode,
            },
          }
        : current,
    );
    return hint;
  };
  const openLesson = (lessonPlanId: string) => {
    stopSpeaking();
    setError(null);
    navigate(`/learning/lessons/${lessonPlanId}`);
  };
  const returnToLearning = () => {
    stopSpeaking();
    navigate("/learning");
  };
  const scoreAdult = async (demonstrated: boolean) => {
    if (!session) return;
    try {
      setError(null);
      setResult(
        await learningApplication.scoreAdult(
          session.sessionId,
          demonstrated,
          adultEvidence,
        ),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to save the adult score.",
      );
    }
  };
  const saveSubjectLevel = async (
    subject: LearningSubject,
    level: LearningLevel,
  ) => {
    if (!studentSession || studentSession.demo) return;
    try {
      setError(null);
      setIsSavingLevel(true);
      setLevelSavedMessage(null);
      const updated = await learningApplication.updateSubjectLevel(
        subject,
        level,
        proctorCode,
      );
      const next = {
        ...studentSession,
        student: {
          ...studentSession.student,
          ...updated,
          subjects: updated.subjects as StudentSession["student"]["subjects"],
          curriculumLevels: updated.curriculumLevels,
        },
      };
      saveStudentSession(next);
      setStudentSession(next);
      setLevelSavedMessage(
        `${SUBJECT_DETAILS[subject].label} is now set to ${placementGradeName(level)}.`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to update this subject level.",
      );
    } finally {
      setIsSavingLevel(false);
    }
  };
  const updatePlacement = () =>
    saveSubjectLevel(selectedSubject, placementGrade);
  const levelControl: LevelControl | undefined = hasAuthenticatedStudent
    ? {
        currentLevelFor: (subject) =>
          student?.curriculumLevels?.[subject] ?? student?.grade,
        verificationCode: proctorCode,
        setVerificationCode: setProctorCode,
        apply: saveSubjectLevel,
        isSaving: isSavingLevel,
        savedMessage: levelSavedMessage,
      }
    : undefined;

  if (!hasAuthenticatedStudent)
    return (
      <main className="learning-app" data-theme={theme}>
        <section className="learning-shell">
          <section className="learning-empty-state">
            <p className="eyebrow">STUDENT LOGIN REQUIRED</p>
            <h1>Sign in to start Learning</h1>
            <p>
              Your answers, skill progress, and scheduled reviews need a student
              account so they stay with the right learner.
            </p>
            <div className="actions">
              <button
                onClick={() => {
                  stopSpeaking();
                  clearStudentSession();
                  navigate("/lessons");
                }}
              >
                Sign in or create a student
              </button>
              <button className="secondary" onClick={() => navigate("/")}>
                Back to main menu
              </button>
            </div>
          </section>
        </section>
      </main>
    );

  if (activeLessonPlan)
    return <GuidedLessonPlayer plan={activeLessonPlan} onExit={returnToLearning} />;

  return (
    <main className="learning-app" data-theme={sciencePage ? "lab" : theme}>
      <ReadingRuler />
      <section className="learning-shell">
        <header className="learning-topbar">
          <button
            className="learning-home-button"
            onClick={() => navigate("/")}
          >
            <span aria-hidden="true">←</span> Home
          </button>
          <div className="topbar-tools">
            {!sciencePage && <ThemePicker theme={theme} onChange={setTheme} />}
            <ReadAloudToggle />
            <EasyReadingToggle />
          </div>
          <nav aria-label="Learning navigation">
            <button
              className="learning-nav-button"
              aria-current={location.pathname === "/learning" ? "page" : undefined}
              onClick={() => navigate("/learning")}
            >
              Learning
            </button>
            <button
              className="learning-nav-button"
              aria-current={
                location.pathname === "/learning/progress" ? "page" : undefined
              }
              onClick={() => navigate("/learning/progress")}
            >
              Progress
            </button>
          </nav>
        </header>
        {gamePass.savedRounds > 0 &&
          (location.pathname === "/learning" ||
            location.pathname === "/learning/progress") && (
            <section className="earned-round" role="status">
              <span className="earned-round-icon" aria-hidden="true">
                🎮
              </span>
              <p>
                <strong>You earned a game round!</strong>{" "}
                {gamePass.savedRounds > 1
                  ? `You have ${gamePass.savedRounds} rounds ready.`
                  : "Pick a game to play."}
              </p>
              <button onClick={() => navigate("/games")}>Choose a game</button>
            </section>
          )}
        {location.pathname === "/learning" && (
          <LearningDashboard
            student={student}
            selectedSubject={selectedSubject}
            setSelectedSubject={setSelectedSubject}
            isLoading={isLoadingSession}
            proctorCode={proctorCode}
            setProctorCode={setProctorCode}
            placementGrade={placementGrade}
            setPlacementGrade={setPlacementGrade}
            resumableAssessment={resumableAssessment}
            resumeAssessment={resumeAssessmentSession}
            start={start}
            updatePlacement={updatePlacement}
            lessonPlan={selectedLessonPlan}
            openLesson={openLesson}
            scienceScores={scienceScores}
            openScienceStory={(storyId) =>
              navigate(`/learning/science/${storyId}`)
            }
            error={error}
          />
        )}
        {sciencePage && (
          <ScienceStoryLesson
            key={`${sciencePage.storyId}-${sciencePage.part}`}
            storyId={sciencePage.storyId}
            part={sciencePage.part}
            routeState={location.state}
            onEarnRound={earnGameRound}
          />
        )}
        {activeLessonPlan && (
          <LessonPlanScreen plan={activeLessonPlan} onBack={returnToLearning} />
        )}
        {activeLessonId && !activeLessonPlan && (
          <section className="learning-empty-state">
            <h1>Guided lesson unavailable</h1>
            <p className="feedback">
              This lesson is not available for your account right now. Return to
              Learning and try again.
            </p>
            <button className="secondary" onClick={returnToLearning}>
              Back to learning
            </button>
          </section>
        )}
        {isQuestion && isLoadingSession && !session && (
          <p className="feedback">Loading your learning session…</p>
        )}
        {isQuestion && !isLoadingSession && !session && (
          <section className="learning-empty-state">
            <h1>Choose a learning activity</h1>
            <p className="feedback">
              {error ??
                "This session is no longer available. Start a new one to continue."}
            </p>
            <div className="actions">
              <button
                onClick={() =>
                  void start(
                    location.pathname.endsWith("diagnostic")
                      ? "diagnostic"
                      : "practice",
                  )
                }
              >
                Start new session
              </button>
              <Link className="secondary" to="/learning">
                Back to learning
              </Link>
            </div>
          </section>
        )}
        {isQuestion && session?.activity && (
          <>
            {result?.correct && result.celebrate && (
              <CorrectAnswerConfetti burstKey={session.activity.instanceId} />
            )}
            <KindergartenLessonActivity
              activity={session.activity}
              position={session.position}
              length={session.length}
              result={result}
              isBusy={isAdvancing}
              onSubmit={async (answer) => {
                await submit(answer);
              }}
              onCompleteAndNext={completeLessonActivityAndAdvance}
              onNext={async () => {
                await advance();
              }}
              onHint={requestLessonHint}
              onTakeBreak={takeBreak}
            />
            {error && (
              <p className="feedback" role="alert">
                {error}
              </p>
            )}
          </>
        )}
        {isQuestion && session && !session.activity && (
          <section className="learning-question">
            {result?.correct && (
              <CorrectAnswerConfetti burstKey={session.question.id} />
            )}
            <p className="eyebrow">
              {location.pathname === "/learning/adult-scored"
                ? selectedSubject === "MATH"
                  ? "HANDS-ON MATH ACTIVITY"
                  : selectedSubject === "SCIENCE"
                    ? "SCIENCE INVESTIGATION"
                    : selectedSubject === "SOCIAL_STUDIES"
                      ? "SOCIAL STUDIES INQUIRY"
                      : selectedSubject === "HEALTH"
                        ? "HEALTH ACTIVITY"
                        : selectedSubject === "PHYSICAL_EDUCATION"
                          ? "MOVEMENT ACTIVITY"
                          : selectedSubject === "FINE_ARTS"
                            ? "FINE ARTS ACTIVITY"
                            : selectedSubject === "COMPUTER_SCIENCE"
                              ? "COMPUTER SCIENCE ACTIVITY"
                              : selectedSubject === "INFORMATION_LITERACY"
                                ? "INFORMATION LITERACY INQUIRY"
                                : "ADULT-SCORED ELA CHECK"
                : session.assessmentStage
                  ? location.pathname === "/learning/diagnostic"
                    ? `${placementGradeName(session.assessmentStage.grade).toUpperCase()} LEARNING CHECK · ${completedDiagnosticQuestions} / ${session.length} COMPLETED`
                    : `${placementGradeName(session.assessmentStage.grade).toUpperCase()} LEARNING CHECK · ACTIVITY ${session.position + 1}`
                  : `QUESTION ${session.position + 1} OF ${session.length}`}
            </p>
            {session.assessmentStage && !result && (
              <button className="secondary" onClick={() => void takeBreak()}>
                Take a break
              </button>
            )}
            <QuestionPrompt
              text={session.question.prompt.text}
              speakerLabel="Replay question"
              onSpeak={() =>
                void speak(
                  session.question.accessibility.spokenPrompt ??
                    session.question.prompt.text,
                  { requested: true, context: choices.map((choice) => choice.label).join(" ") },
                )
              }
              className="prompt"
              between={
                session.question.interaction.visual && (
                  <div
                    className="learning-visual"
                    role="img"
                    aria-label={`${session.question.interaction.visual.count} stars`}
                  >
                    {session.question.interaction.visual.count > 0 ? (
                      "★".repeat(session.question.interaction.visual.count)
                    ) : (
                      <span className="empty-visual">No stars</span>
                    )}
                  </div>
                )
              }
            />
            {session.question.prompt.instructions && (
              <p className="question-instructions">
                {session.question.prompt.instructions}
              </p>
            )}
            {session.question.interaction.learningTip &&
              !result &&
              location.pathname !== "/learning/adult-scored" && (
                <details
                  className="learning-tip"
                  onToggle={(event) => {
                    if (event.currentTarget.open) setUsedHint(true);
                  }}
                >
                  <summary>Need a hint?</summary>
                  <p>{session.question.interaction.learningTip}</p>
                </details>
              )}
            {location.pathname === "/learning/adult-scored" && !result ? (
              <section className="adult-score">
                <p>
                  Adult: observe the student complete this activity, then record
                  the result.
                </p>
                {adultChecklist.length > 0 && (
                  <fieldset className="adult-checklist">
                    <legend>Before recording a result, check each item.</legend>
                    {adultChecklist.map((item, index) => (
                      <label className="check" key={item}>
                        <input
                          type="checkbox"
                          checked={adultChecks.includes(String(index))}
                          onChange={() =>
                            setAdultChecks((current) =>
                              current.includes(String(index))
                                ? current.filter(
                                    (value) => value !== String(index),
                                  )
                                : [...current, String(index)],
                            )
                          }
                        />{" "}
                        {item}
                      </label>
                    ))}
                  </fieldset>
                )}
                <label className="adult-evidence-label">
                  Observation note <span>(optional)</span>
                  <textarea
                    value={adultEvidence}
                    onChange={(event) => setAdultEvidence(event.target.value)}
                    maxLength={1000}
                    placeholder="What did the student show, say, make, read, or write?"
                  />
                </label>
                <div className="actions">
                  <button
                    disabled={
                      adultChecklist.length > 0 &&
                      adultChecks.length !== adultChecklist.length
                    }
                    onClick={() => void scoreAdult(true)}
                  >
                    Skill demonstrated
                  </button>
                  <button
                    className="secondary"
                    onClick={() => void scoreAdult(false)}
                  >
                    Keep practicing
                  </button>
                </div>
              </section>
            ) : sorting ? (
              <section
                className="classification-answer"
                aria-label="Letter sorting activity"
              >
                {sorting.items.map((item) => (
                  <div className="classification-item" key={item}>
                    <strong>{item}</strong>
                    <div>
                      {sorting.categories.map((category) => (
                        <button
                          aria-pressed={classification[item] === category}
                          className={
                            classification[item] === category
                              ? "selected"
                              : "secondary"
                          }
                          disabled={Boolean(result)}
                          key={category}
                          onClick={() =>
                            setClassification((current) => ({
                              ...current,
                              [item]: category,
                            }))
                          }
                        >
                          {category}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            ) : sequence ? (
              <section
                className="sequence-answer"
                aria-label="Number ordering activity"
              >
                <div className="answer-options">
                  {sequence.map((item) => {
                    const position = sequenceAnswer.indexOf(item);
                    return (
                      <button
                        className={position >= 0 ? "selected" : "secondary"}
                        disabled={Boolean(result) || position >= 0}
                        key={item}
                        onClick={() =>
                          setSequenceAnswer((current) => [...current, item])
                        }
                      >
                        {position >= 0 ? `${position + 1}. ${item}` : item}
                      </button>
                    );
                  })}
                </div>
                {sequenceAnswer.length > 0 && !result && (
                  <button
                    className="secondary"
                    onClick={() =>
                      setSequenceAnswer((current) => current.slice(0, -1))
                    }
                  >
                    Undo last
                  </button>
                )}
              </section>
            ) : hasPhonemeChoices ? (
              <section
                className="phoneme-choice-answer"
                aria-label="Sound answer choices"
              >
                <p>Listen to each sound, then choose one.</p>
                <div>
                  {choices.map((choice) => (
                    <button
                      className="phoneme-choice-button"
                      disabled={Boolean(result)}
                      key={choice.id}
                      onPointerEnter={() =>
                        void speak(phonemeChoiceAudio(choice.label), { requested: true, context: session?.question.prompt.text })
                      }
                      onFocus={() =>
                        void speak(phonemeChoiceAudio(choice.label), { requested: true, context: session?.question.prompt.text })
                      }
                      onClick={() => choosePhoneme(choice.label)}
                      aria-label={`Choose ${choice.label}`}
                    >
                      <span aria-hidden="true">🔊</span>
                      <strong aria-hidden="true">{choice.label}</strong>
                    </button>
                  ))}
                </div>
                {!result && (
                  <button
                    className="secondary microphone-fallback"
                    disabled={isListening}
                    onClick={listenForAnswer}
                  >
                    {isListening ? "LISTENING…" : "🎙️ SAY IT"}
                  </button>
                )}
              </section>
            ) : (
              <section className="choice-answer" aria-label="Answer choices">
                <div className="answer-options">
                  {choices.map((choice) => (
                    <button
                      aria-pressed={selectedAnswer === choice.label}
                      className={
                        selectedAnswer === choice.label
                          ? "selected"
                          : "secondary"
                      }
                      disabled={Boolean(result)}
                      onClick={() => setSelectedAnswer(choice.label)}
                      key={choice.id}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
                {!result && (
                  <button
                    className="secondary microphone-fallback"
                    disabled={isListening}
                    onClick={listenForAnswer}
                  >
                    {isListening ? "LISTENING…" : "🎙️ SAY ANSWER"}
                  </button>
                )}
              </section>
            )}
            {!result &&
              !hasPhonemeChoices &&
              location.pathname !== "/learning/adult-scored" && (
                <button disabled={!canSubmit} onClick={() => void submit()}>
                  Check answer
                </button>
              )}
            {result && (
              <>
                <p className={result.correct ? "feedback correct" : "feedback"}>
                  <ReadAlongText text={result.explanation} />
                </p>
                {result.placement && (
                  <PlacementSummary
                    placement={result.placement}
                    levelControl={levelControl}
                    title={
                      location.pathname === "/learning/placement"
                        ? "Placement complete"
                        : "Diagnostic complete"
                    }
                  />
                )}
                {!result.complete && !result.retry && !result.placement ? (
                  <button
                    className="learning-continue-button"
                    data-auto-advance="true"
                    disabled={isAdvancing}
                    onClick={() => void advance()}
                    aria-label="Continue to the next activity"
                  >
                    <span>Continue</span>
                    <span className="continue-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                ) : (
                  <button disabled={isAdvancing} onClick={() => void advance()}>
                    {result.complete && result.placement
                      ? "View skills progress"
                      : result.complete
                        ? "Finish session"
                        : "Try another one"}
                  </button>
                )}
              </>
            )}
            {error && <p className="feedback">{error}</p>}
          </section>
        )}
        {location.pathname === "/learning/progress" && (
          <section className="learning-progress">
            <p className="eyebrow">LEARNING PROGRESS</p>
            <h1>Your skills</h1>
            <p className="learning-card-note">
              Your latest diagnostic is kept separate from earlier practice so
              its results are clear.
            </p>
            <section
              aria-labelledby="science-progress-heading"
              className="science-progress"
            >
              <h2 id="science-progress-heading">Science stories</h2>
              <div className="progress-grid">
                {SCIENCE_STORIES.map((story) => {
                  const best = scienceScores[story.id];
                  return (
                    <article key={story.id}>
                      <strong>{story.title}</strong>
                      <span>{story.game.title} game</span>
                      <b>
                        {best
                          ? `${"★".repeat(scoreStars(best))}${"☆".repeat(3 - scoreStars(best))} best ${best.correct} of ${best.total}`
                          : "not played yet"}
                      </b>
                    </article>
                  );
                })}
              </div>
            </section>
            {progress.skillProgress.length > 0 && (
              <section aria-labelledby="foundational-skills-heading">
                <h2 id="foundational-skills-heading">
                  Foundational reading path
                </h2>
                <div className="progress-grid">
                  {progress.skillProgress.map((skill) => (
                    <article key={skill.skillId}>
                      <strong>{skill.skillName}</strong>
                      <span>{skill.domain}</span>
                      <b>{skill.state.toLowerCase().split("_").join(" ")}</b>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {(progress.latestDiagnosticPlacements?.length
              ? progress.latestDiagnosticPlacements
              : progress.latestDiagnosticPlacement
                ? [progress.latestDiagnosticPlacement]
                : []
            ).map((placement) => (
              <PlacementSummary
                key={`${placement.subject ?? ""}:${placement.grouping}`}
                placement={placement}
                levelControl={levelControl}
                title="Latest diagnostic"
              />
            ))}
            {latestDiagnosticProgress.length > 0 && (
              <section aria-labelledby="diagnostic-skills-heading">
                <h2 id="diagnostic-skills-heading">Latest diagnostic skills</h2>
                <SkillProgressCards
                  groups={latestDiagnosticProgress}
                  mastery={progress.mastery}
                  isDiagnostic
                />
              </section>
            )}
            {practiceProgress.length > 0 && (
              <section aria-labelledby="practice-progress-heading">
                <h2 id="practice-progress-heading">
                  Ongoing practice progress
                </h2>
                <SkillProgressCards
                  groups={practiceProgress}
                  mastery={progress.mastery}
                />
              </section>
            )}
            {!progress.attempts.length && (
              <p>
                Start a practice or diagnostic session to see learning activity
                here.
              </p>
            )}
            {latestDiagnosticProgress.length > 0 && (
              <p className="learning-card-note mt-5">
                A diagnostic records what was checked and recommends where to
                begin. Skills move into Learning and Mastered states through
                practice or a verified check.
              </p>
            )}
            {adultObservationNotes.length > 0 && (
              <section className="adult-observation-notes">
                <h2>Adult observation notes</h2>
                <ul>
                  {adultObservationNotes.map((observation, index) => (
                    <li key={`${observation.standardId}-${index}`}>
                      <strong>{observation.standardId}</strong>
                      <span>{observation.note}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
