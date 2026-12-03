// Aether Circuit — sound. One job: every sound is a WebAudio oscillator or a
// short noise burst, generated at run time. No audio files, no network.
export function makeAudio() {
  const audio = {
    ctx: null,
    muted: false,
    humOsc: null,
    humGain: null,
    noiseBuf: null,
    ensure() {
      if (audio.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        audio.ctx = new AC();
        const len = audio.ctx.sampleRate * 0.5;
        audio.noiseBuf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
        const data = audio.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        audio.humOsc = audio.ctx.createOscillator();
        audio.humOsc.type = 'sawtooth';
        audio.humOsc.frequency.value = 55;
        const filter = audio.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        audio.humGain = audio.ctx.createGain();
        audio.humGain.gain.value = 0;
        audio.humOsc.connect(filter).connect(audio.humGain).connect(audio.ctx.destination);
        audio.humOsc.start();
      } catch {
        audio.ctx = null;
      }
    },
    setMuted(muted) {
      audio.muted = muted;
      if (audio.humGain) audio.humGain.gain.value = 0;
    },
    // Hover hum follows speed: pitch and volume rise with the ship.
    hum(speed, boosting) {
      if (!audio.ctx || audio.muted) return;
      const target = 0.02 + Math.min(0.06, (speed / 810) * 0.05) + (boosting ? 0.02 : 0);
      audio.humGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.1);
      audio.humOsc.frequency.setTargetAtTime(48 + (speed / 810) * 90 + (boosting ? 30 : 0), audio.ctx.currentTime, 0.1);
    },
    tone(freq, dur, type, gain, when = 0) {
      if (!audio.ctx || audio.muted) return;
      const t0 = audio.ctx.currentTime + when;
      const osc = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g).connect(audio.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    noise(dur, gain, freq) {
      if (!audio.ctx || audio.muted) return;
      const src = audio.ctx.createBufferSource();
      src.buffer = audio.noiseBuf;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(gain, audio.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + dur);
      src.connect(filter).connect(g).connect(audio.ctx.destination);
      src.start();
      src.stop(audio.ctx.currentTime + dur);
    },
    beep(final) {
      audio.tone(final ? 880 : 440, 0.16, 'square', 0.12);
    },
    go() {
      audio.tone(880, 0.35, 'square', 0.14);
      audio.tone(1320, 0.3, 'square', 0.08, 0.05);
    },
    boostWhoosh() { audio.noise(0.5, 0.16, 1400); },
    gateChime() { audio.tone(1046, 0.22, 'sine', 0.14); audio.tone(1568, 0.3, 'sine', 0.1, 0.08); },
    thud() { audio.noise(0.18, 0.22, 220); audio.tone(90, 0.2, 'sine', 0.2); },
    scrape() { audio.noise(0.1, 0.05, 3200); },
    nearMiss() { audio.noise(0.25, 0.1, 2600); },
    overheat() { audio.tone(220, 0.4, 'sawtooth', 0.12); audio.tone(180, 0.4, 'sawtooth', 0.12, 0.15); },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => audio.tone(f, 0.32, 'triangle', 0.14, i * 0.14));
    },
  };
  return audio;
}
