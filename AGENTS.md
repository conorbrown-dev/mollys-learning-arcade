# Molly's Learning Academy contributor guide

## First principles

- Keep the experience accessible, child-friendly, and predictable. Favor clear labels, large targets, keyboard support, and concise instructions.
- Use TypeScript strictly. Prefer small, well-named types and functions over `any`, broad utility modules, or deeply nested conditionals.
- Make the smallest focused change that solves the request. Preserve existing user changes and do not refactor unrelated code opportunistically.
- Run `npm run build` after client changes and the relevant server test/build command after backend changes.

## Voice and audio

- All newly authored spoken UI, lesson, quiz, and hover narration must use the model-backed TTS service through `src/quiz/speech.ts` (`speak` / `stopSpeaking`). The service calls `POST /api/tts`. The server answers with a saved ElevenLabs recording when one exists, records a new one for signed-in students when `ELEVENLABS_API_KEY` is set and the daily budget (`ELEVENLABS_DAILY_CHARACTER_LIMIT`) allows, and otherwise uses the local Piper model. ElevenLabs recordings are kept in the `TtsClip` table and send per-word timings in the `X-Word-Starts` header for read-along.
- In spoken text, a word ending in "..." (or "…") marks a pause: the server records each side separately and joins them with one second of silence (`server/src/tts/domain/pauses.ts`), because the voice barely stops at an ellipsis on its own. Use it where a child should say a word before the question goes on, like "Say the word: net... What vowel sound do you hear in net?".
- In spoken text, write a vowel said alone as the letter stretched to three, like "Fff. Iii. Shh." or "mmm, aaa, puh". The server plays it from a library of ten vowel recordings (5 short, 5 long, `server/src/tts/domain/vowel-sounds.ts`), each recorded once on its own (lowercase with no full stop, steadiest voice setting, a little faster, then trimmed to the voiced part and at most 0.6 s so it stays short and flat) and joined to the recorded words around it. Whether it plays short or long comes from the word being sounded out: the row of sounds is matched to a word with the same consonants in the same text, or else in the `context` the client sends (the question for an answer choice, the answer choices for a question), and that word's vowel comes from the CMU Pronouncing Dictionary (`data/pronunciation/cmudict-vowels.txt`, rebuilt by `scripts/build-vowel-dictionary.py`). A lone vowel takes its length from the last content word of the context. With no matching word, or matches that disagree (kit and kite), it stays short. So when a lesson sounds out a word, name the word in the same sentence or the answer choices. Grown-ups can play all ten at `/sound-check`; short i is recorded as "it" with only the i kept (`keepLetters`), because "ih" alone came out as a long i; to fix one, change its spelling, or bump `SOUND_DELIVERY_TAG` in `tts.service.ts` to record all ten again (clips are keyed on both). If a part cannot be found or recorded, the whole sentence is recorded instead with short vowels respelled (`pronunciation.ts`). ElevenLabs phoneme tags gave a long i with `eleven_flash_v2`, so do not use them for single sounds.
- Do not call `window.speechSynthesis`, `SpeechSynthesisUtterance`, or browser voice selection directly from feature code. Browser synthesis is only the centralized fallback inside `src/quiz/speech.ts` when model TTS is unavailable.
- Cancel or stop a prior utterance before changing screens, starting another activity, or playing a replacement prompt. Avoid overlapping narration.
- Keep hover narration short: normally the control's visible label only. Use the existing hover sound in addition to, not instead of, spoken feedback.
- Reuse existing prerecorded assets for gameplay callouts when they fit. Add model TTS only for dynamic or new UI/lesson language.

## Frontend structure

```text
src/
  main.tsx                 # application bootstrap and Phaser/React boundary
  quiz/                    # React learning library, lesson, quiz, and speech UI
  game/
    assets/                # source art, sound, maps, and sprites
    config/                # Phaser game registration/configuration
    data/                  # immutable catalogs and curriculum content
    entities/              # reusable visible game actors
    modes/<mode-name>/     # mode-specific content, config, state, and themes
    scenes/                # scene composition and navigation
    systems/               # reusable gameplay coordination/rules
    ui/                    # reusable Phaser UI components
    utils/                 # narrow shared helpers, constants, and keys
```

### React

- Keep `QuizApp` as orchestration; extract a component or hook when a screen gains independent state, repeated markup, or non-trivial behavior.
- Use semantic HTML controls and labels. Provide `aria-label` text for icon-only controls and retain visible focus styling.
- Keep API calls and session storage in dedicated helpers such as `studentSession.ts`; do not scatter `fetch` calls across components.
- Keep side effects in `useEffect`, clean up event listeners/audio, and avoid storing values in state when they can be derived.
- Use the shared `speak` helper for all narration and `stopSpeaking` during navigation.

### Phaser

- Scenes own screen composition, camera setup, lifecycle wiring, and scene transitions. They should not accumulate reusable domain rules.
- Put a reusable actor with rendering/input/physics behavior in `entities/`; put coordination across actors and rules in `systems/`; keep mode-only behavior in `modes/<mode-name>/`.
- Register scenes only in `game/config/gameConfig.ts` and define stable keys in `game/utils/sceneKeys.ts`. Use `assetKeys.ts` for asset identifiers rather than string literals.
- Always clean up keyboard listeners, timers, sounds, and transient input zones on scene shutdown. Attach teardown to Phaser scene lifecycle events.
- Support pointer and keyboard interaction for menu controls. Keep selection state explicit and synchronize its visual state after either input method.
- Prefer data/config catalogs for learning prompts, stages, and options rather than scene-specific switch statements.

## Backend: domain-driven design

The Nest backend is organized by feature. Keep each feature self-contained and move toward this shape as it evolves:

```text
server/src/<feature>/
  domain/                  # entities, value objects, domain rules, repository ports
  application/             # use cases/services and command/query DTOs
  infrastructure/          # Prisma/external-service repository adapters
  interfaces/              # Nest controllers and transport DTOs
  <feature>.module.ts      # composition root for the feature
```

- The domain layer must not import Nest, Prisma, Express, or HTTP DTOs. Model business concepts and invariants there.
- Application services orchestrate use cases and depend on repository ports/interfaces, not Prisma clients or controllers.
- Infrastructure implements repository ports and external integrations (Prisma, Piper, storage, HTTP). Keep persistence mapping at this boundary.
- Controllers are thin: validate transport input, call one use case, and map the result to HTTP. Do not place domain decisions or database access in controllers.
- Define DTOs separately from domain entities. Validate incoming DTOs with `class-validator` and rely on the global `ValidationPipe` whitelist.
- Use dependency injection through feature modules. Keep module exports narrow; do not create a global service locator.
- Do not expose secrets, raw database errors, or stack traces to clients. Use purposeful exceptions and structured logs.
- Cache only deterministic, safe results. The Piper cache is keyed by input text and bounded; paid ElevenLabs recordings are cached in Postgres by voice, model, speed and text so the same words are never paid for twice.

## Coding style and quality

- Use `const` by default; use `let` only for genuine reassignment.
- Prefer guard clauses and focused helpers. Keep public methods short enough to understand without scrolling through unrelated work.
- Name booleans as predicates (`isLoading`, `hasSession`, `canStart`) and functions as actions (`startQuiz`, `loadStudent`).
- Avoid magic numbers and duplicated strings. Promote meaningful shared values to mode config, data, constants, asset keys, or scene keys.
- Keep comments for rationale, constraints, or non-obvious behavior—not to restate the code.
- Add or update focused tests for changed domain rules, quiz selection/scoring, and backend use cases. Avoid tests that only assert implementation details.

## Verification

- Client: `npm run build`; run `npm test` when quiz or game logic changes.
- Backend: from `server/`, run the relevant Jest tests and build/typecheck script before handoff.
- Check the primary flow after navigation changes: boot, main hub, section menus, narration, selected activity, and return navigation.
