// Plays the recorded words one after another, so that the robot can speak
// without the internet and sounds the same on every phone.

import type { Language } from "./language";
import enSound from "./assets/voice-en.ogg";
import enWords from "./assets/voice-en.json";
import hiSound from "./assets/voice-hi.ogg";
import hiWords from "./assets/voice-hi.json";

const PAUSE = 0.16; // seconds, for a ","
const START = 0.03;

// Where each word is in the recording: start and length, in seconds.
type WordList = Record<string, number[]>;

const RECORDINGS: Record<Language, { words: WordList; url: string }> = {
  hi: { words: hiWords, url: hiSound },
  en: { words: enWords, url: enSound }
};

export interface Voice {
  words: WordList;
  sound: AudioBuffer;
}

// Only one language is kept in memory. A failed load is tried again next time.
let loaded: { language: Language; voice: Promise<Voice> } | null = null;

export function loadVoice(language: Language): Promise<Voice> {
  if (loaded?.language === language) return loaded.voice;
  const voice = (async () => {
    const { words, url } = RECORDINGS[language];
    const file = await (await fetch(url)).arrayBuffer();
    // Decoded at the rate of the recording: half the memory of the phone's own.
    const sound = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(file);
    return { words, sound };
  })();
  loaded = { language, voice };
  voice.catch(() => {
    if (loaded?.voice === voice) loaded = null;
  });
  return voice;
}

// Says the words. Returns how long it takes, in seconds, and how to stop it.
export function sayWords(audio: AudioContext, voice: Voice, names: string[]): { seconds: number; stop: () => void } {
  const missing = names.find(name => name !== ',' && !voice.words[name]);
  if (missing) throw new Error(`No recording of "${missing}"`); // better silent than a wrong number

  const output = audio.createGain();
  output.connect(audio.destination);
  let at = audio.currentTime + START;
  for (const name of names) {
    if (name === ',') {
      at += PAUSE;
      continue;
    }
    const [start, length] = voice.words[name];
    const word = audio.createBufferSource();
    word.buffer = voice.sound;
    word.connect(output);
    word.start(at, start, length);
    at += length;
  }
  return {
    seconds: at - audio.currentTime,
    stop: () => {
      // Fades out in an instant: a sound that is cut off sharply clicks.
      output.gain.setTargetAtTime(0, audio.currentTime, 0.01);
      setTimeout(() => output.disconnect(), 100);
    }
  };
}
