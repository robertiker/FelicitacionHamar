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

    // Música de fondo real (MP3) igual que himno.mp3 en San Mamés
    this.anthem = document.getElementById('bgMusicEl') || new Audio('./assets/musica_navidad.mp3');
    this.anthem.loop = true;
    this.anthem.preload = 'auto';
    this.anthem.volume = 0.62;
    this.anthemTargetVol = 0.62;
    this._volTimer = null;
    this._bgWanted = false;
    this._diagSent = false;

    // Respaldo Web Audio API por si el navegador bloquea o silencia <audio>
    this.bgBuffer = null;
    this.bgSource = null;
    this.bgGain = null;
    this._bgLoading = false;
    this._usingWebAudioBg = false;

    this.anthem.addEventListener('error', () => {
      this._reportDiag('audio_error', { code: this.anthem.error?.code, msg: this.anthem.error?.message });
      this._startWebAudioFallback();
    });
  }

  _reportDiag(tag, extra = {}) {
    try {
      const payload = {
        tag,
        href: location.href,
        muted: this.muted,
        ctxState: this.ctx?.state || 'none',
        usingWebAudioBg: this._usingWebAudioBg,
        el: this.anthem ? {
          src: this.anthem.currentSrc || this.anthem.src,
          paused: this.anthem.paused,
          muted: this.anthem.muted,
          vol: this.anthem.volume,
          rs: this.anthem.readyState,
          ns: this.anthem.networkState,
          ct: Number((this.anthem.currentTime || 0).toFixed(3)),
          dur: Number((this.anthem.duration || 0).toFixed(2)),
          err: this.anthem.error?.code || 0,
        } : null,
        ...extra,
      };
      fetch('/diag', { method: 'POST', body: JSON.stringify(payload) }).catch(() => {});
    } catch {}
  }

  async _startWebAudioFallback() {
    if (this._bgLoading || !this._bgWanted) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    if (this.bgSource) return;
    this._bgLoading = true;
    try {
      if (!this.bgBuffer) {
        const resp = await fetch('./assets/musica_navidad.mp3?v=11');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        this.bgBuffer = await this.ctx.decodeAudioData(buf);
      }
      if (!this.bgGain) {
        this.bgGain = this.ctx.createGain();
        this.bgGain.gain.value = this.anthemTargetVol;
        this.bgGain.connect(this.master);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this.bgBuffer;
      src.loop = true;
      src.connect(this.bgGain);
      src.onended = () => { if (this.bgSource === src) this.bgSource = null; };
      src.start(0);
      this.bgSource = src;
      this._usingWebAudioBg = true;
      try { this.anthem.pause(); } catch {}
      this._reportDiag('webaudio_fallback_started', { dur: Number(this.bgBuffer.duration.toFixed(2)) });
    } catch (err) {
      this._reportDiag('webaudio_fallback_err', { msg: err?.message || String(err) });
    } finally {
      this._bgLoading = false;
    }
  }

  startAnthem(volume = 0.62) {
    this._bgWanted = true;
    this.anthemTargetVol = volume;
    if (this._usingWebAudioBg) {
      this.setAnthemVolume(volume, 0.35);
      return;
    }
    if (!this.anthem) {
      this._startWebAudioFallback();
      return;
    }
    if (this.muted) {
      this.anthem.muted = true;
      return;
    }
    this.anthem.muted = false;
    this.anthem.volume = volume;
    if (this.anthem.paused) {
      const p = this.anthem.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this._reportDiag('audio_play_ok');
          // Comprueba a los 1.2s si realmente avanza; si no, conmuta a Web Audio API
          setTimeout(() => {
            if (this._bgWanted && !this.muted && !this._usingWebAudioBg && (this.anthem.paused || this.anthem.currentTime < 0.05)) {
              this._reportDiag('audio_stalled_switching');
              this._startWebAudioFallback();
            }
          }, 1200);
        }).catch((err) => {
          this._reportDiag('audio_play_rejected', { msg: err?.message || String(err) });
          this._startWebAudioFallback();
        });
      }
    } else {
      this.setAnthemVolume(volume, 0.35);
    }
  }

  restartAnthem(volume = 0.62) {
    if (this._usingWebAudioBg && this.bgSource) {
      this.setAnthemVolume(volume, 0.3);
      return;
    }
    if (this.anthem) {
      try { this.anthem.currentTime = 0; } catch {}
    }
    this.startAnthem(volume);
  }

  setAnthemVolume(target, fadeSec = 0.4) {
    this.anthemTargetVol = Math.max(0, Math.min(1, target));
    if (this._usingWebAudioBg && this.ctx && this.bgGain) {
      this.bgGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.bgGain.gain.setTargetAtTime(this.anthemTargetVol, this.ctx.currentTime, Math.max(0.05, fadeSec * 0.35));
      return;
    }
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

  startBgMusic(volume = 0.56) {
    this.startAnthem(volume);
  }

  ensureBgMusicPlaying() {
    if (this._bgWanted && !this.muted && this.anthem && this.anthem.paused) {
      this.anthem.play().catch(() => {});
    }
  }

  _fadeBgMusic(target, fadeSec = 0.4) {
    this.setAnthemVolume(target, fadeSec);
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
    if (this._bgWanted && !this.muted && this.anthem && this.anthem.paused) {
      this.anthem.play().catch(() => {});
    }
  }

  setMuted(mute) {
    this.muted = !!mute;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
    if (this.anthem) {
      this.anthem.muted = this.muted;
      if (!this.muted && this._bgWanted && this.anthem.paused) {
        this.anthem.play().catch(() => {});
      }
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
    this.startAnthem(0.72);
  }

  stopDanceMusic() {
    if (this.anthem && !this.anthem.paused) {
      this.setAnthemVolume(0.56, 0.35);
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
