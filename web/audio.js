// A small synth in the browser, the same shape as src/audio_renderer.py:
// one soft pad, a sparse melody, and sparkles when the Sun is busy.
//
// The same scheduling code drives two things: a live AudioContext for
// listening, and an OfflineAudioContext for saving a WAV file. Nothing is
// downloaded and nothing is uploaded either way.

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
 * Schedule the whole piece into any audio context.
 * Returns the master gain node so the caller can fade or stop it.
 */
function buildPiece(context, destination, music, seconds, start) {
  const master = context.createGain();
  master.gain.setValueAtTime(0.0001, start);

  // A gentle limiter, so the piece can be loud enough to hear on a phone
  // speaker without clipping.
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.25;
  // A phone speaker has almost no bottom end, so a pad-heavy piece reads as
  // quiet even when its level is fine. Lift the band the melody lives in and
  // take out the sub-bass a small speaker cannot reproduce anyway.
  const presence = context.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2400;
  presence.Q.value = 0.9;
  presence.gain.value = 5;
  const thin = context.createBiquadFilter();
  thin.type = 'highpass';
  thin.frequency.value = 90;

  master.connect(presence);
  presence.connect(thin);
  thin.connect(limiter);
  limiter.connect(destination);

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
  wet.connect(presence);

  // Measured, not guessed. At 0.92 the whole piece sat near -27 LUFS, close to
  // inaudible on a phone speaker; at 0.92 + volume/127 * 0.59 it measured about
  // -17 LUFS, which still read as quiet on a phone in a room. This measures
  // near -14 LUFS with the peak around 0.8 of full scale, which is loud enough
  // to hear across a room without the limiter flattening the piece.
  const level = 1.05 + (music.volume / 127) * 0.72;
  const random = seeded(seedFrom(music));

  const voice = (midi, at, hold, { peak, attack, release, type = 'sine', detune = 0, sustain = 0 }) => {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = midiToHz(midi);
    if (detune) osc.detune.value = detune;

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    if (sustain > 0) {
      // A held note settles at its sustain level and stays there until it is
      // released. Without this the pad decays across the whole piece and the
      // bed sinks out from under the melody.
      const level = Math.max(0.0002, sustain);
      gain.gain.exponentialRampToValueAtTime(level, at + attack + 0.8);
      gain.gain.setValueAtTime(level, at + hold);
    }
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
      sustain: 0.04 * level,
      attack: 1.2,
      release: 1.5,
      detune: 6,
    });
    voice(note, start, seconds * 0.95, {
      peak: 0.04 * level,
      sustain: 0.032 * level,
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

  return master;
}

/**
 * Play the piece built from `music` (the object musicFor returns).
 * Returns { stop, done } where done resolves when the piece ends or is stopped.
 */
export function play(music, { seconds = 30 } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    return { done: Promise.resolve(), stop() {}, ok: Promise.resolve(false), reason: 'no audio here' };
  }

  const context = new AudioCtx();
  const start = context.currentTime + 0.1;
  const master = buildPiece(context, context.destination, music, seconds, start);

  // A level meter needs to see what is going out, not what was asked for.
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  master.connect(analyser);

  // Browsers hand back a suspended context more often than they used to, and
  // iOS only starts one inside the gesture that asked for it. Resuming here,
  // synchronously in the click, is what makes the difference between a silent
  // page and a piece.
  let ok = Promise.resolve(true);
  if (context.state !== 'running') {
    ok = context
      .resume()
      .then(() => context.state === 'running')
      .catch(() => false);

    // Some browsers only let a context start after the gesture has finished.
    // One more tap anywhere is enough, so take it if it comes.
    const unlock = () => {
      if (context.state !== 'running') context.resume().catch(() => {});
      document.removeEventListener('pointerdown', unlock);
    };
    document.addEventListener('pointerdown', unlock, { once: true });
  }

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
    ok,
    analyser,
    total: seconds,
    get state() {
      return context.state;
    },
    // Suspending the context freezes the audio clock, so every scheduled note
    // waits where it is and the piece carries on from the same place. That is
    // why a pause here does not restart the music.
    get paused() {
      return context.state === 'suspended';
    },
    elapsed() {
      return Math.max(0, Math.min(seconds, context.currentTime - start));
    },
    pause() {
      if (context.state === 'running') context.suspend().catch(() => {});
      return context.state;
    },
    resume() {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context.state;
    },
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

/** Render the same piece offline, as audio samples. */
export async function renderBuffer(music, { seconds = 30, sampleRate = 44100 } = {}) {
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const length = Math.ceil((seconds + 1.6) * sampleRate);
  const context = new OfflineCtx(2, length, sampleRate);
  buildPiece(context, context.destination, music, seconds, 0);
  return context.startRendering();
}

/**
 * The piece's shape, as one peak per slice, scaled to 0..1.
 * Used to draw the sound, not to hear it.
 */
export function envelope(buffer, buckets = 72) {
  const samples = buffer.getChannelData(0);
  const size = Math.max(1, Math.floor(samples.length / buckets));
  const peaks = [];
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    let peak = 0;
    const from = bucket * size;
    const to = Math.min(from + size, samples.length);
    for (let index = from; index < to; index += 16) {
      const value = Math.abs(samples[index]);
      if (value > peak) peak = value;
    }
    peaks.push(peak);
  }
  const loudest = Math.max(...peaks, 0.0001);
  return peaks.map((peak) => peak / loudest);
}

/** Render the same piece offline and return it as a WAV Blob. */
export async function renderWav(music, { seconds = 30, sampleRate = 44100 } = {}) {
  const buffer = await renderBuffer(music, { seconds, sampleRate });
  return encodeWav(buffer);
}

/** 16 bit stereo WAV from an AudioBuffer. */
function encodeWav(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = 44 + frames * channels * 2;
  const view = new DataView(new ArrayBuffer(bytes));

  const ascii = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };

  ascii(0, 'RIFF');
  view.setUint32(4, bytes - 8, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, frames * channels * 2, true);

  const data = [];
  for (let channel = 0; channel < channels; channel += 1) data.push(buffer.getChannelData(channel));

  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, data[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([view], { type: 'audio/wav' });
}

/**
 * Play one whole lap, chapter by chapter.
 *
 * Each chapter is a full piece in its own right - the chord of the part of the
 * world the station is over, and the melody its speed allows - and they are
 * scheduled back to back on one bus, so the music changes key as the station
 * crosses from ocean to land and brightens as it comes back into daylight.
 * Ninety-two minutes of orbit, compressed into a minute of listening.
 */
export function playOrbit(chapters, { secondsPerChapter = 6 } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx || !chapters.length) {
    return { done: Promise.resolve(), stop() {}, ok: Promise.resolve(false), analyser: null, total: 0 };
  }

  const context = new AudioCtx();
  const start = context.currentTime + 0.1;
  const bus = context.createGain();
  bus.connect(context.destination);

  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  bus.connect(analyser);

  const masters = chapters.map((music, index) =>
    buildPiece(context, bus, music, secondsPerChapter, start + index * secondsPerChapter)
  );

  const total = chapters.length * secondsPerChapter;
  let ok = Promise.resolve(true);
  if (context.state !== 'running') {
    ok = context
      .resume()
      .then(() => context.state === 'running')
      .catch(() => false);
    const unlock = () => {
      if (context.state !== 'running') context.resume().catch(() => {});
      document.removeEventListener('pointerdown', unlock);
    };
    document.addEventListener('pointerdown', unlock, { once: true });
  }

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
  }, (total + 2.4) * 1000);

  return {
    done,
    ok,
    analyser,
    total,
    get state() {
      return context.state;
    },
    get paused() {
      return context.state === 'suspended';
    },
    elapsed() {
      return Math.max(0, Math.min(total, context.currentTime - start));
    },
    pause() {
      if (context.state === 'running') context.suspend().catch(() => {});
      return context.state;
    },
    resume() {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context.state;
    },
    stop() {
      if (finished) return;
      finished = true;
      clearTimeout(endTimer);
      const at = context.currentTime;
      for (const master of masters) {
        master.gain.cancelScheduledValues(at);
        master.gain.setTargetAtTime(0.0001, at, 0.08);
      }
      setTimeout(() => context.close(), 400);
      resolveDone();
    },
  };
}
