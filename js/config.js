// Configuración central de la felicitación interactiva de San Mamés.
// Edita aquí el texto final, los tiempos o las rutas de tu personaje Mixamo.

export const CONFIG = {
  // Mensaje final en el cielo (nota: puedes añadir ?para=Nombre a la URL para personalizarlo)
  greetingText: 'Gabon zoriontsuak !!!',

  // Posiciones en el césped (unidades 3D en metros, cerca de cámara para buen detalle)
  characterStart: { x: -2.0, z: 2.3 },
  ballStart: { x: 0.0, z: 1.55 },
  rocketPos: { x: 2.45, z: 1.9 },

  // Límites caminables del césped
  bounds: {
    minX: -3.7,
    maxX: 3.7,
    minZ: 0.4,
    maxZ: 3.25,
  },

  // Velocidad del personaje y distancias de interacción
  walkSpeed: 2.85,
  ballKickDistance: 1.85,
  ballJuggleDistance: 2.0,
  interactDistance: 2.05,

  // Duración de la secuencia del cohete (después de terminar la animación de prender)
  fuseSeconds: 3.0,
  launchSeconds: 2.6,
  introSeconds: 6.2,

  // Rutas de tu personaje real exportado de Mixamo en assets/models/
  mixamo: {
    glbPath: '',
    fbx: {
      // Base del personaje (malla + textura PBR + esqueleto Mixamo)
      model: './assets/models/caminar.fbx',
      // Animación real de espera cuando el personaje está quieto
      idle: './assets/models/reposo.fbx',
      walk: './assets/models/caminar.fbx',
      crouch: './assets/models/prender.fbx',
      kick: './assets/models/chutar.fbx',
      lift: './assets/models/levantar.fbx',
      juggle: './assets/models/toques.fbx',
      // Varios bailes: el botón Bailar alterna entre bailar, bailar1 y bailar2
      dances: [
        './assets/models/bailar.fbx',
        './assets/models/bailar1.fbx',
        './assets/models/bailar2.fbx',
      ],
      // Textura PBR extraída del FBX para garantizar colores nítidos
      texture: './assets/models/personaje_tex.jpg',
    },
    // Altura objetivo en metros para normalizar el tamaño en el césped
    targetHeight: 1.92,
  },
};

export function isCreatorModeForced() {
  const params = new URLSearchParams(window.location.search);
  return params.get('crear') === '1';
}

export function getRecipientName() {
  const params = new URLSearchParams(window.location.search);
  let raw = params.get('para') || params.get('nombre');
  if (!raw && window.location.pathname.includes('/para=')) {
    raw = window.location.pathname.split('/para=')[1];
  }
  if (!raw && window.location.hash.includes('para=')) {
    raw = window.location.hash.split('para=')[1].split('&')[0];
  }
  // Soporte también para enlaces cortos tipo https://tu-web.com/?Mikel
  if (!raw && window.location.search.length > 1 && !window.location.search.includes('=')) {
    raw = window.location.search.slice(1);
  }
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).replace(/\+/g, ' ').trim().slice(0, 42);
  } catch {
    return raw.trim().slice(0, 42);
  }
}

export function buildShareUrl(name) {
  const clean = (name || '').trim();
  const base = window.location.origin + window.location.pathname;
  if (!clean) return base;
  return `${base}?para=${encodeURIComponent(clean)}`;
}
