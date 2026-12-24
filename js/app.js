// Aplicación principal: Hamar Climatización · Felicitación Navideña Interactiva
// Secuencia:
// 1. Pantalla inicial con logo oficial Hamar Climatización + modo creador/WhatsApp.
// 2. Entrada suave a la plaza navideña nocturna de Bilbao.
// 3. El fontanero (con logo Hamar en el buzo) recoge la llave de agua del suelo (kneeling_idle.fbx),
//    la lleva en la mano hasta la tubería principal, la coloca y aprieta (trabajo1.fbx / trabajo2.fbx)
//    mientras sube la presión del manómetro.
// 4. ¡Erupción en géiser vertical de agua! La cámara sigue el chorro hacia el cielo nocturno
//    donde se forma el logo de Hamar y luego "Gabon Zoriontsuak!!" con formas de agua.

import * as THREE from 'three';
import { CONFIG, getRecipientName, isCreatorModeForced, buildShareUrl } from './config.js?v=15';
import { SoundEngine } from './audio.js?v=12';
import { CharacterController } from './character.js?v=15';
import { WaterGeyserOverlay } from './waterGeyser.js?v=10';

const PHASE = {
  TITLE: 'TITLE',
  INTRO: 'INTRO',
  GAMEPLAY: 'GAMEPLAY',
  PICKING_UP: 'PICKING_UP',
  INSTALLING: 'INSTALLING',
  GEYSER_ERUPT: 'GEYSER_ERUPT',
  FINALE: 'FINALE',
};

class HamarGreetingApp {
  constructor() {
    this.phase = PHASE.TITLE;
    this.phaseTime = 0;
    this.recipient = getRecipientName();

    // Estado de la llave de agua: 'ground' | 'hand' | 'installed'
    this.valveState = 'ground';
    this.isWorking = false;
    this.isDancing = false;
    this.danceSparkTimer = 0;
    this.workSparkTimer = 0;
    this.stepTimer = 0;
    this.toastTimer = null;
    this.mistTimer = 0;

    // DOM
    this.sceneCanvas = document.getElementById('sceneCanvas');
    this.skyCanvas = document.getElementById('skyCanvas');
    this.introLayer = document.getElementById('introLayer');
    this.introBg = document.getElementById('introBg');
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
    this.valveStatus = document.getElementById('valveStatus');
    this.joystick = document.getElementById('joystick');
    this.joystickKnob = document.getElementById('joystickKnob');
    this.btnDance = document.getElementById('btnDance');
    this.btnWork = document.getElementById('btnWork');
    this.btnPickup = document.getElementById('btnPickup');
    this.btnInstall = document.getElementById('btnInstall');
    this.pressureBadge = document.getElementById('pressureBadge');
    this.pressureFill = document.getElementById('pressureFill');
    this.toast = document.getElementById('toast');
    this.finaleControls = document.getElementById('finaleControls');
    this.btnReplay = document.getElementById('btnReplay');
    this.btnExitFs = document.getElementById('btnExitFs');
    this.btnMute = document.getElementById('btnMute');
    this.iconSoundOn = document.getElementById('iconSoundOn');
    this.iconSoundOff = document.getElementById('iconSoundOff');

    this.isCreatorMode = !this.recipient || isCreatorModeForced();

    // Audio & overlay de géiser / letras de agua
    this.sound = new SoundEngine();
    this.geyserFX = new WaterGeyserOverlay(this.skyCanvas, CONFIG, this.sound);
    this.geyserFX.setRecipient(this.recipient);
    this.geyserFX.onTextReady = () => {
      this.finaleControls.classList.remove('hidden');
      if (this.btnExitFs) this.btnExitFs.classList.remove('hidden');
    };

    if (this.isCreatorMode) {
      this.creatorBox.classList.remove('hidden');
      if (this.recipient) this.recipientInput.value = this.recipient;
      this._syncCreatorUI();
    } else {
      this.startRecipient.textContent = this.recipient;
      this.startRecipient.classList.remove('hidden');
    }

    // Input
    this.joyInput = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.keys = new Set();

    // Three.js scene
    this._initThree();
    this._buildPlaza();
    this._buildPipeRig();
    this._buildValve();
    this._buildGeyser3D();
    this._initDroplets3D();
    this.character = new CharacterController(this.scene);

    // Carga automática de los 5 FBX del fontanero
    this.character.tryAutoLoadMixamo();

    this._bindEvents();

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
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040d1d);
    this.scene.fog = new THREE.FogExp2(0x051226, 0.015);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 180);
    this.camera.position.set(0, 1.95, 6.2);
    this.camera.lookAt(0, 1.18, 1.65);

    // Iluminación nocturna de plaza con acento frío Hamar + calidez navideña
    const ambient = new THREE.AmbientLight(0xdaf0ff, 0.88);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xcbeeff, 0x162a42, 1.08);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 1.85);
    keyLight.position.set(4.5, 11, 10);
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

    const frontFill = new THREE.DirectionalLight(0xbbe8ff, 0.92);
    frontFill.position.set(-4, 4.5, 10);
    this.scene.add(frontFill);

    const blueRim = new THREE.PointLight(0x35b6ff, 3.2, 26, 1.35);
    blueRim.position.set(3.8, 4.8, -2.5);
    this.scene.add(blueRim);

    const warmRim = new THREE.PointLight(0xffd27a, 2.4, 24, 1.4);
    warmRim.position.set(-6.5, 5.2, -3.5);
    this.scene.add(warmRim);
  }

  _buildPlaza() {
    // 1. Suelo procedural de adoquín húmedo nocturno reflejando tonos azul hielo y dorado
    const gc = document.createElement('canvas');
    gc.width = 1024;
    gc.height = 512;
    const gctx = gc.getContext('2d');

    gctx.fillStyle = '#142235';
    gctx.fillRect(0, 0, 1024, 512);

    // Filas de losas/adoquines
    const rows = 18;
    const cols = 22;
    const rw = 1024 / cols;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = 24 + Math.floor(Math.random() * 18);
        const blueShift = 18 + Math.floor(Math.random() * 16);
        gctx.fillStyle = `rgb(${shade}, ${shade + 10}, ${shade + blueShift})`;
        gctx.fillRect(c * rw + offset + 2, r * rh + 2, rw - 4, rh - 4);
      }
    }

    // Reflejo central suave de las luces navideñas y la tubería
    const glow = gctx.createRadialGradient(512, 250, 30, 512, 250, 440);
    glow.addColorStop(0, 'rgba(68, 178, 232, 0.24)');
    glow.addColorStop(0.5, 'rgba(255, 224, 148, 0.08)');
    glow.addColorStop(1, 'rgba(4, 10, 22, 0.45)');
    gctx.fillStyle = glow;
    gctx.fillRect(0, 0, 1024, 512);

    // Charquitos sutiles brillantes en el suelo
    for (let i = 0; i < 6; i++) {
      const px = 160 + Math.random() * 700;
      const py = 120 + Math.random() * 280;
      const pg = gctx.createRadialGradient(px, py, 4, px, py, 34 + Math.random() * 44);
      pg.addColorStop(0, 'rgba(130, 222, 255, 0.16)');
      pg.addColorStop(1, 'rgba(20, 60, 100, 0)');
      gctx.fillStyle = pg;
      gctx.beginPath();
      gctx.arc(px, py, 78, 0, Math.PI * 2);
      gctx.fill();
    }

    const groundTex = new THREE.CanvasTexture(gc);
    groundTex.colorSpace = THREE.SRGBColorSpace;
    groundTex.anisotropy = 4;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 18),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: 0.46,
        metalness: 0.22,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -0.5);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 2. Fondo panorámico curvo de la plaza nocturna de Bilbao
    const loader = new THREE.TextureLoader();
    const bgTex = loader.load('./assets/scene_bg.jpg?v=3');
    bgTex.colorSpace = THREE.SRGBColorSpace;
    bgTex.wrapS = THREE.RepeatWrapping;
    bgTex.repeat.x = -1;
    bgTex.offset.x = 1;

    const backdropGeo = new THREE.CylinderGeometry(19, 19, 14.5, 48, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    const backdrop = new THREE.Mesh(
      backdropGeo,
      new THREE.MeshBasicMaterial({ map: bgTex, side: THREE.BackSide, fog: false })
    );
    backdrop.position.set(0, 5.2, 5.2);
    this.scene.add(backdrop);

    // 3. Guirnalda de luces navideñas azul hielo y blanco cálido a lo largo del fondo
    this.fairyLights = [];
    const bulbGeo = new THREE.SphereGeometry(0.085, 8, 8);
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const angle = THREE.MathUtils.lerp(-0.88, 0.88, t);
      const bx = Math.sin(angle) * 13.5;
      const bz = -Math.cos(angle) * 9.2 + 2.0;
      const color = i % 3 === 0 ? 0x62d9ff : (i % 3 === 1 ? 0xffe49c : 0xf0fcff);
      const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color }));
      bulb.position.set(bx, 1.05 + Math.sin(t * Math.PI) * 0.14, bz);
      this.scene.add(bulb);
      this.fairyLights.push({ mesh: bulb, phase: i * 0.55 });
    }

    // 4. Cartel luminoso con el logo oficial de HAMAR CLIMATIZACIÓN sobre fondo blanco nítido
    const logoTex = loader.load('./assets/logo_hamar.png?v=3');
    logoTex.colorSpace = THREE.SRGBColorSpace;
    const signGroup = new THREE.Group();
    signGroup.position.set(-4.5, 0, -2.65);
    signGroup.rotation.y = 0.32;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x243a54, roughness: 0.45, metalness: 0.65 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.45, 12), poleMat);
    post.position.set(0, 0.72, -0.04);
    signGroup.add(post);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 1.54, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x1a4b80, roughness: 0.32, metalness: 0.55 })
    );
    frame.position.set(0, 2.15, -0.02);
    frame.castShadow = true;
    signGroup.add(frame);

    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.24, 1.36),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    backing.position.set(0, 2.15, 0.045);
    signGroup.add(backing);

    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(2.14, 1.28),
      new THREE.MeshBasicMaterial({ map: logoTex, transparent: true })
    );
    board.position.set(0, 2.15, 0.052);
    signGroup.add(board);
    this.scene.add(signGroup);

    // 5. Estrellas 3D altas visibles cuando la cámara sigue al géiser
    const starCount = 160;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 44;
      starPos[i * 3 + 1] = 10 + Math.random() * 28;
      starPos[i * 3 + 2] = -20 + Math.random() * 22;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdff7ff, size: 0.22, transparent: true, opacity: 0.85 })));
  }

  _buildPipeRig() {
    this.pipeRig = new THREE.Group();
    this.pipeRig.position.set(CONFIG.pipePos.x, 0, CONFIG.pipePos.z);
    this.scene.add(this.pipeRig);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4f68, roughness: 0.38, metalness: 0.72 });
    const darkBaseMat = new THREE.MeshStandardMaterial({ color: 0x1d2838, roughness: 0.6, metalness: 0.45 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a846, roughness: 0.28, metalness: 0.82 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc26e3c, roughness: 0.32, metalness: 0.75 });
    const bluePipeMat = new THREE.MeshStandardMaterial({ color: 0x1e6ca8, roughness: 0.34, metalness: 0.48 });

    // Base metálica con rejilla de desagüe
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.14, 24), darkBaseMat);
    basePlate.position.y = 0.07;
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    this.pipeRig.add(basePlate);

    // Tubería vertical principal azul Hamar de gran diámetro
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.48, 24), bluePipeMat);
    mainPipe.position.y = 0.84;
    mainPipe.castShadow = true;
    this.pipeRig.add(mainPipe);

    // Brida superior cromada/acero por donde saldrá el géiser
    const topFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 24), steelMat);
    topFlange.position.y = 1.56;
    this.pipeRig.add(topFlange);

    // Aro interior oscuro de la boca del caño
    const nozzleHole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.11, 20),
      new THREE.MeshBasicMaterial({ color: 0x061b30 })
    );
    nozzleHole.position.y = 1.57;
    this.pipeRig.add(nozzleHole);

    // Tubería lateral de cobre con codo
    const sidePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 18), copperMat);
    sidePipe.rotation.z = Math.PI / 2;
    sidePipe.position.set(0.45, 0.56, 0);
    sidePipe.castShadow = true;
    this.pipeRig.add(sidePipe);

    const sideBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.62, 16), steelMat);
    sideBase.position.set(0.82, 0.31, 0);
    this.pipeRig.add(sideBase);

    // Toma frontal de latón vacía (más baja, cómoda para colocar la llave de agua)
    this.valveMount = new THREE.Group();
    this.valveMount.position.set(-0.24, 0.56, 0.16);
    this.valveMount.rotation.set(0.1, -0.58, 0);
    this.pipeRig.add(this.valveMount);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 18), brassMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = -0.06;
    this.valveMount.add(collar);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 12), steelMat);
    stem.rotation.z = Math.PI / 2;
    stem.position.x = -0.18;
    this.valveMount.add(stem);

    // Manómetro circular con aguja animada
    const gaugeGroup = new THREE.Group();
    gaugeGroup.position.set(0.28, 1.18, 0.24);
    gaugeGroup.rotation.y = -0.35;
    this.pipeRig.add(gaugeGroup);

    const gaugeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), brassMat);
    gaugeRim.rotation.x = Math.PI / 2;
    gaugeGroup.add(gaugeRim);

    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.135, 20),
      new THREE.MeshBasicMaterial({ color: 0xf0fbff })
    );
    dialFace.position.z = 0.032;
    gaugeGroup.add(dialFace);

    this.gaugeNeedlePivot = new THREE.Group();
    this.gaugeNeedlePivot.position.z = 0.038;
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.1, 0.008),
      new THREE.MeshBasicMaterial({ color: 0xd92638 })
    );
    needle.position.y = 0.04;
    this.gaugeNeedlePivot.add(needle);
    this.gaugeNeedlePivot.rotation.z = 1.9; // empieza en 0
    gaugeGroup.add(this.gaugeNeedlePivot);

    // Aro indicador en el suelo alrededor de la tubería
    this.pipeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 40),
      new THREE.MeshBasicMaterial({
        color: 0x4fd5ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    this.pipeRing.rotation.x = -Math.PI / 2;
    this.pipeRing.position.y = 0.025;
    this.pipeRig.add(this.pipeRing);

    // Luz azul reactiva junto a la tubería (brilla al máximo con el géiser)
    this.pipeLight = new THREE.PointLight(0x46cfff, 1.6, 14, 1.45);
    this.pipeLight.position.set(0, 1.75, 0.45);
    this.pipeRig.add(this.pipeLight);
  }

  _buildValve() {
    // Caja de cartón de envío/herramientas (altura cómoda para coger la llave sin agacharse)
    this.boxHeight = 0.72;
    const bc = document.createElement('canvas');
    bc.width = 512;
    bc.height = 512;
    const bctx = bc.getContext('2d');
    // Cartón kraft cálido con leve textura de fibra
    bctx.fillStyle = '#bc8b56';
    bctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1800; i++) {
      bctx.fillStyle = Math.random() < 0.5 ? 'rgba(90, 55, 22, 0.08)' : 'rgba(255, 232, 198, 0.08)';
      bctx.fillRect(Math.random() * 512, Math.random() * 512, 14 + Math.random() * 24, 2);
    }
    // Sombras de aristas / solapas
    bctx.strokeStyle = 'rgba(84, 52, 22, 0.35)';
    bctx.lineWidth = 6;
    bctx.strokeRect(4, 4, 504, 504);
    // Cinta adhesiva beige/translúcida
    bctx.fillStyle = 'rgba(222, 192, 142, 0.78)';
    bctx.fillRect(220, 0, 72, 130);
    // Etiqueta blanca de envío limpia con texto HAMAR
    bctx.fillStyle = '#f8fbff';
    bctx.fillRect(156, 200, 200, 128);
    bctx.strokeStyle = '#1d5b96';
    bctx.lineWidth = 4;
    bctx.strokeRect(160, 204, 192, 120);
    bctx.fillStyle = '#1a4f82';
    bctx.font = '700 38px "Segoe UI", system-ui, sans-serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText('HAMAR', 256, 248);
    bctx.fillStyle = '#35a3dc';
    bctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    bctx.fillText('CLIMATIZACIÓN', 256, 290);

    const sideTex = new THREE.CanvasTexture(bc);
    sideTex.colorSpace = THREE.SRGBColorSpace;

    // Textura superior con la unión de las solapas y cinta de embalar
    const tc = document.createElement('canvas');
    tc.width = 512;
    tc.height = 512;
    const tctx = tc.getContext('2d');
    tctx.fillStyle = '#c99963';
    tctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1200; i++) {
      tctx.fillStyle = Math.random() < 0.5 ? 'rgba(90, 55, 22, 0.07)' : 'rgba(255, 238, 210, 0.09)';
      tctx.fillRect(Math.random() * 512, Math.random() * 512, 16 + Math.random() * 24, 2);
    }
    tctx.strokeStyle = 'rgba(72, 42, 16, 0.52)';
    tctx.lineWidth = 6;
    tctx.beginPath();
    tctx.moveTo(0, 256);
    tctx.lineTo(512, 256);
    tctx.stroke();
    tctx.fillStyle = 'rgba(226, 198, 150, 0.8)';
    tctx.fillRect(0, 216, 512, 80);

    const topTex = new THREE.CanvasTexture(tc);
    topTex.colorSpace = THREE.SRGBColorSpace;

    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.86, metalness: 0.02 });
    const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.82, metalness: 0.02 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: 0x8d6237, roughness: 0.92 });

    this.valveBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, this.boxHeight, 0.72),
      [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat]
    );
    this.valveBox.position.set(CONFIG.valveStart.x, this.boxHeight / 2, CONFIG.valveStart.z);
    this.valveBox.rotation.y = 0.22;
    this.valveBox.castShadow = true;
    this.valveBox.receiveShadow = true;
    this.scene.add(this.valveBox);

    // Volante de llave de agua (rojo/latón) apoyado sobre la caja de cartón
    this.valveBaseY = this.boxHeight + 0.09;
    this.valveMesh = new THREE.Group();

    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      emissive: 0x5c1018,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.42,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.24, metalness: 0.85 });

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.042, 12, 28), wheelMat);
    this.valveMesh.add(outerRim);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 16), brassMat);
    hub.rotation.x = Math.PI / 2;
    this.valveMesh.add(hub);

    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.036, 0.032), wheelMat);
      spoke.rotation.z = (i * Math.PI) / 4;
      this.valveMesh.add(spoke);
    }

    // Reposa tumbada encima de la caja al inicio
    this.valveMesh.position.set(CONFIG.valveStart.x, this.valveBaseY, CONFIG.valveStart.z);
    this.valveMesh.rotation.set(-Math.PI / 2, 0, 0.4);
    this.scene.add(this.valveMesh);

    // Aro celeste brillante sobre la caja (junto a la llave) para destacar que se puede coger
    this.valveFloorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 36),
      new THREE.MeshBasicMaterial({
        color: 0x7ce9ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    this.valveFloorRing.rotation.x = -Math.PI / 2;
    this.valveFloorRing.position.set(CONFIG.valveStart.x, this.boxHeight + 0.014, CONFIG.valveStart.z);
    this.scene.add(this.valveFloorRing);

    this.valveGlowLight = new THREE.PointLight(0x62deff, 2.2, 5.5, 1.8);
    this.valveGlowLight.position.set(CONFIG.valveStart.x, this.boxHeight + 0.45, CONFIG.valveStart.z);
    this.scene.add(this.valveGlowLight);
  }

  _buildGeyser3D() {
    this.geyser3D = new THREE.Group();
    this.geyser3D.position.set(CONFIG.pipePos.x, 1.56, CONFIG.pipePos.z);
    this.geyser3D.visible = false;
    this.scene.add(this.geyser3D);

    // Textura realista de agua fluyendo (ondas sinuosas, espuma, burbujas y degradado vertical en los bordes)
    const makeWaterTexture = (seedShift = 0, foamHeavy = false) => {
      const wc = document.createElement('canvas');
      wc.width = 512;
      wc.height = 512;
      const wctx = wc.getContext('2d');

      // Base azul agua realista translúcida (no blanco plano)
      const bg = wctx.createLinearGradient(0, 0, 512, 0);
      bg.addColorStop(0, 'rgba(14, 96, 168, 0.25)');
      bg.addColorStop(0.25, 'rgba(34, 152, 224, 0.72)');
      bg.addColorStop(0.5, foamHeavy ? 'rgba(220, 250, 255, 0.94)' : 'rgba(118, 224, 255, 0.86)');
      bg.addColorStop(0.75, 'rgba(34, 152, 224, 0.72)');
      bg.addColorStop(1, 'rgba(14, 96, 168, 0.25)');
      wctx.fillStyle = bg;
      wctx.fillRect(0, 0, 512, 512);

      // Corrientes sinuosas verticales que se repiten perfectamente (tiling sin costura)
      for (let i = 0; i < 68; i++) {
        const xBase = (i / 68) * 512 + (Math.random() - 0.5) * 20;
        const amp = 8 + Math.random() * 18;
        const cycles = 1 + Math.floor(Math.random() * 3);
        const phase = Math.random() * Math.PI * 2 + seedShift;
        const isFoam = Math.random() < (foamHeavy ? 0.65 : 0.42);

        wctx.beginPath();
        for (let y = 0; y <= 512; y += 8) {
          const x = xBase + Math.sin((y / 512) * Math.PI * 2 * cycles + phase) * amp;
          if (y === 0) wctx.moveTo(x, y);
          else wctx.lineTo(x, y);
        }
        wctx.strokeStyle = isFoam
          ? `rgba(240, 253, 255, ${0.34 + Math.random() * 0.42})`
          : `rgba(18, 128, 206, ${0.32 + Math.random() * 0.36})`;
        wctx.lineWidth = isFoam ? 3 + Math.random() * 7 : 6 + Math.random() * 11;
        wctx.lineCap = 'round';
        wctx.stroke();
      }

      // Burbujas y destellos líquidos
      for (let i = 0; i < 220; i++) {
        const bx = Math.random() * 512;
        const by = Math.random() * 512;
        const r = 2 + Math.random() * 5.5;
        wctx.fillStyle = Math.random() < 0.62
          ? `rgba(255, 255, 255, ${0.32 + Math.random() * 0.48})`
          : `rgba(92, 214, 255, ${0.28 + Math.random() * 0.38})`;
        wctx.beginPath();
        wctx.ellipse(bx, by, r * 0.72, r * 1.9, (Math.random() - 0.5) * 0.25, 0, Math.PI * 2);
        wctx.fill();
      }

      const tex = new THREE.CanvasTexture(wc);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 3);
      return tex;
    };

    // Mapa alfa vertical para desvanecer la punta superior del chorro de agua suavemente
    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = 64;
    alphaCanvas.height = 256;
    const actx = alphaCanvas.getContext('2d');
    const ag = actx.createLinearGradient(0, 0, 0, 256);
    ag.addColorStop(0, '#000000');
    ag.addColorStop(0.24, '#ffffff');
    ag.addColorStop(0.95, '#ffffff');
    ag.addColorStop(1, '#bbbbbb');
    actx.fillStyle = ag;
    actx.fillRect(0, 0, 64, 256);
    const alphaTex = new THREE.CanvasTexture(alphaCanvas);

    this.geyserTex = makeWaterTexture(0, false);
    this.geyserCoreTex = makeWaterTexture(1.7, true);

    const colGeo = new THREE.CylinderGeometry(0.88, 0.21, 1.0, 24, 1, true);
    colGeo.translate(0, 0.5, 0);
    this.geyserColumn = new THREE.Mesh(
      colGeo,
      new THREE.MeshBasicMaterial({
        map: this.geyserTex,
        alphaMap: alphaTex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.geyser3D.add(this.geyserColumn);

    const coreGeo = new THREE.CylinderGeometry(0.42, 0.14, 1.0, 18, 1, true);
    coreGeo.translate(0, 0.5, 0);
    this.geyserCore = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({
        map: this.geyserCoreTex,
        alphaMap: alphaTex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.geyser3D.add(this.geyserCore);

    // Penacho de espuma suave (textura radial sin bordes geométricos) en la punta superior
    const plumeCanvas = document.createElement('canvas');
    plumeCanvas.width = 128;
    plumeCanvas.height = 128;
    const pctx = plumeCanvas.getContext('2d');
    const prg = pctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    prg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    prg.addColorStop(0.35, 'rgba(135, 232, 255, 0.62)');
    prg.addColorStop(1, 'rgba(40, 160, 230, 0)');
    pctx.fillStyle = prg;
    pctx.fillRect(0, 0, 128, 128);
    const plumeTex = new THREE.CanvasTexture(plumeCanvas);
    this.geyserPlume = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: plumeTex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.geyserPlume.position.y = 1.0;
    this.geyserPlume.scale.set(2.8, 3.6, 1);
    this.geyser3D.add(this.geyserPlume);

    this.geyserFoamBase = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.11, 10, 24),
      new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.86 })
    );
    this.geyserFoamBase.rotation.x = Math.PI / 2;
    this.geyser3D.add(this.geyserFoamBase);
  }

  _initDroplets3D() {
    this.droplets3D = [];
    this.dropGeo = new THREE.SphereGeometry(0.052, 6, 6);
  }

  _spawnDroplet3D(origin, vel, color = 0x8aeaff, life = 0.65, scale = 1) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(this.dropGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.droplets3D.push({ mesh, vel, life, maxLife: life });
  }

  _updateDroplets3D(dt) {
    for (let i = this.droplets3D.length - 1; i >= 0; i--) {
      const d = this.droplets3D[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.material.dispose();
        this.droplets3D.splice(i, 1);
        continue;
      }
      d.vel.y -= 7.4 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      const ratio = d.life / d.maxLife;
      d.mesh.material.opacity = ratio * 0.92;
      d.mesh.scale.setScalar(Math.max(0.18, ratio));
    }
  }

  _isNearValve() {
    if (this.valveState !== 'ground') return false;
    const dx = this.character.root.position.x - CONFIG.valveStart.x;
    const dz = this.character.root.position.z - CONFIG.valveStart.z;
    return Math.hypot(dx, dz) <= CONFIG.valvePickupDistance;
  }

  _isNearPipe() {
    const dx = this.character.root.position.x - CONFIG.pipePos.x;
    const dz = this.character.root.position.z - CONFIG.pipePos.z;
    return Math.hypot(dx, dz) <= CONFIG.pipeInteractDistance;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());
    // Reintento automático de música en cualquier toque si el navegador la bloqueó al inicio
    window.addEventListener('pointerdown', () => this.sound.ensureBgMusicPlaying(), { passive: true });

    this.btnStart.addEventListener('click', () => this._startGreeting());
    this.btnReplay.addEventListener('click', () => this._replay());
    if (this.btnExitFs) {
      this.btnExitFs.addEventListener('click', () => this._exitFullscreen());
    }

    this.recipientInput.addEventListener('input', () => {
      this.recipient = this.recipientInput.value.trim().slice(0, 42);
      this.geyserFX.setRecipient(this.recipient);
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

    // Botón Bailar (alterna dancing.fbx, twist_dance.fbx y house_dancing.fbx)
    const triggerDance = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      this.isWorking = false;
      this.isDancing = true;
      this.sound.startDanceMusic();
      const info = this.character.playNextDance();
      this._showToast(info.total > 1 ? `Baile ${info.index}/${info.total} · ¡Gabon!` : '¡A bailar!', 1400);
      this._syncButtonsUI();
    };
    this.btnDance.addEventListener('pointerdown', triggerDance, { passive: false });

    // Botón Trabajar (alterna trabajo1.fbx / trabajo2.fbx)
    const triggerWork = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      this.isDancing = false;
      this.sound.stopDanceMusic();
      this.isWorking = true;
      this.sound.playWrenchClink(0.96 + Math.random() * 0.25);
      const info = this.character.playNextWork();
      this._showToast(`Trabajo ${info.index}/${info.total}`, 1200);
      this._syncButtonsUI();
    };
    this.btnWork.addEventListener('pointerdown', triggerWork, { passive: false });

    // Botón Coger llave de agua
    const triggerPickup = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      if (this.valveState !== 'ground') {
        this.sound.playHint();
        this._showToast('¡Ya tienes la llave! Llévala a la tubería');
        return;
      }
      if (!this._isNearValve()) {
        this.sound.playHint();
        this._showToast('¡Acércate a la caja para coger la llave!');
        return;
      }
      this._startPickup();
    };
    this.btnPickup.addEventListener('pointerdown', triggerPickup, { passive: false });

    // Botón Colocar llave en la tubería
    const triggerInstall = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      if (this.phase !== PHASE.GAMEPLAY) return;
      this.sound.unlock();
      if (this.valveState === 'ground') {
        this.sound.playHint();
        this._showToast('¡Primero coge la llave de la caja!');
        return;
      }
      if (!this._isNearPipe()) {
        this.sound.playHint();
        this._showToast('¡Acércate a la tubería!');
        return;
      }
      this._startInstalling();
    };
    this.btnInstall.addEventListener('pointerdown', triggerInstall, { passive: false });

    // Joystick táctil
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
      if (this.isWorking) {
        this.isWorking = false;
        this._syncButtonsUI();
      }
      if (this.isDancing) {
        this.isDancing = false;
        this.sound.stopDanceMusic();
        this._syncButtonsUI();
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

    // Soporte teclado en PC
    window.addEventListener('keydown', (ev) => {
      const k = ev.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        this.keys.add(k);
        if (this.phase === PHASE.GAMEPLAY && (this.isWorking || this.isDancing)) {
          this.isWorking = false;
          this.isDancing = false;
          this.sound.stopDanceMusic();
          this._syncButtonsUI();
        }
      } else if (k === 'b' && this.phase === PHASE.GAMEPLAY) {
        triggerDance();
      } else if (k === 't' && this.phase === PHASE.GAMEPLAY) {
        triggerWork();
      } else if (k === 'e' && this.phase === PHASE.GAMEPLAY) {
        triggerPickup();
      } else if (k === ' ' && this.phase === PHASE.GAMEPLAY) {
        if (this.valveState === 'ground' && this._isNearValve()) triggerPickup();
        else triggerInstall();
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
      this.sharePreview.textContent = buildShareUrl(clean);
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
    const message = `¡${clean}, te he preparado una felicitación navideña especial de Hamar Climatización! Ábrela con el móvil en horizontal:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.geyserFX.resize();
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
    this.btnDance.classList.toggle('active', this.isDancing);
    this.btnWork.classList.toggle('active', this.isWorking);
    this.btnPickup.classList.toggle('done', this.valveState !== 'ground');
    this.valveStatus.classList.toggle('hidden', this.valveState !== 'hand');
  }

  _startGreeting() {
    if (this.isCreatorMode && this.recipientInput) {
      this.recipient = this.recipientInput.value.trim().slice(0, 42);
      this.geyserFX.setRecipient(this.recipient);
    }
    this.sound.unlock();
    this.sound.restartAnthem(0.56);
    this.sound.playClick(true);

    const rootEl = document.documentElement;
    if (rootEl.requestFullscreen) rootEl.requestFullscreen().catch(() => {});
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }

    this.startScreen.classList.add('fade-out');
    setTimeout(() => this.startScreen.classList.add('hidden'), 650);

    this.phase = PHASE.INTRO;
    this.phaseTime = 0;
    this.introLayer.classList.remove('hidden');
    this.introLayer.style.opacity = '1';
    this.sound.playIntro(CONFIG.introSeconds);
  }

  _enterGameplay() {
    this.phase = PHASE.GAMEPLAY;
    this.phaseTime = 0;
    this.introLayer.classList.add('hidden');
    this.gameHud.classList.remove('hidden');
    this.character.setState('idle');
    this.character.facePoint(CONFIG.valveStart.x, CONFIG.valveStart.z, 1);
    this._syncButtonsUI();
  }

  _startPickup() {
    this.phase = PHASE.PICKING_UP;
    this.phaseTime = 0;
    this.isWorking = false;
    this.isDancing = false;
    this.sound.stopDanceMusic();
    this.character.facePoint(CONFIG.valveStart.x, CONFIG.valveStart.z, 1);
    // Usa la animación de trabajo (trabajo2.fbx) en lugar de kneeling_idle.fbx
    this.character.setWork(1);
    this._showToast('Cogiendo llave de agua...', 1300);
    this._syncButtonsUI();
  }

  _finishPickup() {
    this.valveState = 'hand';
    this.valveFloorRing.visible = false;
    this.valveGlowLight.intensity = 0;
    this.sound.playPickupValve();

    // Destello de gotitas celestes al cogerla de la caja
    const origin = new THREE.Vector3(CONFIG.valveStart.x, this.valveBaseY + 0.12, CONFIG.valveStart.z);
    for (let i = 0; i < 16; i++) {
      this._spawnDroplet3D(
        origin.clone(),
        new THREE.Vector3((Math.random() - 0.5) * 2.8, 2.2 + Math.random() * 2.2, (Math.random() - 0.5) * 2.8),
        Math.random() < 0.5 ? 0xffffff : 0x7ce9ff,
        0.55,
        1.0
      );
    }

    this.phase = PHASE.GAMEPLAY;
    this.phaseTime = 0;
    this.character.setState('idle');
    if (!this._isNearPipe()) {
      this._showToast('¡Llévala a la tubería!', 1900);
    }
    this._syncButtonsUI();
  }

  _startInstalling() {
    this.phase = PHASE.INSTALLING;
    this.phaseTime = 0;
    this.isWorking = false;
    this.isDancing = false;
    this.sound.stopDanceMusic();
    this.valveState = 'installed';
    this.gameHud.classList.add('hidden');
    this.pipeRing.visible = false;

    // Monta la llave en la válvula de la tubería
    this.valveMount.add(this.valveMesh);
    this.valveMesh.position.set(-0.27, 0, 0);
    this.valveMesh.rotation.set(0, Math.PI / 2, 0);
    this.valveMesh.scale.setScalar(1.0);

    this.character.facePoint(CONFIG.pipePos.x, CONFIG.pipePos.z, 1);
    this.character.setWork(0); // trabajo1.fbx

    this.pressureBadge.classList.remove('hidden');
    this.pressureFill.style.width = '0%';
    this.sound.playPressureBuild(CONFIG.installSeconds);
    this._syncButtonsUI();
  }

  _startGeyserErupt() {
    this.phase = PHASE.GEYSER_ERUPT;
    this.phaseTime = 0;
    this.pressureBadge.classList.add('hidden');
    this.geyser3D.visible = true;
    this.character.setState('idle');
    this.sound.playGeyserErupt(CONFIG.geyserRiseSeconds);
  }

  _enterFinale() {
    this.phase = PHASE.FINALE;
    this.phaseTime = 0;
    this.geyser3D.visible = false;
    this.finaleSkyBg.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.finaleSkyBg.classList.add('visible');
    });
    this.geyserFX.startGeyserSequence();
  }

  _exitFullscreen() {
    this.sound.unlock();
    this.sound.playClick(false);
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;
    if (fsEl) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
      if (screen.orientation && screen.orientation.unlock) {
        try { screen.orientation.unlock(); } catch {}
      }
      this._showToast('Saliendo de pantalla completa', 1300);
    } else {
      if (screen.orientation && screen.orientation.unlock) {
        try { screen.orientation.unlock(); } catch {}
      }
      this._showToast('Ya no estás en pantalla completa', 1300);
    }
  }

  _replay() {
    this.sound.unlock();
    this.sound.playClick(true);
    this.sound.setCarolVolume(0.055);

    this.finaleControls.classList.add('hidden');
    if (this.btnExitFs) this.btnExitFs.classList.add('hidden');
    this.finaleSkyBg.classList.remove('visible');
    setTimeout(() => this.finaleSkyBg.classList.add('hidden'), 600);
    this.geyserFX.resetToSnow();

    // Regresar la llave sobre la caja de cartón
    this.valveState = 'ground';
    this.scene.add(this.valveMesh);
    this.valveMesh.position.set(CONFIG.valveStart.x, this.valveBaseY, CONFIG.valveStart.z);
    this.valveMesh.rotation.set(-Math.PI / 2, 0, 0.4);
    this.valveFloorRing.visible = true;
    this.valveGlowLight.intensity = 2.2;

    // Reset tubería y géiser
    this.geyser3D.visible = false;
    this.gaugeNeedlePivot.rotation.z = 1.9;
    this.pipeRing.visible = true;
    this.pipeLight.intensity = 1.6;

    // Reset personaje y cámara
    this.character.root.position.set(CONFIG.characterStart.x, 0, CONFIG.characterStart.z);
    this.character.facePoint(CONFIG.valveStart.x, CONFIG.valveStart.z, 1);
    this.character.setState('idle');

    this.camera.position.set(0, 1.95, 6.2);
    this.camera.lookAt(0, 1.18, 1.65);

    this.isWorking = false;
    this.isDancing = false;
    this.sound.stopDanceMusic();
    this.phase = PHASE.GAMEPLAY;
    this.phaseTime = 0;
    this.gameHud.classList.remove('hidden');
    this._syncButtonsUI();
  }

  _updateIntro(dt) {
    const dur = CONFIG.introSeconds;
    const p = Math.min(1, this.phaseTime / dur);

    const scale = 1.0 + Math.pow(p, 1.3) * 1.45;
    this.introBg.style.transform = `scale(${scale.toFixed(3)})`;

    let flash = 0;
    if (p > 0.56 && p < 0.82) {
      flash = Math.sin(((p - 0.56) / 0.26) * Math.PI) * 0.72;
    }
    this.introFlash.style.opacity = flash.toFixed(3);

    if (p > 0.65) {
      const f = Math.min(1, (p - 0.65) / 0.35);
      this.introLayer.style.opacity = (1 - f).toFixed(3);
      const camY = THREE.MathUtils.lerp(7.5, 1.95, 1 - Math.pow(1 - f, 2.4));
      const camZ = THREE.MathUtils.lerp(11.0, 6.2, 1 - Math.pow(1 - f, 2.4));
      this.camera.position.set(0, camY, camZ);
      this.camera.lookAt(0, THREE.MathUtils.lerp(3.2, 1.18, f), 1.65);
    }

    this.character.update(dt);
    if (p >= 1) this._enterGameplay();
  }

  // Colisión sólida: el fontanero no traspasa la caja de cartón ni la base de la tubería
  _resolveObstaclesCollision() {
    const b = CONFIG.bounds;
    const pos = this.character.root.position;
    const charRadius = 0.34;

    // 1. Caja de cartón (rectángulo rotado en su sistema local para que frene exacto en cada cara)
    if (this.valveBox) {
      const bx = this.valveBox.position.x;
      const bz = this.valveBox.position.z;
      const angle = this.valveBox.rotation.y || 0;
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const dx = pos.x - bx;
      const dz = pos.z - bz;
      // Coordenadas del personaje en el espacio local de la caja
      let lx = dx * cos - dz * sin;
      let lz = dx * sin + dz * cos;
      const hx = 0.41 + charRadius;
      const hz = 0.36 + charRadius;

      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        const penX = hx - Math.abs(lx);
        const penZ = hz - Math.abs(lz);
        if (penX < penZ) {
          lx = lx >= 0 ? hx : -hx;
        } else {
          lz = lz >= 0 ? hz : -hz;
        }
        // Volvemos al espacio del mundo
        const cosW = Math.cos(angle);
        const sinW = Math.sin(angle);
        pos.x = THREE.MathUtils.clamp(bx + lx * cosW - lz * sinW, b.minX, b.maxX);
        pos.z = THREE.MathUtils.clamp(bz + lx * sinW + lz * cosW, b.minZ, b.maxZ);
      }
    }

    // 2. Base circular de la tubería principal
    if (this.pipeRig) {
      const px = CONFIG.pipePos.x;
      const pz = CONFIG.pipePos.z;
      const dx = pos.x - px;
      const dz = pos.z - pz;
      const dist = Math.hypot(dx, dz);
      const minDist = 0.88 + charRadius * 0.65;
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : -1;
        const nz = dist > 0.001 ? dz / dist : 0;
        pos.x = THREE.MathUtils.clamp(px + nx * minDist, b.minX, b.maxX);
        pos.z = THREE.MathUtils.clamp(pz + nz * minDist, b.minZ, b.maxZ);
      }
    }
  }

  _updateGameplay(dt) {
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

    if (len > 0.08 && !this.isWorking && !this.isDancing) {
      this.character.moveBy(moveX * CONFIG.walkSpeed * dt, moveZ * CONFIG.walkSpeed * dt, dt);
      this._resolveObstaclesCollision();
      this.character.setState('walk');
      this.stepTimer += dt;
      if (this.stepTimer > 0.36) {
        this.stepTimer = 0;
        this.sound.playStep();
      }
    } else if (this.isDancing) {
      this.danceSparkTimer += dt;
      if (this.danceSparkTimer > 0.14) {
        this.danceSparkTimer = 0;
        const p = this.character.root.position;
        this._spawnDroplet3D(
          new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.9, 1.4 + Math.random() * 0.6, p.z + (Math.random() - 0.5) * 0.6),
          new THREE.Vector3((Math.random() - 0.5) * 1.5, 2.2 + Math.random() * 1.1, (Math.random() - 0.5) * 1.5),
          Math.random() < 0.5 ? 0x7ce9ff : 0xffe49c,
          0.62,
          1.05
        );
      }
    } else if (this.isWorking) {
      this.workSparkTimer += dt;
      if (this.workSparkTimer > 0.45) {
        this.workSparkTimer = 0;
        const p = this.character.getRightHandAnchor();
        for (let i = 0; i < 4; i++) {
          this._spawnDroplet3D(
            p.clone(),
            new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2),
            0x9beeff,
            0.38,
            0.72
          );
        }
      }
    } else {
      this.character.setState('idle');
    }

    // Actualiza posición de la llave si está en la mano del fontanero
    if (this.valveState === 'hand') {
      const anchor = this.character.getRightHandAnchor();
      this.valveMesh.position.copy(anchor);
      this.valveMesh.rotation.set(0, this.character.root.rotation.y + Math.PI / 2, this.clock.elapsedTime * 1.2);
    } else if (this.valveState === 'ground') {
      const pulse = 0.55 + Math.sin(this.clock.elapsedTime * 4.5) * 0.25;
      this.valveFloorRing.material.opacity = pulse;
      this.valveFloorRing.scale.setScalar(1.0 + Math.sin(this.clock.elapsedTime * 4) * 0.08);
      this.valveMesh.position.y = this.valveBaseY + Math.sin(this.clock.elapsedTime * 2.6) * 0.03;
      this.valveMesh.rotation.z = this.clock.elapsedTime * 0.55;
    }

    // Niebla sutil escapando por la boca de la tubería antes de colocar la llave
    this.mistTimer += dt;
    if (this.mistTimer > 0.28) {
      this.mistTimer = 0;
      this._spawnDroplet3D(
        new THREE.Vector3(CONFIG.pipePos.x + (Math.random() - 0.5) * 0.16, 1.62, CONFIG.pipePos.z + (Math.random() - 0.5) * 0.16),
        new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4),
        0xb8f0ff,
        0.55,
        0.52
      );
    }

    // Pistas y estados luminosos de los botones
    const nearValve = this._isNearValve();
    const nearPipe = this._isNearPipe();
    this.btnPickup.classList.toggle('ready', nearValve);
    this.btnInstall.classList.toggle('ready', this.valveState === 'hand' && nearPipe);

    const pipeGlow = this.valveState === 'hand'
      ? (nearPipe ? 0.82 + Math.sin(this.phaseTime * 7) * 0.2 : 0.48 + Math.sin(this.phaseTime * 3.5) * 0.18)
      : 0.2;
    this.pipeRing.material.opacity = pipeGlow;
    this.pipeRing.scale.setScalar(this.valveState === 'hand' && nearPipe ? 1.1 : 1.0);

    if (this.valveState === 'ground') {
      this.hintChip.classList.toggle('ready', nearValve);
      this.hintChip.textContent = nearValve
        ? '¡Pulsa Coger para recoger la llave de agua!'
        : 'Acércate a la caja para coger la llave';
    } else if (this.valveState === 'hand') {
      this.hintChip.classList.toggle('ready', nearPipe);
      this.hintChip.textContent = nearPipe
        ? '¡Listo! Pulsa Colocar para abrir el géiser'
        : 'Lleva la llave hasta la tubería principal';
    }

    // Cámara suave siguiendo al fontanero
    const targetCamX = this.character.root.position.x * 0.34;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, Math.min(1, dt * 3.2));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.95, Math.min(1, dt * 3));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 6.2, Math.min(1, dt * 3));
    this.camera.lookAt(targetCamX * 0.55, 1.18, 1.65);

    this.character.update(dt);
  }

  _updatePickingUp(dt) {
    this.character.facePoint(CONFIG.valveStart.x, CONFIG.valveStart.z, Math.min(1, dt * 8));
    // La llave sube suavemente desde el suelo hacia la mano del fontanero
    const p = Math.min(1, this.phaseTime / CONFIG.pickupSeconds);
    if (p > 0.45) {
      const anchor = this.character.getRightHandAnchor();
      const k = (p - 0.45) / 0.55;
      this.valveMesh.position.lerpVectors(
        new THREE.Vector3(CONFIG.valveStart.x, this.valveBaseY + 0.02, CONFIG.valveStart.z),
        anchor,
        k
      );
    }
    this.character.update(dt);
    if (p >= 1) this._finishPickup();
  }

  _updateInstalling(dt) {
    const dur = CONFIG.installSeconds;
    const p = Math.min(1, this.phaseTime / dur);

    // Cambia de trabajo1.fbx a trabajo2.fbx a mitad de la secuencia
    if (p > 0.52 && this.character.state !== 'work2') {
      this.character.setWork(1);
    }

    // La llave de paso gira apretándose / abriéndose
    this.valveMesh.rotation.x = p * Math.PI * 5;
    // La aguja del manómetro sube al máximo
    this.gaugeNeedlePivot.rotation.z = THREE.MathUtils.lerp(1.9, -1.75, p);
    this.pressureFill.style.width = `${Math.round(p * 100)}%`;

    // Vibración ligera de la tubería cuando se llena de presión
    const shake = p > 0.5 ? (p - 0.5) * 0.045 : 0;
    this.pipeRig.position.x = CONFIG.pipePos.x + (Math.random() - 0.5) * shake;

    // Chorritos anticipando la erupción
    if (Math.random() < 0.35 + p * 0.55) {
      this._spawnDroplet3D(
        new THREE.Vector3(CONFIG.pipePos.x + (Math.random() - 0.5) * 0.2, 1.62, CONFIG.pipePos.z + (Math.random() - 0.5) * 0.2),
        new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.8 + p * 3.8, (Math.random() - 0.5) * 1.4),
        Math.random() < 0.45 ? 0xffffff : 0x7ce9ff,
        0.48,
        0.75 + p * 0.45
      );
    }

    this.pipeLight.intensity = 1.8 + p * 3.4;

    // Zoom cinematográfico sobre el fontanero y la tubería
    const focusX = (this.character.root.position.x + CONFIG.pipePos.x) * 0.5;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, focusX, Math.min(1, dt * 2.5));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.55, Math.min(1, dt * 2.2));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 5.15, Math.min(1, dt * 2.2));
    this.camera.lookAt(focusX, 1.05, CONFIG.pipePos.z);

    this.character.update(dt);
    if (p >= 1) {
      this.pipeRig.position.x = CONFIG.pipePos.x;
      this._startGeyserErupt();
    }
  }

  _updateGeyserErupt(dt) {
    const dur = CONFIG.geyserRiseSeconds;
    const p = Math.min(1, this.phaseTime / dur);
    const height = 1.5 + Math.pow(p, 0.72) * 26.0;

    this.geyserTex.offset.y -= dt * 3.4;
    this.geyserTex.offset.x += dt * 0.25;
    if (this.geyserCoreTex) {
      this.geyserCoreTex.offset.y -= dt * 4.8;
      this.geyserCoreTex.offset.x -= dt * 0.4;
    }
    this.geyserColumn.rotation.y += dt * 1.4;
    this.geyserCore.rotation.y -= dt * 2.2;
    this.geyserColumn.scale.set(1 + Math.sin(this.phaseTime * 18) * 0.12, height, 1 + Math.cos(this.phaseTime * 16) * 0.12);
    this.geyserCore.scale.set(1 + Math.random() * 0.14, height, 1 + Math.random() * 0.14);
    if (this.geyserPlume) {
      this.geyserPlume.position.y = height;
      const ps = 2.4 + Math.sin(this.phaseTime * 24) * 0.55;
      this.geyserPlume.scale.set(ps, ps * 1.45, 1);
    }
    this.geyserFoamBase.scale.setScalar(1.0 + Math.sin(this.phaseTime * 22) * 0.25);

    this.pipeLight.position.set(0, Math.min(10, 1.75 + height * 0.35), 0.5);
    this.pipeLight.intensity = 5.5 + Math.random() * 2.0;

    // Decenas de gotas 3D saltando en abanico desde la boca y la columna
    for (let i = 0; i < 6; i++) {
      const yOff = Math.random() * Math.min(12, height * 0.7);
      this._spawnDroplet3D(
        new THREE.Vector3(CONFIG.pipePos.x + (Math.random() - 0.5) * 0.55, 1.62 + yOff, CONFIG.pipePos.z + (Math.random() - 0.5) * 0.55),
        new THREE.Vector3((Math.random() - 0.5) * 4.2, 5.0 + Math.random() * 6.5, (Math.random() - 0.5) * 4.2),
        Math.random() < 0.45 ? 0xffffff : 0x70e4ff,
        0.85,
        1.15
      );
    }

    // La cámara alza la vista siguiendo el chorro de agua hacia el cielo nocturno
    const targetLookY = Math.min(20, 1.6 + height * 0.65);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, CONFIG.pipePos.x * 0.4, Math.min(1, dt * 2.2));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 2.5 + p * 4.8, Math.min(1, dt * 2.5));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 8.6, Math.min(1, dt * 2.0));
    this.camera.lookAt(THREE.MathUtils.lerp(CONFIG.pipePos.x, 0, p * 0.7), targetLookY, CONFIG.pipePos.z - p * 2.0);

    this.character.update(dt);

    if (p > 0.58) {
      this._enterFinale();
    }
  }

  _updateAmbientLights() {
    const t = this.clock.elapsedTime;
    for (const f of this.fairyLights) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.5 + f.phase);
      f.mesh.scale.setScalar(0.85 + pulse * 0.32);
    }
  }

  _animate() {
    requestAnimationFrame(this._animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.phaseTime += dt;

    if (this.phase === PHASE.TITLE) {
      this.character.update(dt);
    } else if (this.phase === PHASE.INTRO) {
      this._updateIntro(dt);
    } else if (this.phase === PHASE.GAMEPLAY) {
      this._updateGameplay(dt);
    } else if (this.phase === PHASE.PICKING_UP) {
      this._updatePickingUp(dt);
    } else if (this.phase === PHASE.INSTALLING) {
      this._updateInstalling(dt);
    } else if (this.phase === PHASE.GEYSER_ERUPT) {
      this._updateGeyserErupt(dt);
    }

    this._updateDroplets3D(dt);
    this._updateAmbientLights();
    this.renderer.render(this.scene, this.camera);

    this.geyserFX.update(dt);
    this.geyserFX.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new HamarGreetingApp();
});
