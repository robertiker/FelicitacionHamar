// Aplicación principal: San Mamés · Felicitación Navideña Interactiva (Three.js + Mixamo + Fuegos artificiales)

import * as THREE from 'three';
import { CONFIG, getRecipientName, isCreatorModeForced, buildShareUrl } from './config.js?v=11';
import { SoundEngine } from './audio.js?v=11';
import { CharacterController } from './character.js?v=11';
import { FireworksOverlay } from './fireworks.js?v=11';

const PHASE = {
  TITLE: 'TITLE',
  INTRO_FLY: 'INTRO_FLY',
  GAMEPLAY: 'GAMEPLAY',
  PRE_IGNITE: 'PRE_IGNITE', // Ejecuta completamente la animación de prender antes de encender la mecha
  IGNITING: 'IGNITING',     // Mecha encendida (cuenta atrás 3s)
  LAUNCHING: 'LAUNCHING',
  FINALE: 'FINALE',
};

class SanMamesGreetingApp {
  constructor() {
    this.phase = PHASE.TITLE;
    this.phaseTime = 0;
    this.recipient = getRecipientName();

    // DOM
    this.sceneCanvas = document.getElementById('sceneCanvas');
    this.skyCanvas = document.getElementById('skyCanvas');
    this.introLayer = document.getElementById('introLayer');
    this.introAerial = document.getElementById('introAerial');
    this.introRoof = document.getElementById('introRoof');
    this.introFlash = document.getElementById('introFlash');
    this.finaleSkyBg = document.getElementById('finaleSkyBg');
    this.startScreen = document.getElementById('startScreen');
    this.startRecipient = document.getElementById('startRecipient');
    this.creatorBox = document.getElementById('creatorBox');
    this.recipientInput = document.getElementById('recipientInput');
    this.sharePreview = document.getElementById('sharePreview');
    this.btnStart = document.getElementById('btnStart');
    this.btnStartLabel = document.getElementById('btnStartLabel');
    this.btnWhatsapp = document.getElementById('btnWhatsapp');
    this.gameHud = document.getElementById('gameHud');
    this.hintChip = document.getElementById('hintChip');
    this.joystick = document.getElementById('joystick');
    this.joystickKnob = document.getElementById('joystickKnob');
    this.btnJuggle = document.getElementById('btnJuggle');
    this.btnKick = document.getElementById('btnKick');
    this.btnDance = document.getElementById('btnDance');
    this.btnLight = document.getElementById('btnLight');
    this.countdownBadge = document.getElementById('countdownBadge');
    this.countdownNum = document.getElementById('countdownNum');
    this.toast = document.getElementById('toast');
    this.finaleControls = document.getElementById('finaleControls');
    this.btnReplay = document.getElementById('btnReplay');
    this.btnMute = document.getElementById('btnMute');
    this.iconSoundOn = document.getElementById('iconSoundOn');
    this.iconSoundOff = document.getElementById('iconSoundOff');

    // Modo creador (si entras sin nombre en la URL o con ?crear=1)
    this.isCreatorMode = !this.recipient || isCreatorModeForced();

    // Audio & Fireworks 2D overlay
    this.sound = new SoundEngine();
    this.fireworks = new FireworksOverlay(this.skyCanvas, CONFIG, this.sound);
    this.fireworks.setRecipient(this.recipient);
    this.fireworks.onTextReady = () => {
      this.finaleControls.classList.remove('hidden');
    };

    if (this.isCreatorMode) {
      this.creatorBox.classList.remove('hidden');
      if (this.recipient) {
        this.recipientInput.value = this.recipient;
      }
      this._syncCreatorUI();
    } else {
      this.startRecipient.textContent = this.recipient;
      this.startRecipient.classList.remove('hidden');
    }

    // Input state
    this.joyInput = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.keys = new Set();
    this.isDancing = false;
    this.isKicking = false;
    this.juggleMode = 'none'; // 'none' | 'lifting' | 'juggling'
    this.stepTimer = 0;
    this.danceSparkTimer = 0;
    this.toastTimer = null;
    this.lastCountNum = 4;

    // Three.js scene
    this._initThree();
    this._buildStadium();
    this._buildBall();
    this._buildRocket();
    this._initSparks3D();
    this.character = new CharacterController(this.scene);

    // Carga automática de tus modelos reales de Mixamo en ./assets/models/
    this.character.tryAutoLoadMixamo();

    // Eventos UI
    this._bindEvents();

    // Bucle de renderizado
    this.clock = new THREE.Clock();
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.sceneCanvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040712);
    this.scene.fog = new THREE.FogExp2(0x070d1e, 0.016);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 180);
    this.camera.position.set(0, 1.95, 6.2);
    this.camera.lookAt(0, 1.25, 1.7);

    // Iluminación nocturna de estadio clara para que el personaje y la camiseta rojiblanca luzcan nítidos
    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xeef4ff, 0x2f5e36, 1.05);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e0, 1.9);
    keyLight.position.set(4, 11, 10);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 36;
    const d = 10;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    // Luz de relleno frontal suave para iluminar bien la cara y el pecho del personaje
    const frontFill = new THREE.DirectionalLight(0xffeeda, 0.85);
    frontFill.position.set(-3, 4.5, 11);
    this.scene.add(frontFill);

    // Acento rojiblanco sutil de la grada de San Mamés
    const redRim = new THREE.PointLight(0xff4254, 2.6, 28, 1.4);
    redRim.position.set(-8, 6.5, -5);
    this.scene.add(redRim);

    const goldRim = new THREE.PointLight(0xffcf6e, 2.4, 28, 1.4);
    goldRim.position.set(8, 6.0, -4);
    this.scene.add(goldRim);
  }

  _buildStadium() {
    // 1. Césped 3D procedural de alta calidad con franjas y líneas blancas
    const pitchCanvas = document.createElement('canvas');
    pitchCanvas.width = 1024;
    pitchCanvas.height = 512;
    const pctx = pitchCanvas.getContext('2d');

    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      pctx.fillStyle = i % 2 === 0 ? '#1c6326' : '#165220';
      pctx.fillRect((i * 1024) / stripes, 0, 1024 / stripes + 1, 512);
    }

    // Textura sutil de briznas
    for (let i = 0; i < 6500; i++) {
      const gx = Math.random() * 1024;
      const gy = Math.random() * 512;
      pctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      pctx.fillRect(gx, gy, 2, 2);
    }

    // Foco de luz central sobre el césped
    const spot = pctx.createRadialGradient(512, 240, 40, 512, 240, 460);
    spot.addColorStop(0, 'rgba(130, 220, 100, 0.22)');
    spot.addColorStop(1, 'rgba(4, 14, 8, 0.45)');
    pctx.fillStyle = spot;
    pctx.fillRect(0, 0, 1024, 512);

    // Líneas blancas del campo
    pctx.strokeStyle = 'rgba(244, 248, 242, 0.72)';
    pctx.lineWidth = 4;
    pctx.strokeRect(48, 36, 928, 440);
    pctx.beginPath();
    pctx.moveTo(512, 36);
    pctx.lineTo(512, 476);
    pctx.stroke();
    pctx.beginPath();
    pctx.arc(512, 256, 74, 0, Math.PI * 2);
    pctx.stroke();
    // Punto central
    pctx.fillStyle = 'rgba(244, 248, 242, 0.85)';
    pctx.beginPath();
    pctx.arc(512, 256, 5, 0, Math.PI * 2);
    pctx.fill();

    const pitchTex = new THREE.CanvasTexture(pitchCanvas);
    pitchTex.colorSpace = THREE.SRGBColorSpace;
    pitchTex.anisotropy = 4;

    const pitchGeo = new THREE.PlaneGeometry(34, 17);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, -0.5);
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // 2. Grada icónica nocturna de San Mamés (backdrop panorámico curvo con "ATHLETIC CLUB")
    const loader = new THREE.TextureLoader();
    const interiorTex = loader.load('./assets/san_mames_interior_night.jpg');
    interiorTex.colorSpace = THREE.SRGBColorSpace;
    // Invertimos horizontalmente para que en el interior del cilindro "ATHLETIC CLUB" se lea correctamente
    interiorTex.wrapS = THREE.RepeatWrapping;
    interiorTex.repeat.x = -1;
    interiorTex.offset.x = 1;

    const backdropGeo = new THREE.CylinderGeometry(20, 20, 16.0, 48, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    const backdropMat = new THREE.MeshBasicMaterial({
      map: interiorTex,
      side: THREE.BackSide,
      fog: false,
    });
    this.stadiumBackdrop = new THREE.Mesh(backdropGeo, backdropMat);
    this.stadiumBackdrop.position.set(0, 4.2, 5.5);
    this.scene.add(this.stadiumBackdrop);

    // Valla publicitaria inferior cálida (efecto luces de Navidad)
    this.fairyLights = [];
    const bulbGeo = new THREE.SphereGeometry(0.08, 6, 6);
    for (let i = 0; i < 28; i++) {
      const t = i / 27;
      const angle = THREE.MathUtils.lerp(-0.92, 0.92, t);
      const bx = Math.sin(angle) * 14.2;
      const bz = -Math.cos(angle) * 9.8 + 1.8;
      const color = i % 3 === 0 ? 0xff4757 : (i % 3 === 1 ? 0xffe48f : 0xffffff);
      const mat = new THREE.MeshBasicMaterial({ color });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(bx, 1.0 + Math.sin(t * Math.PI) * 0.1, bz);
      this.scene.add(bulb);
      this.fairyLights.push({ mesh: bulb, phase: i * 0.65, baseColor: color });
    }

    // 3. Anillo ovalado del techo de San Mamés arriba (visible cuando la cámara sigue al cohete al cielo)
    this.roofRingGroup = new THREE.Group();
    this.roofRingGroup.position.set(0, 17.5, -1.5);
    const roofTorus = new THREE.Mesh(
      new THREE.TorusGeometry(9.6, 0.55, 14, 64),
      new THREE.MeshBasicMaterial({ color: 0xffe4b5, transparent: true, opacity: 0.78 })
    );
    roofTorus.rotation.x = Math.PI / 2;
    roofTorus.scale.set(1.25, 0.85, 1);
    this.roofRingGroup.add(roofTorus);

    const redStrip = new THREE.Mesh(
      new THREE.TorusGeometry(9.2, 0.18, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xff3b4d })
    );
    redStrip.rotation.x = Math.PI / 2;
    redStrip.scale.set(1.25, 0.85, 1);
    redStrip.position.y = -0.35;
    this.roofRingGroup.add(redStrip);
    this.scene.add(this.roofRingGroup);

    // 4. Estrellas 3D sutiles encima de la cubierta
    const starCount = 180;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 44;
      starPositions[i * 3 + 1] = 20 + Math.random() * 24;
      starPositions[i * 3 + 2] = -22 + Math.random() * 26;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xfff0c8, size: 0.24, transparent: true, opacity: 0.85 });
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  _buildBall() {
    this.ballRadius = 0.145;
    this.ballState = {
      active: false, // false = quieto en el césped, true = volando
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      bounced: false,
      respawnTimer: 0,
      sparkTimer: 0,
      // Seguimiento de pies para sincronizar levantar.fbx y toques.fbx
      lifted: false,
      prevLeftY: 0,
      prevRightY: 0,
      lastTapTime: -1,
      juggleTime: 0,
      juggleVy: 0,
    };

    // Textura clásica de balón blanco con paneles oscuros y toque rojiblanco
    const bc = document.createElement('canvas');
    bc.width = 256;
    bc.height = 128;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#f6f7f8';
    bctx.fillRect(0, 0, 256, 128);
    // Paneles estilizados
    const spots = [
      [32, 32], [96, 64], [160, 32], [224, 64],
      [64, 96], [128, 16], [192, 96], [8, 86], [248, 22],
    ];
    spots.forEach(([sx, sy], idx) => {
      bctx.fillStyle = idx % 3 === 0 ? '#d92638' : '#1f232b';
      bctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const px = sx + Math.cos(a) * 18;
        const py = sy + Math.sin(a) * 18;
        if (i === 0) bctx.moveTo(px, py);
        else bctx.lineTo(px, py);
      }
      bctx.closePath();
      bctx.fill();
    });
    const ballTex = new THREE.CanvasTexture(bc);
    ballTex.colorSpace = THREE.SRGBColorSpace;

    this.ballRig = new THREE.Group();
    this.ballRig.position.set(CONFIG.ballStart.x, 0, CONFIG.ballStart.z);
    this.scene.add(this.ballRig);

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.ballRadius, 24, 20),
      new THREE.MeshBasicMaterial({ map: ballTex, color: 0xfaf7f2 })
    );
    this.ballMesh.position.y = this.ballRadius;
    this.ballMesh.castShadow = true;
    this.ballRig.add(this.ballMesh);

    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.015;
    this.ballRig.add(this.ballShadow);

    // Aro sutil en el césped para indicar cuándo estás a tiro para chutar
    this.ballRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.40, 32),
      new THREE.MeshBasicMaterial({
        color: 0x8effbf,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      })
    );
    this.ballRing.rotation.x = -Math.PI / 2;
    this.ballRing.position.y = 0.02;
    this.ballRig.add(this.ballRing);
  }

  _isNearBall(maxDist = CONFIG.ballKickDistance) {
    if (this.ballState.active && this.juggleMode === 'none') return false;
    const dx = this.character.root.position.x - this.ballRig.position.x;
    const dz = this.character.root.position.z - this.ballRig.position.z;
    return Math.hypot(dx, dz) <= maxDist;
  }

  _stopJugglingDropBall() {
    if (this.juggleMode === 'none') return;
    this.juggleMode = 'none';
    const bs = this.ballState;
    bs.active = true;
    bs.bounced = true;
    bs.respawnTimer = 1.6;
    const yaw = this.character.root.rotation.y;
    bs.vel.set(Math.sin(yaw) * 0.9, Math.max(0.8, bs.juggleVy * 0.5), Math.cos(yaw) * 0.9);
    bs.spin.set(2.5, 0, -1.5);
    this._syncButtonsUI();
  }

  _updateJuggleBallPhysics(dt) {
    const bs = this.ballState;
    bs.juggleTime += dt;
    const yaw = this.character.root.rotation.y;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    // Posición objetivo del balón delante de los pies del personaje
    const baseDist = this.juggleMode === 'lifting' ? 0.42 : 0.36;
    const targetX = this.character.root.position.x + fwdX * baseDist;
    const targetZ = this.character.root.position.z + fwdZ * baseDist;

    const feet = this.character.getFootWorldPositions();
    const leftY = feet?.left ? feet.left.y : 0;
    const rightY = feet?.right ? feet.right.y : 0;
    const leftVy = bs.prevLeftY > 0 ? (leftY - bs.prevLeftY) / Math.max(dt, 0.008) : 0;
    const rightVy = bs.prevRightY > 0 ? (rightY - bs.prevRightY) / Math.max(dt, 0.008) : 0;
    bs.prevLeftY = leftY;
    bs.prevRightY = rightY;

    const bestFoot = rightY >= leftY ? 'right' : 'left';
    const highestFootY = Math.max(leftY, rightY);
    const risingVy = Math.max(leftVy, rightVy);

    // Sigue suavemente la posición frontal de los pies (ligero balanceo hacia el pie activo)
    const sideOffset = bestFoot === 'right' ? 0.08 : -0.08;
    const sideX = Math.cos(yaw) * sideOffset;
    const sideZ = -Math.sin(yaw) * sideOffset;
    this.ballRig.position.x = THREE.MathUtils.lerp(this.ballRig.position.x, targetX + sideX, Math.min(1, dt * 11));
    this.ballRig.position.z = THREE.MathUtils.lerp(this.ballRig.position.z, targetZ + sideZ, Math.min(1, dt * 11));

    const canTap = (bs.juggleTime - bs.lastTapTime) > 0.24;

    if (this.juggleMode === 'lifting') {
      if (!bs.lifted) {
        // Espera el movimiento ascendente del pie real en levantar.fbx (o respaldo a los 0.42 s)
        if ((risingVy > 0.65 && highestFootY > 0.14) || bs.juggleTime > 0.48) {
          bs.lifted = true;
          bs.lastTapTime = bs.juggleTime;
          bs.juggleVy = 3.9;
          this.sound.playSoftTap(1.06);
          this._spawnSpark3D(
            new THREE.Vector3(this.ballRig.position.x, this.ballMesh.position.y, this.ballRig.position.z),
            new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.8, (Math.random() - 0.5) * 1.4),
            0xfff2b8,
            0.35,
            0.75
          );
        } else {
          // Permanece pegado a la puntera mientras la coloca
          this.ballMesh.position.y = THREE.MathUtils.lerp(this.ballMesh.position.y, this.ballRadius, Math.min(1, dt * 14));
        }
      } else {
        // Elevado por el movimiento de levantar; queda acompasado para enlazar con toques
        bs.juggleVy -= 9.8 * dt;
        this.ballMesh.position.y += bs.juggleVy * dt;
        this.ballMesh.rotation.x -= 6.5 * dt;
        const strikeY = Math.max(this.ballRadius + 0.14, highestFootY + this.ballRadius * 0.65);
        if (this.ballMesh.position.y <= strikeY && bs.juggleVy < 0) {
          this.ballMesh.position.y = strikeY;
          if (canTap) {
            bs.lastTapTime = bs.juggleTime;
            bs.juggleVy = 3.1;
            this.sound.playSoftTap(0.95);
          } else {
            bs.juggleVy = 1.8;
          }
        }
      }
    } else if (this.juggleMode === 'juggling') {
      // Toques continuos acompasados con la altura y subida real de cada pie
      bs.juggleVy -= 10.6 * dt;
      this.ballMesh.position.y += bs.juggleVy * dt;
      this.ballMesh.rotation.x -= 5.2 * dt;
      this.ballMesh.rotation.z += Math.sin(bs.juggleTime * 4) * 2.2 * dt;

      const footContactY = Math.max(0.24, highestFootY + this.ballRadius * 0.58);
      const footHit = risingVy > 0.35 && this.ballMesh.position.y <= footContactY + 0.24 && bs.juggleVy < 0.8;
      const floorGuard = this.ballMesh.position.y <= footContactY && bs.juggleVy < 0;

      if ((footHit || floorGuard) && canTap) {
        this.ballMesh.position.y = Math.max(this.ballMesh.position.y, footContactY);
        bs.lastTapTime = bs.juggleTime;
        bs.juggleVy = 3.15 + Math.min(0.85, Math.max(0, risingVy * 0.25));
        this.sound.playSoftTap(bestFoot === 'right' ? 1.04 : 0.94);
        this._spawnSpark3D(
          new THREE.Vector3(this.ballRig.position.x, this.ballMesh.position.y - 0.08, this.ballRig.position.z),
          new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.3, (Math.random() - 0.5) * 1.1),
          bestFoot === 'right' ? 0xffe488 : 0xa6e0ff,
          0.26,
          0.55
        );
      }
    }

    // Sombra realista debajo del balón mientras sube y baja
    const h = Math.max(0, this.ballMesh.position.y - this.ballRadius);
    const s = Math.max(0.35, 1 - h * 0.16);
    this.ballShadow.scale.setScalar(s);
    this.ballShadow.material.opacity = 0.44 * s;
  }

  _launchBallTowardStands() {
    const bs = this.ballState;
    bs.active = true;
    bs.bounced = false;
    bs.respawnTimer = 0;

    // Disparamos el balón exactamente en la dirección en la que mira el personaje
    const yaw = this.character.root.rotation.y;
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    const speed = 13.5 + Math.random() * 2.0;

    bs.vel.set(
      dirX * speed,
      5.8 + Math.random() * 1.5,
      dirZ * speed
    );
    // Efecto de giro coherente con la dirección del disparo
    bs.spin.set(dirZ * 14, (Math.random() - 0.5) * 6, -dirX * 14);
    this.ballRing.visible = false;
    this.sound.playKick();

    // Chispas de impacto siguiendo la dirección del chute
    const hitPos = new THREE.Vector3(this.ballRig.position.x, this.ballRadius, this.ballRig.position.z);
    for (let i = 0; i < 12; i++) {
      this._spawnSpark3D(
        hitPos.clone(),
        new THREE.Vector3(
          dirX * (2.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 2.2,
          1.4 + Math.random() * 2.6,
          dirZ * (2.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 2.2
        ),
        Math.random() < 0.5 ? 0xffffff : 0xffe488,
        0.42,
        0.9
      );
    }
  }

  _resetBall() {
    this.ballState.active = false;
    this.ballState.bounced = false;
    this.ballState.respawnTimer = 0;
    this.ballState.vel.set(0, 0, 0);
    this.ballRig.position.set(CONFIG.ballStart.x, 0, CONFIG.ballStart.z);
    this.ballMesh.position.y = this.ballRadius;
    this.ballMesh.rotation.set(0, 0, 0);
    this.ballShadow.scale.setScalar(1);
    this.ballShadow.material.opacity = 0.44;
    this.ballRing.visible = true;
  }

  // Colisión sólida: el personaje nunca atraviesa el balón; lo empuja/conduce suavemente
  _resolveBallCollision() {
    if (this.ballState.active || this.juggleMode !== 'none') return;
    const minDist = 0.48;
    const cx = this.character.root.position.x;
    const cz = this.character.root.position.z;
    const bx = this.ballRig.position.x;
    const bz = this.ballRig.position.z;
    let dx = bx - cx;
    let dz = bz - cz;
    const dist = Math.hypot(dx, dz);
    if (dist >= minDist) return;

    if (dist < 0.001) {
      dx = Math.sin(this.character.root.rotation.y);
      dz = Math.cos(this.character.root.rotation.y);
    } else {
      dx /= dist;
      dz /= dist;
    }

    const overlap = minDist - dist;
    // Empujamos suavemente el balón como un toque de conducción dentro de los límites del campo
    const b = CONFIG.bounds;
    const newBx = THREE.MathUtils.clamp(bx + dx * overlap, b.minX + 0.1, b.maxX - 0.1);
    const newBz = THREE.MathUtils.clamp(bz + dz * overlap, b.minZ - 1.2, b.maxZ - 0.1);
    const movedX = newBx - bx;
    const movedZ = newBz - bz;
    this.ballRig.position.x = newBx;
    this.ballRig.position.z = newBz;

    // Giro realista del balón al rodar
    this.ballMesh.rotation.z -= movedX / this.ballRadius;
    this.ballMesh.rotation.x += movedZ / this.ballRadius;

    // Si el balón choca con un borde del campo, frenamos al personaje para que nunca lo traspase
    const remDx = this.ballRig.position.x - cx;
    const remDz = this.ballRig.position.z - cz;
    const remDist = Math.hypot(remDx, remDz);
    if (remDist < minDist && remDist > 0.001) {
      const pushBack = minDist - remDist;
      this.character.root.position.x = THREE.MathUtils.clamp(cx - (remDx / remDist) * pushBack, b.minX, b.maxX);
      this.character.root.position.z = THREE.MathUtils.clamp(cz - (remDz / remDist) * pushBack, b.minZ, b.maxZ);
    }
  }

  _updateBall(dt) {
    const bs = this.ballState;
    if (this.juggleMode !== 'none') {
      this._updateJuggleBallPhysics(dt);
      return;
    }
    if (!bs.active) {
      const near = this._isNearBall() && this.phase === PHASE.GAMEPLAY;
      this.ballRing.material.opacity = near
        ? 0.65 + Math.sin(this.clock.elapsedTime * 7) * 0.25
        : 0.22 + Math.sin(this.clock.elapsedTime * 3) * 0.08;
      this.ballRing.scale.setScalar(near ? 1.12 : 1.0);
      return;
    }

    bs.respawnTimer += dt;
    bs.vel.y -= 13.8 * dt;
    this.ballRig.position.x += bs.vel.x * dt;
    this.ballMesh.position.y += bs.vel.y * dt;
    this.ballRig.position.z += bs.vel.z * dt;

    // Giro en el aire
    this.ballMesh.rotation.x += bs.spin.x * dt;
    this.ballMesh.rotation.y += bs.spin.y * dt;
    this.ballMesh.rotation.z += bs.spin.z * dt;

    // Rebote contra las gradas / límites laterales del estadio
    if (this.ballRig.position.z <= -8.3 && !bs.bounced) {
      bs.bounced = true;
      this.ballRig.position.z = -8.3;
      bs.vel.z = -bs.vel.z * 0.48;
      bs.vel.y = Math.max(2.2, bs.vel.y * 0.45);
      bs.vel.x *= 0.65;
      this.sound.playBallBounce();
      const hitPos = new THREE.Vector3(this.ballRig.position.x, this.ballMesh.position.y, -8.2);
      for (let i = 0; i < 14; i++) {
        this._spawnSpark3D(
          hitPos.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 4.5, 1.5 + Math.random() * 3.5, 1.2 + Math.random() * 3.2),
          Math.random() < 0.5 ? 0xff4b5c : 0xffdf7a,
          0.55,
          1.15
        );
      }
    } else if (this.ballRig.position.z >= 7.2 && bs.vel.z > 0) {
      this.ballRig.position.z = 7.2;
      bs.vel.z = -bs.vel.z * 0.5;
      this.sound.playBallBounce();
    }
    if (this.ballRig.position.x <= -8.5 && bs.vel.x < 0) {
      this.ballRig.position.x = -8.5;
      bs.vel.x = -bs.vel.x * 0.52;
      this.sound.playBallBounce();
    } else if (this.ballRig.position.x >= 8.5 && bs.vel.x > 0) {
      this.ballRig.position.x = 8.5;
      bs.vel.x = -bs.vel.x * 0.52;
      this.sound.playBallBounce();
    }

    // Rebote en el césped
    if (this.ballMesh.position.y < this.ballRadius) {
      this.ballMesh.position.y = this.ballRadius;
      if (Math.abs(bs.vel.y) > 1.2) {
        bs.vel.y = -bs.vel.y * 0.55;
        this.sound.playBallBounce();
      } else {
        bs.vel.y = 0;
      }
      bs.vel.x *= Math.pow(0.28, dt);
      bs.vel.z *= Math.pow(0.28, dt);
      bs.spin.multiplyScalar(Math.pow(0.25, dt));
    }

    // Escala de sombra según altura
    const h = Math.max(0, this.ballMesh.position.y - this.ballRadius);
    const s = Math.max(0.35, 1 - h * 0.14);
    this.ballShadow.scale.setScalar(s);
    this.ballShadow.material.opacity = 0.44 * s;

    // Estela de chispas mientras vuela hacia la grada
    bs.sparkTimer += dt;
    if (bs.sparkTimer > 0.045 && h > 0.15) {
      bs.sparkTimer = 0;
      this._spawnSpark3D(
        new THREE.Vector3(this.ballRig.position.x, this.ballMesh.position.y, this.ballRig.position.z),
        new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, 0.8),
        0xffffff,
        0.32,
        0.72
      );
    }

    // Vuelve suavemente al punto central tras ~3.6 s para poder chutar de nuevo
    if (bs.respawnTimer > 3.6) {
      this._resetBall();
    }
  }

  _buildRocket() {
    this.rocketRig = new THREE.Group();
    this.rocketRig.position.set(CONFIG.rocketPos.x, 0, CONFIG.rocketPos.z);
    this.scene.add(this.rocketRig);

    // Base / trípode pequeño de lanzamiento sobre el césped
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x2d323e, roughness: 0.6, metalness: 0.45 });
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.12, 18), baseMat);
    basePlate.position.y = 0.06;
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    this.rocketRig.add(basePlate);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1.35, 10),
      new THREE.MeshStandardMaterial({ color: 0x9c6e44, roughness: 0.85 })
    );
    pole.position.set(-0.22, 0.72, 0);
    pole.castShadow = true;
    this.rocketRig.add(pole);

    // Cuerpo móvil del cohete (despega hacia arriba en LAUNCHING)
    this.rocketMesh = new THREE.Group();
    this.rocketMesh.position.y = 0.12;
    this.rocketRig.add(this.rocketMesh);

    // Textura a rayas rojiblancas del Athletic Club
    const rCanvas = document.createElement('canvas');
    rCanvas.width = 256;
    rCanvas.height = 256;
    const rctx = rCanvas.getContext('2d');
    for (let i = 0; i < 8; i++) {
      rctx.fillStyle = i % 2 === 0 ? '#d92638' : '#f7f5f0';
      rctx.fillRect(i * 32, 0, 32, 256);
    }
    const rTex = new THREE.CanvasTexture(rCanvas);
    rTex.colorSpace = THREE.SRGBColorSpace;

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.21, 1.18, 22),
      new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.34, metalness: 0.18 })
    );
    body.position.y = 0.76;
    body.castShadow = true;
    this.rocketMesh.add(body);

    // Anillos dorados
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf56, roughness: 0.25, metalness: 0.82 });
    [0.24, 1.32].forEach((ry) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.08, 22), goldMat);
      band.position.y = ry;
      this.rocketMesh.add(band);
    });

    // Cono superior dorado/rojo apuntando hacia el cielo
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.56, 22),
      new THREE.MeshStandardMaterial({ color: 0xe32636, roughness: 0.28, metalness: 0.3 })
    );
    nose.position.y = 1.63;
    nose.castShadow = true;
    this.rocketMesh.add(nose);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 16), goldMat);
    tip.position.y = 1.94;
    this.rocketMesh.add(tip);

    // Aletas estabilizadoras
    const finMat = new THREE.MeshStandardMaterial({ color: 0xffcb4d, roughness: 0.35, metalness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.22), finMat);
      const a = (i * Math.PI) / 2;
      fin.position.set(Math.sin(a) * 0.23, 0.34, Math.cos(a) * 0.23);
      fin.rotation.y = a;
      fin.castShadow = true;
      this.rocketMesh.add(fin);
    }

    // Varilla trasera pegada al cohete
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 1.0, 8),
      new THREE.MeshStandardMaterial({ color: 0xcaa070, roughness: 0.8 })
    );
    stick.position.set(-0.18, 0.36, 0);
    this.rocketMesh.add(stick);

    // Llama de propulsión (oculta hasta el lanzamiento)
    this.exhaustFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 1.65, 16),
      new THREE.MeshBasicMaterial({ color: 0xffb83c, transparent: true, opacity: 0.92 })
    );
    this.exhaustFlame.rotation.x = Math.PI;
    this.exhaustFlame.position.y = -0.68;
    this.exhaustFlame.visible = false;
    this.rocketMesh.add(this.exhaustFlame);

    // Curva de la mecha que baja hasta el césped
    this.fuseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.32, 0.16, 0.28),
      new THREE.Vector3(-0.22, 0.08, 0.22),
      new THREE.Vector3(-0.08, 0.10, 0.12),
      new THREE.Vector3(0.0, 0.26, 0.0),
    ]);
    this.fuseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(this.fuseCurve, 18, 0.022, 8, false),
      new THREE.MeshStandardMaterial({ color: 0x7c6548, roughness: 0.9 })
    );
    this.rocketRig.add(this.fuseMesh);

    // Punto brillante de la brasa de la mecha
    this.fuseTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe488 })
    );
    this.fuseTip.position.copy(this.fuseCurve.getPoint(0));
    this.fuseTip.visible = false;
    this.rocketRig.add(this.fuseTip);

    // Luz cálida reactiva del cohete / mecha
    this.rocketLight = new THREE.PointLight(0xffa63a, 0.9, 10, 1.6);
    this.rocketLight.position.set(0, 0.85, 0.45);
    this.rocketRig.add(this.rocketLight);

    // Aro indicador dorado en el suelo alrededor del cohete
    this.proximityRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffd56a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    this.proximityRing.rotation.x = -Math.PI / 2;
    this.proximityRing.position.y = 0.02;
    this.rocketRig.add(this.proximityRing);
  }

  _initSparks3D() {
    this.sparks3D = [];
    this.sparkGeo = new THREE.SphereGeometry(0.045, 6, 6);
  }

  _spawnSpark3D(origin, vel, color = 0xffd35c, life = 0.55, scale = 1) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(this.sparkGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.sparks3D.push({ mesh, vel, life, maxLife: life });
  }

  _updateSparks3D(dt) {
    for (let i = this.sparks3D.length - 1; i >= 0; i--) {
      const s = this.sparks3D[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.sparks3D.splice(i, 1);
        continue;
      }
      s.vel.y -= 5.4 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.material.opacity = s.life / s.maxLife;
      const sc = Math.max(0.15, s.life / s.maxLife);
      s.mesh.scale.setScalar(sc);
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());

    this.btnStart.addEventListener('click', () => this._startGreeting());
    this.btnReplay.addEventListener('click', () => this._replay());

    // Creador: escribir nombre actualiza vista previa y enlace de WhatsApp
    this.recipientInput.addEventListener('input', () => {
      this.recipient = this.recipientInput.value.trim().slice(0, 42);
      this.fireworks.setRecipient(this.recipient);
      this._syncCreatorUI();
    });
    this.recipientInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && this.recipient) {
        this.recipientInput.blur();
        this._startGreeting();
      }
    });
    this.btnWhatsapp.addEventListener('click', () => this._shareWhatsApp());

    this.btnMute.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      this.iconSoundOn.classList.toggle('hidden', muted);
      this.iconSoundOff.classList.toggle('hidden', !muted);
    });

    // Botón Manejo — ejecuta levantar.fbx con el balón sincronizado y enlaza automáticamente con toques.fbx
    const triggerJuggle = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY || this.isKicking) return;
      this.sound.unlock();

      // Si ya está manejando el balón, al volver a pulsar lo deja caer suavemente
      if (this.juggleMode !== 'none') {
        this._stopJugglingDropBall();
        this.character.setState('idle');
        return;
      }

      if (!this._isNearBall(CONFIG.ballJuggleDistance)) {
        this.sound.playHint();
        this._showToast('¡Acércate al balón!', 1300);
        return;
      }

      this.sound.stopDanceMusic();
      this.isDancing = false;
      this.ballState.active = false;
      this.ballState.lifted = false;
      this.ballState.juggleTime = 0;
      this.ballState.lastTapTime = -1;
      this.ballState.juggleVy = 0;
      this.ballState.prevLeftY = 0;
      this.ballState.prevRightY = 0;
      this.ballRing.visible = false;

      // Encara el balón y ejecuta levantar -> toques automáticamente
      this.character.facePoint(this.ballRig.position.x, this.ballRig.position.z, 1);
      const started = this.character.playLiftThenJuggle({
        onEnterJuggle: () => {
          if (this.phase === PHASE.GAMEPLAY && this.juggleMode === 'lifting') {
            this.juggleMode = 'juggling';
            this._showToast('¡Toques!', 1200);
            this._syncButtonsUI();
          }
        },
      });
      if (started) {
        this.juggleMode = 'lifting';
        this._showToast('¡Levantando!', 1000);
      } else {
        this._showToast('Cargando manejo...', 1100);
      }
      this._syncButtonsUI();
    };
    this.btnJuggle.addEventListener('pointerdown', triggerJuggle, { passive: false });

    // Botón Chutar — usamos pointerdown para respuesta multitáctil instantánea incluso manteniendo el joystick
    const triggerKick = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY || this.isKicking) return;
      this.sound.unlock();
      this.sound.stopDanceMusic();
      this.isDancing = false;
      const wasJuggling = this.juggleMode !== 'none';
      if (wasJuggling) {
        this.juggleMode = 'none';
      }
      this.isKicking = true;

      const nearBall = wasJuggling || this._isNearBall();
      if (nearBall && !wasJuggling) {
        this.character.facePoint(this.ballRig.position.x, this.ballRig.position.z, 1);
      }

      this.character.playKickAction({
        onImpact: () => {
          if (this.phase === PHASE.GAMEPLAY && (wasJuggling || nearBall || this._isNearBall()) && !this.ballState.active) {
            this._launchBallTowardStands();
            this._showToast(wasJuggling ? '¡Volea!' : '¡Golazo!', 1200);
          } else if (this.phase === PHASE.GAMEPLAY && !nearBall) {
            this.sound.playHint();
            this._showToast('¡Acércate al balón!', 1300);
          }
        },
        onFinish: () => {
          this.isKicking = false;
          if (this.phase === PHASE.GAMEPLAY) {
            this.character.setState('idle');
          }
          this._syncButtonsUI();
        },
      });
      this._syncButtonsUI();
    };
    this.btnKick.addEventListener('pointerdown', triggerKick, { passive: false });

    // Botón Bailar — también multitáctil con pointerdown para funcionar mientras se aprieta el joystick
    const triggerDance = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      this._stopJugglingDropBall();
      this.isKicking = false;
      this.isDancing = true;
      this.sound.startDanceMusic();
      const info = this.character.playNextDance();
      this._showToast(info.total > 1 ? `Baile ${info.index}/${info.total} · ¡Aupa Athletic!` : '¡Aupa Athletic!', 1400);
      this._syncButtonsUI();
    };
    this.btnDance.addEventListener('pointerdown', triggerDance, { passive: false });

    // Botón Prender — multitáctil con pointerdown
    const triggerLight = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      if (this._isNearRocket()) {
        this._startIgniting();
      } else {
        this.sound.playHint();
        this._showToast('¡Acércate al cohete!');
        this.proximityRing.material.opacity = 1;
      }
    };
    this.btnLight.addEventListener('pointerdown', triggerLight, { passive: false });

    // Joystick / cursor táctil (pointer events funcionan igual en móvil y ratón)
    const updateJoyFromEvent = (ev) => {
      const rect = this.joystick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      let dx = ev.clientX - cx;
      let dy = ev.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.joyInput.x = dx / maxR;
      this.joyInput.y = dy / maxR;
      this.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };

    this.joystick.addEventListener('pointerdown', (ev) => {
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      // Al empezar un nuevo arrastre del joystick, salimos del modo baile/manejo para caminar
      if (this.isDancing) {
        this.isDancing = false;
        this.sound.stopDanceMusic();
        this._syncButtonsUI();
      }
      if (this.juggleMode !== 'none') {
        this._stopJugglingDropBall();
      }
      this.joyPointerId = ev.pointerId;
      this.joystick.setPointerCapture(ev.pointerId);
      updateJoyFromEvent(ev);
    });
    this.joystick.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== this.joyPointerId) return;
      updateJoyFromEvent(ev);
    });
    const endJoy = (ev) => {
      if (ev.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyInput.x = 0;
      this.joyInput.y = 0;
      this.joystickKnob.style.transform = 'translate(0px, 0px)';
    };
    this.joystick.addEventListener('pointerup', endJoy);
    this.joystick.addEventListener('pointercancel', endJoy);

    // Soporte de teclado (WASD / flechas / Espacio para prender) para probar cómodo en PC
    window.addEventListener('keydown', (ev) => {
      const k = ev.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        this.keys.add(k);
        if (this.phase === PHASE.GAMEPLAY) {
          this.isDancing = false;
          this.sound.stopDanceMusic();
          this._stopJugglingDropBall();
          this._syncButtonsUI();
        }
      } else if (k === ' ' && this.phase === PHASE.GAMEPLAY) {
        triggerLight();
      } else if (k === 'b' && this.phase === PHASE.GAMEPLAY) {
        triggerDance();
      } else if ((k === 'k' || k === 'c') && this.phase === PHASE.GAMEPLAY) {
        triggerKick();
      } else if (k === 'm' && this.phase === PHASE.GAMEPLAY) {
        triggerJuggle();
      }
    });
    window.addEventListener('keyup', (ev) => {
      this.keys.delete(ev.key.toLowerCase());
    });
  }

  _syncCreatorUI() {
    const clean = (this.recipientInput.value || '').trim();
    const hasName = clean.length > 0;
    this.btnStartLabel.textContent = hasName ? 'Ver preview' : 'Felicitación';
    this.btnWhatsapp.classList.toggle('hidden', !hasName);
    if (hasName) {
      const shareUrl = buildShareUrl(clean);
      this.sharePreview.textContent = shareUrl;
      this.sharePreview.classList.remove('hidden');
    } else {
      this.sharePreview.classList.add('hidden');
    }
  }

  _shareWhatsApp() {
    const clean = (this.recipientInput.value || '').trim();
    if (!clean) {
      this._showToast('Escribe primero un nombre');
      return;
    }
    const url = buildShareUrl(clean);
    const message = `¡${clean}, te he preparado una felicitación navideña especial desde San Mamés! Ábrela con el móvil en horizontal:\n${url}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener');
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.fireworks.resize();
  }

  _showToast(msg, ms = 1900) {
    this.toast.textContent = msg;
    this.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.classList.add('hidden');
    }, ms);
  }

  _syncButtonsUI() {
    this.btnJuggle.classList.toggle('active', this.juggleMode !== 'none');
    this.btnKick.classList.toggle('active', this.isKicking);
    this.btnDance.classList.toggle('active', this.isDancing);
  }

  _isNearRocket() {
    const dx = this.character.root.position.x - CONFIG.rocketPos.x;
    const dz = this.character.root.position.z - CONFIG.rocketPos.z;
    return Math.hypot(dx, dz) <= CONFIG.interactDistance;
  }

  _startGreeting() {
    // Aseguramos el nombre más reciente si está en modo creador
    if (this.isCreatorMode && this.recipientInput) {
      this.recipient = this.recipientInput.value.trim().slice(0, 42);
      this.fireworks.setRecipient(this.recipient);
    }
    this.sound.unlock();
    this.sound.playClick(true);
    this.sound.restartAnthem(0.54);

    // Intentamos pantalla completa y bloqueo horizontal en móvil (no bloqueante)
    const rootEl = document.documentElement;
    if (rootEl.requestFullscreen) {
      rootEl.requestFullscreen().catch(() => {});
    } else if (rootEl.webkitRequestFullscreen) {
      rootEl.webkitRequestFullscreen();
    }
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }

    this.startScreen.classList.add('fade-out');
    setTimeout(() => {
      this.startScreen.classList.add('hidden');
    }, 650);

    // Arrancamos el vuelo aéreo cinematográfico sobre San Mamés de noche
    this.phase = PHASE.INTRO_FLY;
    this.phaseTime = 0;
    this.introLayer.classList.remove('hidden');
    this.introLayer.style.opacity = '1';
    this.sound.playIntroFly(CONFIG.introSeconds);
  }

  _enterGameplay() {
    this.phase = PHASE.GAMEPLAY;
    this.phaseTime = 0;
    this.introLayer.classList.add('hidden');
    this.gameHud.classList.remove('hidden');
    this.character.setState('idle');
    this.character.facePoint(CONFIG.rocketPos.x, CONFIG.rocketPos.z, 1);
    this._syncButtonsUI();
  }

  // Fase 1: el personaje ejecuta prender.fbx; justo a la mitad se enciende la mecha
  // y la animación sigue terminándose de forma natural.
  _startIgniting() {
    this.phase = PHASE.PRE_IGNITE;
    this.phaseTime = 0;
    this.lastCountNum = 4;
    this.isDancing = false;
    this.isKicking = false;
    this._stopJugglingDropBall();
    this.sound.stopDanceMusic();
    this.gameHud.classList.add('hidden');
    this.proximityRing.visible = false;

    this.character.facePoint(CONFIG.rocketPos.x, CONFIG.rocketPos.z, 1);
    this.character.playPrenderAction({
      onMidpoint: () => {
        if (this.phase === PHASE.PRE_IGNITE) {
          this._startFuseCountdown(true);
        }
      },
      onFinish: () => {
        if (this.phase === PHASE.PRE_IGNITE) {
          this._startFuseCountdown(false);
        } else if (this.phase === PHASE.IGNITING) {
          // Cuando ya acabó la animación de prender mientras arde la mecha, vuelve suavemente a idle
          this.character.setState(this.character.isMixamo ? 'idle' : 'cheer');
        }
      },
    });
  }

  // Fase 2: se enciende la mecha y empieza la cuenta atrás de 3s
  _startFuseCountdown(keepPrenderPlaying = false) {
    this.phase = PHASE.IGNITING;
    this.phaseTime = 0;
    this.lastCountNum = 4;
    this.fuseTip.visible = true;
    this.fuseTip.position.copy(this.fuseCurve.getPoint(0));
    this.countdownBadge.classList.remove('hidden');
    this.countdownNum.textContent = '3';
    this.sound.playFuseSizzle(CONFIG.fuseSeconds);

    // Si disparó a mitad de prender.fbx, dejamos que termine la animación natural
    if (!keepPrenderPlaying) {
      this.character.setState(this.character.isMixamo ? 'idle' : 'cheer');
    }
  }

  _startLaunch() {
    this.phase = PHASE.LAUNCHING;
    this.phaseTime = 0;
    this.countdownBadge.classList.add('hidden');
    this.fuseTip.visible = false;
    this.exhaustFlame.visible = true;
    this.character.setState('cheer');
    this.sound.playRocketLaunch(CONFIG.launchSeconds);
  }

  _enterFinale() {
    this.phase = PHASE.FINALE;
    this.phaseTime = 0;
    this.finaleSkyBg.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.finaleSkyBg.classList.add('visible');
    });
    this.fireworks.startSkyLaunch();
  }

  _replay() {
    this.sound.unlock();
    this.sound.playClick(true);
    this.sound.setAnthemVolume(0.52, 0.5);

    // Reiniciamos personajes, cohete, cámara y fuegos artificiales
    this.finaleControls.classList.add('hidden');
    this.finaleSkyBg.classList.remove('visible');
    setTimeout(() => this.finaleSkyBg.classList.add('hidden'), 600);
    this.fireworks.resetToSnow();

    this.character.root.position.set(CONFIG.characterStart.x, 0, CONFIG.characterStart.z);
    this.character.facePoint(CONFIG.rocketPos.x, CONFIG.rocketPos.z, 1);
    this.character.setState('idle');

    this.rocketMesh.position.y = 0.12;
    this.exhaustFlame.visible = false;
    this.fuseTip.visible = false;
    this.fuseTip.position.copy(this.fuseCurve.getPoint(0));
    this.proximityRing.visible = true;
    this.rocketLight.intensity = 0.9;

    this.camera.position.set(0, 1.95, 6.2);
    this.camera.lookAt(0, 1.25, 1.7);

    this.isDancing = false;
    this.isKicking = false;
    this.juggleMode = 'none';
    this._resetBall();
    this._syncButtonsUI();
    this.phase = PHASE.GAMEPLAY;
    this.phaseTime = 0;
    this.gameHud.classList.remove('hidden');
  }

  _updateIntro(dt) {
    const dur = CONFIG.introSeconds;
    const p = Math.min(1, this.phaseTime / dur);

    // Fase 1: imagen aérea nocturna de San Mamés acercándose hacia la cubierta
    const aScale = 1 + Math.pow(p, 1.35) * 1.9;
    const aOpacity = p < 0.34 ? 1 : Math.max(0, 1 - (p - 0.34) / 0.22);
    this.introAerial.style.transform = `scale(${aScale.toFixed(3)}) translate3d(0, ${(p * 4).toFixed(2)}%, 0)`;
    this.introAerial.style.opacity = aOpacity.toFixed(3);

    // Fase 2: picado directo entrando por el óvalo superior de San Mamés hacia el césped
    const rProg = Math.min(1, Math.max(0, (p - 0.24) / 0.54));
    const rEase = rProg * rProg * (3 - 2 * rProg);
    const rScale = 1.0 + Math.pow(rEase, 1.5) * 3.1;
    const rOpacity = p < 0.24 ? 0 : (p < 0.72 ? Math.min(1, (p - 0.24) / 0.2) : Math.max(0, 1 - (p - 0.72) / 0.16));
    this.introRoof.style.transform = `scale(${rScale.toFixed(3)}) translate3d(0, ${(rEase * 5).toFixed(2)}%, 0)`;
    this.introRoof.style.opacity = rOpacity.toFixed(3);

    // Destello suave de luz de estadio al atravesar el techo y llegar al césped
    let flash = 0;
    if (p > 0.62 && p < 0.84) {
      flash = Math.sin(((p - 0.62) / 0.22) * Math.PI) * 0.78;
    }
    this.introFlash.style.opacity = flash.toFixed(3);

    // En paralelo, desvanecemos la capa intro y bajamos la cámara 3D suavemente al césped
    if (p > 0.72) {
      const f = Math.min(1, (p - 0.72) / 0.28);
      this.introLayer.style.opacity = (1 - f).toFixed(3);
      const camY = THREE.MathUtils.lerp(10.5, 1.95, 1 - Math.pow(1 - f, 2.5));
      const camZ = THREE.MathUtils.lerp(12.8, 6.2, 1 - Math.pow(1 - f, 2.5));
      this.camera.position.set(0, camY, camZ);
      this.camera.lookAt(0, THREE.MathUtils.lerp(4.2, 1.25, f), THREE.MathUtils.lerp(0.2, 1.7, f));
    }

    this.character.update(dt);
    if (p >= 1) {
      this._enterGameplay();
    }
  }

  _updateGameplay(dt) {
    // Lectura combinada de joystick + teclado
    let moveX = this.joyInput.x;
    let moveZ = this.joyInput.y;

    if (this.keys.has('arrowleft') || this.keys.has('a')) moveX -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) moveX += 1;
    if (this.keys.has('arrowup') || this.keys.has('w')) moveZ -= 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) moveZ += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    if (len > 0.08 && !this.isDancing && this.juggleMode === 'none') {
      this.character.moveBy(moveX * CONFIG.walkSpeed * dt, moveZ * CONFIG.walkSpeed * dt, dt);
      this._resolveBallCollision();
      if (!this.isKicking) {
        this.character.setState('walk');
        this.stepTimer += dt;
        if (this.stepTimer > 0.36) {
          this.stepTimer = 0;
          this.sound.playStep();
        }
      }
    } else if (this.isKicking || this.juggleMode !== 'none') {
      // Mantiene activo el clip de chutar o levantar -> toques hasta que el jugador decida cambiar
    } else if (this.isDancing) {
      // Permite seguir bailando aunque el usuario mantenga apretado el joystick
      this.danceSparkTimer += dt;
      if (this.danceSparkTimer > 0.14) {
        this.danceSparkTimer = 0;
        const p = this.character.root.position;
        this._spawnSpark3D(
          new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.9, 1.4 + Math.random() * 0.6, p.z + (Math.random() - 0.5) * 0.6),
          new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4),
          Math.random() < 0.5 ? 0xffd56a : 0xff5a68,
          0.65,
          1.1
        );
      }
    } else {
      this.character.setState('idle');
    }

    // Estado de cercanía al balón y al cohete
    const nearBall = this._isNearBall();
    const nearJuggle = this._isNearBall(CONFIG.ballJuggleDistance);
    this.btnKick.classList.toggle('ready', nearBall || this.juggleMode !== 'none');
    this.btnJuggle.classList.toggle('ready', nearJuggle && this.juggleMode === 'none');
    const near = this._isNearRocket();
    this.btnLight.classList.toggle('ready', near);
    this.hintChip.classList.toggle('ready', near);
    this.hintChip.textContent = near
      ? '¡Listo! Pulsa Prender para encender el cohete'
      : this.juggleMode !== 'none'
      ? 'Pulsa Chutar para disparar de volea'
      : nearBall
      ? 'Pulsa Manejo para dar toques o Chutar'
      : 'Acércate al balón o al cohete';

    const ringPulse = near
      ? 0.72 + Math.sin(this.phaseTime * 7.5) * 0.28
      : 0.28 + Math.sin(this.phaseTime * 3.0) * 0.14;
    this.proximityRing.material.opacity = Math.max(0.18, ringPulse);
    this.proximityRing.scale.setScalar(near ? 1.08 + Math.sin(this.phaseTime * 6) * 0.06 : 1.0);

    // Cámara más cercana siguiendo suavemente al personaje (grada al fondo)
    const targetCamX = this.character.root.position.x * 0.34;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, Math.min(1, dt * 3.2));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.95, Math.min(1, dt * 3));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 6.2, Math.min(1, dt * 3));
    this.camera.lookAt(targetCamX * 0.6, 1.25, 1.7);

    this.character.update(dt);
  }

  // Encuadre cercano mientras el personaje ejecuta la animación completa de prender.fbx
  _updatePreIgnite(dt) {
    this.character.facePoint(CONFIG.rocketPos.x, CONFIG.rocketPos.z, Math.min(1, dt * 8));
    const focusX = (this.character.root.position.x + CONFIG.rocketPos.x) * 0.5;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, focusX, Math.min(1, dt * 2.6));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.55, Math.min(1, dt * 2.4));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 5.25, Math.min(1, dt * 2.4));
    this.camera.lookAt(focusX, 1.0, CONFIG.rocketPos.z);
    this.character.update(dt);
  }

  _updateIgniting(dt) {
    const dur = CONFIG.fuseSeconds;
    const p = Math.min(1, this.phaseTime / dur);

    // Cuenta atrás visual 3 -> 2 -> 1
    const rem = Math.max(1, Math.ceil(dur - this.phaseTime));
    if (rem !== this.lastCountNum && this.phaseTime < dur) {
      this.lastCountNum = rem;
      this.countdownNum.textContent = String(rem);
      this.countdownBadge.style.animation = 'none';
      void this.countdownBadge.offsetWidth;
      this.countdownBadge.style.animation = '';
    }

    // La brasa recorre la mecha hacia la base del cohete soltando chispas
    const pt = this.fuseCurve.getPoint(Math.min(1, p));
    this.fuseTip.position.copy(pt);
    this.fuseTip.scale.setScalar(1.0 + Math.sin(this.phaseTime * 42) * 0.35);

    const worldTip = pt.clone().applyMatrix4(this.rocketRig.matrixWorld);
    this.rocketLight.position.set(pt.x, pt.y + 0.35, pt.z + 0.25);
    this.rocketLight.intensity = 2.8 + Math.random() * 2.2;

    for (let i = 0; i < 3; i++) {
      this._spawnSpark3D(
        worldTip,
        new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.6 + Math.random() * 2.1, (Math.random() - 0.5) * 2.2),
        Math.random() < 0.35 ? 0xfff5cc : (Math.random() < 0.72 ? 0xffbe42 : 0xff5a2c),
        0.35 + Math.random() * 0.3,
        0.9
      );
    }

    // Acercamiento cinematográfico al cohete y la mecha ardiendo
    const focusX = (this.character.root.position.x + CONFIG.rocketPos.x) * 0.5;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, focusX, Math.min(1, dt * 2.4));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.55, Math.min(1, dt * 2.2));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 5.25, Math.min(1, dt * 2.2));
    this.camera.lookAt(focusX, 1.0, CONFIG.rocketPos.z);

    this.character.update(dt);

    if (this.phaseTime >= dur) {
      this._startLaunch();
    }
  }

  _updateLaunching(dt) {
    const dur = CONFIG.launchSeconds;
    const p = Math.min(1, this.phaseTime / dur);
    const accel = Math.pow(p, 2.15);

    // El cohete sale disparado hacia arriba atravesando el óvalo del techo de San Mamés
    this.rocketMesh.position.y = 0.12 + accel * 28.0;
    this.exhaustFlame.scale.set(1 + Math.random() * 0.25, 0.9 + Math.random() * 0.55, 1 + Math.random() * 0.25);
    this.rocketLight.position.set(0, this.rocketMesh.position.y, 0.2);
    this.rocketLight.intensity = 4.2 + Math.random() * 1.8;

    const nozzlePos = new THREE.Vector3(
      CONFIG.rocketPos.x,
      this.rocketMesh.position.y - 0.15,
      CONFIG.rocketPos.z
    );
    for (let i = 0; i < 4; i++) {
      this._spawnSpark3D(
        nozzlePos,
        new THREE.Vector3((Math.random() - 0.5) * 1.8, -3.5 - Math.random() * 2.5, (Math.random() - 0.5) * 1.8),
        Math.random() < 0.35 ? 0xfff8d6 : (Math.random() < 0.7 ? 0xffbb3d : 0xff5126),
        0.45 + Math.random() * 0.25,
        1.3
      );
    }

    // La cámara sigue fielmente al cohete alzando la vista hacia el cielo nocturno
    const targetLookY = Math.min(28, this.rocketMesh.position.y + 1.8);
    const targetLookX = THREE.MathUtils.lerp(CONFIG.rocketPos.x, 0, Math.min(1, p * 1.2));
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, CONFIG.rocketPos.x * 0.45, Math.min(1, dt * 2.5));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 2.8 + accel * 6.5, Math.min(1, dt * 2.8));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 8.8, Math.min(1, dt * 2.0));
    this.camera.lookAt(targetLookX, targetLookY, CONFIG.rocketPos.z - accel * 2.2);

    this.character.update(dt);

    // Transición suave hacia el cielo abierto de Bilbao para la explosión del escudo dorado
    if (p > 0.62) {
      this._enterFinale();
    }
  }

  _updateAmbientLights() {
    const t = this.clock.elapsedTime;
    for (const f of this.fairyLights) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.6 + f.phase);
      f.mesh.scale.setScalar(0.85 + pulse * 0.35);
    }
  }

  _animate() {
    requestAnimationFrame(this._animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.phaseTime += dt;

    if (this.phase === PHASE.TITLE) {
      this.character.update(dt);
    } else if (this.phase === PHASE.INTRO_FLY) {
      this._updateIntro(dt);
    } else if (this.phase === PHASE.GAMEPLAY) {
      this._updateGameplay(dt);
    } else if (this.phase === PHASE.PRE_IGNITE) {
      this._updatePreIgnite(dt);
    } else if (this.phase === PHASE.IGNITING) {
      this._updateIgniting(dt);
    } else if (this.phase === PHASE.LAUNCHING) {
      this._updateLaunching(dt);
    }

    this._updateBall(dt);
    this._updateSparks3D(dt);
    this._updateAmbientLights();

    this.renderer.render(this.scene, this.camera);

    this.fireworks.update(dt);
    this.fireworks.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SanMamesGreetingApp();
});
