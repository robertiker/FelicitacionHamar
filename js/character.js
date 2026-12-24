// Controlador dual del personaje 3D:
// 1) Carga tus archivos Mixamo FBX (caminar, prender, bailar, bailar1, bailar2, saltar, saltar1, saltar2)
//    con bloqueo in-place en Hips, pose de espera generada desde prender.fbx y colores PBR nítidos.
// 2) Avatar 3D articulado de respaldo mientras cargan los FBX.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { CONFIG } from './config.js?v=11';

export class CharacterController {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.position.set(CONFIG.characterStart.x, 0, CONFIG.characterStart.z);
    this.root.rotation.y = Math.PI * 0.45;
    this.scene.add(this.root);

    this.state = 'idle'; // idle | walk | dance | kick | lift | juggle | crouch | cheer
    this.animTime = 0;
    this.isMixamo = false;
    this.hasRealIdle = false;
    this.mixamoLabel = 'Cargando personaje Mixamo...';

    // Referencias a los huesos de los pies para sincronizar el balón al levantar y dar toques
    this.leftFootBone = null;
    this.rightFootBone = null;
    this._tmpLeftFoot = new THREE.Vector3();
    this._tmpRightFoot = new THREE.Vector3();

    // Mixamo mixer/actions
    this.mixer = null;
    this.baseModel = null;
    this.actions = {};
    this.clips = {};
    this.danceActions = [];
    this.danceIndex = -1;
    this.currentAction = null;
    this.modelContainer = null;

    // Callbacks para acciones de un solo disparo (prender, chutar, levantar)
    this._activeOneShot = null;
    this._oneShotFallbackTimer = null;
    this._kickImpactTimer = null;
    this._prenderMidTimer = null;

    // Avatar de respaldo visible al instante mientras se descargan los FBX
    this.procedural = this._buildProceduralAvatar();
    this.modelContainer = this.procedural.group;
    this.root.add(this.modelContainer);
  }

  _buildProceduralAvatar() {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b493, roughness: 0.55 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1510, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xd92638, roughness: 0.62 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x203554, roughness: 0.78 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.55 });

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    group.add(shadow);

    const hips = new THREE.Group();
    hips.position.y = 0.94;
    group.add(hips);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.24), pantsMat);
    hips.add(pelvis);

    const torsoPivot = new THREE.Group();
    torsoPivot.position.y = 0.08;
    hips.add(torsoPivot);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.56, 12), shirtMat);
    torso.position.y = 0.28;
    torso.scale.set(1.08, 1, 0.72);
    torsoPivot.add(torso);

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.62;
    torsoPivot.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), skinMat);
    head.position.y = 0.21;
    headPivot.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.198, 14, 12), hairMat);
    hair.position.set(0, 0.27, -0.02);
    headPivot.add(hair);

    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.29, 0.50, 0);
      torsoPivot.add(shoulder);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.52, 8), skinMat);
      arm.position.y = -0.25;
      shoulder.add(arm);
      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      shoulder.add(elbow);
      return { shoulder, elbow };
    };
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, -0.04, 0);
      hips.add(hip);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.82, 8), pantsMat);
      leg.position.y = -0.41;
      hip.add(leg);
      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.23), shoeMat);
      foot.position.set(0, -0.43, 0.04);
      knee.add(foot);
      return { hip, knee };
    };

    return {
      group,
      hips,
      torsoPivot,
      headPivot,
      leftArm: makeArm(-1),
      rightArm: makeArm(1),
      leftLeg: makeLeg(-1),
      rightLeg: makeLeg(1),
    };
  }

  // Carga rápida inicial (caminar, reposo, prender, chutar) + fondo (levantar, toques, bailar, bailar1, bailar2)
  async tryAutoLoadMixamo(onStatus = null) {
    const fbxCfg = CONFIG.mixamo.fbx;
    if (!fbxCfg || !fbxCfg.model) return false;

    try {
      if (onStatus) onStatus('Cargando tu personaje Mixamo...');
      const loader = new FBXLoader();

      // 1. Carga prioritaria en paralelo para empezar a jugar enseguida
      const [baseModel, idleObj, crouchObj, kickObj] = await Promise.all([
        loader.loadAsync(fbxCfg.model),
        fbxCfg.idle ? loader.loadAsync(fbxCfg.idle).catch(() => null) : Promise.resolve(null),
        fbxCfg.crouch ? loader.loadAsync(fbxCfg.crouch).catch(() => null) : Promise.resolve(null),
        fbxCfg.kick ? loader.loadAsync(fbxCfg.kick).catch(() => null) : Promise.resolve(null),
      ]);

      await this._installMixamoModel(baseModel, 'Mixamo (reposo / caminar / chutar / manejo / bailar / prender)');
      this.baseModel = baseModel;
      this._cacheFootBones(baseModel);

      this.mixer = new THREE.AnimationMixer(baseModel);
      this.mixer.addEventListener('finished', (ev) => this._handleMixerFinished(ev));

      this.actions = {};
      this.clips = {};
      this.danceActions = [];
      this.currentAction = null;
      this.hasRealIdle = false;

      // Caminar (incluida en el FBX base)
      if (baseModel.animations?.length > 0) {
        const walkClip = this._prepareClipForModel(baseModel.animations[0], baseModel);
        walkClip.name = 'walk';
        this._registerClip('walk', walkClip);
      }

      // Reposo real (reposo.fbx)
      if (idleObj?.animations?.length > 0) {
        const idleClip = this._prepareClipForModel(idleObj.animations[0], baseModel);
        idleClip.name = 'reposo';
        this._registerClip('idle', idleClip);
        this.hasRealIdle = true;
        this._disposeObject(idleObj);
      }

      // Prender (crouch)
      if (crouchObj?.animations?.length > 0) {
        const crouchClip = this._prepareClipForModel(crouchObj.animations[0], baseModel);
        crouchClip.name = 'prender';
        this._registerClip('crouch', crouchClip);
        this._disposeObject(crouchObj);
      }

      // Chutar (kick)
      if (kickObj?.animations?.length > 0) {
        const kickClip = this._prepareClipForModel(kickObj.animations[0], baseModel);
        kickClip.name = 'chutar';
        this._registerClip('kick', kickClip);
        this._disposeObject(kickObj);
      }

      // Respaldo de pose de espera solo si reposo.fbx no estuviera disponible
      if (!this.clips.idle) {
        const src = this.clips.crouch || this.clips.walk;
        if (src) {
          this._registerClip('idle', this._buildIdlePoseClip(src));
        }
      }

      this.setState(this.state, true);
      if (onStatus) onStatus('Personaje Mixamo listo');

      // 2. Carga en segundo plano de levantar, toques, bailar, bailar1, bailar2
      this._loadExtraAnimationsInBackground(loader, fbxCfg, onStatus);
      return true;
    } catch (err) {
      console.warn('No se pudieron cargar los FBX de assets/models/:', err);
      if (onStatus) onStatus('Activo: Avatar 3D integrado');
      return false;
    }
  }

  _cacheFootBones(model) {
    this.leftFootBone = null;
    this.rightFootBone = null;
    let lFootFallback = null;
    let rFootFallback = null;
    model.traverse((obj) => {
      if (!obj.name) return;
      const n = obj.name.toLowerCase();
      if (n.includes('lefttoebase')) this.leftFootBone = obj;
      else if (n.includes('righttoebase')) this.rightFootBone = obj;
      else if (n.includes('leftfoot')) lFootFallback = obj;
      else if (n.includes('rightfoot')) rFootFallback = obj;
    });
    if (!this.leftFootBone) this.leftFootBone = lFootFallback;
    if (!this.rightFootBone) this.rightFootBone = rFootFallback;
  }

  getFootWorldPositions() {
    if (!this.leftFootBone && !this.rightFootBone) return null;
    const result = {};
    if (this.leftFootBone) {
      this.leftFootBone.getWorldPosition(this._tmpLeftFoot);
      result.left = this._tmpLeftFoot;
    }
    if (this.rightFootBone) {
      this.rightFootBone.getWorldPosition(this._tmpRightFoot);
      result.right = this._tmpRightFoot;
    }
    return result;
  }

  async _loadExtraAnimationsInBackground(loader, fbxCfg, onStatus) {
    const allDances = fbxCfg.dances || [];

    const loadSingleClip = async (url, key, label) => {
      if (!url) return;
      try {
        const obj = await loader.loadAsync(url);
        if (!obj?.animations?.length || !this.baseModel || !this.mixer) return;
        const clip = this._prepareClipForModel(obj.animations[0], this.baseModel);
        clip.name = label;
        this._registerClip(key, clip);
        this._disposeObject(obj);
        console.info(`Animación cargada: ${label} (${clip.duration.toFixed(2)}s)`);
      } catch (err) {
        console.warn('Error cargando animación:', url, err);
      }
    };

    const loadDance = async (url, idx) => {
      try {
        const obj = await loader.loadAsync(url);
        if (!obj?.animations?.length || !this.baseModel || !this.mixer) return;
        const clip = this._prepareClipForModel(obj.animations[0], this.baseModel);
        clip.name = idx === 0 ? 'bailar' : `bailar${idx}`;
        const act = this.mixer.clipAction(clip);
        this.danceActions[idx] = act;
        if (!this.actions.dance) this.actions.dance = act;
        this._disposeObject(obj);
        console.info(`Baile cargado: ${clip.name} (${clip.duration.toFixed(2)}s)`);
      } catch (err) {
        console.warn('Error cargando baile:', url, err);
      }
    };

    await Promise.all([
      loadSingleClip(fbxCfg.lift, 'lift', 'levantar'),
      loadSingleClip(fbxCfg.juggle, 'juggle', 'toques'),
      ...allDances.map((u, i) => loadDance(u, i)),
    ]);

    // Compactar por si alguno fallara
    this.danceActions = this.danceActions.filter(Boolean);
    if (onStatus) {
      this.mixamoLabel = `Mixamo (${this.danceActions.length} bailes, manejo, chutar, reposo)`;
      onStatus('Activo: ' + this.mixamoLabel);
    }
  }

  async loadGLBUrl(url, label = 'Mixamo GLB') {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;
    await this._installMixamoModel(model, label);
    this.baseModel = model;

    this.mixer = new THREE.AnimationMixer(model);
    this.mixer.addEventListener('finished', (ev) => this._handleMixerFinished(ev));
    this.actions = {};
    this.clips = {};
    this.danceActions = [];
    this.jumpActions = [];
    this.currentAction = null;

    gltf.animations.forEach((clip) => {
      const cleaned = this._prepareClipForModel(clip, model);
      const name = cleaned.name.toLowerCase();
      if (name.includes('idle') || name.includes('espera')) {
        this._registerClip('idle', cleaned);
      } else if (name.includes('walk') || name.includes('caminar') || name.includes('run')) {
        this._registerClip('walk', cleaned);
      } else if (name.includes('dance') || name.includes('bail')) {
        const act = this.mixer.clipAction(cleaned);
        this.danceActions.push(act);
        if (!this.actions.dance) this.actions.dance = act;
      } else if (name.includes('jump') || name.includes('salt')) {
        const act = this.mixer.clipAction(cleaned);
        this.jumpActions.push(act);
        if (!this.actions.jump) this.actions.jump = act;
      } else if (name.includes('crouch') || name.includes('prender') || name.includes('agach')) {
        this._registerClip('crouch', cleaned);
      } else if (!this.clips.idle) {
        this._registerClip('idle', cleaned);
      }
    });

    if (!this.clips.idle && (this.clips.crouch || this.clips.walk)) {
      this._registerClip('idle', this._buildIdlePoseClip(this.clips.crouch || this.clips.walk));
    }

    this.setState(this.state, true);
    return true;
  }

  async loadFBXUrls(modelUrl, animUrls = {}, label = 'Mixamo FBX') {
    const loader = new FBXLoader();
    const entries = Object.entries(animUrls).filter(([, u]) => Boolean(u));
    const [baseModel, ...extraObjs] = await Promise.all([
      loader.loadAsync(modelUrl),
      ...entries.map(([, u]) => loader.loadAsync(u).catch(() => null)),
    ]);

    await this._installMixamoModel(baseModel, label);
    this.baseModel = baseModel;

    this.mixer = new THREE.AnimationMixer(baseModel);
    this.mixer.addEventListener('finished', (ev) => this._handleMixerFinished(ev));
    this.actions = {};
    this.clips = {};
    this.danceActions = [];
    this.jumpActions = [];
    this.currentAction = null;

    if (baseModel.animations?.length > 0) {
      const clip = this._prepareClipForModel(baseModel.animations[0], baseModel);
      this._registerClip('walk', clip);
    }

    entries.forEach(([stateName], idx) => {
      const obj = extraObjs[idx];
      if (!obj?.animations?.length) return;
      const clip = this._prepareClipForModel(obj.animations[0], baseModel);
      if (stateName === 'dance') {
        const act = this.mixer.clipAction(clip);
        this.danceActions.push(act);
        this.actions.dance = act;
      } else if (stateName === 'jump') {
        const act = this.mixer.clipAction(clip);
        this.jumpActions.push(act);
        this.actions.jump = act;
      } else {
        this._registerClip(stateName, clip);
      }
      this._disposeObject(obj);
    });

    if (!this.clips.idle) {
      const src = this.clips.crouch || this.clips.walk;
      if (src) this._registerClip('idle', this._buildIdlePoseClip(src));
    }

    this.setState(this.state, true);
    return true;
  }

  _registerClip(key, clip) {
    this.clips[key] = clip;
    this.actions[key] = this.mixer.clipAction(clip);
  }

  _prepareClipForModel(rawClip, model) {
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

      // Bloqueo in-place en X/Z del hueso raíz Hips (preserva altura Y para saltos, bailes y agacharse)
      const lowerNode = nodeName.toLowerCase();
      if (prop === '.position' && (lowerNode.endsWith('hips') || lowerNode === 'root')) {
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

  _buildIdlePoseClip(sourceClip) {
    const tracks = [];
    for (const tr of sourceClip.tracks) {
      const itemSize = tr.getValueSize();
      if (!tr.values || tr.values.length < itemSize) continue;
      const v0 = Array.from(tr.values.slice(0, itemSize));
      const values = [...v0, ...v0];
      const times = [0, 1.5];
      if (tr instanceof THREE.QuaternionKeyframeTrack) {
        tracks.push(new THREE.QuaternionKeyframeTrack(tr.name, times, values));
      } else if (tr instanceof THREE.VectorKeyframeTrack) {
        tracks.push(new THREE.VectorKeyframeTrack(tr.name, times, values));
      }
    }
    return new THREE.AnimationClip('idle_generated', 1.5, tracks);
  }

  async _installMixamoModel(model, label) {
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

    let fallbackTex = null;
    const isBuiltInMixamo = label.includes('Mixamo (caminar');
    const texUrl = CONFIG.mixamo?.fbx?.texture;
    if (texUrl && isBuiltInMixamo) {
      const texLoader = new THREE.TextureLoader();
      try {
        fallbackTex = await texLoader.loadAsync(texUrl + '?v=4');
        fallbackTex.colorSpace = THREE.SRGBColorSpace;
        fallbackTex.flipY = true;
        fallbackTex.needsUpdate = true;
      } catch (err) {
        console.warn('No se pudo cargar personaje_tex.jpg:', err);
      }
    }

    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = false;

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
        if (embeddedMap) embeddedMap.colorSpace = THREE.SRGBColorSpace;
        const activeMap = fallbackTex || embeddedMap;
        if (activeMap) {
          return new THREE.MeshBasicMaterial({
            map: activeMap,
            color: 0xf4eee4,
            side: THREE.DoubleSide,
            transparent: false,
            opacity: 1,
            depthWrite: true,
            fog: false,
          });
        }
        return new THREE.MeshStandardMaterial({ color: 0xe6d4be, roughness: 0.75, side: THREE.DoubleSide });
      });

      child.material = Array.isArray(child.material) ? newMats : newMats[0];
    });

    const wrapper = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    wrapper.add(shadow);
    wrapper.add(model);

    if (this.modelContainer) {
      this.root.remove(this.modelContainer);
    }
    this.modelContainer = wrapper;
    this.root.add(wrapper);
    this.isMixamo = true;
    this.mixamoLabel = label;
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
    if (this._prenderMidTimer) {
      clearTimeout(this._prenderMidTimer);
      this._prenderMidTimer = null;
    }
    if (this._kickImpactTimer) {
      clearTimeout(this._kickImpactTimer);
      this._kickImpactTimer = null;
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

  _playAction(targetAction, { loopOnce = false, clampWhenFinished = false, timeScale = 1.0, fade = 0.2, onFinish = null } = {}) {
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
      const clipDur = (targetAction.getClip()?.duration || 1.5) / Math.max(0.1, timeScale);
      // Temporizador de seguridad por si algún navegador omite el evento 'finished'
      this._oneShotFallbackTimer = setTimeout(() => {
        if (this._activeOneShot && this._activeOneShot.action === targetAction) {
          const cb = this._activeOneShot.onFinish;
          this._clearOneShot();
          if (cb) cb();
        }
      }, Math.ceil((clipDur + 0.12) * 1000));
    }
  }

  // Ejecuta levantar.fbx una vez y pasa automáticamente a toques.fbx en bucle
  playLiftThenJuggle({ onEnterJuggle = null } = {}) {
    this.state = 'lift';
    const liftAction = this.actions.lift;
    const juggleAction = this.actions.juggle;

    if (this.isMixamo && liftAction) {
      this._playAction(liftAction, {
        loopOnce: true,
        clampWhenFinished: false,
        timeScale: 1.0,
        fade: 0.14,
        onFinish: () => {
          if (this.state !== 'lift') return;
          this.state = 'juggle';
          if (juggleAction) {
            this._playAction(juggleAction, { loopOnce: false, fade: 0.14 });
          }
          if (onEnterJuggle) onEnterJuggle();
        },
      });
      return true;
    }

    if (this.isMixamo && juggleAction) {
      this.state = 'juggle';
      this._playAction(juggleAction, { loopOnce: false, fade: 0.16 });
      if (onEnterJuggle) onEnterJuggle();
      return true;
    }

    return false;
  }

  // Reproduce el siguiente baile disponible (bailar -> bailar1 -> bailar2 -> bailar)
  playNextDance() {
    this.state = 'dance';
    if (this.isMixamo && this.danceActions.length > 0) {
      this.danceIndex = (this.danceIndex + 1) % this.danceActions.length;
      const action = this.danceActions[this.danceIndex];
      this._playAction(action, { loopOnce: false, fade: 0.22 });
      return { index: this.danceIndex + 1, total: this.danceActions.length };
    }
    return { index: 1, total: 1 };
  }

  // Ejecuta chutar.fbx una sola vez y dispara onImpact justo cuando el pie golpea el balón (~38 %)
  playKickAction({ onImpact = null, onFinish = null } = {}) {
    this.state = 'kick';
    if (this.isMixamo && this.actions.kick) {
      const action = this.actions.kick;
      const clipDur = action.getClip()?.duration || 1.1;
      // Primero iniciamos _playAction (que limpia timers previos) y DESPUÉS programamos el impacto
      this._playAction(action, {
        loopOnce: true,
        clampWhenFinished: false,
        timeScale: 1.0,
        fade: 0.14,
        onFinish,
      });
      if (onImpact) {
        this._kickImpactTimer = setTimeout(() => {
          this._kickImpactTimer = null;
          onImpact();
        }, Math.ceil((clipDur * 0.38) * 1000));
      }
      return;
    }

    // Fallback procedural
    this._clearOneShot();
    if (onImpact) {
      this._kickImpactTimer = setTimeout(() => {
        this._kickImpactTimer = null;
        onImpact();
      }, 220);
    }
    this._oneShotFallbackTimer = setTimeout(() => {
      this._clearOneShot();
      if (onFinish) onFinish();
    }, 620);
  }

  // Ejecuta la animación de prender.fbx completa a velocidad natural y dispara onMidpoint al llegar a la mitad
  playPrenderAction({ onMidpoint = null, onFinish = null } = {}) {
    this.state = 'crouch';
    if (this.isMixamo && this.actions.crouch) {
      const clipDur = this.actions.crouch.getClip()?.duration || 2.5;
      // Primero iniciamos _playAction (que limpia timers previos) y DESPUÉS programamos la mitad
      this._playAction(this.actions.crouch, {
        loopOnce: true,
        clampWhenFinished: true,
        timeScale: 1.0,
        fade: 0.2,
        onFinish,
      });
      if (onMidpoint) {
        this._prenderMidTimer = setTimeout(() => {
          this._prenderMidTimer = null;
          onMidpoint();
        }, Math.ceil((clipDur * 0.5) * 1000));
      }
      return;
    }

    // Fallback procedural
    this._clearOneShot();
    if (onMidpoint) {
      this._prenderMidTimer = setTimeout(() => {
        this._prenderMidTimer = null;
        onMidpoint();
      }, 900);
    }
    this._oneShotFallbackTimer = setTimeout(() => {
      this._clearOneShot();
      if (onFinish) onFinish();
    }, 1800);
  }

  setState(newState, force = false) {
    if (this.state === newState && !force) return;
    this.state = newState;

    if (this.isMixamo && this.mixer) {
      const targetAction =
        newState === 'dance'
          ? (this.danceActions[Math.max(0, this.danceIndex)] || this.actions.dance)
          : newState === 'cheer'
          ? (this.danceActions[0] || this.actions.idle)
          : (this.actions[newState] || this.actions.idle || Object.values(this.actions)[0]);

      if (targetAction && (targetAction !== this.currentAction || force)) {
        this._playAction(targetAction, {
          loopOnce: newState === 'crouch',
          clampWhenFinished: newState === 'crouch',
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
      // Solo aplicamos respiración artificial si no hay reposo.fbx real
      if (this.modelContainer) {
        if (this.state === 'idle' && !this.hasRealIdle) {
          this.modelContainer.scale.y = 1 + Math.sin(this.animTime * 2.1) * 0.01;
        } else if (this.modelContainer.scale.y !== 1) {
          this.modelContainer.scale.y = THREE.MathUtils.lerp(this.modelContainer.scale.y, 1, Math.min(1, dt * 10));
        }
      }
      return;
    }

    // Fallback procedural mínimo mientras descargan los FBX
    const p = this.procedural;
    const t = this.animTime;
    const k = Math.min(1, dt * 10);
    if (this.state === 'walk') {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.94 + Math.abs(Math.sin(t * 8)) * 0.05, k);
      p.leftLeg.hip.rotation.x = Math.sin(t * 8) * 0.55;
      p.rightLeg.hip.rotation.x = -Math.sin(t * 8) * 0.55;
    } else if (this.state === 'kick') {
      p.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(p.rightLeg.hip.rotation.x, -1.15, k);
    } else if (this.state === 'crouch') {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.58, k);
    } else {
      p.hips.position.y = THREE.MathUtils.lerp(p.hips.position.y, 0.94 + Math.sin(t * 2.2) * 0.02, k);
      p.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(p.leftLeg.hip.rotation.x, 0, k);
      p.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(p.rightLeg.hip.rotation.x, 0, k);
    }
  }
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
