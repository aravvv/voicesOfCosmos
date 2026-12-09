// A small synth in the browser, the same shape as src/audio_renderer.py:
// one soft pad, a sparse melody, and sparkles when the Sun is busy.
//
// Everything is scheduled from the numbers the page already fetched, so the
// piece plays without any server and without downloading an audio file.

const midiToHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Deterministic noise: the same snapshot always makes the same piece. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(music) {
  return Math.round(music.baseOctave * 1000 + music.tempo * 7 + music.rootShift * 13);
}

/**
 * Play the piece built from `music` (the object musicFor returns).
 * Returns { stop, done } where done resolves when the piece ends or is stopped.
 */
export function play(music, { seconds = 30 } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const context = new AudioCtx();

  const master = context.createGain();
  master.gain.setValueAtTime(0.0001, context.currentTime);
  master.connect(context.destination);

  // two short echoes, standing in for a room
  const delay = context.createDelay(1);
  delay.delayTime.value = 0.28;
  const feedback = context.createGain();
  feedback.gain.value = 0.22;
  const wet = context.createGain();
  wet.gain.value = 0.25;
  master.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(context.destination);

  const start = context.currentTime + 0.06;
  const level = 0.22 + (music.volume / 127) * 0.5;
  const random = seeded(seedFrom(music));

  const voice = (midi, at, hold, { peak, attack, release, type = 'sine', detune = 0 }) => {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = midiToHz(midi);
    if (detune) osc.detune.value = detune;

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + hold + release);

    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + hold + release + 0.05);
  };

  // pad: root, third and fifth, plus the seventh when the sky is bright
  const chord = [music.notes[0], music.notes[2], music.notes[4]];
  if (music.brightness > 0.7) chord.push(music.notes[6]);
  for (const note of chord) {
    voice(note, start, seconds * 0.95, {
      peak: 0.05 * level,
      attack: 1.2,
      release: 1.5,
      detune: 6,
    });
    voice(note, start, seconds * 0.95, {
      peak: 0.04 * level,
      attack: 1.4,
      release: 1.8,
      detune: -6,
    });
  }

  // melody: as many notes as the speed allows, drawn from the same scale
  const count = Math.max(1, Math.round(music.noteDensity * 12));
  const step = seconds / count;
  for (let index = 0; index < count; index += 1) {
    const note = music.notes[Math.floor(random() * music.notes.length)];
    voice(note, start + index * step, step * 0.85, {
      peak: 0.1 * level,
      attack: 0.06,
      release: 0.9,
      type: 'triangle',
    });
  }

  // sparkles when there is space weather to hear
  if (music.complexity > 0.5) {
    const sparkles = Math.round(music.complexity * 8);
    for (let index = 0; index < sparkles; index += 1) {
      const note = music.notes[Math.floor(random() * 4)] + 24;
      const at = start + random() * (seconds - 1);
      voice(note, at, 0.15, { peak: 0.03 * level, attack: 0.02, release: 0.6 });
    }
  }

  // fade up, and down at the end
  master.gain.exponentialRampToValueAtTime(level, start + 0.6);
  master.gain.setValueAtTime(level, start + seconds);
  master.gain.exponentialRampToValueAtTime(0.0001, start + seconds + 1.4);

  let finished = false;
  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const endTimer = setTimeout(() => {
    if (finished) return;
    finished = true;
    context.close();
    resolveDone();
  }, (seconds + 1.8) * 1000);

  return {
    done,
    stop() {
      if (finished) return;
      finished = true;
      clearTimeout(endTimer);
      const at = context.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setTargetAtTime(0.0001, at, 0.08);
      setTimeout(() => context.close(), 400);
      resolveDone();
    },
  };
}
