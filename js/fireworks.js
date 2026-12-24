// Motor de cielo nocturno, nieve navideña, trazador de cohete y fuegos artificiales
// que forman el escudo del Athletic Club de Bilbao en dorado, se difuminan y
// se transforman en "Gabon zoriontsuak !!!" en el cielo de Bilbao.

export class FireworksOverlay {
  constructor(canvas, config, sound) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = config;
    this.sound = sound;

    this.width = 1;
    this.height = 1;
    this.dpr = 1;

    this.mode = 'snow'; // snow | launch | burst | crest | dissolve | text
    this.modeTime = 0;
    this.totalTime = 0;
    this.onTextReady = null;
    this.textReadyFired = false;

    this.snowflakes = [];
    this.twinkles = [];
    this.particles = [];
    this.sparks = [];
    this.shockwaves = [];
    this.ambientTimer = 0;

    this.crestImg = new Image();
    this.crestImg.crossOrigin = 'anonymous';
    this.crestLoaded = false;
    this.crestCleanCanvas = null;
    this.crestPoints = [];
    this.crestImg.onload = () => {
      this.crestLoaded = true;
      this._buildCleanCrestCanvas();
      this._sampleCrestPoints();
    };
    this.crestImg.src = './assets/escudo_athletic_gold.png?v=5';

    this.textPoints = [];
    this.recipientName = '';
    this.flashAlpha = 0;
    this.crestGlowAlpha = 0;
    this.textGlowAlpha = 0;

    this.rocketScreen = { x: 0.5, y: 1.05, prevX: 0.5, prevY: 1.08 };

    this.resize();
    this._initSnow();
    this._initTwinkles();
  }

  setRecipient(name) {
    this.recipientName = name || '';
    this._sampleTextPoints();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.crestLoaded) this._sampleCrestPoints();
    this._sampleTextPoints();
  }

  _initSnow() {
    this.snowflakes = [];
    for (let i = 0; i < 65; i++) {
      this.snowflakes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 0.9 + Math.random() * 2.2,
        vy: 18 + Math.random() * 34,
        vx: -10 + Math.random() * 20,
        alpha: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _initTwinkles() {
    this.twinkles = [];
    for (let i = 0; i < 80; i++) {
      this.twinkles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.68,
        r: 0.6 + Math.random() * 1.4,
        speed: 1.2 + Math.random() * 3.0,
        phase: Math.random() * Math.PI * 2,
        warm: Math.random() < 0.42,
      });
    }
  }

  // Elimina el fondo gris oscuro de la imagen subida para que solo brille el escudo dorado sobre el cielo
  _buildCleanCrestCanvas() {
    if (!this.crestLoaded) return;
    const w = this.crestImg.naturalWidth || this.crestImg.width || 256;
    const h = this.crestImg.naturalHeight || this.crestImg.height || 256;
    const size = Math.max(w, h);
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    octx.drawImage(this.crestImg, (size - w) / 2, (size - h) / 2, w, h);

    const imgData = octx.getImageData(0, 0, size, size);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = r * 0.35 + g * 0.5 + b * 0.15;
      const warmth = r - b;
      if (lum < 56 || (lum < 92 && warmth < 18)) {
        d[i + 3] = 0;
      } else {
        const alphaFactor = Math.min(1, Math.max(0, (lum - 54) / 48));
        d[i + 3] = Math.floor(255 * alphaFactor);
        d[i] = Math.min(255, Math.floor(r * 1.12));
        d[i + 1] = Math.min(255, Math.floor(g * 1.08));
        d[i + 2] = Math.floor(b * 0.88);
      }
    }
    octx.putImageData(imgData, 0, 0);
    this.crestCleanCanvas = off;
  }

  _sampleCrestPoints() {
    if (!this.crestLoaded) return;
    const src = this.crestCleanCanvas || this.crestImg;
    const size = 240;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, size, size);
    octx.drawImage(src, 0, 0, size, size);
    const data = octx.getImageData(0, 0, size, size).data;

    const candidates = [];
    const step = 2;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const idx = (y * size + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        const lum = r * 0.35 + g * 0.5 + b * 0.15;
        if (a > 120 && lum > 95) {
          candidates.push({
            nx: (x - size / 2) / size,
            ny: (y - size / 2) / size,
            lum: lum / 255,
            r,
            g,
            b,
          });
        }
      }
    }

    const maxPts = 2300;
    if (candidates.length > maxPts) {
      const picked = [];
      const stride = candidates.length / maxPts;
      for (let i = 0; i < maxPts; i++) {
        picked.push(candidates[Math.floor(i * stride)]);
      }
      this.crestPoints = picked;
    } else {
      this.crestPoints = candidates;
    }
  }

  _sampleTextPoints() {
    const offW = Math.max(320, Math.floor(this.width));
    const offH = Math.max(240, Math.floor(this.height));
    const off = document.createElement('canvas');
    off.width = offW;
    off.height = offH;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, offW, offH);

    // Mismas coordenadas exactas de pantalla que el resplandor para evitar cualquier texto doble
    const maxWidth = offW * 0.9;
    let fontSize = Math.floor(Math.min(offW * 0.098, offH * 0.21, 108));
    octx.font = `italic 700 ${fontSize}px Georgia, "Times New Roman", serif`;
    while (octx.measureText(this.config.greetingText).width > maxWidth && fontSize > 32) {
      fontSize -= 2;
      octx.font = `italic 700 ${fontSize}px Georgia, "Times New Roman", serif`;
    }
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillStyle = '#ffe58f';

    const yPos = this.recipientName ? offH * 0.36 : offH * 0.43;
    octx.fillText(this.config.greetingText, offW / 2, yPos);

    if (this.recipientName) {
      let subSize = Math.floor(Math.min(fontSize * 0.72, offH * 0.145, 76));
      octx.font = `700 ${subSize}px "Segoe UI", system-ui, sans-serif`;
      while (octx.measureText(this.recipientName).width > maxWidth && subSize > 24) {
        subSize -= 2;
        octx.font = `700 ${subSize}px "Segoe UI", system-ui, sans-serif`;
      }
      octx.fillStyle = '#fff5cc';
      octx.fillText(this.recipientName, offW / 2, yPos + fontSize * 1.12);
    }

    const data = octx.getImageData(0, 0, offW, offH).data;
    const candidates = [];
    const step = offW > 900 ? 4 : 3;
    for (let y = 0; y < offH; y += step) {
      for (let x = 0; x < offW; x += step) {
        const a = data[(y * offW + x) * 4 + 3];
        if (a > 110) {
          candidates.push({ tx: x, ty: y });
        }
      }
    }

    const maxPts = 2600;
    if (candidates.length > maxPts) {
      const picked = [];
      const stride = candidates.length / maxPts;
      for (let i = 0; i < maxPts; i++) {
        picked.push(candidates[Math.floor(i * stride)]);
      }
      this.textPoints = picked;
    } else {
      this.textPoints = candidates;
    }
  }

  resetToSnow() {
    this.mode = 'snow';
    this.modeTime = 0;
    this.particles = [];
    this.sparks = [];
    this.shockwaves = [];
    this.flashAlpha = 0;
    this.crestGlowAlpha = 0;
    this.textGlowAlpha = 0;
    this.textReadyFired = false;
  }

  startSkyLaunch() {
    this.mode = 'launch';
    this.modeTime = 0;
    this.particles = [];
    this.sparks = [];
    this.shockwaves = [];
    this.flashAlpha = 0;
    this.crestGlowAlpha = 0;
    this.textGlowAlpha = 0;
    this.textReadyFired = false;
    this.rocketScreen = { x: this.width * 0.5, y: this.height * 1.04, prevX: this.width * 0.5, prevY: this.height * 1.08 };
  }

  triggerCrestExplosion() {
    this.mode = 'burst';
    this.modeTime = 0;
    this.flashAlpha = 0.88;
    const cx = this.width * 0.5;
    const cy = this.height * 0.43;
    const crestSize = Math.min(this.width * 0.48, this.height * 0.78, 460);

    if (this.sound) this.sound.playCrestExplosion();

    // Ondas de choque doradas
    this.shockwaves.push({ x: cx, y: cy, r: 8, maxR: crestSize * 1.15, alpha: 0.95, color: '#ffe58f' });
    this.shockwaves.push({ x: cx, y: cy, r: 4, maxR: crestSize * 0.72, alpha: 0.75, color: '#ffad42' });

    // Construimos partículas que estallan y luego encajan en el escudo dorado
    const pts = this.crestPoints.length > 100 ? this.crestPoints : this._fallbackShieldPoints();
    this.particles = pts.map((p, i) => {
      const tx = cx + p.nx * crestSize;
      const ty = cy + p.ny * crestSize;
      const ang = Math.atan2(ty - cy, tx - cx) + (Math.random() - 0.5) * 0.45;
      const speed = 180 + Math.random() * 440;
      const tone = Math.random();
      const color =
        tone < 0.25 ? '#fff5cc' :
        tone < 0.72 ? '#ffd35c' :
        '#e89c28';
      return {
        x: cx,
        y: cy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        tx,
        ty,
        size: 1.4 + (p.lum || 0.8) * 1.9,
        alpha: 1,
        color,
        phase: Math.random() * Math.PI * 2 + i * 0.01,
        driftX: (Math.random() - 0.5) * 110,
        driftY: -35 - Math.random() * 90,
      };
    });

    // Chispas exteriores de la explosión inicial
    for (let i = 0; i < 160; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 110 + Math.random() * 420;
      this.sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0,
        maxLife: 0.9 + Math.random() * 1.3,
        size: 1.2 + Math.random() * 2.2,
        color: Math.random() < 0.2 ? '#ff6464' : (Math.random() < 0.5 ? '#fff4c8' : '#ffd257'),
      });
    }
  }

  _fallbackShieldPoints() {
    const out = [];
    for (let i = 0; i < 400; i++) {
      const t = (i / 400) * Math.PI * 2;
      const nx = Math.sin(t) * 0.34;
      const ny = Math.cos(t) * (Math.cos(t) > 0 ? 0.42 : 0.3);
      out.push({ nx, ny, lum: 0.9 });
    }
    return out;
  }

  spawnAmbientFirework(x, y, palette = 'gold') {
    const colors =
      palette === 'athletic'
        ? ['#ff4b5c', '#ffffff', '#ffd35c']
        : palette === 'white'
        ? ['#fff6dc', '#ffe294', '#ffd052']
        : ['#ffd35c', '#ffaa33', '#fff4cc'];

    this.shockwaves.push({ x, y, r: 4, maxR: 75 + Math.random() * 55, alpha: 0.45, color: colors[0] });
    for (let i = 0; i < 56; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 145;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0,
        maxLife: 0.8 + Math.random() * 0.9,
        size: 1.2 + Math.random() * 1.8,
        color: colors[i % colors.length],
      });
    }
    if (this.sound) this.sound.playSmallFirework();
  }

  update(dt) {
    this.totalTime += dt;
    this.modeTime += dt;

    // Nieve continua
    for (const s of this.snowflakes) {
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(this.totalTime * 1.2 + s.phase) * 14) * dt;
      if (s.y > this.height + 6) {
        s.y = -6;
        s.x = Math.random() * this.width;
      }
      if (s.x < -8) s.x = this.width + 8;
      if (s.x > this.width + 8) s.x = -8;
    }

    // Flash decay
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.35);
    }

    // Ondas de choque
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 4.5) + dt * 60;
      sw.alpha -= dt * 1.05;
      if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    // Chispas rápidas
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      sp.vx *= Math.pow(0.28, dt);
      sp.vy = sp.vy * Math.pow(0.35, dt) + 88 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (sp.life >= sp.maxLife) this.sparks.splice(i, 1);
    }

    // Máquina de estados del clímax
    if (this.mode === 'launch') {
      const dur = 1.05;
      const p = Math.min(1, this.modeTime / dur);
      const ease = 1 - Math.pow(1 - p, 2.2);
      this.rocketScreen.prevX = this.rocketScreen.x;
      this.rocketScreen.prevY = this.rocketScreen.y;
      this.rocketScreen.x = this.width * 0.5 + Math.sin(p * 14) * 3.5;
      this.rocketScreen.y = this.height * (1.02 - ease * 0.59);

      // Chispas de cola del cohete
      for (let i = 0; i < 6; i++) {
        this.sparks.push({
          x: this.rocketScreen.x + (Math.random() - 0.5) * 6,
          y: this.rocketScreen.y + 4,
          vx: (Math.random() - 0.5) * 48,
          vy: 110 + Math.random() * 140,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.35,
          size: 1.5 + Math.random() * 2.2,
          color: Math.random() < 0.35 ? '#fff6d0' : (Math.random() < 0.7 ? '#ffbe48' : '#ff6036'),
        });
      }

      if (p >= 1) {
        this.triggerCrestExplosion();
      }
    } else if (this.mode === 'burst') {
      // Estallido inicial → atracción magnética hacia la forma exacta del escudo dorado
      const k = Math.min(1, dt * (this.modeTime < 0.45 ? 1.8 : 4.8));
      for (const pt of this.particles) {
        pt.vx *= Math.pow(0.08, dt);
        pt.vy *= Math.pow(0.08, dt);
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (this.modeTime > 0.25) {
          pt.x += (pt.tx - pt.x) * k;
          pt.y += (pt.ty - pt.y) * k;
        }
      }
      this.crestGlowAlpha = Math.min(0.62, Math.max(0, (this.modeTime - 0.45) * 0.85));
      if (this.modeTime > 1.45) {
        this.mode = 'crest';
        this.modeTime = 0;
        // Pequeños fuegos rojiblancos celebratorios a los lados
        this.spawnAmbientFirework(this.width * 0.19, this.height * 0.34, 'athletic');
        this.spawnAmbientFirework(this.width * 0.81, this.height * 0.36, 'athletic');
      }
    } else if (this.mode === 'crest') {
      // El escudo del Athletic Club resplandece majestuoso en dorado
      const k = Math.min(1, dt * 6.5);
      for (const pt of this.particles) {
        pt.x += (pt.tx - pt.x) * k + Math.sin(this.totalTime * 2 + pt.phase) * 0.25;
        pt.y += (pt.ty - pt.y) * k + Math.cos(this.totalTime * 2.2 + pt.phase) * 0.25;
      }
      this.crestGlowAlpha = 0.78 + Math.sin(this.totalTime * 3.1) * 0.08;

      this.ambientTimer += dt;
      if (this.ambientTimer > 1.9) {
        this.ambientTimer = 0;
        const leftSide = Math.random() < 0.5;
        this.spawnAmbientFirework(
          this.width * (leftSide ? 0.14 + Math.random() * 0.14 : 0.72 + Math.random() * 0.14),
          this.height * (0.18 + Math.random() * 0.34),
          Math.random() < 0.55 ? 'gold' : 'athletic'
        );
      }

      if (this.modeTime > 4.2) {
        this.mode = 'dissolve';
        this.modeTime = 0;
        // Las estrellitas del escudo se difuminan y forman el texto final en las mismas coordenadas exactas
        const tPts = this.textPoints;
        if (tPts.length > 0) {
          // Creamos suficientes estrellitas para que el texto grande luzca denso y mágico
          const targetCount = Math.max(this.particles.length, tPts.length);
          while (this.particles.length < targetCount) {
            const src = this.particles[Math.floor(Math.random() * this.particles.length)];
            this.particles.push({
              x: src.x,
              y: src.y,
              vx: 0,
              vy: 0,
              tx: src.tx,
              ty: src.ty,
              size: 1.2 + Math.random() * 1.7,
              alpha: 1,
              color: Math.random() < 0.35 ? '#fff7d4' : '#ffd562',
              phase: Math.random() * Math.PI * 2,
              driftX: (Math.random() - 0.5) * 120,
              driftY: -25 - Math.random() * 85,
            });
          }
          this.particles.forEach((pt, idx) => {
            const target = tPts[idx % tPts.length];
            pt.tx = target.tx;
            pt.ty = target.ty;
            pt.vx = pt.driftX * 0.72;
            pt.vy = pt.driftY * 0.58;
            pt.alpha = 1;
          });
        }
        if (this.sound) this.sound.playGreetingReveal();
      }
    } else if (this.mode === 'dissolve') {
      // El escudo dorado se difumina en polvo de estrellas que dibujan el mensaje sin texto doble
      this.crestGlowAlpha = Math.max(0, 0.78 * (1 - this.modeTime / 1.35));
      const pull = Math.min(1, Math.max(0, (this.modeTime - 0.45) / 1.3));
      const k = Math.min(1, dt * (0.9 + pull * 4.6));

      for (const pt of this.particles) {
        if (this.modeTime < 0.65) {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
        }
        if (pull > 0) {
          pt.x += (pt.tx - pt.x) * k;
          pt.y += (pt.ty - pt.y) * k;
        }
      }
      // Halo dorado sutil y difuminado detrás de las estrellitas (mismas coordenadas exactas)
      this.textGlowAlpha = Math.min(0.45, Math.max(0, (this.modeTime - 1.1) / 1.2) * 0.45);

      if (this.modeTime > 2.35) {
        this.mode = 'text';
        this.modeTime = 0;
        if (!this.textReadyFired) {
          this.textReadyFired = true;
          if (this.onTextReady) this.onTextReady();
        }
      }
    } else if (this.mode === 'text') {
      // Texto formado por estrellitas doradas titilando con halo difuminado suave
      this.crestGlowAlpha = 0;
      this.textGlowAlpha = 0.36 + Math.sin(this.totalTime * 2.2) * 0.08;
      const k = Math.min(1, dt * 5.2);
      for (const pt of this.particles) {
        pt.x += (pt.tx - pt.x) * k + Math.sin(this.totalTime * 2.8 + pt.phase) * 0.28;
        pt.y += (pt.ty - pt.y) * k + Math.cos(this.totalTime * 2.2 + pt.phase) * 0.28;
      }

      this.ambientTimer += dt;
      if (this.ambientTimer > 1.35) {
        this.ambientTimer = 0;
        this.spawnAmbientFirework(
          this.width * (0.1 + Math.random() * 0.8),
          this.height * (0.14 + Math.random() * 0.48),
          Math.random() < 0.5 ? 'gold' : 'athletic'
        );
      }
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Estrellas titilantes suaves en el modo clímax
    if (this.mode !== 'snow') {
      for (const st of this.twinkles) {
        const a = 0.22 + 0.65 * (0.5 + 0.5 * Math.sin(this.totalTime * st.speed + st.phase));
        ctx.fillStyle = st.warm ? `rgba(255, 224, 148, ${a})` : `rgba(232, 240, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Nieve navideña delicada
    const snowOpacityFactor = this.mode === 'snow' ? 0.55 : 0.72;
    for (const s of this.snowflakes) {
      ctx.fillStyle = `rgba(255, 248, 232, ${s.alpha * snowOpacityFactor})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Trazador del cohete ascendiendo por el cielo
    if (this.mode === 'launch') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(
        this.rocketScreen.x,
        this.rocketScreen.y,
        this.rocketScreen.x,
        this.rocketScreen.y + 110
      );
      grad.addColorStop(0, 'rgba(255, 246, 210, 0.98)');
      grad.addColorStop(0.35, 'rgba(255, 182, 64, 0.72)');
      grad.addColorStop(1, 'rgba(255, 84, 34, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(this.rocketScreen.x, this.rocketScreen.y);
      ctx.lineTo(this.rocketScreen.x, this.rocketScreen.y + 110);
      ctx.stroke();

      ctx.fillStyle = '#fff9df';
      ctx.beginPath();
      ctx.arc(this.rocketScreen.x, this.rocketScreen.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Resplandor dorado del escudo del Athletic Club (sin fondo oscuro)
    if (this.crestLoaded && this.crestGlowAlpha > 0.01) {
      const crestSize = Math.min(this.width * 0.48, this.height * 0.78, 460);
      const drawSrc = this.crestCleanCanvas || this.crestImg;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, this.crestGlowAlpha * 1.15);
      ctx.shadowColor = 'rgba(255, 200, 72, 0.9)';
      ctx.shadowBlur = 32;
      ctx.drawImage(
        drawSrc,
        this.width * 0.5 - crestSize / 2,
        this.height * 0.43 - crestSize / 2,
        crestSize,
        crestSize
      );
      ctx.restore();
    }

    // Ondas de choque
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sw of this.shockwaves) {
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Chispas
    for (const sp of this.sparks) {
      const a = Math.max(0, 1 - sp.life / sp.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Halo dorado difuminado detrás de las estrellitas (mismas coordenadas exactas para no duplicar texto)
    if (this.textGlowAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.textGlowAlpha;
      const maxWidth = this.width * 0.9;
      let fontSize = Math.floor(Math.min(this.width * 0.098, this.height * 0.21, 108));
      ctx.font = `italic 700 ${fontSize}px Georgia, "Times New Roman", serif`;
      while (ctx.measureText(this.config.greetingText).width > maxWidth && fontSize > 32) {
        fontSize -= 2;
        ctx.font = `italic 700 ${fontSize}px Georgia, "Times New Roman", serif`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(255, 186, 56, 0.98)';
      ctx.shadowBlur = 42;
      ctx.fillStyle = 'rgba(255, 224, 132, 0.42)';
      const yPos = this.recipientName ? this.height * 0.36 : this.height * 0.43;
      ctx.fillText(this.config.greetingText, this.width / 2, yPos);

      if (this.recipientName) {
        let subSize = Math.floor(Math.min(fontSize * 0.72, this.height * 0.145, 76));
        ctx.font = `700 ${subSize}px "Segoe UI", system-ui, sans-serif`;
        while (ctx.measureText(this.recipientName).width > maxWidth && subSize > 24) {
          subSize -= 2;
          ctx.font = `700 ${subSize}px "Segoe UI", system-ui, sans-serif`;
        }
        ctx.shadowColor = 'rgba(246, 201, 94, 0.95)';
        ctx.shadowBlur = 32;
        ctx.fillStyle = 'rgba(255, 232, 160, 0.46)';
        ctx.fillText(this.recipientName, this.width / 2, yPos + fontSize * 1.12);
      }
      ctx.restore();
    }

    // Partículas doradas principales (escudo -> difuminado de estrellitas -> "Gabon zoriontsuak !!!")
    if (this.particles.length > 0) {
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        const twinkle = 0.6 + 0.4 * Math.sin(this.totalTime * 6.5 + pt.phase);
        ctx.globalAlpha = pt.alpha * twinkle;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Flash dorado de detonación
    if (this.flashAlpha > 0.01) {
      ctx.save();
      const rg = ctx.createRadialGradient(
        this.width * 0.5, this.height * 0.43, 0,
        this.width * 0.5, this.height * 0.43, Math.max(this.width, this.height) * 0.65
      );
      rg.addColorStop(0, `rgba(255, 245, 205, ${this.flashAlpha})`);
      rg.addColorStop(0.35, `rgba(255, 188, 72, ${this.flashAlpha * 0.45})`);
      rg.addColorStop(1, 'rgba(255, 140, 42, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
  }
}
