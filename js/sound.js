// Tạo âm thanh tổng hợp bằng Web Audio API (hoạt động 100% offline trên iPhone Safari)
window.SoundFX = (() => {
  let ctx = null;
  let muted = localStorage.getItem('joey_vn_muted') === '1';

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'triangle', gainVal = 0.14, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      localStorage.setItem('joey_vn_muted', muted ? '1' : '0');
      return muted;
    },
    draw: () => {
      tone(520, 0.07, 'sine', 0.1);
      tone(780, 0.08, 'triangle', 0.08, 0.04);
    },
    summon: () => {
      tone(220, 0.14, 'sawtooth', 0.12);
      tone(330, 0.16, 'triangle', 0.14, 0.07);
      tone(440, 0.22, 'triangle', 0.14, 0.14);
    },
    set: () => {
      tone(180, 0.09, 'square', 0.08);
    },
    spell: () => {
      tone(587, 0.12, 'sine', 0.12);
      tone(880, 0.18, 'sine', 0.12, 0.08);
      tone(1174, 0.24, 'triangle', 0.1, 0.16);
    },
    trap: () => {
      tone(660, 0.1, 'sawtooth', 0.13);
      tone(440, 0.14, 'sawtooth', 0.13, 0.08);
      tone(880, 0.2, 'square', 0.1, 0.16);
    },
    attack: () => {
      tone(320, 0.08, 'sawtooth', 0.16);
      tone(160, 0.18, 'sawtooth', 0.18, 0.05);
    },
    damage: () => {
      tone(150, 0.22, 'sawtooth', 0.2);
      tone(95, 0.28, 'square', 0.16, 0.06);
    },
    coin: () => {
      tone(987, 0.08, 'sine', 0.12);
      tone(1318, 0.16, 'sine', 0.12, 0.07);
    },
    win: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, i * 0.1));
    },
    lose: () => {
      [392, 349, 311, 261].forEach((f, i) => tone(f, 0.26, 'sawtooth', 0.12, i * 0.14));
    }
  };
})();
