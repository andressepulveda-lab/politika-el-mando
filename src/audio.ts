const KEY = "politika-audio-v1";

type Sound = "click" | "gavel" | "medal" | "crisis" | "sirena" | "seal" | "harvest" | "build" | "fiesta" | "salto" | "obra";

type RegionMusic = "andino" | "cafetero" | "caribe" | "pacifico" | "llano" | "amazonia" | "ciudad";

let musicTimer: number | null = null;
let musicRegion: RegionMusic | null = null;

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

const PATTERNS: Record<RegionMusic, number[]> = {
  caribe: [262, 330, 392, 330, 294, 349, 392, 330],
  andino: [294, 330, 349, 392, 349, 330, 294, 262],
  cafetero: [330, 392, 440, 392, 349, 330, 294, 330],
  ciudad: [330, 392, 440, 392, 349, 330, 294, 330],
  pacifico: [220, 262, 294, 330, 294, 262, 247, 220],
  llano: [196, 247, 294, 330, 294, 247, 220, 196],
  amazonia: [247, 294, 330, 294, 262, 247, 220, 247],
};

export function startRegionMusic(region: RegionMusic) {
  musicRegion = region;
  if (muted || musicTimer != null) return;
  const audio = context();
  if (!audio) return;
  let step = 0;
  const tick = () => {
    if (muted || !musicRegion) return;
    const now = audio.currentTime;
    const notes = PATTERNS[musicRegion];
    const freq = notes[step % notes.length];
    tone(audio, freq, now, 0.18, musicRegion === "caribe" || musicRegion === "pacifico" ? "triangle" : "sine", 0.018);
    if (step % 2 === 0) tone(audio, freq / 2, now, 0.12, "sine", 0.012);
    step += 1;
  };
  void audio.resume().then(() => {
    tick();
    musicTimer = window.setInterval(tick, 420);
  }).catch(() => undefined);
}

export function stopRegionMusic() {
  if (musicTimer != null) window.clearInterval(musicTimer);
  musicTimer = null;
}

export function setMuted(next: boolean) {
  muted = next;
  if (next) stopRegionMusic();
  else if (musicRegion) startRegionMusic(musicRegion);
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
    if (kind === "sirena") {
      tone(audio, 640, now, 0.18, "sawtooth", 0.03);
      tone(audio, 420, now + 0.18, 0.18, "sawtooth", 0.03);
      tone(audio, 640, now + 0.36, 0.18, "sawtooth", 0.028);
      return;
    }
    if (kind === "harvest") {
      tone(audio, 660, now, 0.08, "triangle", 0.045);
      tone(audio, 990, now + 0.07, 0.12, "sine", 0.035);
      return;
    }
    if (kind === "fiesta") {
      tone(audio, 392, now, 0.1, "triangle", 0.04);
      tone(audio, 523, now + 0.1, 0.12, "triangle", 0.04);
      tone(audio, 659, now + 0.22, 0.16, "sine", 0.035);
      return;
    }
    if (kind === "salto") {
      tone(audio, 880, now, 0.07, "sine", 0.04);
      tone(audio, 1174, now + 0.06, 0.1, "triangle", 0.03);
      return;
    }
    if (kind === "obra") {
      tone(audio, 523, now, 0.1, "triangle", 0.045);
      tone(audio, 659, now + 0.1, 0.12, "triangle", 0.04);
      tone(audio, 784, now + 0.22, 0.18, "sine", 0.04);
      return;
    }
    if (kind === "build") {
      tone(audio, 180, now, 0.06, "square", 0.03);
      tone(audio, 240, now + 0.07, 0.08, "triangle", 0.035);
      tone(audio, 320, now + 0.14, 0.1, "sine", 0.03);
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
