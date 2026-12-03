import Phaser from "phaser";

import { SCIENCE_GAME_EXIT, SCIENCE_GAME_FINISHED, scoreCheer, scoreStars, type ScienceGameResult } from "../../learning/science/scienceScore";
import {
  CATCH_DROPS,
  scienceStory,
  type AtomPiece,
  type BuildGame,
  type CatchGame,
  type GameItem,
  type ScienceStory,
  type SortGame,
} from "../../learning/science/scienceStories";
import { speak, stopSpeaking } from "../../quiz/speech";
import { GAME_HEIGHT, GAME_WIDTH } from "../utils/constants";
import { SCENE_KEYS } from "../utils/sceneKeys";

/**
 * The science games that go with the science story lessons. One scene runs
 * the game a story names: catch (plants), sort (solids and liquids, germs)
 * or build (atoms). The look matches the comic "lab" theme of the lesson
 * pages: inked panels with a hard shadow over halftone dots.
 *
 * When the game ends it sends its score to the React side, which saves it
 * as the lesson's score.
 */

const INK = 0x13303a;
const INK_TEXT = "#13303a";
const PAPER = 0xffffff;
const LAB_GREEN = 0x0b7a6e;
const LIME_SOFT = 0xf1ffd0;
const GOOD_TEXT = "#0b5e57";
const OOPS_TEXT = "#9a3d00";
const DISPLAY_FONT = '"Fredoka Variable", "Fredoka", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
const READ_FONT = '"Andika", "Century Gothic", "Trebuchet MS", sans-serif';
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

const CATCH_FALL_SPEED = 150;
const CATCH_SPAWN_MS = 2000;
const CATCH_MOVE_SPEED = 620;
const CATCH_REACH = 95;
const NEXT_ROUND_MS = 1300;

type FallingThing = { item: GameItem; keep: boolean; view: Phaser.GameObjects.Container; done: boolean };

export class ScienceLabScene extends Phaser.Scene {
  private story?: ScienceStory;
  private correct = 0;
  private total = 0;
  private startedAt = 0;
  private scoreText?: Phaser.GameObjects.Text;
  private playLayer?: Phaser.GameObjects.Container;
  private keyHandlers: Array<{ event: string; handler: (event: KeyboardEvent) => void }> = [];
  private updateStep?: (delta: number) => void;
  private hasEnded = false;

  constructor() { super(SCENE_KEYS.SCIENCE_LAB); }

  init(data: { storyId?: string }): void {
    this.story = scienceStory(data?.storyId);
    this.correct = 0;
    this.total = 0;
    this.startedAt = 0;
    this.keyHandlers = [];
    this.updateStep = undefined;
    this.hasEnded = false;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.drawBackground();
    const story = this.story;
    if (!story) { this.showMessage("This science game is missing. Go back and pick a story."); return; }

    this.drawHeader(story);
    this.onKey("keydown-ESC", () => this.exit());
    this.showIntro(story);
  }

  update(_time: number, delta: number): void {
    this.updateStep?.(delta);
  }

  // ---------------------------------------------------------------- shared look

  private drawBackground(): void {
    const g = this.add.graphics().setDepth(-10);
    g.fillGradientStyle(0xe3fbf2, 0xe3fbf2, 0xdaf1fb, 0xdaf1fb, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    // Ben-Day halftone dots, like the lesson pages.
    g.fillStyle(0x8fd14f, 0.22);
    for (let y = 8; y < GAME_HEIGHT; y += 18) {
      for (let x = (y / 18) % 2 ? 17 : 8; x < GAME_WIDTH; x += 18) g.fillCircle(x, y, 2.2);
    }
    // A few lab bubbles rising in the corners.
    [[90, 640, 26], [140, 560, 14], [1270, 620, 30], [1220, 520, 16], [1300, 470, 10]].forEach(([x, y, r]) => {
      g.lineStyle(4, INK, 0.8).fillStyle(PAPER, 0.7);
      g.fillCircle(x, y, r).strokeCircle(x, y, r);
    });
  }

  /** A comic panel: white card, thick ink outline and a hard offset shadow. */
  private panel(x: number, y: number, width: number, height: number, fill = PAPER, radius = 18): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.fillStyle(INK, 1).fillRoundedRect(x - width / 2 + 8, y - height / 2 + 8, width, height, radius);
    g.fillStyle(fill, 1).fillRoundedRect(x - width / 2, y - height / 2, width, height, radius);
    g.lineStyle(5, INK, 1).strokeRoundedRect(x - width / 2, y - height / 2, width, height, radius);
    return g;
  }

  private text(x: number, y: number, value: string, size: number, options: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, {
      fontFamily: DISPLAY_FONT,
      fontSize: `${size}px`,
      color: INK_TEXT,
      align: "center",
      ...options,
    }).setOrigin(0.5);
  }

  private emoji(x: number, y: number, value: string, size: number): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, { fontFamily: EMOJI_FONT, fontSize: `${size}px`, padding: { top: 8, bottom: 8 } }).setOrigin(0.5);
  }

  /** An inked toy-key button that works by pointer, and by a key when one is given. */
  private button(x: number, y: number, width: number, height: number, label: string, onPress: () => void, fill = LAB_GREEN, color = "#ffffff"): Phaser.GameObjects.Container {
    const shadow = this.add.rectangle(6, 6, width, height, INK).setOrigin(0.5);
    const face = this.add.rectangle(0, 0, width, height, fill).setStrokeStyle(5, INK).setOrigin(0.5);
    const caption = this.text(0, 0, label, 30, { color, fontStyle: "bold" });
    const container = this.add.container(x, y, [shadow, face, caption]).setSize(width, height);
    container.setInteractive({ useHandCursor: true });
    container.on("pointerover", () => face.setScale(1.04));
    container.on("pointerout", () => { face.setScale(1); face.setPosition(0, 0); caption.setPosition(0, 0); });
    container.on("pointerdown", () => { face.setPosition(4, 4); caption.setPosition(4, 4); });
    container.on("pointerup", () => { face.setPosition(0, 0); caption.setPosition(0, 0); onPress(); });
    return container;
  }

  private onKey(event: string, handler: (event: KeyboardEvent) => void): void {
    this.input.keyboard?.on(event, handler);
    this.keyHandlers.push({ event, handler });
  }

  private clearKeys(except: string[] = ["keydown-ESC"]): void {
    this.keyHandlers = this.keyHandlers.filter(({ event, handler }) => {
      if (except.includes(event)) return true;
      this.input.keyboard?.off(event, handler);
      return false;
    });
  }

  private drawHeader(story: ScienceStory): void {
    this.panel(GAME_WIDTH / 2, 56, GAME_WIDTH - 60, 84, LIME_SOFT, 14);
    this.text(GAME_WIDTH / 2, 56, story.game.title.toUpperCase(), 40, { fontStyle: "bold", stroke: "#ffffff", strokeThickness: 2 });
    this.button(130, 56, 190, 58, "← Story", () => this.exit(), PAPER, INK_TEXT);
    this.scoreText = this.text(GAME_WIDTH - 150, 56, "", 30, { fontStyle: "bold" });
    this.updateScore();
  }

  private updateScore(): void {
    this.scoreText?.setText(this.total ? `⭐ ${this.correct} / ${this.total}` : "⭐ 0");
  }

  private feedback(x: number, y: number, message: string, isGood: boolean): void {
    const label = this.text(x, y, message, 34, { color: isGood ? GOOD_TEXT : OOPS_TEXT, fontStyle: "bold", stroke: "#ffffff", strokeThickness: 8, wordWrap: { width: 520 } }).setDepth(20);
    this.tweens.add({ targets: label, y: y - 70, alpha: 0, delay: 700, duration: 700, onComplete: () => label.destroy() });
  }

  private mark(isCorrect: boolean): void {
    this.total += 1;
    if (isCorrect) this.correct += 1;
    this.updateScore();
  }

  private showMessage(message: string): void {
    this.panel(GAME_WIDTH / 2, GAME_HEIGHT / 2, 820, 260);
    this.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 30, message, 34, { fontFamily: READ_FONT, wordWrap: { width: 720 } });
    this.button(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 70, 260, 64, "Go back", () => this.exit());
  }

  // ---------------------------------------------------------------- intro and end

  private showIntro(story: ScienceStory): void {
    const intro = this.add.container(0, 0);
    intro.add(this.panel(GAME_WIDTH / 2, 380, 900, 430));
    intro.add(this.emoji(GAME_WIDTH / 2, 260, story.game.kind === "catch" ? story.game.catcher.icon : story.game.kind === "sort" ? `${story.game.bins[0].icon} ${story.game.bins[1].icon}` : "⚛️", 96));
    intro.add(this.text(GAME_WIDTH / 2, 385, story.game.instructions, 36, { fontFamily: READ_FONT, wordWrap: { width: 780 }, lineSpacing: 8 }));
    intro.add(this.text(GAME_WIDTH / 2, 470, this.controlsHint(story), 22, { color: "#2c4a55", fontFamily: READ_FONT, wordWrap: { width: 780 } }));
    const start = this.button(GAME_WIDTH / 2, 545, 300, 72, "Start!", () => begin(), LAB_GREEN);
    intro.add(start);
    void speak(story.game.instructions);

    const begin = (): void => {
      if (!intro.active) return;
      stopSpeaking();
      this.clearKeys();
      intro.destroy(true);
      this.startedAt = Date.now();
      this.playLayer = this.add.container(0, 0);
      if (story.game.kind === "catch") this.playCatch(story.game);
      else if (story.game.kind === "sort") this.playSort(story.game);
      else this.playBuild(story.game);
    };
    this.onKey("keydown-ENTER", begin);
    this.onKey("keydown-SPACE", begin);
  }

  private controlsHint(story: ScienceStory): string {
    if (story.game.kind === "catch") return "Move the mouse or your finger, or use the ← and → keys.";
    if (story.game.kind === "sort") return "Tap a picture at the bottom, or press ← and →.";
    return "Tap an atom, or press 1, 2, 3 or 4.";
  }

  private finish(): void {
    if (this.hasEnded || !this.story) return;
    this.hasEnded = true;
    this.updateStep = undefined;
    this.clearKeys();
    this.playLayer?.destroy(true);
    const result: ScienceGameResult = {
      storyId: this.story.id,
      correct: this.correct,
      total: Math.max(1, this.total),
      durationMs: this.startedAt ? Date.now() - this.startedAt : 0,
      finishedAt: Date.now(),
    };
    const stars = scoreStars(result);
    this.panel(GAME_WIDTH / 2, 390, 820, 420, LIME_SOFT);
    this.text(GAME_WIDTH / 2, 255, scoreCheer(result), 44, { fontStyle: "bold", wordWrap: { width: 740 } });
    this.text(GAME_WIDTH / 2, 345, `${"★".repeat(stars)}${"☆".repeat(3 - stars)}`, 84, { color: "#e8a300", stroke: INK_TEXT, strokeThickness: 6 });
    this.text(GAME_WIDTH / 2, 440, `You got ${result.correct} out of ${result.total}.`, 38, { fontFamily: READ_FONT });
    const done = (): void => {
      stopSpeaking();
      window.dispatchEvent(new CustomEvent<ScienceGameResult>(SCIENCE_GAME_FINISHED, { detail: result }));
    };
    this.button(GAME_WIDTH / 2, 535, 340, 72, "See my score", done);
    this.onKey("keydown-ENTER", done);
    this.onKey("keydown-SPACE", done);
    void speak(`${scoreCheer(result)} You got ${result.correct} out of ${result.total}.`);
  }

  private exit(): void {
    stopSpeaking();
    window.dispatchEvent(new CustomEvent(SCIENCE_GAME_EXIT, { detail: { storyId: this.story?.id ?? "" } }));
  }

  private teardown(): void {
    stopSpeaking();
    this.clearKeys([]);
    this.updateStep = undefined;
    this.input.off("pointermove");
  }

  // ---------------------------------------------------------------- catch

  private playCatch(game: CatchGame): void {
    const layer = this.playLayer!;
    const drops = Phaser.Utils.Array.Shuffle([
      ...Array.from({ length: CATCH_DROPS / 2 }, (_, index) => ({ item: game.keep[index % game.keep.length], keep: true })),
      ...Array.from({ length: CATCH_DROPS / 2 }, (_, index) => ({ item: game.skip[index % game.skip.length], keep: false })),
    ]);
    const groundY = GAME_HEIGHT - 70;
    const ground = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT - 20, GAME_WIDTH, 60, 0x8b5a2b).setStrokeStyle(5, INK);
    const catcher = this.emoji(GAME_WIDTH / 2, groundY - 40, game.catcher.icon, 110);
    layer.add([ground, catcher]);
    const falling: FallingThing[] = [];
    let nextDrop = 0;
    let sinceSpawn = CATCH_SPAWN_MS;
    let heldDirection = 0;

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      catcher.x = Phaser.Math.Clamp(pointer.worldX, 70, GAME_WIDTH - 70);
    });
    this.onKey("keydown-LEFT", () => { heldDirection = -1; });
    this.onKey("keydown-RIGHT", () => { heldDirection = 1; });
    this.onKey("keyup-LEFT", () => { if (heldDirection < 0) heldDirection = 0; });
    this.onKey("keyup-RIGHT", () => { if (heldDirection > 0) heldDirection = 0; });

    const spawn = (): void => {
      const drop = drops[nextDrop++];
      const x = Phaser.Math.Between(120, GAME_WIDTH - 120);
      const bubble = this.add.circle(0, 0, 58, PAPER).setStrokeStyle(5, INK);
      const icon = this.emoji(0, -6, drop.item.icon, 58);
      const name = this.text(0, 72, drop.item.label, 24, { fontStyle: "bold", backgroundColor: "#ffffff", padding: { x: 8, y: 2 } });
      const view = this.add.container(x, 120, [bubble, icon, name]);
      layer.add(view);
      falling.push({ ...drop, view, done: false });
    };

    const resolve = (thing: FallingThing, caught: boolean): void => {
      thing.done = true;
      const isCorrect = caught === thing.keep;
      this.mark(isCorrect);
      const where = { x: thing.view.x, y: Math.min(thing.view.y, groundY - 120) };
      if (caught && thing.keep) this.feedback(where.x, where.y, `Yum! Plants need ${thing.item.label}.`, true);
      else if (caught) this.feedback(where.x, where.y, `Oops! Sprout doesn't need that.`, false);
      else if (thing.keep) this.feedback(where.x, where.y, `Oh no, Sprout needed ${thing.item.label}!`, false);
      else this.feedback(where.x, where.y, `Good! No ${thing.item.label} for Sprout.`, true);
      if (caught) this.tweens.add({ targets: catcher, scale: 1.18, yoyo: true, duration: 120 });
      this.tweens.add({ targets: thing.view, alpha: 0, scale: caught ? 0.3 : 1, duration: 260, onComplete: () => thing.view.destroy() });
    };

    this.updateStep = (delta: number): void => {
      if (heldDirection) catcher.x = Phaser.Math.Clamp(catcher.x + heldDirection * CATCH_MOVE_SPEED * (delta / 1000), 70, GAME_WIDTH - 70);
      sinceSpawn += delta;
      if (nextDrop < drops.length && sinceSpawn >= CATCH_SPAWN_MS) { sinceSpawn = 0; spawn(); }
      for (const thing of falling) {
        if (thing.done) continue;
        thing.view.y += CATCH_FALL_SPEED * (delta / 1000);
        if (thing.view.y >= catcher.y - 60 && thing.view.y <= catcher.y + 20 && Math.abs(thing.view.x - catcher.x) < CATCH_REACH) resolve(thing, true);
        else if (thing.view.y > groundY) resolve(thing, false);
      }
      if (nextDrop >= drops.length && falling.every((thing) => thing.done)) {
        this.updateStep = undefined;
        this.time.delayedCall(900, () => this.finish());
      }
    };
  }

  // ---------------------------------------------------------------- sort

  private playSort(game: SortGame): void {
    const layer = this.playLayer!;
    const cards = Phaser.Utils.Array.Shuffle([...game.cards]);
    const binY = 590;
    const binX = [GAME_WIDTH / 2 - 290, GAME_WIDTH / 2 + 290];
    const bins = game.bins.map((bin, index) => {
      const container = this.add.container(binX[index], binY);
      container.add(this.panel(0, 0, 420, 210, index === 0 ? 0xe6f5ff : LIME_SOFT, 26));
      container.add(this.emoji(0, -30, bin.icon, 78));
      container.add(this.text(0, 62, bin.label, 36, { fontStyle: "bold" }));
      container.add(this.text(index === 0 ? -180 : 180, -78, index === 0 ? "←" : "→", 28, { color: "#2c4a55" }));
      container.setSize(420, 210).setInteractive({ useHandCursor: true });
      container.on("pointerup", () => choose(index as 0 | 1));
      layer.add(container);
      return container;
    });
    let index = -1;
    let card: Phaser.GameObjects.Container | undefined;
    let isWaiting = true;

    const show = (): void => {
      index += 1;
      if (index >= cards.length) { this.finish(); return; }
      const current = cards[index];
      const face = this.panel(0, 0, 420, 250, PAPER, 22);
      const icon = this.emoji(0, -32, current.icon, 104);
      const name = this.text(0, 82, current.label, 38, { fontFamily: READ_FONT, fontStyle: "bold" });
      card = this.add.container(GAME_WIDTH / 2, -160, [face, icon, name]);
      layer.add(card);
      this.tweens.add({ targets: card, y: 245, duration: 420, ease: "Back.Out", onComplete: () => { isWaiting = false; } });
      void speak(current.label);
    };

    const choose = (bin: 0 | 1): void => {
      if (isWaiting || !card) return;
      isWaiting = true;
      const current = cards[index];
      const isCorrect = current.bin === bin;
      this.mark(isCorrect);
      const target = bins[current.bin];
      const moving = card;
      card = undefined;
      if (isCorrect) {
        this.feedback(target.x, 420, "Yes!", true);
        void speak(`Yes! ${current.label}: ${game.bins[current.bin].label}.`);
      } else {
        this.feedback(GAME_WIDTH / 2, 420, `This one goes in ${game.bins[current.bin].label}.`, false);
        void speak(`${current.label} goes in ${game.bins[current.bin].label}.`);
      }
      this.tweens.add({ targets: target, scale: 1.06, yoyo: true, duration: 140 });
      this.tweens.add({
        targets: moving,
        x: target.x,
        y: binY - 20,
        scale: 0.25,
        delay: isCorrect ? 0 : 600,
        duration: 420,
        ease: "Quad.In",
        onComplete: () => moving.destroy(),
      });
      this.time.delayedCall(isCorrect ? NEXT_ROUND_MS : NEXT_ROUND_MS + 900, show);
    };

    this.onKey("keydown-LEFT", () => choose(0));
    this.onKey("keydown-RIGHT", () => choose(1));
    this.onKey("keydown-ONE", () => choose(0));
    this.onKey("keydown-TWO", () => choose(1));
    show();
  }

  // ---------------------------------------------------------------- build

  private playBuild(game: BuildGame): void {
    const layer = this.playLayer!;
    const pieces = new Map(game.pieces.map((piece) => [piece.id, piece]));
    let round = -1;
    let roundLayer: Phaser.GameObjects.Container | undefined;
    let slots: Array<{ atom: AtomPiece; filled: boolean; view: Phaser.GameObjects.Container }> = [];
    let mistake = false;
    let isWaiting = true;

    const atomView = (piece: AtomPiece, radius: number, ghost = false): Phaser.GameObjects.Container => {
      const ball = this.add.circle(0, 0, radius, piece.color, ghost ? 0.25 : 1).setStrokeStyle(5, INK, ghost ? 0.5 : 1);
      const shine = this.add.circle(-radius * 0.35, -radius * 0.35, radius * 0.22, 0xffffff, ghost ? 0 : 0.55);
      const symbol = this.text(0, 0, piece.symbol, radius * 0.95, { color: ghost ? INK_TEXT : piece.ink, fontStyle: "bold" }).setAlpha(ghost ? 0.5 : 1);
      return this.add.container(0, 0, [ball, shine, symbol]);
    };

    const showRound = (): void => {
      round += 1;
      roundLayer?.destroy(true);
      if (round >= game.molecules.length) { this.finish(); return; }
      const molecule = game.molecules[round];
      roundLayer = this.add.container(0, 0);
      layer.add(roundLayer);
      mistake = false;

      // The molecule card to copy.
      roundLayer.add(this.panel(GAME_WIDTH / 2, 190, 760, 140, LIME_SOFT));
      roundLayer.add(this.text(GAME_WIDTH / 2, 152, `Build: ${molecule.name}  ${molecule.formula}`, 32, { fontStyle: "bold" }));
      const recipe = Object.entries(molecule.atoms).flatMap(([id, count]) => Array.from({ length: count }, () => pieces.get(id)!));
      recipe.forEach((piece, at) => {
        const small = atomView(piece, 26);
        small.setPosition(GAME_WIDTH / 2 + (at - (recipe.length - 1) / 2) * 66, 215);
        roundLayer!.add(small);
      });

      // Empty spots in the middle that fill as she taps atoms.
      roundLayer.add(this.panel(GAME_WIDTH / 2, 385, 760, 170));
      slots = recipe.map((piece, at) => {
        const view = atomView(piece, 50, true);
        view.setPosition(GAME_WIDTH / 2 + (at - (recipe.length - 1) / 2) * 130, 385);
        roundLayer!.add(view);
        return { atom: piece, filled: false, view };
      });
      isWaiting = false;
      void speak(`Build ${molecule.name}.`);
    };

    const place = (piece: AtomPiece): void => {
      if (isWaiting) return;
      const slot = slots.find((candidate) => !candidate.filled && candidate.atom.id === piece.id);
      if (!slot) {
        mistake = true;
        this.feedback(GAME_WIDTH / 2, 300, `This one doesn't need more ${piece.name}.`, false);
        void speak(`This one doesn't need more ${piece.name}.`);
        return;
      }
      slot.filled = true;
      const solid = atomView(piece, 50);
      solid.setPosition(slot.view.x, slot.view.y).setScale(0.2);
      roundLayer?.add(solid);
      this.tweens.add({ targets: solid, scale: 1, duration: 220, ease: "Back.Out" });
      if (slots.every((candidate) => candidate.filled)) snap();
    };

    const snap = (): void => {
      isWaiting = true;
      const molecule = game.molecules[round];
      this.mark(!mistake);
      // Bonds join the atoms into one molecule.
      const bonds = this.add.graphics().lineStyle(10, INK, 1);
      slots.slice(1).forEach((slot, at) => bonds.lineBetween(slots[at].view.x + 50, 385, slot.view.x - 50, 385));
      roundLayer?.add(bonds);
      this.feedback(GAME_WIDTH / 2, 300, mistake ? `You built ${molecule.name}!` : `Perfect! ${molecule.name}!`, true);
      void speak(`You built ${molecule.name}!`);
      this.time.delayedCall(NEXT_ROUND_MS + 300, showRound);
    };

    // The atom tray.
    game.pieces.forEach((piece, at) => {
      const x = GAME_WIDTH / 2 + (at - (game.pieces.length - 1) / 2) * 230;
      const container = this.add.container(x, 610);
      container.add(this.panel(0, 0, 200, 190, PAPER, 22));
      const ball = atomView(piece, 46);
      ball.setPosition(0, -22);
      container.add(ball);
      container.add(this.text(0, 58, `${at + 1}  ${piece.name}`, 24, { fontStyle: "bold" }));
      container.setSize(200, 190).setInteractive({ useHandCursor: true });
      container.on("pointerup", () => { this.tweens.add({ targets: container, scale: 0.94, yoyo: true, duration: 90 }); place(piece); });
      layer.add(container);
    });
    ["ONE", "TWO", "THREE", "FOUR"].forEach((key, at) => {
      const piece = game.pieces[at];
      if (piece) this.onKey(`keydown-${key}`, () => place(piece));
    });
    showRound();
  }
}
