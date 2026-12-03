import type { CurriculumGrade } from "../../game/data/commonCoreQuizzes";

/**
 * Science story lessons: a short comic to read, then a science game in the
 * Phaser part of the app. The game's result is the lesson's score.
 *
 * Stories are written for a K–2 reader: short sentences, one idea per panel,
 * and the key science word in each panel.
 */

export type ScienceArt = "plant" | "beaker" | "atom" | "bacteria";

export type StoryPanel = {
  /** Big pictures across the panel, read left to right. */
  scene: readonly string[];
  /** The narrator's caption box. */
  caption: string;
  /** What the character says, in a speech bubble. */
  bubble?: string;
  /** The science word this panel teaches. */
  word?: string;
};

/** Something that appears in a game, with the picture a non-reader can go by. */
export type GameItem = { icon: string; label: string };

/** Catch game: things fall; catch the ones that belong and let the rest drop. */
export type CatchGame = {
  kind: "catch";
  title: string;
  instructions: string;
  catcher: GameItem;
  keep: readonly GameItem[];
  skip: readonly GameItem[];
};

/** Sort game: one card at a time goes into the right of two bins. */
export type SortGame = {
  kind: "sort";
  title: string;
  instructions: string;
  bins: readonly [GameItem, GameItem];
  cards: ReadonlyArray<GameItem & { bin: 0 | 1 }>;
};

/** Build game: snap atoms together to match a molecule card. */
export type AtomPiece = { id: string; symbol: string; name: string; color: number; ink: string };
export type BuildGame = {
  kind: "build";
  title: string;
  instructions: string;
  pieces: readonly AtomPiece[];
  molecules: ReadonlyArray<{ name: string; formula: string; atoms: Readonly<Record<string, number>> }>;
};

export type ScienceGame = CatchGame | SortGame | BuildGame;

export type ScienceStory = {
  id: string;
  title: string;
  /** One line under the title on the story card. */
  teaser: string;
  art: ScienceArt;
  grade: CurriculumGrade;
  /** Oklahoma Academic Standards for Science, or the health standard area the story covers. */
  standardCode: string;
  bigIdea: string;
  panels: readonly StoryPanel[];
  game: ScienceGame;
};

export const SCIENCE_STORIES: readonly ScienceStory[] = [
  {
    id: "sprout-grows",
    title: "Sprout's Big Day",
    teaser: "What does a plant need to grow?",
    art: "plant",
    grade: "K",
    standardCode: "K-LS1-1",
    bigIdea: "Plants need water, light, air and soil to live and grow.",
    panels: [
      { scene: ["🌰", "🟫"], caption: "This is Sprout. Sprout is a tiny seed in the soil.", bubble: "I want to grow big!", word: "seed" },
      { scene: ["🌧️", "💧", "🌱"], caption: "Plants need water. Rain falls on the soil. Sprout drinks it with its roots.", bubble: "Slurp!", word: "water" },
      { scene: ["☀️", "🌿"], caption: "Plants need light. The sun shines on Sprout's leaves.", bubble: "Ahh, warm sun!", word: "light" },
      { scene: ["💨", "🌿", "🟫"], caption: "Plants need air, and soil to hold their roots.", bubble: "Room to grow!", word: "air" },
      { scene: ["🍬", "🧸", "❌"], caption: "Plants do not need candy or toys. Water, light, air and soil help Sprout grow.", bubble: "Look, I'm a flower now!", word: "grow" },
    ],
    game: {
      kind: "catch",
      title: "Plant Catch",
      instructions: "Move the pot. Catch what Sprout needs. Let the other things fall.",
      catcher: { icon: "🪴", label: "Sprout" },
      keep: [
        { icon: "💧", label: "water" },
        { icon: "☀️", label: "sunlight" },
        { icon: "💨", label: "air" },
        { icon: "🟫", label: "soil" },
        { icon: "🌧️", label: "rain" },
      ],
      skip: [
        { icon: "🍬", label: "candy" },
        { icon: "🧸", label: "teddy bear" },
        { icon: "👟", label: "shoe" },
        { icon: "📺", label: "TV" },
        { icon: "🍦", label: "ice cream" },
      ],
    },
  },
  {
    id: "melting-ice-pop",
    title: "The Melting Ice Pop",
    teaser: "Solids, liquids, and how heat changes them.",
    art: "beaker",
    grade: "GRADE_2",
    standardCode: "2-PS1-1, 2-PS1-4",
    bigIdea: "A solid keeps its shape. A liquid flows. Heating and cooling can change one into the other.",
    panels: [
      { scene: ["🧪", "⚗️"], caption: "Professor Fizz has two beakers. One is for solids. One is for liquids.", bubble: "Let's sort some stuff!", word: "beaker" },
      { scene: ["🪨", "🧊", "🔑"], caption: "A solid keeps its own shape. A rock, a key and an ice cube are solids.", bubble: "Solids stay the same shape.", word: "solid" },
      { scene: ["🥛", "🧃", "💧"], caption: "A liquid flows. It takes the shape of its cup. Milk, juice and water are liquids.", bubble: "Liquids can pour!", word: "liquid" },
      { scene: ["☀️", "🍧", "💧"], caption: "Heat can change things. The sun warms the ice pop. It melts into a liquid.", bubble: "Drip, drip!", word: "melt" },
      { scene: ["❄️", "🧊"], caption: "Cold can change it back. In the freezer, the liquid freezes into a solid again.", bubble: "Brrr! Solid again!", word: "freeze" },
    ],
    game: {
      kind: "sort",
      title: "Beaker Sort",
      instructions: "Is it a solid or a liquid? Tap the right beaker.",
      bins: [
        { icon: "🧱", label: "Solid" },
        { icon: "💧", label: "Liquid" },
      ],
      cards: [
        { icon: "🧊", label: "ice cube", bin: 0 },
        { icon: "🥛", label: "milk", bin: 1 },
        { icon: "🪨", label: "rock", bin: 0 },
        { icon: "🧃", label: "juice", bin: 1 },
        { icon: "🔑", label: "key", bin: 0 },
        { icon: "💧", label: "water", bin: 1 },
        { icon: "🖍️", label: "crayon", bin: 0 },
        { icon: "🍵", label: "tea", bin: 1 },
      ],
    },
  },
  {
    id: "tiny-building-blocks",
    title: "Tiny Building Blocks",
    teaser: "Everything is made of atoms.",
    art: "atom",
    grade: "GRADE_2",
    standardCode: "2-PS1-3",
    bigIdea: "Everything is made of tiny pieces called atoms. Atoms join together to make new things.",
    panels: [
      { scene: ["✋", "🥤", "🎈"], caption: "Your hand, a cup and the air are all made of tiny pieces called atoms.", bubble: "Everything has atoms!", word: "atom" },
      { scene: ["🔬", "📌"], caption: "Atoms are too small to see. More atoms than you could ever count fit on a pin.", bubble: "So tiny!", word: "tiny" },
      { scene: ["🧱", "🧱", "🏠"], caption: "Atoms join together like building blocks. Atoms joined together are a molecule.", bubble: "Snap, snap!", word: "molecule" },
      { scene: ["⚪", "🔴", "⚪", "💧"], caption: "A drop of water is made of molecules. Each one has 2 hydrogen atoms and 1 oxygen atom.", bubble: "H, H and O make water!", word: "water" },
      { scene: ["🧩", "✨"], caption: "Blocks can come apart and build something new. Atoms can too!", bubble: "Let's build!", word: "build" },
    ],
    game: {
      kind: "build",
      title: "Atom Builder",
      instructions: "Look at the card. Tap atoms to build the same molecule.",
      pieces: [
        { id: "H", symbol: "H", name: "hydrogen", color: 0xffffff, ink: "#13303a" },
        { id: "O", symbol: "O", name: "oxygen", color: 0xef4444, ink: "#ffffff" },
        { id: "C", symbol: "C", name: "carbon", color: 0x374151, ink: "#ffffff" },
        { id: "N", symbol: "N", name: "nitrogen", color: 0x2563eb, ink: "#ffffff" },
      ],
      molecules: [
        { name: "Water", formula: "H₂O", atoms: { H: 2, O: 1 } },
        { name: "Oxygen we breathe", formula: "O₂", atoms: { O: 2 } },
        { name: "Hydrogen", formula: "H₂", atoms: { H: 2 } },
        { name: "Carbon dioxide we breathe out", formula: "CO₂", atoms: { C: 1, O: 2 } },
        { name: "Nitrogen in the air", formula: "N₂", atoms: { N: 2 } },
      ],
    },
  },
  {
    id: "germ-patrol",
    title: "Germ Patrol",
    teaser: "Tiny bacteria, and how soap washes germs away.",
    art: "bacteria",
    grade: "K",
    standardCode: "OK Health K-2: preventing the spread of germs",
    bigIdea: "Bacteria are tiny living things. Some are germs. Washing hands with soap and water washes germs away.",
    panels: [
      { scene: ["🔬", "🦠"], caption: "Bacteria are tiny living things. You need a microscope to see them.", bubble: "Hello! We're very small.", word: "bacteria" },
      { scene: ["🥣", "😋"], caption: "Some bacteria are helpers. They help make yogurt and help our tummies.", bubble: "We help!", word: "helper" },
      { scene: ["🦠", "🤒"], caption: "Some bacteria are germs. Germs can make us sick if they get inside us.", bubble: "Uh oh, germs!", word: "germ" },
      { scene: ["🤧", "🚽", "⚽"], caption: "Germs get on our hands when we sneeze, use the bathroom or play outside.", bubble: "Time to wash!", word: "hands" },
      { scene: ["🧼", "💦", "🙌"], caption: "Soap and water wash germs away. Scrub for 20 seconds. Sing Happy Birthday two times!", bubble: "Clean hands!", word: "soap" },
    ],
    game: {
      kind: "sort",
      title: "Germ Patrol",
      instructions: "Should you wash your hands? Tap the sink for yes, or the book for no need.",
      bins: [
        { icon: "🧼", label: "Wash hands!" },
        { icon: "📖", label: "No need" },
      ],
      cards: [
        { icon: "🚽", label: "after the bathroom", bin: 0 },
        { icon: "😴", label: "while you sleep", bin: 1 },
        { icon: "🍔", label: "before you eat", bin: 0 },
        { icon: "🤧", label: "after a sneeze", bin: 0 },
        { icon: "📚", label: "while you read", bin: 1 },
        { icon: "🐶", label: "after petting a dog", bin: 0 },
        { icon: "🎵", label: "while you sing", bin: 1 },
        { icon: "⚽", label: "after playing outside", bin: 0 },
      ],
    },
  },
];

export function scienceStory(id: string | undefined): ScienceStory | undefined {
  return SCIENCE_STORIES.find((story) => story.id === id);
}

/** How many answers a story's game scores, so the lesson score reads "7 out of 8". */
export function gameQuestionCount(game: ScienceGame): number {
  if (game.kind === "catch") return CATCH_DROPS;
  if (game.kind === "sort") return game.cards.length;
  return game.molecules.length;
}

/** Things that fall in one catch game: an even mix of keep and skip. */
export const CATCH_DROPS = 10;

/** The quiz id a science lesson's score is saved under. */
export function scienceQuizId(storyId: string): string {
  return `science-story:${storyId}`;
}

export type ScienceRoute = { storyId: string; part: "story" | "game" | "score" };

/** Reads /learning/science/:id, /learning/science/:id/game and /learning/science/:id/score. */
export function scienceRoute(pathname: string): ScienceRoute | null {
  const match = pathname.match(/^\/learning\/science\/([a-z0-9-]+)(?:\/(game|score))?\/?$/);
  if (!match) return null;
  return { storyId: match[1], part: (match[2] as "game" | "score" | undefined) ?? "story" };
}
