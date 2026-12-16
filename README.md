# Sign to Speech

Fingerspell ASL letters (A–Z) and numbers (0–9) to your webcam, or open the **Words** page (`/words`) and sign whole ASL words. The site types what you sign and reads it aloud. The **Learn** page (`/learn`) teaches the signs with lessons, camera practice and quizzes.

There is no backend. Everything runs in the browser, and camera video never leaves the device:

1. **MediaPipe HandLandmarker** (and PoseLandmarker on the Words page) finds the points of your hands and upper body in each video frame.
2. **Your trained models** (`public/model/` for letters, `public/word-model/` for words, TensorFlow.js) turn those points into a sign.
3. The **Web Speech API** speaks the words.

| Page | What it does |
| --- | --- |
| Fingerspell (`/`) | Spell letters and numbers, one held sign at a time |
| Words (`/words`) | Sign whole words with one or both hands |
| Learn (`/learn`) | Lessons, camera practice, quizzes and a sign search |

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint       # ESLint
```

The camera only works on `localhost` or over `https`. Chrome, Edge and Safari are supported.

## Publish it

```bash
npm run build      # writes plain static files to out/
```

Upload `out/` to any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages).
For GitHub Pages at `https://<user>.github.io/<repo>/`, build with `NEXT_PUBLIC_BASE_PATH=/<repo> npm run build`.

## How typing works

- Hold a sign until the ring fills (0.8 s by default) and it is typed.
- Lower your hand out of view for 1.5 s to end the word. The word is spoken.
- To type a double letter ("LL"), drop your hand for a moment, then sign it again.
- Pick **Letters** or **Numbers** to stop look-alikes (V/2, W/6, O/0) from mixing up.
- Hold time, confidence and word gap are adjustable in the side panel.

## Words page

The Words page (`/words`) recognizes whole signs with movement, trained on MS-ASL. The included model knows 1,991 words (the list is in `public/word-model/labels.json` and in the page's "Words it knows" panel).

- It needs the word model in `public/word-model/` (`model.json`, `weights.bin`, `labels.json`).
  Make it with the scripts in `scripts/words/` (see the README there). Until then the site says it is missing.
- It tracks your body (MediaPipe Pose lite) and both hands. The badges show which hands it sees (your left is pink, your right is blue). Keep both hands and your shoulders in view.
- A sign starts when your hands move and ends when you pause or lower your hands (0.35 s by default).
  The word is added to the transcript and spoken.
- A finished sign is read four ways (whole, and with about 10% trimmed off the start, the end, or both) and the results are averaged, which evens out a sloppy start or end.
- **Accept early:** if the live guess names the same word, at least 80% sure, three times in a row, the word is taken without waiting for the pause.
  Set it in the side panel under Recognition (100% turns it off).
- **Fix a word:** right after a word is added, tap another guess in the Live guess panel to replace it.
- An fps badge on the camera shows the frame rate. It turns amber below 12 fps, where recognition gets less accurate; more light usually helps.
- The body and hand numbers in `src/lib/wordFeatures.ts` must stay identical to `scripts/words/word_features.py`.

## Learn page

The Learn page (`/learn`) teaches signs with lessons, camera practice and quizzes.

- Lessons: Alphabet A to I, J to R, S to Z, Numbers 0 to 9, plus word lessons grouped by theme (greetings, people, colors, food…), built from the word model's labels and the reference clips.
- **Practice:** copy the sign on camera. The letter model (or word model) grades you with a match bar; hold a letter until the bar fills.
- **Quiz:** "What is this sign?" (multiple choice, no camera) and "Sign this" (timed, graded by the model).
- **Search:** type a word, letter or number at the top of the Learn page (or press `/`). Matching lessons appear, and picking a word opens its lesson with that sign highlighted.
  If no lesson has the word, the page says so, suggests close spellings, and points to fingerspelling instead.
- Progress (mastered signs, day streak, review list of missed signs, best quiz scores) is kept in the browser's localStorage.
- Reference media lives in `public/learn/` (`media.json`, `signs/*.jpg`, `words/*.webp` + `*.jpg`), made by `scripts/learn/make_learn_media.py`.
  Without it the lessons show written handshape tips. Media is loaded only when shown: lesson grids use small stills and a word clip loads only while you practice or answer it.

## Design

The look follows Apple's style: system font, light and dark themes that follow the system setting, frosted-glass navigation (a bottom tab bar on phones) and soft motion.

- Colors, shadows and animations are defined once, as CSS variables, at the top of `src/app/globals.css`. Change `--accent` to recolor the site.
- Page changes animate with React's `<ViewTransition>` (`src/components/ui/Page.tsx`); browsers without view transitions simply switch pages.
- Everything respects the system "reduce motion" setting.

## Updating the model

The training scripts (`scripts/`) are kept outside this folder. After retraining with `scripts/train.py`, copy `model.json`, `weights.bin` and `labels.json` from `model/tfjs/` into `public/model/`.
The landmark normalization in `src/lib/normalize.ts` must stay identical to `normalize_landmarks()` in the Python scripts.

## Files

- `src/app/page.tsx`, `src/app/words/page.tsx`: the Fingerspell and Words pages
- `src/components/SiteNav.tsx`: the navigation (top bar, and the bottom tab bar on phones)
- `src/components/ui/`: shared design pieces (page wrapper and transitions, headers, scroll reveal, segmented control, switch, sliders, icons)
- `src/components/SignToSpeech.tsx`: the camera, frame loop and panels, shared by both pages (`mode` prop)
- `src/lib/recognizer.ts`: loads MediaPipe and the sign model, runs them on a frame
- `src/lib/stabilizer.ts`: turns jittery per-frame guesses into typed letters and word breaks
- `src/lib/normalize.ts`: landmark normalization (matches training)
- `src/lib/speech.ts`: text to speech
- `src/lib/wordRecognizer.ts`, `wordFeatures.ts`, `wordSegmenter.ts`: words mode (trackers + word model, features, cutting signs out of the stream)
- `src/app/learn/`, `src/components/learn/`, `src/lib/learn/`: the Learn section (hub, search, lesson page, camera coach, quizzes, themes, progress, handshape tips)
- `src/app/globals.css`: design tokens (colors, light/dark), shared component styles, animations
- `public/mediapipe/`: MediaPipe WASM runtime, hand and pose models, served locally (no CDN)
- `public/model/`, `public/word-model/`: the letter and word models
- `public/learn/`: reference photos and clips for the Learn section (about 150 MB)

## Privacy

Recognition, speech and Learn progress all stay in the browser. Nothing is uploaded and there are no analytics.
