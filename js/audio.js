// Motor de audio procedural con Web Audio API (sin archivos externos).
// Reproduce música navideña suave de caja de música/celesta, pasos en adoquín húmedo,
// recogida metálica de la llave, apriete de válvula, presión de tubería,
// gran erupción del géiser de agua y campanillas cristalinas al formarse el texto.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
    this._carolTimer = null;
    this._carolStep = 0;
    this._carolActive = false;
    this._carolVol = 0.055;

    // Música de fondo subida por el usuario (con soporte de bucle + desbloqueo automático en primer gesto)
    this.bgMusic = new Audio('./assets/musica.mp3?v=7');
    this.bgMusic.loop = true;
    this.bgMusic.preload = 'auto';
    this.bgMusic.volume = 0.62;
    this._bgTargetVol = 0.62;
    this._bgWanted = false;
    this._volTimer = null;
    this.bgMusic.addEventListener('error', (e) => {
      console.error('Error cargando musica.mp3:', e, this.bgMusic.error);
    });
  }

  _fadeBgMusic(target, fadeSec = 0.45) {
    this._bgTargetVol = Math.max(0, Math.min(1, target));
    if (!this.bgMusic) return;
    if (this._volTimer) clearInterval(this._volTimer);
    const start = this.bgMusic.volume;
    const steps = Math.max(1, Math.round((fadeSec * 1000) / 30));
    let n = 0;
    this._volTimer = setInterval(() => {
      n++;
      const t = Math.min(1, n / steps);
      try {
        this.bgMusic.volume = Math.max(0, Math.min(1, start + (this._bgTargetVol - start) * t));
      } catch {}
      if (t >= 1) {
        clearInterval(this._volTimer);
        this._volTimer = null;
      }
    }, 30);
  }

  startBgMusic(volume = 0.62) {
    this._bgWanted = true;
    this._bgTargetVol = volume;
    if (!this.bgMusic) return;
    if (this.muted) {
      this.bgMusic.muted = true;
      return;
    }
    this.bgMusic.muted = false;
    if (this.bgMusic.paused) {
      try {
        this.bgMusic.volume = volume;
      } catch {}
      const p = this.bgMusic.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          console.warn('Reproducción de música pendiente de interacción:', err?.message || err);
        });
      }
    } else {
      this._fadeBgMusic(volume, 0.45);
    }
  }

  ensureBgMusicPlaying() {
    if (this._bgWanted && !this.muted && this.bgMusic && this.bgMusic.paused) {
      this.bgMusic.play().catch(() => {});
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.78;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(3.0);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // Si se desbloquea el audio en cualquier gesto del usuario y la música debe sonar, la arrancamos
    if (this._bgWanted && !this.muted && this.bgMusic && this.bgMusic.paused) {
      this.bgMusic.play().catch(() => {});
    }
  }

  setMuted(mute) {
    this.muted = !!mute;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
    if (this.bgMusic) {
      this.bgMusic.muted = this.muted;
      if (!this.muted && this.bgMusic.paused) {
        this.bgMusic.play().catch(() => {});
      }
    }
    if (this.muted) {
      this.stopAmbientCarol();
    }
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

  _playBell(freq, startTime, dur = 1.2, vol = 0.1, type = 'sine') {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.24;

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

  // Arranca la música navideña de fondo proporcionada por el usuario
  startAmbientCarol(volume = 0.55) {
    this.unlock();
    this.startBgMusic(volume > 0.2 ? volume : 0.55);
  }

  setCarolVolume(volume) {
    const mapped = volume > 0.2 ? volume : (volume >= 0.08 ? 0.76 : 0.55);
    this._fadeBgMusic(mapped, 0.4);
  }

  startDanceMusic() {
    this.startBgMusic(0.78);
  }

  stopDanceMusic() {
    if (this.bgMusic && !this.bgMusic.paused) {
      this._fadeBgMusic(0.55, 0.35);
    }
  }

  stopAmbientCarol() {
    if (this._carolTimer) {
      clearInterval(this._carolTimer);
      this._carolTimer = null;
    }
  }

  playIntro(duration = 4.8) {
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Brisa invernal suave
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(760, now + duration * 0.48);
    filter.frequency.exponentialRampToValueAtTime(240, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + duration * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.05);

    // Arpegio cristalino de bienvenida
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    notes.forEach((f, idx) => {
      this._playBell(f, now + 0.35 + idx * 0.25, 1.9, 0.075);
    });
  }

  playStep() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420 + Math.random() * 180;
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 0.5, 0.08);
  }

  playClick(high = false) {
    if (!this._ready()) return;
    this._playBell(high ? 940 : 660, this.ctx.currentTime, 0.16, 0.065);
  }

  playHint() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._playBell(466.16, now, 0.2, 0.07);
    this._playBell(392.0, now + 0.11, 0.25, 0.065);
  }

  // Sonido metálico + destello de agua al coger la llave del suelo
  playPickupValve() {
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1260, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.24);

    this._playBell(880, now + 0.04, 0.5, 0.085);
    this._playBell(1318.5, now + 0.12, 0.65, 0.09);
  }

  // Sonido de carraca/herramienta trabajando en la tubería
  playWrenchClink(pitch = 1.0) {
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(1320 * pitch, now);
    osc2.frequency.setValueAtTime(2180 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(640 * pitch, now + 0.06);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850 * pitch;
    bp.Q.value = 3.2;

    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(bp);
    osc2.connect(bp);
    bp.connect(g).connect(this.master);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.1);
    osc2.stop(now + 0.1);
  }

  // Presión acumulándose dentro de la tubería antes de salir el géiser
  playPressureBuild(duration = 3.0) {
    this._fadeBgMusic(0.38, 0.3);
    this.unlock();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Vibración grave de la tubería
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + duration);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    lp.frequency.linearRampToValueAtTime(520, now + duration);
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.16, now + duration * 0.85);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.1);
    osc.connect(lp).connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.12);

    // Siseo creciente de vapor/agua a presión
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.9;
    bp.frequency.setValueAtTime(950, now);
    bp.frequency.exponentialRampToValueAtTime(4200, now + duration);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.008, now);
    ng.gain.linearRampToValueAtTime(0.18, now + duration);
    ng.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.1);
    src.connect(bp).connect(ng).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.12);

    // Tres golpes de apriete de llave sincronizados con el montaje
    this.playWrenchClink(0.95);
    setTimeout(() => this.playWrenchClink(1.08), 850);
    setTimeout(() => this.playWrenchClink(1.22), 1750);
    setTimeout(() => this.playWrenchClink(1.38), 2450);
  }

  // ¡Erupción del géiser de agua!
  playGeyserErupt(duration = 2.8) {
    this.unlock();
    this._fadeBgMusic(0.76, 0.35);
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Estallido hidráulico grave
    const boom = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(36, now + 0.65);
    bg.gain.setValueAtTime(0.62, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    boom.connect(bg).connect(this.master);
    boom.start(now);
    boom.stop(now + 0.75);

    // Gran rugido de agua a presión subiendo hacia el cielo
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.72;
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.45);
    bp.frequency.exponentialRampToValueAtTime(1150, now + duration);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.05, now);
    ng.gain.linearRampToValueAtTime(0.56, now + 0.14);
    ng.gain.exponentialRampToValueAtTime(0.14, now + duration);
    ng.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.6);

    src.connect(bp).connect(ng).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.65);

    // Destello de gotas ascendentes
    const tones = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    tones.forEach((f, idx) => {
      this._playBell(f, now + 0.15 + idx * 0.14, 1.5, 0.065);
    });
  }

  // Salpicadura suave para fuentes laterales de agua
  playWaterSplash() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(1400 + Math.random() * 1100, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.008, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now, Math.random() * 0.6, 0.55);
  }

  // Acorde cristalino cuando aparece el logo de Hamar en agua
  playHamarReveal() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this.playWaterSplash();
    const chord = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    chord.forEach((f, idx) => {
      this._playBell(f, now + idx * 0.09, 2.8, 0.095);
    });
  }

  // Campanillas mágicas cuando se forman las letras "Gabon Zoriontsuak!!" en agua
  playGreetingReveal() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this.playWaterSplash();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, idx) => {
      this._playBell(f, now + idx * 0.1, 3.2, 0.105);
    });
  }
}
