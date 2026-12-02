import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { gradeLabel, type CurriculumGrade, type CurriculumSubject } from "../game/data/commonCoreQuizzes";
import { clearStudentSession, isStudentSession, loadStudentSession, saveStudentSession, studentApi, type StudentSession } from "../game/utils/studentSession";
import { speakOnHover, stopSpeaking, warmSpeech } from "./speech";
import { LearningApp } from "../learning/LearningApp";

type Screen = "hidden" | "home" | "games" | "learning" | "access";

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
  const [session, setSession] = useState<StudentSession | null>(loadStudentSession());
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
    const game = gameRoutes[location.pathname as keyof typeof gameRoutes];
    if (game) {
      stopSpeaking();
      setScreen("hidden");
      window.dispatchEvent(new CustomEvent("phaser-game:launch", { detail: game }));
      return;
    }

    window.dispatchEvent(new Event("phaser-game:stop"));
    if (location.pathname === "/games") { setScreen("games"); return; }
    if (location.pathname.startsWith("/learning")) { stopSpeaking(); setScreen("learning"); return; }
    if (location.pathname !== "/") navigate("/", { replace: true });
    setScreen("home");
  }, [location.pathname, navigate]);

  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    warmSpeech([
      "Learning",
      "Games",
      "Vowel Sounds"
    ]);
  }, []);

  const heading = useMemo(() => session?.demo ? "DEMO MODE · ALL ACCESS" : session ? `${session.student.username.toUpperCase()} · ${gradeLabel(session.student.grade).toUpperCase()}` : "STUDENT ACCESS", [session]);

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

  if (screen === "hidden") return null;
  if (screen === "learning") return <LearningApp />;
  return <main className={`quiz-app ${screen === "home" || screen === "games" ? "menu-app" : ""}`}><section className="quiz-shell">
    {screen !== "home" && screen !== "games" && <header className="quiz-header"><p>{heading}</p><button className="text-button" onClick={close}>MAIN MENU</button></header>}
    {screen === "home" && <div className="library-panel main-menu-panel"><p className="eyebrow">MOLLY'S LEARNING ACADEMY</p><h1>Choose an adventure</h1><p>Explore Oklahoma-aligned learning or a learning game.</p><div className="library-grid main-menu-grid"><MenuCard title="Learning" description="Sign in to practice K–2 skills and save meaningful progress." color="purple" onClick={() => navigate("/learning")} /><MenuCard title="Games" description="Choose a focused learning game to play." color="pink" onClick={() => { stopSpeaking(); navigate("/games"); }} /></div><div className="actions"><button className="secondary" onClick={signOut}>SIGN OUT</button></div></div>}
    {screen === "games" && <div className="library-panel main-menu-panel"><p className="eyebrow">LEARNING GAMES</p><h1>Pick a game</h1><p>Each game starts immediately after you choose it.</p><div className="library-grid"> <MenuCard title="Sight Word Studio" description="Listen, say, and practise high-frequency words." color="yellow" onClick={() => launchGame("/games/sight-words")} /><MenuCard title="Vowel Sounds" description="Practise short and long vowel sounds at the barn." color="pink" onClick={() => launchGame("/games/vowel-sounds")} /><MenuCard title="Addition Lab" description="Solve sums, then launch into starship mode." color="cyan" onClick={() => launchGame("/games/addition")} /><MenuCard title="Phonics Racing" description="Answer vowel, vowel-team, silent-e, and digraph questions, then race." color="cyan" onClick={() => launchGame("/games/phonics-racing")} /><MenuCard title="Fossil Dig" description="Find fossils and build a dinosaur skeleton." color="purple" onClick={() => launchGame("/games/fossil-dig")} /><MenuCard title="Kitten Catch: Vowels" description="Catch vowels and build early reading skills." color="yellow" onClick={() => launchGame("/games/kitten-catch/vowels")} /><MenuCard title="Kitten Catch: Consonants" description="Catch consonants and build early reading skills." color="purple" onClick={() => launchGame("/games/kitten-catch/consonants")} /></div><div className="actions"><button className="secondary" onClick={close}>BACK</button></div></div>}
    {screen === "access" && <div className="access-panel"><h1>{createMode ? "CREATE STUDENT" : "STUDENT SIGN IN"}</h1><p>{createMode ? "Set up a username, four-digit PIN, grade, and subjects." : "Sign in with your username and four-digit PIN."}</p><label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" /></label><label>PIN<input value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" type="password" autoComplete="current-password" /></label>{createMode && <><label>Grade<select value={grade} onChange={(event) => setGrade(event.target.value as CurriculumGrade)}>{(["K", "GRADE_1", "GRADE_2", "GRADE_3", "GRADE_4", "GRADE_5"] as CurriculumGrade[]).map((item) => <option key={item} value={item}>{gradeLabel(item)}</option>)}</select></label><fieldset><legend>Subjects</legend>{(["ELA", "MATH", "SCIENCE", "SOCIAL_STUDIES", "HEALTH", "PHYSICAL_EDUCATION", "FINE_ARTS", "COMPUTER_SCIENCE", "INFORMATION_LITERACY"] as CurriculumSubject[]).map((subject) => <label className="check" key={subject}><input type="checkbox" checked={subjects.includes(subject)} onChange={() => toggleSubject(subject)} /> {subject === "ELA" ? "English Language Arts" : subject === "MATH" ? "Math" : subject === "SCIENCE" ? "Science" : subject === "SOCIAL_STUDIES" ? "Social Studies" : subject === "HEALTH" ? "Health" : subject === "PHYSICAL_EDUCATION" ? "Physical Education" : subject === "FINE_ARTS" ? "Fine Arts" : subject === "COMPUTER_SCIENCE" ? "Computer Science" : "Information Literacy"}</label>)}</fieldset></>}{message && <p className="error">{message}</p>}<div className="actions"><button onClick={() => void login()}>{createMode ? "CREATE STUDENT" : "SIGN IN"}</button><button className="secondary" onClick={() => { setCreateMode((current) => !current); setMessage(""); }}>{createMode ? "I HAVE AN ACCOUNT" : "NEW STUDENT"}</button>{!createMode && <button className="secondary" onClick={demo}>DEMO MODE</button>}</div><p className="hint">Demo Mode lets you try everything without saving results.</p></div>}
  </section></main>;
}


function MenuCard({ title, description, color, onClick }: { title: string; description: string; color: "cyan" | "purple" | "yellow" | "pink"; onClick: () => void }): JSX.Element {
  const announce = (): void => { speakOnHover(title); };
  return <button className={`library-card ${color}`} onClick={onClick} onMouseEnter={announce} onFocus={announce}><strong>{title}</strong><span>{description}</span></button>;
}
