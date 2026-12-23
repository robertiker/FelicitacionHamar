// Motor de partículas de agua, géiser presurizado, emblema acuático de HAMAR CLIMATIZACIÓN
// y letras "Gabon Zoriontsuak!!" esculpidas con formas de agua líquida, espuma y gotas brillantes.

export class WaterGeyserOverlay {
  constructor(canvas, config, sound) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = config;
    this.sound = sound;

    this.width = 1;
    this.height = 1;
    this.dpr = 1;

    this.mode = 'snow'; // snow | geyser | burst | crest | dissolve | text
    this.modeTime = 0;
    this.totalTime = 0;
    this.onTextReady = null;
    this.textReadyFired = false;

    this.snowflakes = [];
    this.twinkles = [];
    this.particles = [];
    this.droplets = [];
    this.drips = [];
    this.ripples = [];
    this.fountainTimer = 0;
    this.dripTimer = 0;

    // Carga del logo oficial de Hamar Climatización y limpieza de fondo blanco
    this.logoImg = new Image();
    this.logoImg.crossOrigin = 'anonymous';
    this.logoLoaded = false;
    this.logoCleanCanvas = null;
    this.logoPoints = [];
    this.logoImg.onload = () => {
      this.logoLoaded = true;
      this._buildCleanLogoCanvas();
      this._sampleLogoPoints();
    };
    this.logoImg.src = './assets/logo_hamar.png?v=3';

    // Textura de agua en movimiento para el chorro 2D del géiser
    this.waterJetTex = this._buildWaterStreamCanvas();
    this.waterScroll = 0;

    this.textPoints = [];
    this.textBottomPoints = [];
    this.textCanvasCache = null;
    this.textMetrics = null;
    this.recipientName = '';

    this.flashAlpha = 0;
    this.logoGlowAlpha = 0;
    this.textLiquidAlpha = 0;
    this.geyserStrength = 0;

    this.resize();
    this._initSnow();
    this._initTwinkles();
  }

  setRecipient(name) {
    this.recipientName = (name || '').trim();
    this._sampleTextPoints();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.logoLoaded) this._sampleLogoPoints();
    this._sampleTextPoints();
    if ((this.mode === 'text' || this.mode === 'dissolve') && this.textPoints.length > 0 && this.particles.length > 0) {
      this.particles.forEach((pt, idx) => {
        const target = this.textPoints[idx % this.textPoints.length];
        pt.tx = target.tx;
        pt.ty = target.ty;
      });
    }
  }

  _initSnow() {
    this.snowflakes = [];
    for (let i = 0; i < 65; i++) {
      this.snowflakes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 0.9 + Math.random() * 2.1,
        vy: 18 + Math.random() * 34,
        vx: -10 + Math.random() * 20,
        alpha: 0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _initTwinkles() {
    this.twinkles = [];
    for (let i = 0; i < 85; i++) {
      this.twinkles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.68,
        r: 0.6 + Math.random() * 1.4,
        speed: 1.2 + Math.random() * 3.0,
        phase: Math.random() * Math.PI * 2,
        aqua: Math.random() < 0.55,
      });
    }
  }

  // Textura vertical procedural de agua fluyendo (ondas, espuma y burbujas)
  _buildWaterStreamCanvas() {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 512;
    const ctx = c.getContext('2d');

    const base = ctx.createLinearGradient(0, 0, c.width, 0);
    base.addColorStop(0, 'rgba(18, 108, 178, 0)');
    base.addColorStop(0.18, 'rgba(28, 148, 220, 0.58)');
    base.addColorStop(0.5, 'rgba(205, 246, 255, 0.92)');
    base.addColorStop(0.82, 'rgba(28, 148, 220, 0.58)');
    base.addColorStop(1, 'rgba(18, 108, 178, 0)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, c.width, c.height);

    // Corrientes sinuosas orgánicas de agua y espuma
    for (let i = 0; i < 42; i++) {
      const startX = 24 + Math.random() * (c.width - 48);
      const amp = 4 + Math.random() * 11;
      const freq = (Math.PI * 2) / (128 + Math.random() * 128);
      const phase = Math.random() * Math.PI * 2;
      ctx.beginPath();
      for (let y = 0; y <= c.height; y += 12) {
        const x = startX + Math.sin(y * freq + phase) * amp;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const isFoam = Math.random() < 0.55;
      ctx.strokeStyle = isFoam
        ? `rgba(240, 252, 255, ${0.32 + Math.random() * 0.42})`
        : `rgba(34, 152, 228, ${0.28 + Math.random() * 0.36})`;
      ctx.lineWidth = isFoam ? 2 + Math.random() * 5 : 4 + Math.random() * 7;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Burbujas y brillos especulares
    for (let i = 0; i < 120; i++) {
      const bx = 26 + Math.random() * (c.width - 52);
      const by = Math.random() * c.height;
      const r = 1.2 + Math.random() * 3.8;
      ctx.fillStyle = Math.random() < 0.6
        ? `rgba(255, 255, 255, ${0.3 + Math.random() * 0.45})`
        : `rgba(110, 222, 255, ${0.28 + Math.random() * 0.36})`;
      ctx.beginPath();
      ctx.ellipse(bx, by, r * 0.72, r * 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  // Limpia y escala el logo Hamar a 2x con nitidez cristalina y tonos agua/hielo legibles
  _buildCleanLogoCanvas() {
    if (!this.logoLoaded) return;
    const natW = this.logoImg.naturalWidth || this.logoImg.width || 400;
    const natH = this.logoImg.naturalHeight || this.logoImg.height || 242;
    const w = natW * 2;
    const h = natH * 2;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.clearRect(0, 0, w, h);
    octx.drawImage(this.logoImg, 0, 0, w, h);

    const imgData = octx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const a = d[i + 3];

      if (a < 32) {
        d[i + 3] = 0;
        continue;
      }
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      if (minC > 228 && maxC - minC < 28) {
        d[i + 3] = 0;
        continue;
      }

      // Colores nítidos de agua iluminada manteniendo contraste limpio entre azul marino y celeste
      const lum = (r + g + b) / 3;
      if (lum < 128) {
        // Azul marino Hamar -> celeste eléctrico limpio (muy legible sobre cielo nocturno)
        d[i] = Math.min(255, Math.floor(r * 0.9 + 52));
        d[i + 1] = Math.min(255, Math.floor(g * 1.15 + 118));
        d[i + 2] = Math.min(255, Math.floor(b * 1.15 + 118));
      } else {
        // Celeste del arco superior -> espuma cristalina luminosa
        d[i] = Math.min(255, Math.floor(r * 1.05 + 80));
        d[i + 1] = Math.min(255, Math.floor(g * 1.05 + 62));
        d[i + 2] = Math.min(255, Math.floor(b * 1.05 + 36));
      }
      // Contraste de borde limpio para evitar aspecto borroso
      d[i + 3] = a > 155 ? 255 : Math.min(255, Math.floor(a * 1.2));
    }
    octx.putImageData(imgData, 0, 0);
    this.logoCleanCanvas = off;
  }

  _sampleLogoPoints() {
    if (!this.logoCleanCanvas) return;
    const src = this.logoCleanCanvas;
    const offW = 360;
    const offH = Math.round(offW * (src.height / src.width));
    const off = document.createElement('canvas');
    off.width = offW;
    off.height = offH;
    const octx = off.getContext('2d');
    octx.drawImage(src, 0, 0, offW, offH);
    const data = octx.getImageData(0, 0, offW, offH).data;

    // Prioriza el contorno y puntos finos para no tapar la nitidez de "HAMAR" y "CLIMATIZACIÓN"
    const edges = [];
    const inner = [];
    const step = 2;
    for (let y = step; y < offH - step; y += step) {
      for (let x = step; x < offW - step; x += step) {
        const idx = (y * offW + x) * 4;
        if (data[idx + 3] > 140) {
          const nUp = data[((y - step) * offW + x) * 4 + 3];
          const nDn = data[((y + step) * offW + x) * 4 + 3];
          const nLt = data[(y * offW + (x - step)) * 4 + 3];
          const nRt = data[(y * offW + (x + step)) * 4 + 3];
          const isEdge = nUp < 100 || nDn < 100 || nLt < 100 || nRt < 100;
          const pt = {
            nx: (x - offW / 2) / offW,
            ny: (y - offH / 2) / offW,
          };
          if (isEdge) edges.push(pt);
          else if (Math.random() < 0.25) inner.push(pt);
        }
      }
    }

    const candidates = [...edges, ...inner];
    const maxPts = 1800;
    if (candidates.length > maxPts) {
      const picked = [];
      const stride = candidates.length / maxPts;
      for (let i = 0; i < maxPts; i++) picked.push(candidates[Math.floor(i * stride)]);
      this.logoPoints = picked;
    } else {
      this.logoPoints = candidates;
    }
  }

  _computeTextLayout(ctx) {
    const maxWidth = this.width * 0.9;
    let fontSize = Math.floor(Math.min(this.width * 0.095, this.height * 0.21, 108));
    ctx.font = `italic 800 ${fontSize}px Georgia, "Times New Roman", serif`;
    while (ctx.measureText(this.config.greetingText).width > maxWidth && fontSize > 32) {
      fontSize -= 2;
      ctx.font = `italic 800 ${fontSize}px Georgia, "Times New Roman", serif`;
    }

    const mainY = this.recipientName ? this.height * 0.36 : this.height * 0.41;
    let subSize = 0;
    let subY = 0;
    if (this.recipientName) {
      subSize = Math.floor(Math.min(fontSize * 0.68, this.height * 0.14, 72));
      ctx.font = `700 ${subSize}px "Segoe UI", system-ui, sans-serif`;
      while (ctx.measureText(this.recipientName).width > maxWidth && subSize > 22) {
        subSize -= 2;
        ctx.font = `700 ${subSize}px "Segoe UI", system-ui, sans-serif`;
      }
      subY = mainY + fontSize * 1.12;
    }
    return { fontSize, mainY, subSize, subY };
  }

  _sampleTextPoints() {
    const offW = Math.max(320, Math.floor(this.width));
    const offH = Math.max(240, Math.floor(this.height));
    const off = document.createElement('canvas');
    off.width = offW;
    off.height = offH;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, offW, offH);

    const layout = this._computeTextLayout(octx);
    this.textMetrics = layout;

    octx.textAlign = 'center';
    octx.textBaseline = 'middle';

    // Cuerpo grueso y fluido para las letras de agua
    octx.lineJoin = 'round';
    octx.lineCap = 'round';
    octx.font = `italic 800 ${layout.fontSize}px Georgia, "Times New Roman", serif`;
    octx.fillStyle = '#ffffff';
    octx.fillText(this.config.greetingText, offW / 2, layout.mainY);

    if (this.recipientName) {
      octx.font = `700 ${layout.subSize}px "Segoe UI", system-ui, sans-serif`;
      octx.fillText(this.recipientName, offW / 2, layout.subY);
    }

    // Cacheamos la silueta líquida en azul-cian-espuma para pintarla debajo de las gotas
    const liquid = document.createElement('canvas');
    liquid.width = offW;
    liquid.height = offH;
    const lctx = liquid.getContext('2d');
    lctx.drawImage(off, 0, 0);
    lctx.globalCompositeOperation = 'source-in';
    const waterGrad = lctx.createLinearGradient(0, layout.mainY - layout.fontSize * 0.65, 0, (this.recipientName ? layout.subY : layout.mainY) + layout.fontSize * 0.65);
    waterGrad.addColorStop(0, '#f2fcff');
    waterGrad.addColorStop(0.28, '#8be9ff');
    waterGrad.addColorStop(0.58, '#28a9e2');
    waterGrad.addColorStop(0.85, '#1969ad');
    waterGrad.addColorStop(1, '#7de7ff');
    lctx.fillStyle = waterGrad;
    lctx.fillRect(0, 0, offW, offH);
    this.textCanvasCache = liquid;

    const data = octx.getImageData(0, 0, offW, offH).data;
    const candidates = [];
    const bottoms = [];
    const step = offW > 900 ? 4 : 3;

    for (let y = 0; y < offH - step; y += step) {
      for (let x = 0; x < offW; x += step) {
        const a = data[(y * offW + x) * 4 + 3];
        if (a > 120) {
          const belowA = data[((y + step) * offW + x) * 4 + 3];
          const isBottom = belowA < 80;
          candidates.push({ tx: x, ty: y, edge: isBottom });
          if (isBottom && Math.random() < 0.35) {
            bottoms.push({ x, y });
          }
        }
      }
    }

    const maxPts = 2800;
    if (candidates.length > maxPts) {
      const picked = [];
      const stride = candidates.length / maxPts;
      for (let i = 0; i < maxPts; i++) picked.push(candidates[Math.floor(i * stride)]);
      this.textPoints = picked;
    } else {
      this.textPoints = candidates;
    }
    this.textBottomPoints = bottoms.slice(0, 260);
  }

  resetToSnow() {
    this.mode = 'snow';
    this.modeTime = 0;
    this.particles = [];
    this.droplets = [];
    this.drips = [];
    this.ripples = [];
    this.flashAlpha = 0;
    this.logoGlowAlpha = 0;
    this.textLiquidAlpha = 0;
    this.geyserStrength = 0;
    this.textReadyFired = false;
  }

  startGeyserSequence() {
    this.mode = 'geyser';
    this.modeTime = 0;
    this.particles = [];
    this.droplets = [];
    this.drips = [];
    this.ripples = [];
    this.flashAlpha = 0;
    this.logoGlowAlpha = 0;
    this.textLiquidAlpha = 0;
    this.geyserStrength = 1;
    this.textReadyFired = false;
  }

  triggerLogoSplash() {
    this.mode = 'burst';
    this.modeTime = 0;
    this.flashAlpha = 0.72;
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    const logoWidth = Math.min(this.width * 0.68, this.height * 0.98, 680);

    if (this.sound) this.sound.playHamarReveal();

    // Ondas concéntricas de agua brillante
    this.ripples.push({ x: cx, y: cy, r: 10, maxR: logoWidth * 0.85, alpha: 0.92, color: '#9eeeff' });
    this.ripples.push({ x: cx, y: cy, r: 5, maxR: logoWidth * 0.55, alpha: 0.75, color: '#ffffff' });

    const pts = this.logoPoints.length > 80 ? this.logoPoints : this._fallbackWavePoints();
    this.particles = pts.map((p, i) => {
      const tx = cx + p.nx * logoWidth;
      const ty = cy + p.ny * logoWidth;
      const ang = Math.atan2(ty - cy, tx - cx) + (Math.random() - 0.5) * 0.5;
      const speed = 120 + Math.random() * 310;
      const tone = Math.random();
      const color =
        tone < 0.35 ? '#f4fdff' :
        tone < 0.78 ? '#7ee6ff' :
        '#34a8eb';
      return {
        x: cx + (Math.random() - 0.5) * 40,
        y: this.height * 0.72,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 120,
        tx,
        ty,
        size: 0.9 + Math.random() * 1.15,
        alpha: 0.9,
        color,
        phase: Math.random() * Math.PI * 2 + i * 0.01,
        driftX: (Math.random() - 0.5) * 140,
        driftY: -35 - Math.random() * 95,
      };
    });

    // Salpicadura exterior en abanico
    for (let i = 0; i < 160; i++) {
      const ang = -Math.PI * (0.08 + Math.random() * 0.84);
      const sp = 140 + Math.random() * 440;
      this.droplets.push({
        x: cx + (Math.random() - 0.5) * 32,
        y: cy + (Math.random() - 0.5) * 30,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 40,
        life: 0,
        maxLife: 0.9 + Math.random() * 1.4,
        size: 1.4 + Math.random() * 2.8,
        color: Math.random() < 0.38 ? '#ffffff' : (Math.random() < 0.72 ? '#7ce8ff' : '#2a9ce6'),
      });
    }
  }

  _fallbackWavePoints() {
    const out = [];
    for (let i = 0; i < 400; i++) {
      const t = (i / 400) * Math.PI * 2;
      out.push({ nx: Math.cos(t) * 0.34, ny: Math.sin(t) * 0.22 });
    }
    return out;
  }

  spawnWaterFountainBurst(originX, sideDir = 0, power = 1.0) {
    const baseY = this.height * 0.96;
    const count = 48;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 125 + sideDir * (45 + Math.random() * 95);
      const vy = -(340 + Math.random() * 340) * power;
      this.droplets.push({
        x: originX + (Math.random() - 0.5) * 14,
        y: baseY,
        vx: spread,
        vy,
        life: 0,
        maxLife: 1.3 + Math.random() * 0.95,
        size: 1.6 + Math.random() * 2.9,
        color: Math.random() < 0.38 ? '#f4fdff' : (Math.random() < 0.72 ? '#70e2ff' : '#2393db'),
      });
    }
    this.ripples.push({ x: originX, y: baseY - 12, r: 8, maxR: 54, alpha: 0.3, color: '#8eeeff' });
    if (this.sound) this.sound.playWaterSplash();
  }

  update(dt) {
    this.totalTime += dt;
    this.modeTime += dt;
    this.waterScroll = (this.waterScroll + dt * 520) % 512;

    // Nieve invernal sutil
    for (const s of this.snowflakes) {
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(this.totalTime * 1.15 + s.phase) * 13) * dt;
      if (s.y > this.height + 6) {
        s.y = -6;
        s.x = Math.random() * this.width;
      }
      if (s.x < -8) s.x = this.width + 8;
      if (s.x > this.width + 8) s.x = -8;
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.25);
    }

    // Ondas de agua
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 4.2) + dt * 52;
      rp.alpha -= dt * 0.95;
      if (rp.alpha <= 0) this.ripples.splice(i, 1);
    }

    // Gotas parabólicas volando y cayendo
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const dr = this.droplets[i];
      dr.life += dt;
      dr.vx *= Math.pow(0.76, dt);
      dr.vy += 420 * dt;
      dr.x += dr.vx * dt;
      dr.y += dr.vy * dt;
      if (dr.life >= dr.maxLife || dr.y > this.height + 24) {
        this.droplets.splice(i, 1);
      }
    }

    // Gotas cayendo desde la base de las letras de agua
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      d.life += dt;
      d.vy += 190 * dt;
      d.y += d.vy * dt;
      d.x += Math.sin(this.totalTime * 5 + d.phase) * 8 * dt;
      if (d.life >= d.maxLife || d.y > this.height + 16) {
        this.drips.splice(i, 1);
      }
    }

    if (this.mode === 'geyser') {
      const dur = 1.45;
      const p = Math.min(1, this.modeTime / dur);
      this.geyserStrength = Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5);

      const cx = this.width * 0.5;
      const tipY = this.height * (1.02 - Math.pow(p, 0.72) * 0.62);

      // Torrente continuo de espuma y gotas disparando hacia el cielo
      for (let i = 0; i < 12; i++) {
        const isPlume = Math.random() < 0.45;
        this.droplets.push({
          x: cx + (Math.random() - 0.5) * (isPlume ? 52 : 24),
          y: isPlume ? tipY + Math.random() * 48 : this.height * (0.98 - Math.random() * 0.25),
          vx: (Math.random() - 0.5) * (isPlume ? 280 : 120),
          vy: -(isPlume ? 180 + Math.random() * 260 : 520 + Math.random() * 380),
          life: 0,
          maxLife: 0.75 + Math.random() * 0.85,
          size: isPlume ? 2.0 + Math.random() * 3.6 : 1.5 + Math.random() * 2.5,
          color: Math.random() < 0.42 ? '#ffffff' : (Math.random() < 0.78 ? '#7ce9ff' : '#269be2'),
        });
      }

      if (p >= 1) {
        this.triggerLogoSplash();
      }
    } else if (this.mode === 'burst') {
      this.geyserStrength = Math.max(0, 1 - this.modeTime * 0.9);
      const k = Math.min(1, dt * (this.modeTime < 0.4 ? 2.0 : 5.0));
      for (const pt of this.particles) {
        pt.vx *= Math.pow(0.1, dt);
        pt.vy *= Math.pow(0.1, dt);
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (this.modeTime > 0.22) {
          pt.x += (pt.tx - pt.x) * k;
          pt.y += (pt.ty - pt.y) * k;
        }
      }
      this.logoGlowAlpha = Math.min(0.86, Math.max(0, (this.modeTime - 0.35) * 1.1));

      if (this.modeTime > 1.35) {
        this.mode = 'crest';
        this.modeTime = 0;
        this.spawnWaterFountainBurst(this.width * 0.16, 0.35, 0.85);
        this.spawnWaterFountainBurst(this.width * 0.84, -0.35, 0.85);
      }
    } else if (this.mode === 'crest') {
      this.geyserStrength = Math.max(0, this.geyserStrength - dt * 0.45);
      const k = Math.min(1, dt * 6.5);
      for (const pt of this.particles) {
        pt.x += (pt.tx - pt.x) * k + Math.sin(this.totalTime * 2.5 + pt.phase) * 0.35;
        pt.y += (pt.ty - pt.y) * k + Math.cos(this.totalTime * 2.8 + pt.phase) * 0.35;
      }
      this.logoGlowAlpha = 0.96;

      this.fountainTimer += dt;
      if (this.fountainTimer > 1.65) {
        this.fountainTimer = 0;
        this.spawnWaterFountainBurst(this.width * (0.12 + Math.random() * 0.1), 0.3, 0.72);
        this.spawnWaterFountainBurst(this.width * (0.78 + Math.random() * 0.1), -0.3, 0.72);
      }

      if (this.modeTime > 2.95) {
        this.mode = 'dissolve';
        this.modeTime = 0;
        // Re-muestrea las coordenadas exactas del texto al tamaño actual de pantalla
        this._sampleTextPoints();
        const tPts = this.textPoints;
        if (tPts.length > 0) {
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
              size: 1.4 + Math.random() * 2.2,
              alpha: 1,
              color: Math.random() < 0.36 ? '#f4fdff' : (Math.random() < 0.74 ? '#6de4ff' : '#269ae2'),
              phase: Math.random() * Math.PI * 2,
              driftX: (Math.random() - 0.5) * 160,
              driftY: -35 - Math.random() * 90,
            });
          }
          this.particles.forEach((pt, idx) => {
            const target = tPts[idx % tPts.length];
            pt.tx = target.tx;
            pt.ty = target.ty;
            pt.vx = pt.driftX * 0.85;
            pt.vy = pt.driftY * 0.65;
            pt.size = 1.4 + Math.random() * 2.1;
            pt.alpha = 1;
            const tone = Math.random();
            pt.color = tone < 0.34 ? '#f5fdff' : (tone < 0.78 ? '#70e7ff' : '#239ae5');
          });
        }
        this.spawnWaterFountainBurst(this.width * 0.5, 0, 0.92);
        if (this.sound) this.sound.playGreetingReveal();
      }
    } else if (this.mode === 'dissolve') {
      this.logoGlowAlpha = Math.max(0, 0.82 * (1 - this.modeTime / 1.1));
      this.geyserStrength = Math.max(0, this.geyserStrength - dt * 0.5);
      const pull = Math.min(1, Math.max(0, (this.modeTime - 0.32) / 1.25));
      const k = Math.min(1, dt * (0.9 + pull * 5.0));

      for (const pt of this.particles) {
        if (this.modeTime < 0.52) {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
        }
        if (pull > 0) {
          pt.x += (pt.tx - pt.x) * k;
          pt.y += (pt.ty - pt.y) * k;
        }
      }
      this.textLiquidAlpha = Math.min(0.92, Math.max(0, (this.modeTime - 0.85) / 1.2));

      if (this.modeTime > 2.15) {
        this.mode = 'text';
        this.modeTime = 0;
        if (!this.textReadyFired) {
          this.textReadyFired = true;
          if (this.onTextReady) this.onTextReady();
        }
      }
    } else if (this.mode === 'text') {
      this.logoGlowAlpha = 0;
      this.geyserStrength = 0;
      this.textLiquidAlpha = 0.86 + Math.sin(this.totalTime * 2.4) * 0.08;
      const k = Math.min(1, dt * 5.8);
      for (const pt of this.particles) {
        const waveY = Math.sin(this.totalTime * 3.1 + pt.tx * 0.025) * 1.6;
        const waveX = Math.cos(this.totalTime * 2.2 + pt.ty * 0.04) * 0.7;
        pt.x += (pt.tx + waveX - pt.x) * k;
        pt.y += (pt.ty + waveY - pt.y) * k;
      }

      // Gotitas cayendo suavemente desde la parte inferior de las letras de agua
      this.dripTimer += dt;
      if (this.dripTimer > 0.06 && this.textBottomPoints.length > 0) {
        this.dripTimer = 0;
        const src = this.textBottomPoints[Math.floor(Math.random() * this.textBottomPoints.length)];
        this.drips.push({
          x: src.x,
          y: src.y + 1,
          vy: 18 + Math.random() * 24,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.9,
          size: 1.4 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          color: Math.random() < 0.45 ? '#e8fbff' : '#6ae2ff',
        });
      }

      // Fuentes laterales celebratorias cada ~2.2 s
      this.fountainTimer += dt;
      if (this.fountainTimer > 2.15) {
        this.fountainTimer = 0;
        const leftSide = Math.random() < 0.5;
        this.spawnWaterFountainBurst(
          this.width * (leftSide ? 0.14 + Math.random() * 0.1 : 0.76 + Math.random() * 0.1),
          leftSide ? 0.3 : -0.3,
          0.74
        );
      }
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Estrellas titilantes en el cielo nocturno
    if (this.mode !== 'snow') {
      for (const st of this.twinkles) {
        const a = 0.22 + 0.62 * (0.5 + 0.5 * Math.sin(this.totalTime * st.speed + st.phase));
        ctx.fillStyle = st.aqua ? `rgba(175, 236, 255, ${a})` : `rgba(242, 249, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Nieve invernal delicada
    const snowFactor = this.mode === 'snow' ? 0.52 : 0.58;
    for (const s of this.snowflakes) {
      ctx.fillStyle = `rgba(232, 248, 255, ${s.alpha * snowFactor})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Columna de agua del géiser con textura líquida en movimiento ascendente
    if (this.geyserStrength > 0.03 && this.mode !== 'snow' && this.waterJetTex) {
      const cx = this.width * 0.5;
      const topY = this.mode === 'geyser'
        ? this.height * (1.0 - Math.pow(Math.min(1, this.modeTime / 1.45), 0.72) * 0.62)
        : this.height * 0.52;
      const colH = Math.max(10, this.height - topY);
      const colW = (this.mode === 'geyser' ? 116 : 68) * this.geyserStrength;
      const sway = Math.sin(this.totalTime * 9) * 5;

      ctx.save();
      ctx.globalAlpha = Math.min(0.92, this.geyserStrength * 0.92);
      // Recorta en forma orgánica ligeramente acampanada
      ctx.beginPath();
      ctx.moveTo(cx - colW * 0.62, this.height);
      ctx.quadraticCurveTo(cx - colW * 0.35 + sway, (this.height + topY) * 0.5, cx - colW * 0.24 + sway, topY);
      ctx.lineTo(cx + colW * 0.24 + sway, topY);
      ctx.quadraticCurveTo(cx + colW * 0.35 + sway, (this.height + topY) * 0.5, cx + colW * 0.62, this.height);
      ctx.closePath();
      ctx.clip();

      // Desplazamiento vertical ascendente continuo de la textura de agua
      const sy = Math.floor(this.waterScroll);
      const tileH = 512;
      const startY = this.height - (sy % tileH);
      for (let y = startY; y > topY - tileH; y -= tileH) {
        ctx.drawImage(this.waterJetTex, cx - colW * 0.68 + sway * 0.5, y, colW * 1.36, tileH);
      }

      // Desvanecimiento suave en la cima del chorro
      ctx.globalCompositeOperation = 'destination-out';
      const fadeTop = ctx.createLinearGradient(0, topY, 0, topY + Math.min(110, colH * 0.35));
      fadeTop.addColorStop(0, 'rgba(0,0,0,1)');
      fadeTop.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fadeTop;
      ctx.fillRect(cx - colW, topY, colW * 2, 120);
      ctx.restore();
    }

    // Logo HAMAR CLIMATIZACIÓN grande y nítido con halo acuático limpio
    if (this.logoCleanCanvas && this.logoGlowAlpha > 0.01) {
      const logoW = Math.min(this.width * 0.68, this.height * 0.98, 680);
      const logoH = logoW * (this.logoCleanCanvas.height / this.logoCleanCanvas.width);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = Math.min(1, this.logoGlowAlpha);
      ctx.shadowColor = 'rgba(58, 202, 255, 0.78)';
      ctx.shadowBlur = 10;
      ctx.drawImage(
        this.logoCleanCanvas,
        Math.round(this.width * 0.5 - logoW / 2),
        Math.round(this.height * 0.42 - logoH / 2),
        Math.round(logoW),
        Math.round(logoH)
      );
      ctx.restore();
    }

    // Silueta de agua líquida translúcida con reflejos para las letras "Gabon Zoriontsuak!!"
    if (this.textCanvasCache && this.textLiquidAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.textLiquidAlpha;
      ctx.shadowColor = 'rgba(64, 212, 255, 0.95)';
      ctx.shadowBlur = 28;
      // Sutil ondulación acuática horizontal
      const shimmerY = Math.sin(this.totalTime * 2.6) * 1.4;
      ctx.drawImage(this.textCanvasCache, 0, shimmerY, this.width, this.height);

      // Brillo especular suave deslizándose sobre el agua
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.textLiquidAlpha * 0.38;
      ctx.shadowBlur = 12;
      ctx.drawImage(this.textCanvasCache, 0, shimmerY - 1, this.width, this.height);
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Ondas suaves de salpicadura (evita aros duros en los bordes inferiores)
    for (const rp of this.ripples) {
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, rp.alpha * 0.65);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Gotas parabólicas del géiser y fuentes laterales
    for (const dr of this.droplets) {
      const a = Math.max(0, 1 - dr.life / dr.maxLife);
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = dr.color;
      ctx.beginPath();
      ctx.ellipse(dr.x, dr.y, dr.size * 0.85, dr.size * 1.45, Math.atan2(dr.vy, dr.vx) - Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gotas escurriendo desde las letras de agua
    for (const d of this.drips) {
      const a = Math.max(0, 1 - d.life / d.maxLife);
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.size * 0.72, d.size * 1.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Partículas principales (agua del géiser -> contorno fino Logo HAMAR -> "Gabon Zoriontsuak!!")
    if (this.particles.length > 0) {
      const isLogoMode = this.mode === 'crest';
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        const sparkle = 0.58 + 0.42 * Math.sin(this.totalTime * 6.2 + pt.phase);
        ctx.globalAlpha = pt.alpha * sparkle * (isLogoMode ? 0.58 : 1);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Flash acuático luminoso al desplegarse el logo en lo alto del géiser
    if (this.flashAlpha > 0.01) {
      ctx.save();
      const rg = ctx.createRadialGradient(
        this.width * 0.5, this.height * 0.42, 0,
        this.width * 0.5, this.height * 0.42, Math.max(this.width, this.height) * 0.65
      );
      rg.addColorStop(0, `rgba(225, 250, 255, ${this.flashAlpha})`);
      rg.addColorStop(0.38, `rgba(72, 206, 255, ${this.flashAlpha * 0.42})`);
      rg.addColorStop(1, 'rgba(18, 86, 160, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
  }
}
