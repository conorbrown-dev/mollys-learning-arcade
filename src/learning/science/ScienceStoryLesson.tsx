import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { speak, speakOnHover, stopSpeaking } from "../../quiz/speech";
import { ReadAlongText } from "../ReadAlongText";
import { scienceArt } from "./scienceArt";
import {
  claimResult,
  isScienceGameResult,
  markStoryRead,
  saveScienceScore,
  scoreCheer,
  scorePercent,
  scoreStars,
  takeStoryRead,
  type ScienceGameResult,
  type ScienceScore,
} from "./scienceScore";
import { SCIENCE_STORIES, gameQuestionCount, scienceStory, type ScienceStory } from "./scienceStories";

function Stars({ count, label }: { count: number; label?: string }): JSX.Element {
  return (
    <span className="science-stars" aria-label={label ?? `${count} of 3 stars`} role="img">
      {[0, 1, 2].map((index) => (
        <span key={index} aria-hidden="true" data-on={index < count}>★</span>
      ))}
    </span>
  );
}

/** The story cards under Science on the Learning page. */
export function ScienceStoryShelf({ scores, onOpen }: { scores: Readonly<Record<string, ScienceScore>>; onOpen: (storyId: string) => void }): JSX.Element {
  return (
    <div className="science-shelf">
      <p className="learning-card-note">Read a science comic, then play its game. Your game score is your lesson score.</p>
      <div className="science-shelf-grid">
        {SCIENCE_STORIES.map((story) => {
          const best = scores[story.id];
          return (
            <button
              key={story.id}
              className="science-story-tile"
              data-art={story.art}
              onClick={() => onOpen(story.id)}
              onMouseEnter={() => speakOnHover(story.title)}
              onFocus={() => speakOnHover(story.title)}
            >
              <img className="science-story-art" src={scienceArt[story.art]} alt="" />
              <span className="science-story-text">
                <span className="science-story-title">{story.title}</span>
                <span className="science-story-teaser">{story.teaser}</span>
                {best ? (
                  <span className="science-story-best">
                    <Stars count={scoreStars(best)} /> Best: {best.correct} of {best.total}
                  </span>
                ) : (
                  <span className="science-story-best">New!</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type SaveState = "idle" | "saving" | "saved" | "failed" | "already";

/** /learning/science/:id reads the story; /learning/science/:id/score shows the lesson score. */
export function ScienceStoryLesson({
  storyId,
  part,
  routeState,
  onEarnRound,
}: {
  storyId: string;
  part: "story" | "score";
  routeState: unknown;
  onEarnRound: () => void;
}): JSX.Element {
  const navigate = useNavigate();
  const story = scienceStory(storyId);
  if (!story) {
    return (
      <section className="learning-empty-state">
        <h1>That science story is missing</h1>
        <p>Go back to Learning and pick a science story.</p>
        <button onClick={() => navigate("/learning", { state: { subject: "SCIENCE" } })}>Science stories</button>
      </section>
    );
  }
  if (part === "score") {
    const result = (routeState as { result?: unknown } | null)?.result;
    return <ScienceScoreCard story={story} result={isScienceGameResult(result) && result.storyId === story.id ? result : null} onEarnRound={onEarnRound} />;
  }
  return <ScienceComic story={story} />;
}

function ScienceComic({ story }: { story: ScienceStory }): JSX.Element {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const panel = story.panels[page];
  const isLast = page === story.panels.length - 1;
  const readAloud = (): void => { stopSpeaking(); void speak([panel.caption, panel.bubble].filter(Boolean).join(" "), { requested: true }); };

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => { stopSpeaking(); }, [page]);

  function playGame(): void {
    stopSpeaking();
    markStoryRead(story.id);
    navigate(`/learning/science/${story.id}/game`);
  }

  return (
    <section className="science-lesson learning-card" aria-labelledby="science-story-title">
      <header className="science-lesson-head">
        <img className="science-lesson-art" src={scienceArt[story.art]} alt="" />
        <div>
          <p className="eyebrow">Science story</p>
          <h1 id="science-story-title">{story.title}</h1>
          <p className="learning-card-note">Page {page + 1} of {story.panels.length}</p>
        </div>
      </header>

      <article className="science-panel" aria-live="polite">
        <div className="science-panel-scene" aria-hidden="true">
          {panel.scene.map((picture, index) => <span key={`${picture}-${index}`}>{picture}</span>)}
        </div>
        <p className="science-caption"><ReadAlongText text={panel.caption} /></p>
        {panel.bubble && <p className="science-bubble"><ReadAlongText text={panel.bubble} /></p>}
        {panel.word && <p className="science-word"><span>Science word</span> {panel.word}</p>}
      </article>

      <div className="science-page-dots" aria-hidden="true">
        {story.panels.map((_, index) => <span key={index} data-on={index === page} />)}
      </div>

      <div className="science-actions">
        <button className="secondary" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>
          <span aria-hidden="true">←</span> Back
        </button>
        <button className="secondary" onClick={readAloud}>
          <span aria-hidden="true">🔊</span> Read to me
        </button>
        {isLast ? (
          <button className="science-play" onClick={playGame}>
            Play the science game <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button onClick={() => setPage((current) => Math.min(story.panels.length - 1, current + 1))}>
            Next <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
      <p className="learning-card-note science-game-note">
        After the story, the <strong>{story.game.title}</strong> game gives your lesson score: {gameQuestionCount(story.game)} chances to show what you learned.
      </p>
    </section>
  );
}

function ScienceScoreCard({ story, result, onEarnRound }: { story: ScienceStory; result: ScienceGameResult | null; onEarnRound: () => void }): JSX.Element {
  const navigate = useNavigate();
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [earnedRound, setEarnedRound] = useState(false);
  const handled = useRef(false);

  useEffect(() => {
    if (!result || handled.current) return;
    handled.current = true;
    if (!claimResult(result)) { setSaveState("already"); return; }
    if (takeStoryRead(story.id)) { onEarnRound(); setEarnedRound(true); }
    setSaveState("saving");
    saveScienceScore(story, result).then(() => setSaveState("saved"), () => setSaveState("failed"));
  }, [result, story, onEarnRound]);

  useEffect(() => () => stopSpeaking(), []);

  if (!result) {
    return (
      <section className="science-lesson learning-card">
        <p className="eyebrow">Science lesson</p>
        <h1>{story.title}</h1>
        <p>Play the {story.game.title} game to get your lesson score.</p>
        <div className="science-actions">
          <button onClick={() => navigate(`/learning/science/${story.id}/game`)}>Play the game</button>
          <button className="secondary" onClick={() => navigate(`/learning/science/${story.id}`)}>Read the story</button>
        </div>
      </section>
    );
  }

  const stars = scoreStars(result);
  return (
    <section className="science-lesson learning-card science-score" aria-labelledby="science-score-title">
      <header className="science-lesson-head">
        <img className="science-lesson-art" src={scienceArt[story.art]} alt="" />
        <div>
          <p className="eyebrow">Lesson score</p>
          <h1 id="science-score-title">{story.title}</h1>
        </div>
      </header>
      <div className="science-score-burst">
        <Stars count={stars} />
        <p className="science-score-number">{result.correct} out of {result.total}</p>
        <p className="science-score-cheer">{scoreCheer(result)} ({scorePercent(result)}%)</p>
      </div>
      <p className="science-caption"><strong>What you learned:</strong> {story.bigIdea}</p>
      {earnedRound && (
        <section className="earned-round" role="status">
          <span className="earned-round-icon" aria-hidden="true">🎮</span>
          <p><strong>You earned a game round!</strong> You finished a science lesson.</p>
          <button onClick={() => navigate("/games")}>Choose a game</button>
        </section>
      )}
      <p className="learning-card-note" role="status">
        {saveState === "saving" && "Saving your score…"}
        {saveState === "saved" && "Your score is saved."}
        {saveState === "failed" && "Your score could not be saved right now. Your stars still count here."}
      </p>
      <div className="science-actions">
        <button onClick={() => navigate(`/learning/science/${story.id}/game`)}>Play again</button>
        <button className="secondary" onClick={() => navigate(`/learning/science/${story.id}`)}>Read again</button>
        <button className="secondary" onClick={() => navigate("/learning", { state: { subject: "SCIENCE" } })}>More science stories</button>
      </div>
    </section>
  );
}
