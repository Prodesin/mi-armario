# Mi armario

PWA estática e instalable: tu armario digital con fotos limpias «de tienda» y un estilista que te arma conjuntos con tu propia ropa. Funciona sin conexión.

- Publicación: <https://prodesin.github.io/mi-armario/>
- Apps hermanas: [Mi entrenador](https://prodesin.github.io/mi-entrenador/) · [Mi menú](https://prodesin.github.io/mi-menu/) · [Mi plato](https://prodesin.github.io/mi-plato/) · [Mi salud](https://prodesin.github.io/mi-salud/) · [Mi tensión](https://prodesin.github.io/mi-tension/)

## Qué hace (v3)

Cuatro pestañas en el rail lateral: **Armario · Conjuntos · Calendario · Más**.

- **Armario**: resumen visual (anillo y barras por categoría), cuadrícula de fotos limpias sobre fondo neutro agrupada por categorías (Partes de arriba, Pantalones, Abrigos y cazadoras, Calzado, Accesorios…), búsqueda y filtros por categoría, color, temporada, marca y estado. El botón **+** ofrece **Foto** (cámara o fototeca) y **Buscar por nombre** (en la web).
- **Foto limpia, en el dispositivo**: al añadir una foto se quita el fondo (si es liso —fotos de tienda, fondo uniforme— por relleno desde los bordes; si no, con MediaPipe local; si falla, por color), se recorta la prenda a un PNG con transparencia y se muestra centrada sobre un fondo neutro (claro/oscuro según el tema) con sombra suave. Se puede **retocar con el pincel** (borrar/restaurar con el dedo) y **usar el original**. Recorte y original se guardan en IndexedDB; las fotos se reducen a ≈ 1280 px con miniatura de 360 px.
- **Ficha de prenda**: foto grande y los datos esenciales (marca, modelo, tipo, color, categoría, temporada); lo demás, en secciones plegables: detalles (referencia, material, talla, dónde está), compra (precio, fecha, tienda, enlace), notas, fotos y **Vender en Vinted** (estado, precio, texto listo para copiar; no se conecta con Vinted). Muestra cuándo te la pusiste por última vez («Te la pusiste hace 3 semanas»). Duplicar y borrar con confirmación.
- **Categorización sin IA**: el color dominante se calcula sobre los píxeles del recorte (con nombre en español: negro, azul marino, gris, beige, verde oliva, marrón, blanco, burdeos…); tipo, categoría y temporada se deducen por reglas del nombre, marca, modelo y material (pana, lana, forro polar → otoño-invierno; lino → verano…). Todo editable.
- **Conjuntos**: sugeridos por ocasión (Trabajo, Diario, Cena, Fin de semana, Frío y lluvia) usando solo tu ropa, con reglas de colores que combinan, temporada actual, formalidad por ocasión e impermeabilidad para lluvia, y sin repetir lo último que te pusiste. Cada sugerencia es una tarjeta con las prendas en collage, con **Guardar**, **Otra** y «me lo pongo hoy». Montar a mano por capas (arriba, abajo, abrigo, calzado, accesorio), editar, renombrar, borrar con confirmación; lista de guardados en cuadrícula.
- **Calendario**: semana o mes con qué te pones cada día (un conjunto guardado o prendas sueltas), y «sin ponerte desde hace…» con las prendas que más llevan sin salir.
- **Más**: estadísticas mínimas, la lista **Quiero** (con «¿Ya tengo algo así?» y «Lo he comprado»), mis tallas, IA opcional, servidor de búsqueda, copia de seguridad, apps hermanas y privacidad.

Layout para el iPhone Duo (exterior 466×678 / 678×466 e interior 951×669 / 669×951), iPhone 390×844 y escritorio: rail de navegación a la derecha (a la izquierda si la cámara queda a ese lado al girar), 2–3 columnas de fotos en el exterior y 4–6 en el interior con la ficha o el editor como panel lateral (maestro-detalle). Al plegar o girar no se pierde nada. Claro y oscuro. Táctil ≥ 44 px, campos de 16 px.

## Instalar en el iPhone

1. Abre <https://prodesin.github.io/mi-armario/> en **Safari**.
2. Toca **Compartir**.
3. Elige **«Añadir a pantalla de inicio»**.

## Buscar una prenda por nombre (servidor casero)

Escribes, por ejemplo, «jersey cashemire hombre Uniqlo» (con o sin erratas) y la app muestra **tarjetas con la foto real del producto**, título, marca, color, precio y el chip **Web oficial** cuando viene de la web de la marca. Si el servidor corrige la consulta, una línea dice «Buscando: jersey cachemira hombre uniqlo». Al tocar una tarjeta se elige: si tiene varias fotos o colores puedes **cambiar la foto antes de guardar**; después se descarga, se limpia el fondo y se abre la ficha rellena (nombre, marca, color, material, precio, referencia, foto limpia). Mientras busca se ve «Buscando…» con un indicador.

- **Sin resultados**: «No he encontrado «X». Prueba con marca y modelo.», la sugerencia con la consulta corregida, **Añadir con foto** y **Buscar en la web de &lt;marca&gt;** (enlace externo). «¿Ya tengo algo así?» sigue disponible.
- La búsqueda **no se hace desde el navegador**: pasa por el servidor casero de Jorge (`mis-apps`, `GET /api/mi-armario/buscar` y `/imagen`), que normaliza la consulta, prioriza la web oficial de la marca (adaptador propio para Uniqlo), completa con buscadores sin clave, lee los datos de producto de las páginas y descarta lo que no es lo pedido. Detalles en el README de `mis-apps`.
- **Qué se envía**: solo el texto que escribes, a tu servidor (que lo usa para buscar). Ni prendas, ni fotos, ni claves.
- La URL del servidor se cambia en **Más → Búsqueda en la web** (por defecto `https://air-prodesin.tail7b1127.ts.net:8445`, solo accesible dentro de tu tailnet). Fuera de casa sin Tailscale sale «Conecta Tailscale para buscar en la web» y se puede seguir añadiendo con foto: la búsqueda nunca bloquea la app.
- Las dos prendas precargadas (Carhartt Newel Pant, Patagonia Retro-X) no llevan foto en el repositorio (derechos): su ficha ofrece **Buscar foto**.

## IA opcional (con tu propia clave)

Sin IA todo funciona con reglas. Si quieres, en **Más → Inteligencia artificial** activas la IA y pegas **tu clave** de Claude (Anthropic, modelo Haiku) o de Gemini (Flash / Flash-Lite), igual que en Mi plato; el modelo se elige de la lista que devuelve la API.

- La clave se guarda **solo en este dispositivo** (`localStorage`, clave `mi-armario:secretos`): no está en el repositorio, no va a ningún servidor propio y **no entra en la copia de seguridad**.
- **Qué se envía**: al añadir una prenda, su miniatura (≈ 360 px) a tu proveedor para pedir tipo, categoría, color, temporada, material y estilo; en Conjuntos, **solo metadatos** (tipo, categoría, color, temporada, material, estilo; sin fotos ni nombres) para proponer conjuntos, y se descarta cualquier conjunto que use ids que no existan. La llamada va directa del navegador al proveedor (Claude con la cabecera `anthropic-dangerous-direct-browser-access`).

## Copia de seguridad

En **Más → Copia de seguridad**: **Exportar** genera un único JSON con fecha (`mi-armario-AAAA-MM-DD.json`, esquema 3) con **las fotos dentro** (base64): prendas, fotos originales y recortes, conjuntos, calendario, categorías, ajustes (sin la clave), Quiero, tallas y también lo antiguo del Probador (looks, medidas, recortes y fotos de cuerpo). **Importar** valida el archivo y deja elegir **fusionar** (añade lo que falte; lo que ya tienes no se toca) o **reemplazar**. Se siguen importando las copias de la v1 y la v2. Guarda la copia fuera del móvil (iCloud Drive, correo…): si Safari borra los datos del sitio, es tu única salvaguarda.

## Migración desde la v2

Los datos de la v2 (misma dirección: `localStorage` `mi-armario:v1` e IndexedDB `mi-armario`) se conservan: la migración es **aditiva**. IndexedDB pasa a la versión 3 solo para añadir el almacén `limpias`; no se borra ni se renombra ningún almacén, clave ni campo (los campos desconocidos de cada prenda se preservan). Los looks, medidas, comprobaciones y fotos del antiguo Probador siguen guardados y entran en la copia de seguridad aunque ya no haya pantalla para ellos; los recortes que hizo la v2 se usan como foto limpia de esa prenda. La precarga se siembra una sola vez y no reaparece si se borra.

## Privacidad

Todo lo que apuntas se guarda **solo en el dispositivo**: metadatos en `localStorage` (clave `mi-armario:v1`, con versión de esquema) y fotos en IndexedDB. Sin cuentas, analítica ni rastreadores; sin CDNs ni fuentes externas en tiempo de ejecución (MediaPipe va en `vendor/`). Lo único que sale: el texto de la búsqueda (a tu servidor casero) y, si activas la IA con tu clave, lo indicado arriba. El service worker bloquea cualquier otra petición a otros orígenes y **nunca cachea** las llamadas al servidor casero ni a la IA. Los **datos precargados** (las dos prendas de ejemplo de `js/db.js`) están en este repo **público**; lo que añadas tú no sale del móvil.

## Librería de recorte (MediaPipe)

El recorte inteligente usa **MediaPipe Tasks Vision 1.2.3** (Apache-2.0) con el modelo «magic touch», copiados en `vendor/mediapipe/` (≈ 21 MB; licencia y avisos en `vendor/mediapipe/LICENSE` y `NOTICE.md`). Solo se carga cuando una foto no tiene fondo liso o al tocar la prenda en el retoque, y **no se precachea**: el service worker lo guarda la primera vez. El registrador de estadísticas del paquete está **desactivado**. Si no carga, queda el recorte por color y el pincel.

## Estructura

```
index.html, styles.css, manifest.webmanifest, sw.js, .nojekyll
js/main.js       Arranque, rail y pestañas
js/ui.js         Panel lateral, imagen de producto, collage, anillo, chips
js/armario.js    Pestaña Armario (resumen, filtros, cuadrícula, menú «+»)
js/ficha.js      Ficha de prenda y alta por foto / por web
js/buscaweb.js   Hoja de búsqueda en la web
js/conjuntos.js  Conjuntos sugeridos, montaje a mano, guardados
js/calendario.js Calendario semana/mes y «sin ponerte desde hace»
js/mas.js        Más: tallas, IA, servidor, Quiero, copia, apps, privacidad
js/db.js         Datos: localStorage + IndexedDB (v3), precarga, migración aditiva
js/limpia.js     Foto limpia: fondo liso / MediaPipe / color, recorte, color dominante
js/colores.js    Color dominante y nombres en español
js/reglas.js     Categorías, temporada, formalidad, armonía de color y sugerencia de conjuntos
js/ia.js         Claude y Gemini con clave propia
js/web.js        Cliente de la búsqueda (servidor casero)
js/recorte.js    Editor de recorte (MediaPipe local, por color, borrador/pincel)
js/buscar.js     Búsqueda de texto y «¿Ya tengo algo así?» (sinónimos, parecido)
js/vinted.js, js/backup.js, js/util.js, js/iconos.js
vendor/mediapipe/  Librería y modelo locales (Apache-2.0)
tools/prueba.py    Pruebas (migración desde la v2, alta con foto, filtros, conjuntos, calendario, búsqueda web local, IA simulada, copias, 6 tamaños × claro/oscuro)
tools/capturas.py  Capturas v3 en 6 tamaños, claro/oscuro, todas las pantallas
tools/capturas_busqueda.py  Capturas v3.2 de la búsqueda (Uniqlo, color/foto, «Sin verificar», web bloqueada, vacío) en oscuro, 390×844 y 951×669
tools/comun.py     Servidores de prueba (estático y mis-apps con fuentes simuladas) e imágenes PIL
```

Sin compilación: JavaScript de navegador (módulos ES).

## Probar y publicar

```
/workspace/pwenv/bin/python tools/prueba.py            # todo (≈ 6 min); --rapido para 2 tamaños
/workspace/pwenv/bin/python tools/capturas.py          # capturas en /workspace/mi-armario-capturas/
python3 -m http.server 8781                            # servir en local: http://localhost:8781/
```

Las pruebas usan perfiles temporales y un servidor mis-apps local (`/workspace/mis-apps`) con fuentes simuladas; no tocan la red ni los datos reales.

Publicación: GitHub Pages (rama `main`, raíz). **Al publicar, sube `CACHE_VERSION` en `sw.js`** (ahora `mi-armario-v3-2`) para que los móviles actualicen la caché, y si añades ficheros JS, inclúyelos en la lista `SHELL`. Para que la búsqueda funcione, el servidor de `mis-apps` tiene que estar al día (rutas `/api/mi-armario/*`) y publicado en el tailnet.
