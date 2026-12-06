// Synthesised sound only: every effect is an oscillator or filtered noise built
// in code, so the game ships no audio files and makes no network request. The
// context is created on the first user gesture (browsers block sound before
// one) and every call is guarded, so a headless run without audio still plays.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let thrustNodes = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freqStart, freqEnd, duration, type, volume, when = 0) {
    if (!ensure() || muted) return;
    try {
      const t0 = context.currentTime + when;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noiseBurst(duration, volume, filterFreq) {
    if (!ensure() || muted) return;
    try {
      const t0 = context.currentTime;
      const length = Math.floor(context.sampleRate * duration);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(t0);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call on any gesture so later sounds are allowed to play. */
    unlock() {
      resume();
    },
    toggleMute() {
      muted = !muted;
      if (thrustNodes) this.setThrust(false);
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** A continuous engine hum while thrusting; call every frame. `level`
     * is 0..1 of top speed: the hum rises in pitch as the ship goes faster. */
    setThrust(on, level = 0.5) {
      if (!ensure()) return;
      try {
        const pitch = 52 + Math.max(0, Math.min(1, level)) * 46;
        const cutoff = 320 + Math.max(0, Math.min(1, level)) * 380;
        if (on && !thrustNodes) {
          const osc = context.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = pitch;
          const filter = context.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = cutoff;
          const gain = context.createGain();
          gain.gain.value = muted ? 0 : 0.07;
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(master);
          osc.start();
          thrustNodes = { osc, filter, gain };
        } else if (!on && thrustNodes) {
          const nodes = thrustNodes;
          thrustNodes = null;
          nodes.gain.gain.setTargetAtTime(0, context.currentTime, 0.05);
          nodes.osc.stop(context.currentTime + 0.3);
        } else if (thrustNodes) {
          thrustNodes.osc.frequency.setTargetAtTime(pitch, context.currentTime, 0.08);
          thrustNodes.filter.frequency.setTargetAtTime(cutoff, context.currentTime, 0.08);
          thrustNodes.gain.gain.value = muted ? 0 : 0.07;
        }
      } catch {
        thrustNodes = null;
      }
    },
    scan() {
      tone(1180, 320, 0.55, 'sine', 0.22);
      tone(1560, 420, 0.4, 'sine', 0.1, 0.08);
    },
    /** The scan's answer: a rising chime when it lights a site up. */
    reveal() {
      tone(1560, 1560, 0.12, 'sine', 0.14);
      tone(2093, 2093, 0.22, 'sine', 0.12, 0.1);
    },
    discover() {
      tone(523, 523, 0.16, 'triangle', 0.2);
      tone(659, 659, 0.16, 'triangle', 0.2, 0.12);
      tone(784, 784, 0.3, 'triangle', 0.22, 0.24);
      tone(1046, 1046, 0.34, 'triangle', 0.18, 0.36);
    },
    /** The shield lattice eating a rock: a metallic thud, no damage. */
    shield() {
      tone(440, 220, 0.2, 'triangle', 0.18);
      noiseBurst(0.1, 0.12, 2000);
    },
    pickup() {
      tone(880, 1320, 0.12, 'sine', 0.16);
    },
    refuel() {
      tone(300, 520, 0.14, 'sine', 0.1);
    },
    hit() {
      noiseBurst(0.22, 0.3, 900);
      tone(140, 55, 0.25, 'square', 0.14);
    },
    denied() {
      tone(220, 160, 0.14, 'square', 0.12);
    },
    click() {
      tone(660, 660, 0.06, 'sine', 0.1);
    },
  };
}
