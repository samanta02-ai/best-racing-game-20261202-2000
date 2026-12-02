// Sound, synthesized with WebAudio — no audio files. An engine hum whose
// pitch follows the player's speed, countdown beeps, and a short finish
// jingle. Everything is guarded: in a browser without audio (or before the
// first gesture) the game simply stays silent.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  /** Create the context on the first user gesture (browsers require one). */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 110;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      engine = { osc1, osc2, filter };
    } catch {
      ctx = null;
    }
  }

  function beep(freq, seconds, delay = 0) {
    if (!ctx || muted) return;
    try {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.05);
    } catch {
      // A beep that cannot play is not worth crashing over.
    }
  }

  return {
    unlock,
    /** Engine hum follows speed (0..1) and throttle; silent when muted. */
    setEngine(speed01, throttle) {
      if (!ctx || !engine || !engineGain) return;
      const target = muted ? 0 : 0.015 + speed01 * 0.05 + (throttle > 0 ? 0.015 : 0);
      try {
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        engine.osc1.frequency.setTargetAtTime(55 + speed01 * 165, ctx.currentTime, 0.08);
        engine.osc2.frequency.setTargetAtTime(110 + speed01 * 330, ctx.currentTime, 0.08);
        engine.filter.frequency.setTargetAtTime(380 + speed01 * 900, ctx.currentTime, 0.1);
      } catch {
        // Ignore.
      }
    },
    /** 3-2-1 beeps (440 Hz) and the GO beep (880 Hz). */
    countBeep(number) {
      beep(number === 0 ? 880 : 440, number === 0 ? 0.5 : 0.18);
    },
    /** Four rising notes when the race ends. */
    finishJingle() {
      [523, 659, 784, 1046].forEach((freq, i) => beep(freq, 0.22, i * 0.14));
    },
    setMuted(value) {
      muted = value;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };
}
