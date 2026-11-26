# Mi armario

PWA estática e instalable: el catálogo de tu ropa en el móvil. Para saber qué tienes, dónde está, no comprar repetido y vender lo que sobra en Vinted. Funciona sin conexión.

- Publicación: <https://prodesin.github.io/mi-armario/>
- Apps hermanas: [Mi entrenador](https://prodesin.github.io/mi-entrenador/) · [Mi menú](https://prodesin.github.io/mi-menu/) · [Mi tensión](https://prodesin.github.io/mi-tension/)

## Qué hace

- **Armario**: cuadrícula de prendas con foto, búsqueda de texto libre (sin distinguir tildes ni mayúsculas), filtros (tipo, marca, color, talla, ubicación y estado: en uso / para vender / vendida) y orden por fecha de compra, marca, tipo o precio.
- **Ficha de prenda**: fotos desde la cámara o la fototeca (varias; la primera es la portada), tipo, marca, modelo, referencia, talla, color, tejido, dónde está guardada, precio, fecha, tienda y notas. Duplicar y borrar (con confirmación). Las fotos se reducen en el móvil (≈ 1280 px y miniatura de ≈ 360 px) y se guardan en IndexedDB.
- **¿Lo tengo?**: escribes lo que piensas comprar («pantalón pana negro Carhartt») y te dice si ya tienes algo parecido, ordenado por parecido. Entiende sinónimos (pana = corduroy, vaquero = denim = jeans, forro polar = fleece, cazadora = chaqueta…).
- **Vender**: marca una prenda «para vender» con precio, estado de Vinted y medidas; genera título y descripción listos para copiar (y compartir la foto si el móvil lo permite). Marca como vendida con precio final y fecha; resumen de lo vendido y ganado. No se conecta con Vinted.
- **Quiero**: lista de deseos con prioridad, enlace y precio objetivo; «¿Ya tengo algo así?» y «Lo he comprado» (pasa la prenda al armario con los datos rellenos).
- **Más**: mis tallas (editables; sugiere la talla al apuntar una prenda), estadísticas, copia de seguridad, enlaces y privacidad.

Layout adaptado al iPhone Duo (exterior e interior, vertical y apaisado) y al iPhone normal: rail de navegación a la derecha, 2 columnas en el exterior y, en el interior, cuadrícula de 3–5 columnas con la ficha como panel lateral. Claro y oscuro.

## Instalar en el iPhone

1. Abre <https://prodesin.github.io/mi-armario/> en **Safari**.
2. Toca **Compartir**.
3. Elige **«Añadir a pantalla de inicio»**.

## Copia de seguridad

En **Más → Copia de seguridad**: **Exportar** genera un único JSON con fecha (`mi-armario-AAAA-MM-DD.json`) con **las fotos dentro** (en base64). **Importar** valida el archivo, te enseña cuántas prendas, fotos y deseos trae y te deja elegir entre **fusionar** (añade lo que falte) o **reemplazar**. Guarda la copia fuera del móvil (iCloud Drive, correo…): si Safari borra los datos del sitio, es tu única salvaguarda.

## Privacidad

Todo lo que apuntas se guarda **solo en el dispositivo**: metadatos en `localStorage` (clave `mi-armario:v1`, con versión de esquema) y fotos en IndexedDB. Sin cuentas, servidor, analítica ni rastreadores; sin CDNs ni fuentes externas. Los **datos precargados** (las dos prendas de ejemplo de `js/db.js`) están en este repo **público**; lo que añadas tú no sale del móvil. Las precargadas se siembran una sola vez: si las borras, no reaparecen.

## Estructura

```
index.html, styles.css, manifest.webmanifest, sw.js, .nojekyll
js/main.js      Interfaz: pestañas, rail, panel de ficha (prenda y deseo)
js/db.js        Datos: localStorage + IndexedDB, precarga, reducción de fotos
js/buscar.js    Búsqueda de texto y «¿Ya tengo algo así?» (sinónimos, parecido, mensaje)
js/vinted.js    Título y descripción para Vinted
js/backup.js    Exportar / importar (JSON con fotos)
js/util.js, js/iconos.js
icon-192.png, icon-512.png, apple-touch-icon.png   (tools/make_icons.py)
tools/capturas.py   Capturas en 5 tamaños, claro/oscuro, todas las pestañas
tools/prueba.py     Pruebas funcionales (alta con foto, búsqueda, Vinted, exportar/importar)
```

Sin compilación: JavaScript de navegador (módulos ES). Probar en local: `python3 -m http.server 8781` y abrir <http://localhost:8781/>.
Capturas y pruebas: `/workspace/pwenv/bin/python tools/capturas.py` y `.../tools/prueba.py` (usan perfiles temporales limpios).

**Al publicar, sube `CACHE_VERSION` en `sw.js`** (empieza en `mi-armario-v1`) para que los móviles actualicen la caché. Si añades ficheros JS, inclúyelos en la lista `SHELL`.
