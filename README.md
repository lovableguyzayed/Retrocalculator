# Bhav Calculator

A retro-themed quantity & price calculator with an animated robot assistant,
sound effects, haptics, and weight/volume unit conversions. The robot says each
answer aloud in English or Hindi. The app starts in English; the button at the
top changes to Hindi and the choice is remembered. It also has a
robot to play with (tap the robot): it dances, can be bent at its joints,
repeats what it hears, and has a small game. It is an offline-first single-page
app, packaged for Android with Apache Cordova.

## Tech stack

- React 19 + TypeScript, bundled by Vite 6
- Tailwind CSS compiled locally; Font Awesome and web fonts self-hosted so the
  app works fully offline (no CDNs at runtime)
- The robot's voice is recorded words (`src/assets/voice-*.ogg`; the `.json`
  says where each word is), joined into a sentence by `src/speech.ts` and played
  by `src/voice.ts`, so it speaks offline on every phone. The words were spoken
  by the Kokoro-82M speech model (Apache-2.0), voices `hm_omega` (Hindi) and
  `hm_psi` (English), and cut out of whole phrases such as "नौ सौ रुपये में"
- The small robot of the calculator, the game and the opening is one SVG
  (`src/components/RobotFigure.tsx`). What it does with its body, one act for
  every thing that happens in the app, is in `src/robotActs.ts`
- Apache Cordova (Android) wrapper in `cordova/app/`

## Run locally (web)

Prerequisites: Node.js 18+

```bash
npm install
npm run dev     # dev server on http://localhost:5000
npm run build   # production build -> dist/
```

## Build the Android APK

The APK is built automatically in CI (GitHub Actions -> "Build Android APK");
the signed debug `app-debug.apk` is attached to each run as an artifact.

To build locally you need the Android SDK and JDK 17:

```bash
npm run build
rm -rf cordova/app/www/assets
cp -r dist/assets cordova/app/www/assets
cp dist/index.html cordova/app/www/index.html
cd cordova/app
cordova platform add android
cordova build android   # -> platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

## Project layout

- `src/` — React app (components, entry point, styles)
- `cordova/app/` — Cordova Android project (`config.xml`, `www/`, `res/`)
- `vite.config.ts`, `tailwind.config.js`, `postcss.config.js` — build config
