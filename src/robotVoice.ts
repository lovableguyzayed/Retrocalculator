// The robot listens, and says what it heard in a robot's voice. The sound stays
// in memory for that moment only: it is never stored and never sent anywhere.

// --- The robot's voice -----------------------------------------------------

const PITCH = 105; // the one note, in Hz, on which the robot says everything

// Fast Fourier transform, in place. The length must be a power of two.
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const angle = (-2 * Math.PI * k) / size;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

// Cuts the voice into short pieces and lets each one start at the same point of
// its wave, at a fixed pace. The words stay, the melody of the voice goes.
export function robotize(voice: Float32Array, sampleRate: number): Float32Array<ArrayBuffer> {
  const size = 2 ** Math.round(Math.log2(sampleRate / 45));
  const half = size / 2;
  const pace = Math.round(sampleRate / PITCH);
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const hissFrom = Math.round((3500 * size) / sampleRate);
  const out = new Float32Array(voice.length + size);
  const re = new Float32Array(size);
  const im = new Float32Array(size);

  for (let start = 0; start < voice.length; start += pace) {
    for (let i = 0; i < size; i++) re[i] = (voice[start + i] ?? 0) * window[i];
    im.fill(0);
    fft(re, im);
    let low = 0;
    let high = 0;
    for (let i = 0; i < size; i++) {
      re[i] = Math.hypot(re[i], im[i]);
      if (i > 0 && i < half) {
        if (i < hissFrom) low += re[i] ** 2;
        else high += re[i] ** 2;
      }
    }
    if (high > low) {
      // "s" and "sh" are a hiss, not a tone: robots hiss like everyone else.
      for (let i = 0; i < size; i++) out[start + i] += (voice[start + i] ?? 0) * window[i];
      continue;
    }
    im.fill(0);
    fft(re, im); // of a symmetric spectrum, this is the way back as well
    for (let i = 0; i < size; i++) out[start + i] += (re[(i + half) % size] / size) * window[i];
  }

  // Equally loud whether someone whispered or shouted.
  let sum = 0;
  let count = 0;
  let peak = 0;
  for (const value of out) peak = Math.max(peak, Math.abs(value));
  for (const value of out) {
    if (Math.abs(value) > peak * 0.05) {
      sum += value * value;
      count++;
    }
  }
  const gain = count ? 0.35 / Math.sqrt(sum / count) : 0;
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * gain);
  return out;
}

// --- Listening ---------------------------------------------------------------

// Runs beside the page, so that no sound is lost while the robot is drawn.
const COLLECTOR = `registerProcessor('collector', class extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(1024); this.filled = 0; }
  process([[sound]]) {
    if (sound) for (const value of sound) {
      this.piece[this.filled++] = value;
      if (this.filled === 1024) { this.port.postMessage(this.piece); this.filled = 0; }
    }
    return true;
  }
});`;

const PAUSE = 0.7; // seconds of silence that end a sentence
const LEAD_IN = 0.3; // kept from before the first loud sound: the start of the word
const LONGEST = 12;
const SHORTEST = 0.12; // anything less is a knock, not a word
const DEAF_AFTER_SPEAKING = 0.35; // so that the robot does not answer its own echo

const loudness = (piece: Float32Array) => {
  let sum = 0;
  for (const value of piece) sum += value * value;
  return Math.sqrt(sum / piece.length);
};

export type EchoPhase = 'listening' | 'hearing' | 'speaking';

export interface Echo {
  level: () => number; // how loud the robot is speaking right now, 0 to 1
  close: () => void;
}

// Fails with "NotAllowedError" when the microphone was refused.
export async function startEcho(audio: AudioContext, onPhase: (phase: EchoPhase) => void): Promise<Echo> {
  // With any of these on, Android switches to "phone call" sound, which is quiet
  // and can come out of the earpiece. The robot is deaf while it speaks, so it
  // does not need them.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
  });
  const release = () => stream.getTracks().forEach(track => track.stop());

  try {
    const url = URL.createObjectURL(new Blob([COLLECTOR], { type: 'text/javascript' }));
    await audio.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
  } catch (error) {
    release();
    throw error;
  }

  const microphone = audio.createMediaStreamSource(stream);
  const collector = new AudioWorkletNode(audio, 'collector', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  const meter = audio.createAnalyser();
  meter.fftSize = 1024;
  meter.connect(audio.destination);
  const wave = new Float32Array(meter.fftSize);

  let phase: EchoPhase = 'listening';
  let heard: Float32Array[] = [];
  let noise = 0.003; // what silence sounds like here
  let voiced = 0;
  let silent = 0;
  let deafUntil = 0;
  let speaking: AudioBufferSourceNode | null = null;

  const change = (next: EchoPhase) => {
    phase = next;
    onPhase(next);
  };

  const listenAgain = () => {
    heard = [];
    voiced = 0;
    silent = 0;
    change('listening');
  };

  const speak = (pieces: Float32Array[]) => {
    const voice = new Float32Array(pieces.length * 1024);
    pieces.forEach((piece, i) => voice.set(piece, i * 1024));
    const robot = robotize(voice, audio.sampleRate);
    const buffer = audio.createBuffer(1, robot.length, audio.sampleRate);
    buffer.copyToChannel(robot, 0);
    speaking = audio.createBufferSource();
    speaking.buffer = buffer;
    speaking.connect(meter);
    speaking.onended = () => {
      speaking = null;
      deafUntil = audio.currentTime + DEAF_AFTER_SPEAKING;
      listenAgain();
    };
    speaking.start();
    change('speaking');
  };

  collector.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    if (phase === 'speaking' || audio.currentTime < deafUntil) return;
    const seconds = data.length / audio.sampleRate;
    const loud = loudness(data);
    const threshold = Math.max(0.008, noise * 3);
    heard.push(data);

    if (phase === 'listening') {
      if (heard.length * seconds > LEAD_IN) heard.shift();
      noise += (loud - noise) * (loud < noise ? 0.3 : 0.02);
      if (loud > threshold) {
        voiced = seconds;
        silent = 0;
        change('hearing');
      }
      return;
    }

    if (loud > threshold * 0.6) {
      voiced += seconds;
      silent = 0;
    } else {
      silent += seconds;
    }
    const isTooLong = heard.length * seconds > LONGEST;
    if (isTooLong) {
      // Speech has gaps and a fan has none: its hum is the silence from now on.
      noise = heard.map(loudness).sort((a, b) => a - b)[Math.floor(heard.length / 5)];
    }
    if (silent < PAUSE && !isTooLong) return;
    if (voiced < SHORTEST) {
      listenAgain();
      return;
    }
    const extra = Math.floor(Math.max(0, silent - 0.15) / seconds);
    speak(heard.slice(0, heard.length - extra));
  };

  microphone.connect(collector);
  change('listening');

  return {
    level: () => {
      if (!speaking) return 0;
      meter.getFloatTimeDomainData(wave);
      return Math.min(1, loudness(wave) * 2.5);
    },
    close: () => {
      collector.port.onmessage = null;
      microphone.disconnect();
      release();
      if (speaking) {
        speaking.onended = null;
        speaking.stop();
      }
      meter.disconnect();
    }
  };
}
