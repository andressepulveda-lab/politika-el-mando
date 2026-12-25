const KEY = "politika-audio-v1";

type Sound = "click" | "gavel" | "medal" | "crisis" | "seal" | "harvest";

let ctx: AudioContext | null = null;
let muted = readMuted();

function readMuted() {
  try {
    return localStorage.getItem(KEY) === "off";
  } catch {
    return false;
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(next: boolean) {
  muted = next;
  try {
    localStorage.setItem(KEY, next ? "off" : "on");
  } catch {
    /* El navegador puede bloquear el almacenamiento. */
  }
}

export function unlockAudio() {
  const audio = context();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume().catch(() => undefined);
}

function context() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  return ctx;
}

function tone(audio: AudioContext, freq: number, start: number, duration: number, type: OscillatorType, gain: number) {
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp);
  amp.connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playSound(kind: Sound) {
  if (muted) return;
  const audio = context();
  if (!audio) return;
  const run = () => {
    const now = audio.currentTime;
    if (kind === "click") {
      tone(audio, 740, now, 0.05, "triangle", 0.04);
      return;
    }
    if (kind === "gavel") {
      tone(audio, 140, now, 0.12, "square", 0.05);
      tone(audio, 90, now + 0.08, 0.16, "sine", 0.045);
      return;
    }
    if (kind === "medal") {
      tone(audio, 880, now, 0.12, "sine", 0.05);
      tone(audio, 1320, now + 0.1, 0.18, "triangle", 0.04);
      return;
    }
    if (kind === "crisis") {
      tone(audio, 220, now, 0.16, "sine", 0.035);
      tone(audio, 196, now + 0.12, 0.18, "sine", 0.03);
      return;
    }
    if (kind === "harvest") {
      tone(audio, 660, now, 0.08, "triangle", 0.045);
      tone(audio, 990, now + 0.07, 0.12, "sine", 0.035);
      return;
    }
    tone(audio, 180, now, 0.08, "square", 0.04);
    tone(audio, 320, now + 0.07, 0.14, "triangle", 0.035);
  };
  if (audio.state === "suspended") {
    void audio.resume().then(run).catch(() => undefined);
    return;
  }
  try {
    run();
  } catch {
    /* Autoplay bloqueado: el siguiente clic vuelve a intentar. */
  }
}
