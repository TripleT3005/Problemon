import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseSoundResult } from "../src/shared/messages.ts";
import { builtInSounds, customSoundProblem, isPlaySoundMessage, parseCustomSound, playSoundMessage, soundTones, wavFile } from "../src/shared/sounds.ts";

describe("soundTones", () => {
  test("makes short, audible sounds without clipping", () => {
    for (const sound of builtInSounds) {
      const tones = soundTones(sound);
      assert.ok(tones.length > 0, sound);
      const length = Math.max(...tones.map((tone) => tone.start + tone.duration));
      assert.ok(length > 0.3 && length <= 2, `${sound} lasts ${length} s`);
      for (const tone of tones) {
        assert.ok(tone.frequency >= 200 && tone.frequency <= 4000, `${sound} at ${tone.frequency} Hz`);
        assert.ok(tone.duration > 0 && tone.start >= 0, sound);
      }
      // Overlapping tones add up, so the tones sounding at the same time must stay below full scale together.
      for (const { start } of tones) {
        const sounding = tones.filter((tone) => tone.start <= start && start < tone.start + tone.duration);
        assert.ok(sounding.reduce((sum, tone) => sum + tone.volume, 0) <= 1, `${sound} at ${start} s`);
      }
    }
  });
});

describe("wavFile", () => {
  test("writes a mono 16-bit WAV file and limits the samples to full scale", () => {
    const file = new DataView(wavFile(new Float32Array([0, 0.5, -1, 2]), 44_100));
    const text = (offset: number) => String.fromCharCode(...[0, 1, 2, 3].map((index) => file.getUint8(offset + index)));
    assert.deepEqual([text(0), text(8), text(12), text(36)], ["RIFF", "WAVE", "fmt ", "data"]);
    assert.equal(file.byteLength, 44 + 8);
    assert.equal(file.getUint32(4, true), 36 + 8);
    assert.equal(file.getUint16(22, true), 1, "mono");
    assert.equal(file.getUint32(24, true), 44_100);
    assert.equal(file.getUint16(34, true), 16);
    assert.deepEqual(
      [0, 1, 2, 3].map((index) => file.getInt16(44 + index * 2, true)),
      [0, 16384, -32767, 32767],
    );
  });
});

describe("play sound message", () => {
  test("accepts the built-in sounds and the own sound", () => {
    assert.equal(isPlaySoundMessage(playSoundMessage("bell")), true);
    assert.equal(isPlaySoundMessage(playSoundMessage("custom", "data:audio/mpeg;base64,AAAA")), true);
    assert.equal(isPlaySoundMessage({ type: "play-sound", sound: "off", dataUrl: "" }), false);
    assert.equal(isPlaySoundMessage({ type: "play-sound", sound: "bell" }), false);
  });

  test("reads the answer of the playing page", () => {
    assert.deepEqual(parseSoundResult({ ok: true }), { ok: true });
    assert.deepEqual(parseSoundResult({ ok: false, detail: "NotAllowedError" }), { ok: false, detail: "NotAllowedError" });
    assert.deepEqual(parseSoundResult(undefined), { ok: false, detail: "" });
  });
});

describe("own sound", () => {
  test("keeps only audio data URLs", () => {
    assert.deepEqual(parseCustomSound({ name: "alarm.mp3", dataUrl: "data:audio/mpeg;base64,AAAA" }), {
      name: "alarm.mp3",
      dataUrl: "data:audio/mpeg;base64,AAAA",
    });
    assert.equal(parseCustomSound({ name: "page.html", dataUrl: "data:text/html;base64,AAAA" }), null);
    assert.equal(parseCustomSound("alarm.mp3"), null);
  });

  test("takes MP3 files up to 1 MB", () => {
    assert.equal(customSoundProblem({ name: "alarm.mp3", size: 500_000, type: "audio/mpeg" }), null);
    assert.equal(customSoundProblem({ name: "ALARM.MP3", size: 500_000, type: "" }), null);
    assert.equal(customSoundProblem({ name: "alarm.wav", size: 500_000, type: "audio/wav" }), "type");
    assert.equal(customSoundProblem({ name: "alarm.mp3", size: 1024 * 1024 + 1, type: "audio/mpeg" }), "size");
  });
});
