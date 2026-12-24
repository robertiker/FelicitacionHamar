// Motor de audio procedural con Web Audio API (sin archivos externos).
// Reproduce viento cinematográfico, música festiva al bailar, mecha chispeando,
// lanzamiento del cohete, explosión del escudo dorado y campanas navideñas.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.danceTimer = null;
    this.danceStep = 0;

    // Himno de fondo (audio real proporcionado por el usuario)
    this.anthem = new Audio('./assets/himno.mp3');
    this.anthem.loop = true;
    this.anthem.preload = 'auto';
    this.anthem.volume = 0.52;
    this.anthemTargetVol = 0.52;
    this._volTimer = null;
  }

  startAnthem(volume = 0.52) {
    this.anthemTargetVol = volume;
    if (!this.anthem) return;
    if (this.muted) {
      this.anthem.muted = true;
      return;
    }
    this.anthem.muted = false;
    this.setAnthemVolume(volume, 0.45);
    if (this.anthem.paused) {
      this.anthem.play().catch(() => {});
    }
  }

  setAnthemVolume(target, fadeSec = 0.4) {
    this.anthemTargetVol = Math.max(0, Math.min(1, target));
    if (!this.anthem) return;
    if (this._volTimer) clearInterval(this._volTimer);
    const start = this.anthem.volume;
    const steps = Math.max(1, Math.round((fadeSec * 1000) / 30));
    let n = 0;
    this._volTimer = setInterval(() => {
      n++;
      const t = Math.min(1, n / steps);
      try {
        this.anthem.volume = Math.max(0, Math.min(1, start + (this.anthemTargetVol - start) * t));
      } catch {}
      if (t >= 1) {
        clearInterval(this._volTimer);
        this._volTimer = null;
      }
    }, 30);
  }

  restartAnthem(volume = 0.52) {
    if (!this.anthem) return;
    try {
      this.anthem.currentTime = 0;
    } catch {}
    this.startAnthem(volume);
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(2.5);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(mute) {
    this.muted = !!mute;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
    if (this.anthem) {
      this.anthem.muted = this.muted;
      if (!this.muted && this.anthem.paused) {
        this.anthem.play().catch(() => {});
      }
    }
    if (this.muted) this.stopDanceMusic();
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  _ready() {
    return this.ctx && this.master && !this.muted && this.ctx.state === 'running';
  }

  _createNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  playIntroFly(duration = 6.0) {
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Viento cinematográfico de descenso hacia San Mamés
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + duration * 0.3);
    gain.gain.linearRampToValueAtTime(0.18, now + duration * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.05);

    // Acorde suave navideño de entrada (celesta / campanas)
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((freq, idx) => {
      this._playBell(freq, now + 0.35 + idx * 0.24, 1.8, 0.09);
    });
    // Nota de llegada al césped
    this._playBell(587.33, now + duration - 0.55, 1.6, 0.1);
    this._playBell(783.99, now + duration - 0.35, 1.8, 0.1);
    this._playBell(1046.5, now + duration - 0.15, 2.1, 0.12);
  }

  _playBell(freq, startTime, dur = 1.2, vol = 0.12) {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.28;

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(g);
    osc2.connect(g2).connect(g);
    g.connect(this.master);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + dur + 0.05);
    osc2.stop(startTime + dur + 0.05);
  }

  playStep() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260 + Math.random() * 140;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 0.5, 0.08);
  }

  playClick(high = false) {
    if (!this._ready()) return;
    this._playBell(high ? 880 : 620, this.ctx.currentTime, 0.16, 0.07);
  }

  playHint() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._playBell(440, now, 0.22, 0.08);
    this._playBell(392, now + 0.11, 0.28, 0.07);
  }

  playKick() {
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // Golpe seco potente del balón
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);

    // Chasquido corto del empeine
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(bp).connect(ng).connect(this.master);
    src.start(now, Math.random() * 0.4, 0.07);
  }

  playBallBounce() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.1);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  // Toque suave de balón al levantar y dar toques
  playSoftTap(pitch = 1.0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(72 * pitch, now + 0.08);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playJump() {
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.19);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  startDanceMusic() {
    // El himno del Athletic Club ya suena de fondo; lo subimos con energía al bailar
    this.startAnthem(0.68);
  }

  stopDanceMusic() {
    if (this.danceTimer) {
      clearInterval(this.danceTimer);
      this.danceTimer = null;
    }
    if (this.anthem && !this.anthem.paused) {
      this.setAnthemVolume(0.5, 0.35);
    }
  }

  playFuseSizzle(duration = 3.0) {
    this.stopDanceMusic();
    this.setAnthemVolume(0.28, 0.3);
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Chisporroteo continuo de la mecha
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.linearRampToValueAtTime(5200, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.2);
    gain.gain.linearRampToValueAtTime(0.32, now + duration - 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.05);

    // Pulsos sutiles de cuenta atrás (3, 2, 1)
    for (let i = 0; i < 3; i++) {
      const t = now + i * (duration / 3);
      this._playBell(520 + i * 160, t, 0.25, 0.09);
    }
  }

  playRocketLaunch(duration = 2.5) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Rugido ascendente del cohete
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.7);
    filter.frequency.exponentialRampToValueAtTime(750, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.02, now + duration);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.05);

    // Silbido ascendente
    const wh = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    wh.type = 'sine';
    wh.frequency.setValueAtTime(320, now);
    wh.frequency.exponentialRampToValueAtTime(1650, now + duration * 0.92);
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(0.14, now + 0.25);
    wg.gain.exponentialRampToValueAtTime(0.001, now + duration);
    wh.connect(wg).connect(this.master);
    wh.start(now);
    wh.stop(now + duration + 0.04);
  }

  playCrestExplosion() {
    this.setAnthemVolume(0.68, 0.45);
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Gran detonación grave
    const boomOsc = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(135, now);
    boomOsc.frequency.exponentialRampToValueAtTime(28, now + 0.95);
    bg.gain.setValueAtTime(0.75, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    boomOsc.connect(bg).connect(this.master);
    boomOsc.start(now);
    boomOsc.stop(now + 1.2);

    // Onda de choque de fuegos artificiales
    const burst = this.ctx.createBufferSource();
    burst.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4200, now);
    lp.frequency.exponentialRampToValueAtTime(320, now + 1.6);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.65, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
    burst.connect(lp).connect(ng).connect(this.master);
    burst.start(now);
    burst.stop(now + 1.9);

    // Chisporroteos dorados retardados
    for (let i = 0; i < 8; i++) {
      const t = now + 0.18 + Math.random() * 1.15;
      const cr = this.ctx.createBufferSource();
      cr.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600 + Math.random() * 3400;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.11, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.16 + Math.random() * 0.18);
      cr.connect(bp).connect(cg).connect(this.master);
      cr.start(t, Math.random(), 0.36);
    }

    // Arpegio dorado triunfal al aparecer el escudo del Athletic Club
    const chord = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    chord.forEach((f, idx) => {
      this._playBell(f, now + 0.25 + idx * 0.12, 2.8, 0.11);
    });
  }

  playGreetingReveal() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      this._playBell(f, now + idx * 0.11, 3.2, 0.11);
    });
  }

  playSmallFirework() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900 + Math.random() * 1100, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now, Math.random() * 0.4, 0.6);
  }
}
