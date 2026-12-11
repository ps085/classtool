/**
 * Web Audio API 기반 교실 효과음 합성기 (외부 오디오 파일 불필요)
 */
const ClassroomAudio = (() => {
  let ctx = null;

  function getContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isEnabled() {
    return window.AppStore ? window.AppStore.getState().soundEnabled : true;
  }

  function playTone(freq, duration = 0.12, type = 'sine', volume = 0.18, delay = 0) {
    if (!isEnabled()) return;
    const audioCtx = getContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    tick() {
      playTone(880, 0.05, 'triangle', 0.08);
    },
    click() {
      playTone(540, 0.06, 'sine', 0.1);
    },
    timerFinish() {
      // 맑은 3단 차임벨
      playTone(659.25, 0.22, 'triangle', 0.22, 0);
      playTone(783.99, 0.22, 'triangle', 0.22, 0.18);
      playTone(1046.5, 0.45, 'triangle', 0.25, 0.36);
    },
    loopSwitch() {
      playTone(587.33, 0.15, 'sine', 0.18, 0);
      playTone(880, 0.22, 'sine', 0.2, 0.14);
    },
    winner() {
      playTone(523.25, 0.12, 'triangle', 0.18, 0);
      playTone(659.25, 0.12, 'triangle', 0.18, 0.1);
      playTone(783.99, 0.12, 'triangle', 0.18, 0.2);
      playTone(1046.5, 0.35, 'triangle', 0.22, 0.3);
    }
  };
})();
