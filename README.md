# Felicitación Navideña Interactiva · Hamar Climatización

App web móvil en formato horizontal construida con **Three.js**, **Web Audio API** y un motor de partículas de agua y géiser.

## Secuencia del juego
1. **Pantalla inicial en vertical:** muestra la animación **«Gira el móvil»** para colocar el teléfono en horizontal.
2. **Pantalla de inicio:** muestra el logo oficial de **Hamar Climatización** sobre una plaza navideña nocturna de Bilbao, con modo creador (`?para=Nombre` y botón de **WhatsApp**).
3. **Juego en la plaza:**
   - **Izquierda:** fontanero de **Hamar Climatización** (con tus 5 archivos FBX de Mixamo y textura con el logo en el buzo).
   - **Centro:** llave de agua brillante sobre el suelo.
   - **Derecha:** tubería principal con brida, tubería de cobre y manómetro animado.
   - **Joystick táctil** a la izquierda (o `WASD`/flechas en PC) para caminar.
   - **Tres botones multitáctiles a la derecha:**
     - **Trabajar** (tecla `T`): alterna entre `trabajo1.fbx` y `trabajo2.fbx`.
     - **Coger** (tecla `E`): se agacha (`kneeling_idle.fbx`), recoge la llave del suelo y la lleva en la mano (**Llave en mano**).
     - **Colocar** (tecla `Espacio`): coloca la llave en la tubería (`trabajo1.fbx` → `trabajo2.fbx`) mientras sube la barra de **PRESIÓN** y la aguja del manómetro.
4. **Géiser y final de agua:** un chorro de agua a presión sale disparado hacia arriba en modo géiser sobre la ría de Bilbao, formando primero el logo de **Hamar Climatización** con gotas de agua y después **«Gabon Zoriontsuak!!»** (y el nombre personalizado si se indicó) en letras esculpidas con formas de agua líquida y gotitas cayendo.

## Modelos 3D incluidos (`assets/models/`)
- `walking.fbx` — modelo base + animación **Caminar**.
- `neutral_idle.fbx` — espera natural (**Idle**).
- `kneeling_idle.fbx` — agacharse / coger la llave del suelo.
- `trabajo1.fbx` y `trabajo2.fbx` — animaciones de trabajo y montaje en la tubería.
- `fontanero_tex.jpg` — textura PBR extraída del FBX con el uniforme y el logo Hamar.

## Personalizar y compartir por WhatsApp
- Abre la web sin parámetros para escribir un nombre, probarlo con **Ver preview** y enviarlo por **WhatsApp** (`https://tu-dominio.com/?para=Nombre`).
- Para cambiar el mensaje principal, edita `greetingText` en `js/config.js`.

## Publicar gratis en móvil
Sube la carpeta `felicitacion-hamar/` a **Netlify Drop**, **Vercel** o **GitHub Pages** (incluye `_redirects`, `vercel.json` y `manifest.json`).
