// Motor de efectos de sonido procedural con Web Audio API (sin archivos externos).
// Se desbloquea automáticamente en el primer gesto del usuario (clic/tecla).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.masterGain = null;
    this.lastHitTime = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
    } catch {
      this.ctx = null;
    }
  }

  createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  ready() {
    return this.ctx && this.ctx.state === 'running' && !this.muted && this.masterGain;
  }

  tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.25, delay = 0) {
    if (!this.ready()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  noise(duration, filterFreq = 1200, filterType = 'bandpass', gainPeak = 0.2, delay = 0) {
    if (!this.ready() || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainPeak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  playAttack(heroId, isShadow = false) {
    if (!this.ready()) return;
    if (heroId === 'rey_arturo') {
      if (isShadow) {
        this.noise(0.18, 520, 'lowpass', 0.26);
        this.tone(240, 88, 0.2, 'sawtooth', 0.16);
      } else {
        this.noise(0.14, 1500, 'bandpass', 0.22);
        this.tone(420, 170, 0.18, 'triangle', 0.2);
      }
    } else if (heroId === 'atila') {
      this.noise(0.22, 680, 'lowpass', 0.28);
      this.tone(280, 95, 0.22, 'sawtooth', 0.18);
    } else if (heroId === 'robin_hood') {
      this.tone(680, 260, 0.1, 'triangle', 0.16);
      this.noise(0.08, 2600, 'highpass', 0.14);
    } else if (heroId === 'scathach') {
      this.tone(540, 190, 0.12, 'sawtooth', 0.12);
      this.tone(720, 260, 0.12, 'triangle', 0.12, 0.04);
    } else if (heroId === 'aquiles') {
      this.noise(0.09, 1900, 'bandpass', 0.18);
      this.tone(500, 210, 0.1, 'triangle', 0.18);
    } else if (heroId === 'circe') {
      this.tone(360, 620, 0.14, 'sine', 0.18);
    } else if (heroId === 'jack_destripador') {
      this.noise(0.06, 3200, 'highpass', 0.18);
      this.noise(0.06, 2800, 'highpass', 0.16, 0.05);
    } else if (heroId === 'juana_de_arco') {
      this.noise(0.14, 1100, 'bandpass', 0.22);
      this.tone(360, 520, 0.16, 'triangle', 0.18);
    } else if (heroId === 'gilgamesh') {
      this.tone(720, 340, 0.1, 'sawtooth', 0.12);
      this.tone(880, 440, 0.1, 'triangle', 0.11, 0.04);
      this.tone(1040, 520, 0.1, 'triangle', 0.1, 0.08);
    } else if (heroId === 'cu_chulainn') {
      this.tone(600, 175, 0.13, 'sawtooth', 0.15);
      this.noise(0.08, 2200, 'highpass', 0.15);
    } else if (heroId === 'alejandro_magno') {
      this.noise(0.12, 1800, 'bandpass', 0.24);
      this.tone(420, 140, 0.14, 'sawtooth', 0.16);
      this.tone(920, 520, 0.08, 'sine', 0.12, 0.02);
    } else if (heroId === 'nostradamus') {
      this.tone(520, 780, 0.12, 'sine', 0.14);
      this.tone(780, 420, 0.12, 'triangle', 0.1, 0.05);
    } else if (heroId === 'mata_hari') {
      this.noise(0.05, 3600, 'highpass', 0.14);
      this.tone(820, 560, 0.07, 'sine', 0.12, 0.03);
    } else if (heroId === 'beowulf') {
      this.noise(0.12, 420, 'lowpass', 0.28);
      this.tone(160, 70, 0.14, 'square', 0.16);
    } else if (heroId === 'miyamoto_musashi' || heroId === 'sasaki_kojiro') {
      this.noise(0.08, 2900, 'highpass', 0.18);
      this.tone(620, 240, 0.09, 'sawtooth', 0.12);
    } else if (heroId === 'atalanta') {
      this.tone(740, 320, 0.09, 'triangle', 0.15);
      this.tone(780, 340, 0.09, 'triangle', 0.14, 0.05);
    } else if (heroId === 'leonidas') {
      this.noise(0.14, 900, 'bandpass', 0.24);
      this.tone(240, 120, 0.16, 'triangle', 0.18);
    } else if (heroId === 'medusa') {
      this.noise(0.1, 2100, 'bandpass', 0.18);
      this.tone(440, 280, 0.12, 'sawtooth', 0.12);
    } else if (heroId === 'merlin') {
      this.tone(520, 860, 0.14, 'sine', 0.16);
    } else if (heroId === 'hercules') {
      this.noise(0.22, 340, 'lowpass', 0.32);
      this.tone(150, 58, 0.22, 'sawtooth', 0.2);
    }
  }

  playSuper(heroId, isShadow = false) {
    if (!this.ready()) return;
    if (heroId === 'rey_arturo') {
      this.noise(0.32, isShadow ? 480 : 1200, 'bandpass', 0.34);
      this.tone(isShadow ? 180 : 320, isShadow ? 60 : 640, 0.36, 'sawtooth', 0.22);
      this.tone(isShadow ? 120 : 520, isShadow ? 55 : 880, 0.32, 'triangle', 0.18, 0.06);
    } else if (heroId === 'atila') {
      this.noise(0.38, 360, 'lowpass', 0.38);
      this.tone(220, 48, 0.42, 'sawtooth', 0.26);
    } else if (heroId === 'circe') {
      this.tone(392, 784, 0.22, 'sine', 0.2);
      this.tone(523, 1046, 0.26, 'triangle', 0.18, 0.08);
    } else if (heroId === 'jack_destripador') {
      this.noise(0.36, 650, 'lowpass', 0.26);
      this.tone(280, 110, 0.28, 'sine', 0.18);
    } else if (heroId === 'aquiles') {
      this.tone(440, 880, 0.26, 'sawtooth', 0.16);
      this.noise(0.24, 1500, 'bandpass', 0.24);
    } else if (heroId === 'robin_hood') {
      this.tone(300, 150, 0.28, 'triangle', 0.2);
      this.noise(0.24, 900, 'bandpass', 0.24, 0.06);
    } else if (heroId === 'juana_de_arco') {
      this.tone(440, 659, 0.22, 'triangle', 0.2);
      this.tone(659, 880, 0.34, 'sine', 0.22, 0.1);
    } else if (heroId === 'gilgamesh') {
      for (let k = 0; k < 4; k++) {
        this.tone(640 + k * 120, 260, 0.14, 'sawtooth', 0.12, k * 0.06);
      }
    } else if (heroId === 'cu_chulainn') {
      this.tone(720, 180, 0.32, 'sawtooth', 0.2);
      this.noise(0.22, 2400, 'highpass', 0.2);
    } else if (heroId === 'alejandro_magno') {
      this.noise(0.3, 1400, 'bandpass', 0.28);
      this.tone(360, 760, 0.24, 'sawtooth', 0.18);
      this.tone(180, 90, 0.26, 'square', 0.12, 0.05);
    } else if (heroId === 'nostradamus') {
      this.tone(660, 220, 0.38, 'sine', 0.2);
      this.tone(330, 165, 0.42, 'triangle', 0.18, 0.08);
    } else if (heroId === 'mata_hari') {
      this.tone(587, 880, 0.2, 'sine', 0.18);
      this.tone(740, 1046, 0.26, 'sine', 0.18, 0.08);
    } else if (heroId === 'beowulf') {
      this.noise(0.34, 340, 'lowpass', 0.36);
      this.tone(190, 52, 0.36, 'sawtooth', 0.24);
    } else if (heroId === 'miyamoto_musashi' || heroId === 'sasaki_kojiro') {
      for (let k = 0; k < 3; k++) {
        this.noise(0.1, 2800, 'highpass', 0.2, k * 0.06);
        this.tone(680 + k * 90, 220, 0.12, 'sawtooth', 0.14, k * 0.06);
      }
    } else if (heroId === 'atalanta') {
      this.tone(640, 260, 0.22, 'triangle', 0.18);
      this.noise(0.28, 1900, 'bandpass', 0.22, 0.08);
    } else if (heroId === 'leonidas') {
      this.tone(260, 130, 0.32, 'sawtooth', 0.2);
      this.noise(0.24, 650, 'lowpass', 0.26);
    } else if (heroId === 'medusa') {
      this.tone(360, 760, 0.26, 'sawtooth', 0.18);
      this.tone(540, 220, 0.3, 'sine', 0.2, 0.08);
    } else if (heroId === 'merlin') {
      this.tone(523, 784, 0.2, 'sine', 0.2);
      this.tone(784, 1046, 0.32, 'triangle', 0.2, 0.1);
    } else if (heroId === 'hercules') {
      this.noise(0.42, 260, 'lowpass', 0.4);
      this.tone(140, 44, 0.42, 'sawtooth', 0.26);
    } else {
      this.tone(587, 190, 0.28, 'sawtooth', 0.2);
      this.noise(0.2, 1800, 'highpass', 0.2);
    }
  }

  playGadget() {
    this.tone(523, 784, 0.1, 'sine', 0.18);
    this.tone(784, 1046, 0.12, 'triangle', 0.16, 0.06);
  }

  playHit(crit = false) {
    if (!this.ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.055) return;
    this.lastHitTime = now;
    if (crit) {
      this.tone(620, 920, 0.1, 'square', 0.14);
      this.noise(0.08, 2200, 'highpass', 0.18);
    } else {
      this.tone(180, 95, 0.06, 'triangle', 0.12);
    }
  }

  playHeal() {
    this.tone(520, 740, 0.12, 'sine', 0.14);
  }

  playRegenTick() {
    this.tone(640, 880, 0.09, 'sine', 0.075);
  }

  playCountdownWarning() {
    this.tone(440, 587, 0.12, 'triangle', 0.16, 0);
    this.tone(587, 740, 0.18, 'triangle', 0.16, 0.12);
  }

  playRoundWin() {
    this.tone(523, 659, 0.12, 'triangle', 0.18, 0);
    this.tone(659, 784, 0.18, 'triangle', 0.2, 0.11);
  }

  playRoundLose() {
    this.tone(330, 247, 0.18, 'sawtooth', 0.14, 0);
    this.tone(247, 196, 0.24, 'sawtooth', 0.14, 0.14);
  }

  playFlaskBreak() {
    this.noise(0.14, 2400, 'bandpass', 0.2);
    this.tone(720, 260, 0.14, 'sine', 0.14);
  }

  playBoxBreak() {
    this.noise(0.2, 700, 'lowpass', 0.28);
    this.tone(160, 65, 0.16, 'square', 0.16);
  }

  playPickup(isPower = false) {
    if (isPower) {
      this.tone(440, 660, 0.09, 'triangle', 0.18);
      this.tone(660, 880, 0.12, 'triangle', 0.18, 0.07);
    } else {
      this.tone(587, 880, 0.08, 'sine', 0.16);
      this.tone(880, 1174, 0.1, 'sine', 0.15, 0.05);
    }
  }

  playKill() {
    this.tone(330, 523, 0.1, 'triangle', 0.2);
    this.tone(523, 659, 0.16, 'triangle', 0.2, 0.08);
  }

  playSuperReady() {
    this.tone(587, 880, 0.12, 'sine', 0.18);
    this.tone(880, 1174, 0.18, 'triangle', 0.18, 0.1);
  }

  playTick() {
    this.tone(880, 660, 0.05, 'sine', 0.12);
  }

  playClick() {
    this.tone(520, 420, 0.045, 'triangle', 0.1);
  }

  playVictory() {
    this.tone(523, 523, 0.14, 'triangle', 0.2, 0);
    this.tone(659, 659, 0.14, 'triangle', 0.2, 0.12);
    this.tone(784, 784, 0.14, 'triangle', 0.2, 0.24);
    this.tone(1046, 1046, 0.36, 'triangle', 0.24, 0.36);
  }

  playDefeat() {
    this.tone(392, 349, 0.2, 'sawtooth', 0.16, 0);
    this.tone(349, 293, 0.22, 'sawtooth', 0.16, 0.18);
    this.tone(261, 196, 0.38, 'sawtooth', 0.18, 0.36);
  }

  playCoin() {
    this.tone(988, 1319, 0.08, 'sine', 0.16, 0);
    this.tone(1319, 1568, 0.12, 'triangle', 0.14, 0.06);
  }

  playUpgrade() {
    this.tone(440, 554, 0.1, 'triangle', 0.18, 0);
    this.tone(554, 659, 0.1, 'triangle', 0.18, 0.08);
    this.tone(659, 880, 0.22, 'triangle', 0.22, 0.16);
  }

  playUnlock() {
    this.tone(523, 659, 0.12, 'triangle', 0.2, 0);
    this.tone(659, 784, 0.12, 'triangle', 0.2, 0.09);
    this.tone(784, 1046, 0.14, 'triangle', 0.22, 0.18);
    this.tone(1046, 1319, 0.34, 'sine', 0.24, 0.28);
  }

  playTrophyGain() {
    this.tone(587, 784, 0.12, 'triangle', 0.18, 0);
    this.tone(784, 988, 0.18, 'triangle', 0.2, 0.1);
  }

  playTrophyLoss() {
    this.tone(311, 247, 0.16, 'sawtooth', 0.11, 0);
    this.tone(247, 196, 0.22, 'sawtooth', 0.1, 0.12);
  }

  playDropOpen(rarityId = 'comun') {
    if (rarityId === 'legendario') {
      this.tone(392, 523, 0.12, 'triangle', 0.2, 0);
      this.tone(523, 659, 0.12, 'triangle', 0.22, 0.09);
      this.tone(659, 784, 0.14, 'triangle', 0.22, 0.18);
      this.tone(784, 1046, 0.18, 'sawtooth', 0.16, 0.27);
      this.tone(1046, 1568, 0.42, 'sine', 0.26, 0.38);
      this.noise(0.18, 2200, 'highpass', 0.14, 0.27);
    } else if (rarityId === 'epico') {
      this.tone(440, 659, 0.14, 'triangle', 0.2, 0);
      this.tone(659, 880, 0.18, 'triangle', 0.2, 0.11);
      this.tone(880, 1174, 0.28, 'sine', 0.22, 0.22);
    } else if (rarityId === 'raro') {
      this.tone(494, 740, 0.12, 'triangle', 0.18, 0);
      this.tone(740, 988, 0.22, 'sine', 0.18, 0.1);
    } else {
      this.tone(440, 587, 0.12, 'triangle', 0.16, 0);
      this.tone(587, 659, 0.16, 'sine', 0.16, 0.09);
    }
  }

  playAltarComplete(isBlue = true) {
    if (isBlue) {
      this.tone(523, 659, 0.14, 'triangle', 0.2, 0);
      this.tone(659, 784, 0.16, 'triangle', 0.22, 0.1);
      this.tone(784, 1046, 0.32, 'sine', 0.24, 0.2);
    } else {
      this.tone(330, 277, 0.18, 'sawtooth', 0.14, 0);
      this.tone(277, 220, 0.26, 'sawtooth', 0.14, 0.14);
    }
  }

  playKick(power = false) {
    this.tone(power ? 260 : 180, 65, power ? 0.16 : 0.1, 'triangle', power ? 0.26 : 0.18);
    if (power) this.noise(0.1, 1400, 'bandpass', 0.22);
  }

  playGoal(isBlue = true) {
    if (isBlue) {
      this.tone(523, 523, 0.1, 'triangle', 0.22, 0);
      this.tone(659, 659, 0.1, 'triangle', 0.22, 0.1);
      this.tone(784, 784, 0.12, 'triangle', 0.24, 0.2);
      this.tone(1046, 1319, 0.42, 'sine', 0.28, 0.32);
      this.noise(0.35, 1600, 'bandpass', 0.2, 0.2);
    } else {
      this.tone(392, 311, 0.18, 'sawtooth', 0.16, 0);
      this.tone(311, 220, 0.34, 'sawtooth', 0.16, 0.16);
    }
  }

  playGem() {
    this.tone(880, 1319, 0.08, 'sine', 0.14, 0);
    this.tone(1319, 1760, 0.16, 'triangle', 0.16, 0.06);
  }

  playPurchase() {
    this.tone(523, 659, 0.09, 'triangle', 0.18, 0);
    this.tone(659, 880, 0.11, 'triangle', 0.2, 0.08);
    this.tone(880, 1319, 0.22, 'sine', 0.22, 0.16);
  }
}
