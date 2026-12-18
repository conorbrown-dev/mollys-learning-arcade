import { useEffect, useState } from "react";
import { loadVowelSounds, playVowelSound, stopSpeaking, type VowelSoundInfo, type VowelSoundResult } from "../quiz/speech";

const RESULT_NOTES: Record<Exclude<VowelSoundResult, "played">, string> = {
  "not-recorded": "Not recorded yet. Sign in as a student to record it.",
  failed: "This sound did not play. Try again.",
};

/**
 * A grown-up page for listening to the ten vowel sounds that lessons play when
 * a sound is said on its own. Each sound is recorded once and reused, so this
 * is where to catch one that sounds wrong.
 */
export function SoundCheck({ onBack }: { onBack: () => void }): JSX.Element {
  const [sounds, setSounds] = useState<VowelSoundInfo[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    loadVowelSounds().then(setSounds).catch(() => setLoadError("The sounds could not be loaded. Try again in a moment."));
    return () => stopSpeaking();
  }, []);

  const play = async (id: string): Promise<void> => {
    setPlaying(id);
    const result = await playVowelSound(id);
    setPlaying((current) => (current === id ? null : current));
    setNotes((current) => ({ ...current, [id]: result === "played" ? "" : RESULT_NOTES[result] }));
  };

  const group = (prefix: "short" | "long", title: string): JSX.Element => <section className="sound-check-group">
    <h2>{title}</h2>
    <ul className="sound-check-list">
      {sounds?.filter((sound) => sound.id.startsWith(`${prefix}-`)).map((sound) => <li key={sound.id}>
        <button onClick={() => void play(sound.id)} disabled={playing === sound.id} aria-label={`Play ${sound.label}, as in ${sound.example}`}>
          <span aria-hidden="true">🔊</span> {sound.label}
        </button>
        <span className="sound-check-example">as in <strong>{sound.example}</strong></span>
        {notes[sound.id] && <span className="sound-check-note" role="status">{notes[sound.id]}</span>}
      </li>)}
    </ul>
  </section>;

  return <section className="learning-card arcade-panel sound-check">
    <p className="eyebrow">Grown-ups</p>
    <h1>Sound check</h1>
    <p className="learning-intro">Lessons play these recordings whenever a vowel sound is said on its own. Play each one, and if any sounds wrong, say which and it will be recorded again.</p>
    {loadError && <p className="learning-card-note" role="alert">{loadError}</p>}
    {!sounds && !loadError && <p className="learning-card-note">Loading the sounds…</p>}
    {sounds && <>{group("short", "Short vowels")}{group("long", "Long vowels")}</>}
    <div className="actions"><button className="secondary" onClick={onBack}>Back home</button></div>
  </section>;
}
