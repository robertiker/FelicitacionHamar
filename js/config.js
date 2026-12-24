// Configuración central de la felicitación interactiva de Hamar Climatización.
// Edita aquí el texto final, las posiciones en la escena o las rutas de los FBX de Mixamo.

export const CONFIG = {
  // Mensaje final formado por agua en el cielo (añade ?para=Nombre a la URL para personalizarlo)
  greetingText: 'Gabon Zoriontsuak!!',
  companyName: 'HAMAR CLIMATIZACIÓN',

  // Posiciones en el patio/plaza (unidades 3D en metros)
  characterStart: { x: -2.25, z: 2.15 },
  valveStart: { x: -0.2, z: 1.85 },
  pipePos: { x: 2.25, z: 1.55 },

  // Límites caminables
  bounds: {
    minX: -3.7,
    maxX: 3.55,
    minZ: 0.45,
    maxZ: 3.25,
  },

  // Velocidad del fontanero y distancias de interacción
  walkSpeed: 2.85,
  valvePickupDistance: 1.65,
  pipeInteractDistance: 1.95,

  // Duración de las secuencias cinematográficas (segundos)
  introSeconds: 4.8,
  pickupSeconds: 1.45,
  installSeconds: 3.2,
  geyserRiseSeconds: 2.9,

  // Personaje fontanero de Hamar Climatización exportado de Mixamo
  mixamo: {
    fbx: {
      // Base del personaje (malla + textura con el logo Hamar + esqueleto Mixamo)
      model: './assets/models/walking.fbx',
      idle: './assets/models/neutral_idle.fbx',
      walk: './assets/models/walking.fbx',
      kneel: '',
      works: [
        './assets/models/trabajo1.fbx',
        './assets/models/trabajo2.fbx',
      ],
      dances: [
        './assets/models/dancing.fbx',
        './assets/models/twist_dance.fbx',
        './assets/models/house_dancing.fbx',
        './assets/models/slide_hip_hop_dance.fbx',
        './assets/models/rumba_dancing.fbx',
      ],
      // Textura PBR extraída del FBX para garantizar el logo Hamar y los colores nítidos
      texture: './assets/models/fontanero_tex.jpg',
    },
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
