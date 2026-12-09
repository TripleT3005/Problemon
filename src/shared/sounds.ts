import { isRecord, stringField } from "./json.ts";

// Types
export type BuiltInSound = "chime" | "beep" | "bell" | "alarm" | "ping";
export type SoundChoice = "off" | BuiltInSound | "custom";

/** One tone of a sound; times in seconds from the start of the sound. */
export interface Tone {
  readonly frequency: number;
  readonly start: number;
  readonly duration: number;
  readonly wave: "sine" | "square" | "triangle";
  readonly volume: number;
}

/** What the background script asks the page that plays the sound to play. */
export interface PlaySoundMessage {
  readonly type: "play-sound";
  readonly sound: BuiltInSound | "custom";
  /** The MP3 file as data URL, only for the own sound. */
  readonly dataUrl: string;
}

export interface CustomSound {
  readonly name: string;
  readonly dataUrl: string;
}

// Constants
export const builtInSounds: readonly BuiltInSound[] = ["chime", "beep", "bell", "alarm", "ping"];
export const soundChoices: readonly SoundChoice[] = ["off", ...builtInSounds, "custom"];

/** Enough for an alarm of several seconds; the local storage of the extension holds 10 MB in Chrome. */
export const maxCustomSoundBytes = 1024 * 1024;

const sampleRate = 44_100;

/** Partials of a struck bell relative to its fundamental, with their loudness. */
const bellPartials: readonly (readonly [number, number])[] = [
  [1, 1],
  [2.76, 0.4],
  [5.4, 0.2],
];

// Sounds
/** The tones of a built-in sound; the sounds are made in code, so that no sound files have to be shipped and licensed. */
export function soundTones(sound: BuiltInSound): Tone[] {
  switch (sound) {
    case "chime":
      return [tone(659.25, 0, 0.6, "sine", 0.5), tone(523.25, 0.35, 0.9, "sine", 0.5)];
    case "beep":
      return [0, 0.2, 0.4].map((start) => tone(880, start, 0.12, "square", 0.12));
    case "bell":
      return bellPartials.map(([ratio, loudness]) => tone(523.25 * ratio, 0, 1.6, "sine", 0.5 * loudness));
    case "alarm":
      return [0, 0.25, 0.5, 0.75, 1, 1.25].map((start, index) => tone(index % 2 === 0 ? 880 : 660, start, 0.24, "triangle", 0.35));
    case "ping":
      return [tone(1318.5, 0, 0.5, "sine", 0.45)];
  }
}

function tone(frequency: number, start: number, duration: number, wave: Tone["wave"], volume: number): Tone {
  return { frequency, start, duration, wave, volume };
}

// Messages
export function playSoundMessage(sound: BuiltInSound | "custom", dataUrl = ""): PlaySoundMessage {
  return { type: "play-sound", sound, dataUrl };
}

export function isPlaySoundMessage(value: unknown): value is PlaySoundMessage {
  return (
    isRecord(value) &&
    value["type"] === "play-sound" &&
    (builtInSounds.some((sound) => sound === value["sound"]) || value["sound"] === "custom") &&
    typeof value["dataUrl"] === "string"
  );
}

// Own sound
export function parseCustomSound(value: unknown): CustomSound | null {
  if (!isRecord(value)) {
    return null;
  }
  const dataUrl = stringField(value, "dataUrl");
  return dataUrl.startsWith("data:audio/") ? { name: stringField(value, "name"), dataUrl } : null;
}

/** Checks what can be checked before reading the file; whether the browser can play it shows when it decodes it. */
export function customSoundProblem(file: { readonly name: string; readonly size: number; readonly type: string }): "type" | "size" | null {
  const isMp3 = file.type === "audio/mpeg" || file.type === "audio/mp3" || /\.mp3$/i.test(file.name);
  if (!isMp3) {
    return "type";
  }
  return file.size > maxCustomSoundBytes ? "size" : null;
}

// Playing
/**
 * Plays a sound in a page with audio, the offscreen document in Chrome and Edge or the background page in Firefox.
 * Firefox lets Web Audio play only after a click, but an audio element may play, so the tones are rendered into a WAV
 * file first and both browsers play that.
 */
export async function playSound(message: PlaySoundMessage): Promise<void> {
  if (message.sound === "custom") {
    await new Audio(message.dataUrl).play();
    return;
  }
  const url = URL.createObjectURL(new Blob([await renderSound(message.sound)], { type: "audio/wav" }));
  const audio = new Audio(url);
  audio.addEventListener("ended", () => URL.revokeObjectURL(url), { once: true });
  try {
    await audio.play();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/** Renders the tones of a built-in sound as a WAV file. */
async function renderSound(sound: BuiltInSound): Promise<ArrayBuffer> {
  const tones = soundTones(sound);
  const length = Math.max(...tones.map((item) => item.start + item.duration)) + 0.05;
  const context = new OfflineAudioContext(1, Math.ceil(length * sampleRate), sampleRate);
  for (const item of tones) {
    const oscillator = new OscillatorNode(context, { type: item.wave, frequency: item.frequency });
    const gain = new GainNode(context, { gain: 0 });
    const end = item.start + item.duration;
    // A short attack and an exponential decay avoid clicks at the start and the end of each tone.
    gain.gain.setValueAtTime(0, item.start);
    gain.gain.linearRampToValueAtTime(item.volume, item.start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(item.start);
    oscillator.stop(end);
  }
  const rendered = await context.startRendering();
  return wavFile(rendered.getChannelData(0), sampleRate);
}

/** A mono WAV file with 16-bit samples. */
export function wavFile(samples: Float32Array, rate: number): ArrayBuffer {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      data.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  text(0, "RIFF");
  data.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, "data");
  data.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => {
    data.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 0x7fff), true);
  });
  return data.buffer;
}
