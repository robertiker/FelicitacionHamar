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

    // Motor de villancicos procedurales en Web Audio API (mismo canal garantizado que los efectos)
    this.bgGain = null;
    this._bgWanted = false;
    this._bgTargetVol = 0.65;
    this._bgTimer = null;
    this._bgBeat = 0;
    this._bgDancing = false;
    this._carolSeq = this._buildChristmasMedley();
  }

  // Arreglo musical completo de villancicos ("Jingle Bells" + "We Wish You a Merry Christmas")
  _buildChristmasMedley() {
    // Notas en Hz (G mayor: alegre, brillante y navideño)
    const N = {
      _: 0,
      G2: 98.00, A2: 110.00, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, Fs3: 185.00, G3: 196.00,
      A3: 220.00, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.00,
      A4: 440.00, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880.00,
    };
    const Gmaj = [N.G3, N.B3, N.D4];
    const Cmaj = [N.C3, N.E3, N.G3];
    const D7   = [N.D3, N.Fs3, N.C4];
    const Em   = [N.E3, N.G3, N.B3];
    const Am   = [N.A3, N.C4, N.E4];
    const B7   = [N.B2, N.Fs3, N.A3];

    // Cada paso = 1 corchea (0.24s aprox., tempo alegre de 125 BPM)
    // { m: melodía, b: bajo, c: acorde, s: cascabel (true/false) }
    const step = (m, b = 0, c = null, s = false) => ({ m, b, c, s });

    const seq = [
      // --- Jingle Bells (estribillo en Sol mayor) ---
      step(N.B4, N.G2, Gmaj, true), step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.B4, N.G2, null, true), step(N._), step(N._, 0, null, true), step(N._),
      step(N.B4, N.G2, Gmaj, true), step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.B4, N.G2, null, true), step(N._), step(N._, 0, null, true), step(N._),

      step(N.B4, N.G2, Gmaj, true), step(N._), step(N.D5, 0, null, true), step(N._),
      step(N.G4, N.G2, null, true), step(N._), step(N.A4, 0, null, true), step(N._),
      step(N.B4, N.G2, Gmaj, true), step(N._), step(N._, 0, null, true), step(N._),
      step(N._,  N.D3, null, true), step(N._), step(N._, 0, null, true), step(N._),

      step(N.C5, N.C3, Cmaj, true), step(N._), step(N.C5, 0, null, true), step(N._),
      step(N.C5, N.C3, null, true), step(N._), step(N.C5, 0, null, true), step(N._),
      step(N.C5, N.G2, Gmaj, true), step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.B4, N.G2, null, true), step(N._), step(N.B4, 0, null, true), step(N.B4),

      step(N.B4, N.A2, Am, true),   step(N._), step(N.A4, 0, null, true), step(N._),
      step(N.A4, N.D3, D7, true),   step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.A4, N.D3, D7, true),   step(N._), step(N._, 0, null, true), step(N._),
      step(N.D5, N.D3, D7, true),   step(N._), step(N._, 0, null, true), step(N._),

      // Segunda vuelta Jingle Bells (final feliz)
      step(N.B4, N.G2, Gmaj, true), step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.B4, N.G2, null, true), step(N._), step(N._, 0, null, true), step(N._),
      step(N.B4, N.G2, Gmaj, true), step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.B4, N.G2, null, true), step(N._), step(N._, 0, null, true), step(N._),

      step(N.B4, N.G2, Gmaj, true), step(N._), step(N.D5, 0, null, true), step(N._),
      step(N.G4, N.G2, null, true), step(N._), step(N.A4, 0, null, true), step(N._),
      step(N.B4, N.G2, Gmaj, true), step(N._), step(N._, 0, null, true), step(N._),
      step(N._,  N.G2, null, true), step(N._), step(N._, 0, null, true), step(N._),

      step(N.C5, N.C3, Cmaj, true), step(N._), step(N.C5, 0, null, true), step(N._),
      step(N.C5, N.C3, null, true), step(N._), step(N.C5, 0, null, true), step(N._),
      step(N.C5, N.G2, Gmaj, true), step(N._), step(N.B4, 0, null, true), step(N._),
      step(N.B4, N.G2, null, true), step(N._), step(N.B4, 0, null, true), step(N.B4),

      step(N.D5, N.D3, D7, true),   step(N._), step(N.D5, 0, null, true), step(N._),
      step(N.C5, N.D3, D7, true),   step(N._), step(N.A4, 0, null, true), step(N._),
      step(N.G4, N.G2, Gmaj, true), step(N._), step(N._, 0, null, true), step(N._),
      step(N._,  N.G2, Gmaj, true), step(N._), step(N.D4, 0, null, true), step(N._),

      // --- We Wish You a Merry Christmas ---
      step(N.G4, N.G2, Gmaj, true), step(N._),
      step(N.G4, 0, null, true),    step(N.A4),
      step(N.G4, 0, null, true),    step(N.Fs4),
      step(N.E4, N.C3, Cmaj, true), step(N._),
      step(N.E4, 0, null, true),    step(N._),
      step(N.E4, N.A2, Am, true),   step(N._),
      step(N.A4, 0, null, true),    step(N._),
      step(N.A4, 0, null, true),    step(N.B4),
      step(N.A4, 0, null, true),    step(N.G4),
      step(N.Fs4, N.D3, D7, true),  step(N._),
      step(N.D4, 0, null, true),    step(N._),
      step(N.D4, N.B2, B7, true),   step(N._),

      step(N.B4, N.E3, Em, true),   step(N._),
      step(N.B4, 0, null, true),    step(N.C5),
      step(N.B4, 0, null, true),    step(N.A4),
      step(N.G4, N.A2, Am, true),   step(N._),
      step(N.E4, 0, null, true),    step(N._),
      step(N.D4, N.C3, Cmaj, true), step(N.D4),
      step(N.E4, N.A2, Am, true),   step(N._),
      step(N.A4, N.D3, D7, true),   step(N._),
      step(N.Fs4, 0, null, true),   step(N._),
      step(N.G4, N.G2, Gmaj, true), step(N._),
      step(N._, 0, null, true),     step(N._),
      step(N._, N.G2, Gmaj, true),  step(N._),
    ];
    return seq;
  }

  _ensureBgGain() {
    if (!this.ctx || !this.master) return null;
    if (!this.bgGain) {
      this.bgGain = this.ctx.createGain();
      this.bgGain.gain.value = this._bgTargetVol;
      this.bgGain.connect(this.master);
    }
    return this.bgGain;
  }

  _playMusicBell(freq, startTime, dur = 0.52, vol = 0.14) {
    const out = this._ensureBgGain();
    if (!out || !this.ctx || !freq) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(g);
    osc2.connect(g2).connect(g);
    g.connect(out);
    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + dur + 0.04);
    osc2.stop(startTime + dur + 0.04);
  }

  _playWarmChord(freqs, startTime, dur = 0.95, vol = 0.055) {
    const out = this._ensureBgGain();
    if (!out || !this.ctx || !freqs?.length) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 980;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    lp.connect(g).connect(out);
    freqs.forEach((f) => {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, startTime);
      o.connect(lp);
      o.start(startTime);
      o.stop(startTime + dur + 0.05);
    });
  }

  _playBassNote(freq, startTime, dur = 0.42, vol = 0.13) {
    const out = this._ensureBgGain();
    if (!out || !this.ctx || !freq) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    o.connect(g).connect(out);
    o.start(startTime);
    o.stop(startTime + dur + 0.04);
  }

  _playSleighBell(startTime, vol = 0.045) {
    const out = this._ensureBgGain();
    if (!out || !this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    src.connect(hp).connect(g).connect(out);
    src.start(startTime, Math.random() * 0.8, 0.1);
  }

  _startCarolScheduler() {
    if (this._bgTimer) return;
    const stepMs = 235;
    this._bgTimer = setInterval(() => {
      if (!this._ready() || !this._bgWanted) return;
      const now = this.ctx.currentTime + 0.02;
      const item = this._carolSeq[this._bgBeat % this._carolSeq.length];
      if (item.m) this._playMusicBell(item.m, now, 0.56, this._bgDancing ? 0.17 : 0.13);
      if (item.b) this._playBassNote(item.b, now, 0.44, this._bgDancing ? 0.15 : 0.11);
      if (item.c) this._playWarmChord(item.c, now, 0.96, this._bgDancing ? 0.068 : 0.048);
      if (item.s) this._playSleighBell(now, this._bgDancing ? 0.06 : 0.032);
      this._bgBeat++;
    }, stepMs);
  }

  _fadeBgMusic(target, fadeSec = 0.4) {
    this._bgTargetVol = Math.max(0, Math.min(1.2, target));
    if (!this.ctx || !this.bgGain) return;
    const now = this.ctx.currentTime;
    try {
      this.bgGain.gain.cancelScheduledValues(now);
      this.bgGain.gain.setTargetAtTime(this._bgTargetVol, now, Math.max(0.05, fadeSec * 0.35));
    } catch {}
  }

  startBgMusic(volume = 0.68) {
    this._bgWanted = true;
    this._bgTargetVol = volume;
    this.unlock();
    this._ensureBgGain();
    this._fadeBgMusic(volume, 0.3);
    this._startCarolScheduler();
  }

  ensureBgMusicPlaying() {
    if (this._bgWanted && !this.muted) {
      this.unlock();
      this._ensureBgGain();
      this._startCarolScheduler();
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
    if (this._bgWanted && !this.muted) {
      this._ensureBgGain();
      this._startCarolScheduler();
    }
  }

  setMuted(mute) {
    this.muted = !!mute;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
    if (!this.muted && this._bgWanted) {
      this._ensureBgGain();
      this._startCarolScheduler();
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
    this._bgDancing = true;
    this.startBgMusic(0.88);
  }

  stopDanceMusic() {
    this._bgDancing = false;
    this._fadeBgMusic(0.68, 0.35);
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
