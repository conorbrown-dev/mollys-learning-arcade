import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { gradeLabel, type CurriculumGrade, type CurriculumSubject } from "../game/data/commonCoreQuizzes";
import { clearStudentSession, isStudentSession, loadStudentSession, saveStudentSession, studentApi, type StudentSession } from "../game/utils/studentSession";
import { speakOnHover, stopSpeaking, warmSpeech } from "./speech";
import { LearningApp } from "../learning/LearningApp";
import { SoundCheck } from "../learning/SoundCheck";
import { ReadAloudToggle } from "../learning/ReadAloudToggle";
import { EasyReadingToggle } from "../learning/EasyReadingToggle";
import { useEasyReadingPage } from "./readingSupport";
import { ThemePicker } from "../learning/ThemePicker";
import { useLearningTheme } from "../learning/learningTheme";
import { scienceRoute, scienceStory } from "../learning/science/scienceStories";
import { SCIENCE_GAME_EXIT, SCIENCE_GAME_FINISHED, isScienceGameResult } from "../learning/science/scienceScore";
import { SCENE_KEYS } from "../game/utils/sceneKeys";
import { FREE_PLAY_CHOICES, ROUND_MINUTES, accessFor, leaveGame, openFreePlay, startGame, timeLeftLabel, updatePass, useGamePass, type GameAccess } from "./gamePass";

/** "hidden" is an arcade game (it spends a round); "lesson-game" is a science lesson's game (it never does). */
type Screen = "hidden" | "lesson-game" | "home" | "games" | "learning" | "access" | "sound-check";

const gameRoutes = {
  "/games/sight-words": { scene: "SightWordsQuizScene" },
  "/games/vowel-sounds": { scene: "BarnDoorVowelsScene" },
  "/games/addition": { scene: "AdditionGameScene" },
  "/games/phonics-racing": { scene: "PhonicsStarshipGameScene" },
  "/games/phonics-starship": { scene: "PhonicsStarshipGameScene" },
  "/games/fossil-dig": { scene: "FossilDigTitleScene" },
  "/games/kitten-catch/vowels": { scene: "LetterCatchScene", sceneData: { variant: "vowels" } },
  "/games/kitten-catch/consonants": { scene: "LetterCatchScene", sceneData: { variant: "consonants" } }
} as const;

export function QuizApp(): JSX.Element | null {
  const location = useLocation();
  const navigate = useNavigate();
  const [screen, setScreen] = useState<Screen>("home");
  const [theme, setTheme] = useLearningTheme();
  useEasyReadingPage();
  const [session, setSession] = useState<StudentSession | null>(loadStudentSession());
  // Demo mode keeps every game open; a signed-in student earns rounds by finishing lessons.
  const studentId = session && !session.demo ? session.student.id : null;
  const { pass, now } = useGamePass(studentId);
  const access: GameAccess | null = studentId ? accessFor(pass, now) : null;
  const [notice, setNotice] = useState("");
  const [adultCode, setAdultCode] = useState("");
  const [freePlayMessage, setFreePlayMessage] = useState("");
  const [isOpeningFreePlay, setIsOpeningFreePlay] = useState(false);
  const previousPath = useRef(location.pathname);
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  const [createMode, setCreateMode] = useState(false);
  const [grade, setGrade] = useState<CurriculumGrade>("K");
  const [subjects, setSubjects] = useState<CurriculumSubject[]>(["ELA", "MATH"]);

  useEffect(() => {
    const open = () => { navigate(loadStudentSession() ? "/" : "/lessons"); };
    window.addEventListener("quiz-ui:open", open);
    return () => window.removeEventListener("quiz-ui:open", open);
  }, [navigate]);

  useEffect(() => {
    const expired = () => { stopSpeaking(); setSession(null); setMessage("Your session expired. Sign in again to continue saving progress."); navigate("/lessons"); };
    window.addEventListener("student-session:expired", expired);
    return () => window.removeEventListener("student-session:expired", expired);
  }, [navigate]);

  useEffect(() => {
    const current = loadStudentSession();
    if (location.pathname === "/lessons") {
      setSession(current);
      if (current) { navigate("/", { replace: true }); return; }
      window.dispatchEvent(new Event("phaser-game:stop"));
      setScreen("access");
      return;
    }
    if (!current) {
      setSession(null);
      window.dispatchEvent(new Event("phaser-game:stop"));
      navigate("/lessons", { replace: true });
      return;
    }
    setSession(current);
    const currentId = current.demo ? null : current.student.id;
    const leftGame = previousPath.current in gameRoutes && !(location.pathname in gameRoutes);
    previousPath.current = location.pathname;
    if (leftGame && currentId) updatePass(currentId, leaveGame);
    // A science lesson's game is part of the lesson: it is not an arcade game and never spends a round.
    const science = scienceRoute(location.pathname);
    if (science?.part === "game") {
      if (current.demo || !scienceStory(science.storyId)) { navigate("/learning", { replace: true }); return; }
      stopSpeaking();
      setScreen("lesson-game");
      window.dispatchEvent(new CustomEvent("phaser-game:launch", { detail: { scene: SCENE_KEYS.SCIENCE_LAB, sceneData: { storyId: science.storyId } } }));
      return;
    }
    const game = gameRoutes[location.pathname as keyof typeof gameRoutes];
    if (game) {
      if (currentId && !updatePass(currentId, startGame)) {
        setNotice("Finish a lesson to earn a game round.");
        navigate("/games", { replace: true });
        return;
      }
      stopSpeaking();
      setScreen("hidden");
      window.dispatchEvent(new CustomEvent("phaser-game:launch", { detail: game }));
      return;
    }

    window.dispatchEvent(new Event("phaser-game:stop"));
    if (location.pathname === "/games") { setScreen("games"); return; }
    if (location.pathname === "/sound-check") { setScreen("sound-check"); return; }
    if (location.pathname.startsWith("/learning")) { stopSpeaking(); setScreen("learning"); return; }
    if (location.pathname !== "/") navigate("/", { replace: true });
    setScreen("home");
  }, [location.pathname, navigate]);

  // When a round or free play runs out mid-game, the game ends and she is back at the menu.
  const inGame = screen === "hidden";
  const timeIsUp = inGame && access !== null && access.kind !== "round" && access.kind !== "free-play";
  useEffect(() => {
    if (!timeIsUp) return;
    stopSpeaking();
    setNotice("Game time is over. Great playing! Finish another lesson to earn your next round.");
    navigate("/");
  }, [timeIsUp, navigate]);

  useEffect(() => () => stopSpeaking(), []);

  // The science game hands its score back to the lesson.
  useEffect(() => {
    const finished = (event: Event) => {
      const result = (event as CustomEvent<unknown>).detail;
      if (!isScienceGameResult(result)) return;
      navigate(`/learning/science/${result.storyId}/score`, { replace: true, state: { result } });
    };
    const exit = (event: Event) => {
      const storyId = (event as CustomEvent<{ storyId?: string }>).detail?.storyId;
      navigate(storyId ? `/learning/science/${storyId}` : "/learning", { replace: true });
    };
    window.addEventListener(SCIENCE_GAME_FINISHED, finished);
    window.addEventListener(SCIENCE_GAME_EXIT, exit);
    return () => {
      window.removeEventListener(SCIENCE_GAME_FINISHED, finished);
      window.removeEventListener(SCIENCE_GAME_EXIT, exit);
    };
  }, [navigate]);

  useEffect(() => {
    warmSpeech([
      "Learning",
      "Games",
      "Vowel Sounds"
    ]);
  }, []);


  function close(): void { stopSpeaking(); setScreen("home"); navigate("/"); }
  async function login(): Promise<void> {
    if (!username.trim() || !/^\d{4}$/.test(pin)) { setMessage("Enter a username and exactly four PIN digits."); return; }
    try {
      const result = await studentApi<StudentSession>(createMode ? "/students" : "/auth/login", "POST", createMode ? { username: username.trim(), pin, grade, subjects } : { username: username.trim(), pin });
      if (!isStudentSession(result)) throw new Error("The learning server returned an incomplete student session. Please sign in again.");
      saveStudentSession(result); setSession(result); navigate("/");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to sign in."); }
  }
  function toggleSubject(subject: CurriculumSubject): void { setSubjects((current) => current.includes(subject) ? current.length === 1 ? current : current.filter((item) => item !== subject) : [...current, subject]); }
  function demo(): void {
    const result: StudentSession = { demo: true, token: "demo-mode", student: { id: "demo-player", username: "Demo Player", grade: "K", subjects: ["ELA", "MATH"] } };
    saveStudentSession(result); setSession(result); navigate("/");
  }
  function signOut(): void { clearStudentSession(); setSession(null); setUsername(""); setPin(""); navigate("/lessons"); }
  function launchGame(path: keyof typeof gameRoutes): void { navigate(path); }
  async function startFreePlay(minutes: number): Promise<void> {
    if (!studentId || !adultCode.trim()) { setFreePlayMessage("Enter the grown-up code first."); return; }
    setIsOpeningFreePlay(true);
    try {
      await studentApi(`/students/${studentId}/free-play`, "POST", { verificationCode: adultCode.trim() });
      updatePass(studentId, (current, time) => openFreePlay(current, time, minutes));
      setAdultCode(""); setNotice("");
      setFreePlayMessage(`Free play is open for ${minutes} minutes.`);
    } catch (error) {
      setFreePlayMessage(error instanceof Error ? error.message : "That code did not work.");
    } finally {
      setIsOpeningFreePlay(false);
    }
  }

  if (screen === "lesson-game") return null;
  if (screen === "hidden") {
    if (!access || (access.kind !== "round" && access.kind !== "free-play")) return null;
    const left = access.endsAt - now;
    return <div className={`game-clock${left <= 60_000 ? " ending" : ""}`} role="timer" aria-live="off"><span aria-hidden="true">⏱</span> {access.kind === "free-play" ? "Free play" : "Game time"}: {timeLeftLabel(access.endsAt, now)}</div>;
  }
  if (screen === "learning") return <LearningApp />;
  const gamesOpen = access === null || access.kind !== "locked";
  const gamesTileText = access === null ? "Choose a focused learning game to play."
    : access.kind === "locked" ? "Finish a lesson to earn a game round."
    : access.kind === "saved" ? `You have ${access.rounds} game round${access.rounds === 1 ? "" : "s"} ready!`
    : access.kind === "free-play" ? `Free play: ${timeLeftLabel(access.endsAt, now)} left.`
    : "Your game round is still going.";
  const noticeCard = notice && <section className="arcade-notice" role="status"><p>{notice}</p><button className="secondary" onClick={() => setNotice("")}>OK</button></section>;
  const subjectName = (subject: CurriculumSubject): string => subject === "ELA" ? "English Language Arts" : subject === "MATH" ? "Math" : subject === "SCIENCE" ? "Science" : subject === "SOCIAL_STUDIES" ? "Social Studies" : subject === "HEALTH" ? "Health" : subject === "PHYSICAL_EDUCATION" ? "Physical Education" : subject === "FINE_ARTS" ? "Fine Arts" : subject === "COMPUTER_SCIENCE" ? "Computer Science" : "Information Literacy";
  return <main className="learning-app arcade-app" data-theme={theme}><section className="learning-shell">
    <header className="learning-topbar">
      {screen === "games" ? <button className="learning-home-button" onClick={close}><span aria-hidden="true">←</span> Home</button> : <span className="arcade-brand">Molly's Learning Arcade</span>}
      <div className="topbar-tools"><ThemePicker theme={theme} onChange={setTheme} /><ReadAloudToggle /><EasyReadingToggle /></div>
      {screen === "home" && <button className="learning-nav-button" onClick={signOut}>Sign out</button>}
    </header>
    {(screen === "home" || screen === "games") && noticeCard}
    {screen === "sound-check" && <SoundCheck onBack={() => navigate("/")} />}
    {screen === "home" && <section className="learning-card arcade-panel"><p className="eyebrow">Molly's Learning Academy</p><h1>Choose an adventure</h1><p className="learning-intro">Explore Oklahoma-aligned learning or a learning game.</p><div className="arcade-grid arcade-grid-main"><MenuCard icon="📚" title="Learning" description="Sign in to practice K–2 skills and save meaningful progress." color="purple" onClick={() => navigate("/learning")} /><MenuCard icon={gamesOpen ? "🎮" : "🔒"} title="Games" description={gamesTileText} color="pink" onClick={() => { stopSpeaking(); navigate("/games"); }} /></div></section>}
    {screen === "games" && <section className="learning-card arcade-panel"><p className="eyebrow">Learning games</p><h1>Pick a game</h1><p className="learning-intro">Each game starts immediately after you choose it.</p>{access && <GameStatus access={access} now={now} onLearn={() => navigate("/learning")} />}<div className="arcade-grid"><MenuCard icon="👀" title="Sight Word Studio" description="Listen, say, and practise high-frequency words." color="yellow" disabled={!gamesOpen} onClick={() => launchGame("/games/sight-words")} /><MenuCard icon="🐮" title="Vowel Sounds" description="Practise short and long vowel sounds at the barn." color="pink" disabled={!gamesOpen} onClick={() => launchGame("/games/vowel-sounds")} /><MenuCard icon="➕" title="Addition Lab" description="Solve sums, then launch into starship mode." color="cyan" disabled={!gamesOpen} onClick={() => launchGame("/games/addition")} /><MenuCard icon="🏎️" title="Phonics Racing" description="Answer vowel, vowel-team, silent-e, and digraph questions, then race." color="cyan" disabled={!gamesOpen} onClick={() => launchGame("/games/phonics-racing")} /><MenuCard icon="🦴" title="Fossil Dig" description="Find fossils and build a dinosaur skeleton." color="purple" disabled={!gamesOpen} onClick={() => launchGame("/games/fossil-dig")} /><MenuCard icon="🐱" title="Kitten Catch: Vowels" description="Catch vowels and build early reading skills." color="yellow" disabled={!gamesOpen} onClick={() => launchGame("/games/kitten-catch/vowels")} /><MenuCard icon="🐾" title="Kitten Catch: Consonants" description="Catch consonants and build early reading skills." color="purple" disabled={!gamesOpen} onClick={() => launchGame("/games/kitten-catch/consonants")} /></div>{studentId && <details className="arcade-grownup"><summary>Grown-ups: open free play</summary><p className="learning-card-note">Enter the parent or teacher code, then choose how long games stay open.</p><label>Grown-up code<input value={adultCode} onChange={(event) => setAdultCode(event.target.value)} type="password" autoComplete="one-time-code" /></label><div className="actions">{FREE_PLAY_CHOICES.map((minutes) => <button key={minutes} className="secondary" disabled={isOpeningFreePlay || !adultCode.trim()} onClick={() => void startFreePlay(minutes)}>{minutes} minutes</button>)}</div>{freePlayMessage && <p className="learning-card-note" role="status">{freePlayMessage}</p>}</details>}</section>}
    {screen === "access" && <section className="learning-card arcade-panel arcade-signin"><p className="eyebrow">{createMode ? "New student" : "Welcome back"}</p><h1>{createMode ? "Create a student" : "Student sign in"}</h1><p className="learning-intro">{createMode ? "Set up a username, four-digit PIN, grade, and subjects." : "Sign in with your username and four-digit PIN."}</p><div className="arcade-fields"><label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" /></label><label>PIN<input value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" type="password" autoComplete="current-password" /></label>{createMode && <label>Grade<select value={grade} onChange={(event) => setGrade(event.target.value as CurriculumGrade)}>{(["K", "GRADE_1", "GRADE_2", "GRADE_3", "GRADE_4", "GRADE_5"] as CurriculumGrade[]).map((item) => <option key={item} value={item}>{gradeLabel(item)}</option>)}</select></label>}</div>{createMode && <fieldset className="arcade-subjects"><legend>Subjects</legend><div className="arcade-subject-list">{(["ELA", "MATH", "SCIENCE", "SOCIAL_STUDIES", "HEALTH", "PHYSICAL_EDUCATION", "FINE_ARTS", "COMPUTER_SCIENCE", "INFORMATION_LITERACY"] as CurriculumSubject[]).map((subject) => <label className="check" key={subject}><input type="checkbox" checked={subjects.includes(subject)} onChange={() => toggleSubject(subject)} /> {subjectName(subject)}</label>)}</div></fieldset>}{message && <p className="arcade-error" role="alert">{message}</p>}<div className="actions"><button onClick={() => void login()}>{createMode ? "Create student" : "Sign in"}</button><button className="secondary" onClick={() => { setCreateMode((current) => !current); setMessage(""); }}>{createMode ? "I have an account" : "New student"}</button>{!createMode && <button className="secondary" onClick={demo}>Demo mode</button>}</div><p className="learning-card-note arcade-hint">Demo mode lets you try everything without saving results.</p></section>}
  </section></main>;
}

function GameStatus({ access, now, onLearn }: { access: GameAccess; now: number; onLearn: () => void }): JSX.Element {
  if (access.kind === "locked") return <section className="arcade-status locked"><span className="arcade-status-icon" aria-hidden="true">🔒</span><p><strong>Games are resting.</strong> Finish a lesson to earn a game round.</p><button onClick={onLearn}>Go to Learning</button></section>;
  if (access.kind === "saved") return <section className="arcade-status"><span className="arcade-status-icon" aria-hidden="true">🎟️</span><p><strong>{access.rounds === 1 ? "You have 1 game round ready." : `You have ${access.rounds} game rounds ready.`}</strong> Pick a game! A round lasts until you leave the game, up to {ROUND_MINUTES} minutes.</p></section>;
  return <section className="arcade-status"><span className="arcade-status-icon" aria-hidden="true">⏱</span><p><strong>{access.kind === "free-play" ? "Free play is open." : "Your game round is still going."}</strong> {timeLeftLabel(access.endsAt, now)} left.</p></section>;
}

function MenuCard({ icon, title, description, color, disabled = false, onClick }: { icon: string; title: string; description: string; color: "cyan" | "purple" | "yellow" | "pink"; disabled?: boolean; onClick: () => void }): JSX.Element {
  const announce = (): void => { speakOnHover(title); };
  return <button className="arcade-tile" data-tone={color} disabled={disabled} onClick={onClick} onMouseEnter={announce} onFocus={announce}><span className="arcade-tile-icon" aria-hidden="true">{icon}</span><span className="arcade-tile-title">{title}</span><span className="arcade-tile-text">{description}</span></button>;
}
