import Phaser from "phaser";
import { useEffect, useRef } from "react";

import { isReadAloudOn } from "../quiz/readAloud";
import { isEasyReadingOn } from "../quiz/readingSupport";
import { speak, stopSpeaking } from "../quiz/speech";
import starshipWindowUrl from "./assets/guided-lesson-starship-window.png";
import type { LessonPlanActivity, LessonPlanView } from "./learningApplication";

type GuidedLessonStep = { title: string; minutes?: number; directions: string[] };
type GuidedLessonSceneOptions = { plan: LessonPlanView };

const sceneKey = "LearningGuidedLessonScene";

/** Colours and fonts for the lesson panel. Easy reading puts dark, spaced-out Lexend text on a solid cream panel. */
const STARSHIP_LOOK = {
  panelFill: 0x09152b, panelAlpha: 0.84, panelLine: 0xa7d9ff,
  label: "#8bd7ff", title: "#ffffff", count: "#ffe39a", countNote: "#b8cce6", stepTitle: "#8ff1d4", body: "#f5f8ff",
  displayFont: "Arial Rounded MT Bold, Trebuchet MS, sans-serif", bodyFont: "Trebuchet MS, sans-serif",
  bodyScale: 1, letterSpacing: 0, lineSpacing: 8,
};
const EASY_READING_LOOK: typeof STARSHIP_LOOK = {
  panelFill: 0xfbf5e6, panelAlpha: 1, panelLine: 0x22264b,
  label: "#0b5c8a", title: "#22264b", count: "#7a4a00", countNote: "#3f4470", stepTitle: "#3d1d94", body: "#22264b",
  displayFont: "Lexend Variable, Lexend, Trebuchet MS, sans-serif", bodyFont: "Lexend Variable, Lexend, Trebuchet MS, sans-serif",
  bodyScale: 1.15, letterSpacing: 1.2, lineSpacing: 14,
};
const backgroundKey = "guided-lesson-starship-window";

function activityStep(title: string, activity: LessonPlanActivity): GuidedLessonStep {
  return { title, minutes: activity.minutes, directions: activity.directions };
}

export function guidedLessonSteps(plan: LessonPlanView): GuidedLessonStep[] {
  const day = plan.days[0];
  if (!day) return [];
  return [
    activityStep("Warm up", day.warmUp),
    activityStep("Watch the model", day.explicitModel),
    activityStep("Practice together", day.guidedPractice),
    activityStep("Try it on your own", day.independentPractice),
    activityStep("Keep exploring", day.extension),
    activityStep("Try a different way", day.reteach),
    { title: "What to look for", directions: day.masteryEvidence },
  ];
}

class GuidedLessonScene extends Phaser.Scene {
  private readonly plan: LessonPlanView;
  private readonly steps: GuidedLessonStep[];
  private stepIndex = 0;
  private isGetReadyOpen = true;
  private isNarrating = false;

  constructor({ plan }: GuidedLessonSceneOptions) {
    super(sceneKey);
    this.plan = plan;
    this.steps = guidedLessonSteps(plan);
  }

  preload(): void {
    this.load.image(backgroundKey, starshipWindowUrl);
  }

  create(): void {
    this.scale.on(Phaser.Scale.Events.RESIZE, this.render, this);
    this.input.keyboard?.on("keydown-LEFT", () => this.previousStep());
    this.input.keyboard?.on("keydown-RIGHT", () => this.nextStep());
    this.input.keyboard?.on("keydown-SPACE", () => this.toggleNarration());
    this.input.keyboard?.on("keydown-R", () => this.playNarration());
    this.input.keyboard?.on("keydown-B", () => this.toggleGetReady());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => stopSpeaking());
    this.ready();
  }

  private ready(): void {
    this.render();
    // Canvas text only uses a web font once it has loaded, so draw again when Lexend is ready.
    if (isEasyReadingOn() && document.fonts) void document.fonts.load('400 20px "Lexend Variable"').then(() => { if (this.sys.isActive()) this.render(); }, () => undefined);
  }

  private render(): void {
    this.children.removeAll(true);
    const { width, height } = this.scale;
    const panelWidth = Math.min(width * 0.69, 850);
    const panelHeight = Math.min(height * 0.56, 520);
    const panelX = width / 2 - panelWidth / 2;
    const panelY = Math.max(height * 0.16, (height - panelHeight) / 2);
    const step = this.steps[this.stepIndex];
    const day = this.plan.days[0];
    const look = isEasyReadingOn() ? EASY_READING_LOOK : STARSHIP_LOOK;

    this.add.image(width / 2, height / 2, backgroundKey).setDisplaySize(width, height);
    const panel = this.add.graphics();
    panel.fillStyle(look.panelFill, look.panelAlpha).fillRoundedRect(panelX, panelY, panelWidth, panelHeight, 28);
    panel.lineStyle(look.panelAlpha === 1 ? 3 : 2, look.panelLine, look.panelAlpha === 1 ? 1 : 0.58).strokeRoundedRect(panelX, panelY, panelWidth, panelHeight, 28);
    this.add.text(panelX + 36, panelY + 28, `DAY 1 · ${this.plan.subject.toUpperCase()}`, { fontFamily: look.displayFont, fontSize: "16px", color: look.label, letterSpacing: 1.6 });
    this.add.text(panelX + 36, panelY + 58, day?.title ?? this.plan.title, { fontFamily: look.displayFont, fontSize: `${Math.min(34, Math.max(22, width * 0.027))}px`, color: look.title, letterSpacing: look.letterSpacing, wordWrap: { width: panelWidth - 160 } });
    this.add.text(panelX + panelWidth - 38, panelY + 30, `${this.stepIndex} / ${Math.max(this.steps.length - this.stepIndex, 0)}`, { fontFamily: look.displayFont, fontSize: "18px", color: look.count }).setOrigin(1, 0);
    this.add.text(panelX + panelWidth - 38, panelY + 54, "COMPLETED / REMAINING", { fontFamily: look.bodyFont, fontSize: "10px", color: look.countNote, letterSpacing: 0.7 }).setOrigin(1, 0);
    if (step) {
      this.add.text(panelX + 36, panelY + 132, step.minutes ? `${step.title} · ${step.minutes} min` : step.title, { fontFamily: look.displayFont, fontSize: "22px", color: look.stepTitle, letterSpacing: look.letterSpacing });
      this.add.text(panelX + 38, panelY + 178, step.directions.map((direction) => `• ${direction}`).join("\n\n"), { fontFamily: look.bodyFont, fontSize: `${Math.round(Math.min(24, Math.max(18, width * 0.019)) * look.bodyScale)}px`, color: look.body, letterSpacing: look.letterSpacing, lineSpacing: look.lineSpacing, wordWrap: { width: Math.min(panelWidth - 76, 760) } });
    }
    this.addButton(panelX + 36, panelY + panelHeight - 68, 62, 42, "↺", () => this.playNarration());
    this.addButton(panelX + 108, panelY + panelHeight - 68, 98, 42, this.isNarrating ? "PAUSE" : "PLAY", () => this.toggleNarration());
    this.addBookButton(panelX + panelWidth - 62, panelY + panelHeight - 60);
    this.addArrow(panelX - 54, panelY + panelHeight / 2, "‹", this.stepIndex > 0, () => this.previousStep());
    this.addArrow(panelX + panelWidth + 54, panelY + panelHeight / 2, "›", this.stepIndex < this.steps.length - 1, () => this.nextStep());
    if (this.isGetReadyOpen) this.renderGetReady(panelX, panelY, panelWidth, panelHeight, day);
  }

  private renderGetReady(panelX: number, panelY: number, panelWidth: number, panelHeight: number, day: LessonPlanView["days"][number] | undefined): void {
    const boxWidth = Math.min(panelWidth * 0.84, 690);
    const boxHeight = Math.min(panelHeight * 0.7, 390);
    const boxX = panelX + (panelWidth - boxWidth) / 2;
    const boxY = panelY + (panelHeight - boxHeight) / 2;
    const box = this.add.graphics();
    box.fillStyle(0x102c52, 0.97).fillRoundedRect(boxX, boxY, boxWidth, boxHeight, 22);
    box.lineStyle(2, 0xffdc80, 0.9).strokeRoundedRect(boxX, boxY, boxWidth, boxHeight, 22);
    this.add.text(boxX + 28, boxY + 26, "Get ready", { fontFamily: "Arial Rounded MT Bold, Trebuchet MS, sans-serif", fontSize: "28px", color: "#ffe39a" });
    const materials = this.plan.materials.map((material) => `• ${material.name}`).join("\n");
    const setup = day?.adultSetup.map((item) => `• ${item}`).join("\n") ?? "";
    this.add.text(boxX + 30, boxY + 76, `You will need\n${materials}\n\nSet up\n${setup}`, { fontFamily: "Trebuchet MS, sans-serif", fontSize: "17px", color: "#f5f8ff", lineSpacing: 5, wordWrap: { width: boxWidth - 60 } });
    this.addButton(boxX + boxWidth - 118, boxY + 24, 88, 36, "START", () => this.toggleGetReady());
  }

  private addButton(x: number, y: number, width: number, height: number, label: string, action: () => void): void {
    const button = this.add.rectangle(x, y, width, height, 0x235b86, 0.96).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    button.on("pointerdown", action).on("pointerover", () => button.setFillStyle(0x397eae, 1)).on("pointerout", () => button.setFillStyle(0x235b86, 0.96));
    this.add.text(x + width / 2, y + height / 2, label, { fontFamily: "Arial Rounded MT Bold, Trebuchet MS, sans-serif", fontSize: label.length > 5 ? "13px" : "24px", color: "#ffffff" }).setOrigin(0.5);
  }

  private addBookButton(x: number, y: number): void {
    const button = this.add.circle(x, y, 24, 0xffdc80, 0.96).setInteractive({ useHandCursor: true });
    button.on("pointerdown", () => this.toggleGetReady()).on("pointerover", () => button.setFillStyle(0xffefb3, 1)).on("pointerout", () => button.setFillStyle(0xffdc80, 0.96));
    const icon = this.add.graphics().lineStyle(3, 0x173459, 1);
    icon.strokeRoundedRect(x - 13, y - 11, 12, 22, 2).strokeRoundedRect(x + 1, y - 11, 12, 22, 2).lineBetween(x, y - 11, x, y + 11);
  }

  private addArrow(x: number, y: number, label: string, isEnabled: boolean, action: () => void): void {
    const button = this.add.circle(x, y, 31, isEnabled ? 0x8bd7ff : 0x41516c, isEnabled ? 0.95 : 0.5);
    if (isEnabled) button.setInteractive({ useHandCursor: true }).on("pointerdown", action);
    this.add.text(x, y - 3, label, { fontFamily: "Arial, sans-serif", fontSize: "54px", color: "#071526" }).setOrigin(0.5);
  }

  private previousStep(): void { if (this.stepIndex === 0) return; this.stepIndex -= 1; this.isGetReadyOpen = false; this.render(); this.playNarration(); }
  private nextStep(): void { if (this.stepIndex >= this.steps.length - 1) return; this.stepIndex += 1; this.isGetReadyOpen = false; this.render(); this.playNarration(); }
  private toggleGetReady(): void {
    const isClosingInitialOverlay = this.isGetReadyOpen && this.stepIndex === 0;
    this.isGetReadyOpen = !this.isGetReadyOpen;
    this.render();
    if (isClosingInitialOverlay) this.playNarration();
  }
  private toggleNarration(): void { if (this.isNarrating) { stopSpeaking(); this.isNarrating = false; this.render(); return; } this.playNarration(true); }
  /** requested: the student pressed play; otherwise this is the automatic read-aloud. */
  private playNarration(requested = false): void {
    const step = this.steps[this.stepIndex];
    if (!step) return;
    if (!requested && !isReadAloudOn()) return;
    stopSpeaking(); this.isNarrating = true; this.render();
    const day = this.plan.days[0];
    void speak(`${day?.title ?? this.plan.title}. ${step.title}. ${step.directions.join(" ")}`, { requested: true }).finally(() => {
      if (!this.sys.isActive()) return;
      this.isNarrating = false; this.render();
    });
  }
}

export function GuidedLessonPlayer({ plan, onExit }: { plan: LessonPlanView; onExit: () => void }): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const game = new Phaser.Game({ type: Phaser.CANVAS, parent: host, backgroundColor: "#061326", pixelArt: true, antialias: false, antialiasGL: false, scale: { mode: Phaser.Scale.RESIZE, width: host.clientWidth, height: host.clientHeight }, scene: [new GuidedLessonScene({ plan })] });
    return () => { stopSpeaking(); game.destroy(true); };
  }, [onExit, plan]);
  return <main className="guided-lesson-player"><div className="guided-lesson-stage" ref={hostRef} aria-label={`${plan.title} guided lesson. Use left and right arrow keys to change steps, space to play or pause narration, R to replay, and B to show Get Ready.`} role="application" /><button className="guided-lesson-exit" onClick={onExit}>BACK TO LEARNING</button></main>;
}
