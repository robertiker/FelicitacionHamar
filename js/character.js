// Controlador del fontanero 3D de Hamar Climatización (Mixamo FBX).
// Carga: walking.fbx (malla + textura con logo Hamar + caminar),
// neutral_idle.fbx (reposo), kneeling_idle.fbx (agacharse / coger la llave),
// trabajo1.fbx y trabajo2.fbx (trabajar / colocar la llave en la tubería).
// Además expone el hueso RightHand para que la llave de agua se lleve en la mano.

import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { CONFIG } from './config.js?v=15';

export class CharacterController {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.position.set(CONFIG.characterStart.x, 0, CONFIG.characterStart.z);
    this.root.rotation.y = Math.PI * 0.42;
    this.scene.add(this.root);

    this.state = 'idle'; // idle | walk | kneel | work1 | work2
    this.animTime = 0;
    this.isMixamo = false;
    this.rightHandBone = null;
    this.leftHandBone = null;
    this.hipsBone = null;
    this.shadowMesh = null;
    this._tmpHips = new THREE.Vector3();

    this.mixer = null;
    this.baseModel = null;
    this.actions = {};
    this.clips = {};
    this.workActions = [];
    this.workIndex = -1;
    this.danceActions = [];
    this.danceIndex = -1;
    this.currentAction = null;
    this.modelContainer = null;

    this._activeOneShot = null;
    this._oneShotFallbackTimer = null;

    // Avatar provisional mientras cargan los FBX
    this.procedural = this._buildProceduralAvatar();
    this.modelContainer = this.procedural.group;
    this.root.add(this.modelContainer);
  }

  _buildProceduralAvatar() {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b493, roughness: 0.55 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1510, roughness: 0.72 });
    const suitMat = new THREE.MeshStandardMaterial({ color: 0x1b3d73, roughness: 0.65 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.55 });

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    group.add(shadow);

    const hips = new THREE.Group();
    hips.position.y = 0.94;
    group.add(hips);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.58, 12), suitMat);
    torso.position.y = 0.34;
    torso.scale.set(1.06, 1, 0.72);
    hips.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), skinMat);
    head.position.y = 0.84;
    hips.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.192, 14, 12), hairMat);
    hair.position.set(0, 0.9, -0.02);
    hips.add(hair);

    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.28, 0.56, 0);
      hips.add(shoulder);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.52, 8), suitMat);
      arm.position.y = -0.25;
      shoulder.add(arm);
      return shoulder;
    };

    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, -0.04, 0);
      hips.add(hip);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.82, 8), suitMat);
      leg.position.y = -0.41;
      hip.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.23), shoeMat);
      foot.position.set(0, -0.84, 0.04);
      hip.add(foot);
      return hip;
    };

    return {
      group,
      hips,
      leftArm: makeArm(-1),
      rightArm: makeArm(1),
      leftLeg: makeLeg(-1),
      rightLeg: makeLeg(1),
    };
  }

  async tryAutoLoadMixamo(onStatus = null) {
    const fbxCfg = CONFIG.mixamo.fbx;
    if (!fbxCfg?.model) return false;

    try {
      if (onStatus) onStatus('Cargando fontanero de Hamar...');
      const loader = new FBXLoader();

      // Carga prioritaria: walking (malla base), neutral_idle y kneeling_idle
      const [baseModel, idleObj, kneelObj] = await Promise.all([
        loader.loadAsync(fbxCfg.model),
        fbxCfg.idle ? loader.loadAsync(fbxCfg.idle).catch(() => null) : Promise.resolve(null),
        fbxCfg.kneel ? loader.loadAsync(fbxCfg.kneel).catch(() => null) : Promise.resolve(null),
      ]);

      await this._installMixamoModel(baseModel);
      this.baseModel = baseModel;
      this._cacheHandBones(baseModel);

      this.mixer = new THREE.AnimationMixer(baseModel);
      this.mixer.addEventListener('finished', (ev) => this._handleMixerFinished(ev));

      this.actions = {};
      this.clips = {};
      this.workActions = [];
      this.danceActions = [];
      this.currentAction = null;

      // Caminar (viene dentro de walking.fbx)
      if (baseModel.animations?.length > 0) {
        const walkClip = this._prepareClipForModel(baseModel.animations[0], baseModel);
        walkClip.name = 'walk';
        this._registerClip('walk', walkClip);
      }

      // Reposo (neutral_idle.fbx)
      if (idleObj?.animations?.length > 0) {
        const idleClip = this._prepareClipForModel(idleObj.animations[0], baseModel);
        idleClip.name = 'idle';
        this._registerClip('idle', idleClip);
        this._disposeObject(idleObj);
      }

      // Agacharse / recoger llave (kneeling_idle.fbx)
      if (kneelObj?.animations?.length > 0) {
        const kneelClip = this._prepareClipForModel(kneelObj.animations[0], baseModel);
        kneelClip.name = 'kneel';
        this._registerClip('kneel', kneelClip);
        this._disposeObject(kneelObj);
      }

      this.setState(this.state, true);
      if (onStatus) onStatus('Fontanero listo');

      // Carga rápida en segundo plano de trabajo1, trabajo2 y los 3 bailes
      this._loadExtraAnimationsInBackground(loader, fbxCfg.works || [], fbxCfg.dances || []);
      return true;
    } catch (err) {
      console.warn('No se pudieron cargar los FBX del fontanero:', err);
      if (onStatus) onStatus('Avatar 3D activo');
      return false;
    }
  }

  async _loadExtraAnimationsInBackground(loader, workUrls, danceUrls) {
    const loadWork = async (url, idx) => {
      try {
        const obj = await loader.loadAsync(url);
        if (!obj?.animations?.length || !this.baseModel || !this.mixer) return;
        const clip = this._prepareClipForModel(obj.animations[0], this.baseModel);
        clip.name = `trabajo${idx + 1}`;
        const key = `work${idx + 1}`;
        this._registerClip(key, clip);
        this.workActions[idx] = this.actions[key];
        this._disposeObject(obj);
        console.info(`Animación cargada: ${clip.name} (${clip.duration.toFixed(2)}s)`);
      } catch (err) {
        console.warn('Error cargando animación de trabajo:', url, err);
      }
    };

    const loadDance = async (url, idx) => {
      try {
        const obj = await loader.loadAsync(url);
        if (!obj?.animations?.length || !this.baseModel || !this.mixer) return;
        const clip = this._prepareClipForModel(obj.animations[0], this.baseModel, { keepRootMotion: true });
        clip.name = `baile${idx + 1}`;
        const key = `dance${idx + 1}`;
        this._registerClip(key, clip);
        this.danceActions[idx] = this.actions[key];
        if (!this.actions.dance) this.actions.dance = this.actions[key];
        this._disposeObject(obj);
        console.info(`Baile cargado: ${clip.name} (${clip.duration.toFixed(2)}s)`);
      } catch (err) {
        console.warn('Error cargando baile:', url, err);
      }
    };

    await Promise.all([
      ...workUrls.map((u, i) => loadWork(u, i)),
      ...danceUrls.map((u, i) => loadDance(u, i)),
    ]);
    this.workActions = this.workActions.filter(Boolean);
    this.danceActions = this.danceActions.filter(Boolean);
  }

  _cacheHandBones(model) {
    this.rightHandBone = null;
    this.leftHandBone = null;
    this.hipsBone = null;
    model.traverse((obj) => {
      if (!obj.name) return;
      const n = obj.name.toLowerCase().replace(/[^a-z]/g, '');
      if (n.endsWith('righthand')) this.rightHandBone = obj;
      else if (n.endsWith('lefthand')) this.leftHandBone = obj;
      else if (!this.hipsBone && (n.endsWith('hips') || n === 'root')) this.hipsBone = obj;
    });
  }

  getHipsWorldPosition(targetVec = new THREE.Vector3()) {
    if (this.hipsBone) {
      this.hipsBone.getWorldPosition(targetVec);
      return targetVec;
    }
    return targetVec.set(this.root.position.x, 1.0, this.root.position.z);
  }

  getRightHandAnchor(targetVec = new THREE.Vector3()) {
    if (this.rightHandBone) {
      this.rightHandBone.getWorldPosition(targetVec);
      return targetVec;
    }
    const yaw = this.root.rotation.y;
    targetVec.set(
      this.root.position.x + Math.sin(yaw) * 0.36 + Math.cos(yaw) * 0.18,
      0.95,
      this.root.position.z + Math.cos(yaw) * 0.36 - Math.sin(yaw) * 0.18
    );
    return targetVec;
  }

  _registerClip(key, clip) {
    this.clips[key] = clip;
    this.actions[key] = this.mixer.clipAction(clip);
  }

  _prepareClipForModel(rawClip, model, { keepRootMotion = false } = {}) {
    const clip = rawClip.clone();
    const nodeNames = new Set();
    const normMap = new Map();
    model.traverse((obj) => {
      if (obj.name) {
        nodeNames.add(obj.name);
        normMap.set(obj.name.replace(/[:_\s]/g, '').toLowerCase(), obj.name);
      }
    });

    clip.tracks = clip.tracks.map((track) => {
      const dotIdx = track.name.indexOf('.');
      if (dotIdx < 0) return track;
      let nodeName = track.name.slice(0, dotIdx);
      const prop = track.name.slice(dotIdx);

      if (!nodeNames.has(nodeName)) {
        const key = nodeName.replace(/[:_\s]/g, '').toLowerCase();
        if (normMap.has(key)) nodeName = normMap.get(key);
      }

      const cloned = track.clone();
      cloned.name = nodeName + prop;

      // Bloqueo in-place en X/Z para caminar/reposo/trabajo; en los bailes se mantiene el desplazamiento real por el suelo
      const lowerNode = nodeName.toLowerCase();
      if (!keepRootMotion && prop === '.position' && (lowerNode.endsWith('hips') || lowerNode === 'root')) {
        const vals = cloned.values;
        if (vals.length >= 3) {
          const x0 = vals[0];
          const z0 = vals[2];
          for (let i = 0; i < vals.length; i += 3) {
            vals[i] = x0;
            vals[i + 2] = z0;
          }
        }
      }
      return cloned;
    });

    return clip;
  }

  async _installMixamoModel(model) {
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const height = size.y > 0.001 ? size.y : 1;
    const scale = CONFIG.mixamo.targetHeight / height;
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    model.position.set(-center.x, -scaledBox.min.y, -center.z);

    // Cargamos explícitamente fontanero_tex.jpg (con el logo Hamar Climatización bien nítido)
    let fallbackTex = null;
    const texUrl = CONFIG.mixamo?.fbx?.texture;
    if (texUrl) {
      const texLoader = new THREE.TextureLoader();
      texLoader.setCrossOrigin('anonymous');
      try {
        fallbackTex = await texLoader.loadAsync(texUrl + '?v=3');
      } catch {
        try {
          fallbackTex = await texLoader.loadAsync(texUrl);
        } catch (err) {
          console.error('No se pudo cargar fontanero_tex.jpg:', err);
        }
      }
      if (fallbackTex) {
        fallbackTex.colorSpace = THREE.SRGBColorSpace;
        fallbackTex.flipY = true;
        fallbackTex.anisotropy = 4;
        fallbackTex.needsUpdate = true;
      }
    }

    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = false;
      child.frustumCulled = false;

      if (child.geometry) {
        if (!child.geometry.getAttribute('uv') && child.geometry.getAttribute('uv1')) {
          child.geometry.setAttribute('uv', child.geometry.getAttribute('uv1'));
        }
        if (child.geometry.getAttribute('color')) {
          child.geometry.deleteAttribute('color');
        }
      }

      const origMats = Array.isArray(child.material) ? child.material : [child.material];
      const newMats = origMats.map((mat) => {
        const embeddedMap = mat && mat.map ? mat.map : null;
        if (embeddedMap) {
          embeddedMap.colorSpace = THREE.SRGBColorSpace;
          embeddedMap.needsUpdate = true;
        }
        const activeMap = fallbackTex || embeddedMap;
        if (activeMap) {
          const basic = new THREE.MeshBasicMaterial({
            map: activeMap,
            color: 0xffffff,
            toneMapped: false,
            side: THREE.DoubleSide,
            transparent: false,
            opacity: 1,
            depthWrite: true,
            fog: false,
          });
          basic.needsUpdate = true;
          return basic;
        }
        return new THREE.MeshBasicMaterial({
          color: 0x2a5ea8,
          toneMapped: false,
          side: THREE.DoubleSide,
        });
      });

      child.material = Array.isArray(child.material) ? newMats : newMats[0];
    });

    const wrapper = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    this.shadowMesh = shadow;
    wrapper.add(shadow);
    wrapper.add(model);

    if (this.modelContainer) {
      this.root.remove(this.modelContainer);
    }
    this.modelContainer = wrapper;
    this.root.add(wrapper);
    this.isMixamo = true;
  }

  _disposeObject(obj) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.geometry?.dispose?.();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          m?.map?.dispose?.();
          m?.dispose?.();
        });
      }
    });
  }

  _clearOneShot() {
    this._activeOneShot = null;
    if (this._oneShotFallbackTimer) {
      clearTimeout(this._oneShotFallbackTimer);
      this._oneShotFallbackTimer = null;
    }
  }

  _handleMixerFinished(ev) {
    if (!this._activeOneShot) return;
    if (ev.action === this._activeOneShot.action) {
      const cb = this._activeOneShot.onFinish;
      this._clearOneShot();
      if (cb) cb();
    }
  }

  _playAction(targetAction, { loopOnce = false, clampWhenFinished = false, timeScale = 1.0, fade = 0.22, onFinish = null } = {}) {
    if (!targetAction || !this.mixer) return;
    this._clearOneShot();

    targetAction.stop();
    targetAction.reset();
    targetAction.enabled = true;
    targetAction.setEffectiveWeight(1);
    targetAction.timeScale = timeScale;

    if (loopOnce) {
      targetAction.setLoop(THREE.LoopOnce, 1);
      targetAction.clampWhenFinished = clampWhenFinished;
    } else {
      targetAction.setLoop(THREE.LoopRepeat, Infinity);
      targetAction.clampWhenFinished = false;
    }

    targetAction.fadeIn(fade).play();
    if (this.currentAction && this.currentAction !== targetAction) {
      this.currentAction.fadeOut(fade);
    }
    this.currentAction = targetAction;

    if (loopOnce && onFinish) {
      this._activeOneShot = { action: targetAction, onFinish };
      const clipDur = (targetAction.getClip()?.duration || 1.6) / Math.max(0.1, timeScale);
      this._oneShotFallbackTimer = setTimeout(() => {
        if (this._activeOneShot && this._activeOneShot.action === targetAction) {
          const cb = this._activeOneShot.onFinish;
          this._clearOneShot();
          if (cb) cb();
        }
      }, Math.ceil((clipDur + 0.14) * 1000));
    }
  }

  // Alterna entre trabajo1.fbx y trabajo2.fbx
  playNextWork() {
    if (this.isMixamo && this.workActions.length > 0) {
      this.workIndex = (this.workIndex + 1) % this.workActions.length;
      this.state = `work${this.workIndex + 1}`;
      this._playAction(this.workActions[this.workIndex], { loopOnce: false, fade: 0.22 });
      return { index: this.workIndex + 1, total: this.workActions.length };
    }
    this.state = 'work1';
    return { index: 1, total: 1 };
  }

  // Alterna entre dancing.fbx, twist_dance.fbx y house_dancing.fbx
  playNextDance() {
    if (this.isMixamo && this.danceActions.length > 0) {
      this.danceIndex = (this.danceIndex + 1) % this.danceActions.length;
      this.state = 'dance';
      this._playAction(this.danceActions[this.danceIndex], { loopOnce: false, fade: 0.22 });
      return { index: this.danceIndex + 1, total: this.danceActions.length };
    }
    this.state = 'dance';
    return { index: 1, total: 1 };
  }

  setWork(index = 0) {
    if (this.isMixamo && this.workActions.length > 0) {
      const clamped = Math.max(0, Math.min(this.workActions.length - 1, index));
      this.workIndex = clamped;
      this.state = `work${clamped + 1}`;
      this._playAction(this.workActions[clamped], { loopOnce: false, fade: 0.2 });
    } else if (this.isMixamo && this.actions.kneel) {
      this.state = 'kneel';
      this._playAction(this.actions.kneel, { loopOnce: false, fade: 0.2 });
    } else {
      this.state = 'work1';
    }
  }

  setState(newState, force = false) {
    if (this.state === newState && !force) return;
    this.state = newState;

    if (this.isMixamo && this.mixer) {
      const targetAction =
        newState === 'work1'
          ? (this.actions.work1 || this.actions.kneel || this.actions.idle)
          : newState === 'work2'
          ? (this.actions.work2 || this.actions.work1 || this.actions.idle)
          : newState === 'dance'
          ? (this.danceActions[Math.max(0, this.danceIndex)] || this.actions.dance || this.actions.idle)
          : (this.actions[newState] || this.actions.idle || Object.values(this.actions)[0]);

      if (targetAction && (targetAction !== this.currentAction || force)) {
        this._playAction(targetAction, {
          loopOnce: false,
          fade: 0.22,
        });
      }
    }
  }

  facePoint(x, z, lerpAmount = 1) {
    const dx = x - this.root.position.x;
    const dz = z - this.root.position.z;
    if (dx * dx + dz * dz < 0.0001) return;
    const target = Math.atan2(dx, dz);
    this.root.rotation.y = lerpAngle(this.root.rotation.y, target, lerpAmount);
  }

  moveBy(dx, dz, dt) {
    const b = CONFIG.bounds;
    this.root.position.x = THREE.MathUtils.clamp(this.root.position.x + dx, b.minX, b.maxX);
    this.root.position.z = THREE.MathUtils.clamp(this.root.position.z + dz, b.minZ, b.maxZ);
    const target = Math.atan2(dx, dz);
    this.root.rotation.y = lerpAngle(this.root.rotation.y, target, Math.min(1, dt * 11));
  }

  update(dt) {
    this.animTime += dt;

    if (this.isMixamo && this.mixer) {
      this.mixer.update(dt);
      // La sombra del suelo sigue al cuerpo del fontanero cuando se desplaza bailando
      if (this.hipsBone && this.shadowMesh) {
        this.hipsBone.getWorldPosition(this._tmpHips);
        this.root.worldToLocal(this._tmpHips);
        this.shadowMesh.position.x = this._tmpHips.x;
        this.shadowMesh.position.z = this._tmpHips.z;
      }
      return;
    }

    // Fallback procedural mientras cargan los FBX
    const p = this.procedural;
    const t = this.animTime;
    const k = Math.min(1, dt * 10);
    if (this.state === 'walk') {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.94 + Math.abs(Math.sin(t * 8)) * 0.05, k);
      p.leftLeg.rotation.x = Math.sin(t * 8) * 0.55;
      p.rightLeg.rotation.x = -Math.sin(t * 8) * 0.55;
      p.leftArm.rotation.x = -Math.sin(t * 8) * 0.45;
      p.rightArm.rotation.x = Math.sin(t * 8) * 0.45;
    } else if (this.state === 'kneel') {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.56, k);
      p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, -0.9, k);
    } else if (this.state === 'work1' || this.state === 'work2') {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.88, k);
      p.rightArm.rotation.x = -0.95 + Math.sin(t * 6) * 0.3;
      p.leftArm.rotation.x = -0.65 + Math.cos(t * 6) * 0.2;
    } else if (this.state === 'dance') {
      p.hips.position.y = 0.94 + Math.abs(Math.sin(t * 7)) * 0.08;
      p.leftArm.rotation.x = -1.2 + Math.sin(t * 7) * 0.6;
      p.rightArm.rotation.x = -1.2 - Math.sin(t * 7) * 0.6;
    } else {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.94 + Math.sin(t * 2) * 0.015, k);
      p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, 0, k);
      p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, 0, k);
      p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 0, k);
      p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0, k);
    }
  }
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}
