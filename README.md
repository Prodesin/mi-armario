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
- **Probador**: sube o haz una o varias fotos tuyas de cuerpo entero (se reducen en el móvil y se guardan en IndexedDB) y pruébate prendas de tu armario por capas (arriba, abajo, abrigo, calzado). Quita el fondo de cada prenda en el dispositivo (tocando la prenda, por color o con borrador y pincel); el recorte se guarda como PNG con transparencia. Gestos: arrastrar (1 dedo), escalar y girar (2 dedos), rueda/tirador con ratón, subir/bajar capa, quitar y restablecer. **Looks**: guarda conjuntos con nombre, ábrelos para editarlos, bórralos y compara dos lado a lado. Es un montaje de fotos para ver combinaciones, no cómo cae la tela.
- **¿Me vale?** (dentro del Probador): tus medidas (empiezan vacías; las rellenas a mano o con un enlace `#medidas=…`, ver abajo), prendas de referencia con medidas en plano y comprobador de una prenda nueva (medidas en plano o contorno de la tabla de la marca) con «justa / bien / holgada» por medida, barras visuales y veredicto general. Para chaquetas, cazadoras, abrigos, chalecos y forro polar exige más holgura (capas debajo). Se pueden guardar las comprobaciones y apuntarlas en Quiero. **A escala real**: calibras tu altura marcando cabeza y pies en la foto y la prenda se escala a sus medidas reales.
- **Más**: mis tallas (editables; sugiere la talla al apuntar una prenda), estadísticas, copia de seguridad, enlaces y privacidad.

Layout adaptado al iPhone Duo (exterior e interior, vertical y apaisado) y al iPhone normal: rail de navegación a la derecha, 2 columnas en el exterior y, en el interior, cuadrícula de 3–5 columnas con la ficha como panel lateral. Claro y oscuro.

## Instalar en el iPhone

1. Abre <https://prodesin.github.io/mi-armario/> en **Safari**.
2. Toca **Compartir**.
3. Elige **«Añadir a pantalla de inicio»**.

## Copia de seguridad

En **Más → Copia de seguridad**: **Exportar** genera un único JSON con fecha (`mi-armario-AAAA-MM-DD.json`) con **las fotos dentro** (en base64), también las del probador, los recortes, looks, medidas y comprobaciones (esquema 2; las copias antiguas se siguen importando). **Importar** valida el archivo, te enseña cuántas prendas, fotos y deseos trae y te deja elegir entre **fusionar** (añade lo que falte) o **reemplazar**. Guarda la copia fuera del móvil (iCloud Drive, correo…): si Safari borra los datos del sitio, es tu única salvaguarda.

## Importar tus medidas con un enlace
Abre la app con un fragmento `#medidas=` seguido de pares `clave:valor` separados por comas, p. ej. `…/index.html#medidas=fecha:2026-01-15,pecho:100,cintura:96,altura:178,peso:80`, o de un JSON codificado con `encodeURIComponent`. Claves: `fecha` (AAAA-MM-DD, opcional), `pecho`, `cintura`, `abdomen`, `cadera`, `cuello`, `hombros`, `altura`, `peso`. Los decimales llevan punto. El fragmento no llega nunca al servidor; la app valida los números (si alguno falla, no guarda nada), pide confirmación («¿Guardar estas medidas?», avisando si sustituyen a las que ya había), las guarda solo en el dispositivo y borra el fragmento de la URL. No hay medidas personales en el código del repositorio.

## Umbrales de «¿Me vale?»

Están en `UMBRALES` (`js/medidas.js`); es lo único que hay que tocar. Holgura = contorno de la prenda (2 × plano o el de la tabla) − tu contorno corporal, en cm. Menos del primer valor = justa; entre los dos = bien; más = holgada.

| Prenda | Justa si < | Holgada si > |
|---|---|---|
| Camiseta / camisa (pecho) | 4 / 6 | 14 / 16 |
| Jersey / sudadera | 8 | 20 |
| Chaqueta, cazadora, abrigo, chaleco, forro polar (pecho; margen para capas) | 16 | 28 |
| Pantalón (cintura; se lleva bajo el ombligo, de ahí los negativos) | −20 | −6 |
| Hombros en plano vs. los tuyos estimados (contorno ÷ 2,35): camisetas / abrigos | −1 / +1 | +4 / +7 |

Con prenda de referencia del mismo tipo manda la diferencia con ella (contorno: justa < −3 cm, holgada > +5 cm; plano: −1,5 / +2,5) y el cuerpo solo la corrige si va muy corta. Largos (largo, manga, tiro, entrepierna, bajo): −2 / +3 cm frente a la referencia; la entrepierna sin referencia se compara con el 45 % de la altura. A escala real usa el largo (en pantalón, tiro + entrepierna) o, si falta, el sisa a sisa (aproximado).

## Librería de recorte (MediaPipe)

El recorte inteligente usa **MediaPipe Tasks Vision 1.2.3** (Apache-2.0) con el modelo «magic touch», copiados en `vendor/mediapipe/` (≈ 21 MB: WASM 14,7 MB, modelo 6,2 MB, JS 0,16 MB; licencia y avisos en `vendor/mediapipe/LICENSE` y `NOTICE.md`). Se carga solo al pulsar «Quitar fondo» y **no se precachea** (es pesado): el service worker lo guarda la primera vez y desde entonces funciona sin conexión. El paquete trae un registrador de estadísticas hacia Google: está **desactivado** en la copia local y el service worker bloquea cualquier petición a otros orígenes. Si no carga, queda «Por color» y el pincel.

## Privacidad

Todo lo que apuntas se guarda **solo en el dispositivo**: metadatos en `localStorage` (clave `mi-armario:v1`, con versión de esquema) y fotos en IndexedDB. Las fotos tuyas del probador, los recortes, los looks y tus medidas corporales siguen la misma regla (IndexedDB / `localStorage`, nada sale del dispositivo; el recorte se calcula en el propio móvil). Sin cuentas, servidor, analítica ni rastreadores; sin CDNs ni fuentes externas. Los **datos precargados** (las dos prendas de ejemplo y las medidas del 27/11/2026 de `js/db.js`) están en este repo **público**; lo que añadas tú no sale del móvil. Las precargadas se siembran una sola vez: si las borras, no reaparecen.

## Estructura

```
index.html, styles.css, manifest.webmanifest, sw.js, .nojekyll
js/main.js      Interfaz: pestañas, rail, panel de ficha (prenda y deseo)
js/db.js        Datos: localStorage + IndexedDB, precarga, reducción de fotos
js/buscar.js    Búsqueda de texto y «¿Ya tengo algo así?» (sinónimos, parecido, mensaje)
js/vinted.js    Título y descripción para Vinted
js/backup.js    Exportar / importar (JSON con fotos)
js/probador.js   Pestaña Probador: montaje, gestos, looks, comparar, ¿Me vale?
js/medidas.js    Lógica de «¿Me vale?» y umbrales
js/recorte.js    Quitar fondo (MediaPipe local, por color, borrador/pincel)
vendor/mediapipe/  Librería y modelo locales (Apache-2.0)
js/util.js, js/iconos.js
icon-192.png, icon-512.png, apple-touch-icon.png   (tools/make_icons.py)
tools/capturas.py   Capturas en 5 tamaños, claro/oscuro, todas las pestañas
tools/prueba.py     Pruebas funcionales (alta con foto, búsqueda, Vinted, exportar/importar)
tools/prueba_probador.py  Pruebas del Probador y ¿Me vale? (gestos, recorte, looks, copia, sin conexión, 5 tamaños)
```

Sin compilación: JavaScript de navegador (módulos ES). Probar en local: `python3 -m http.server 8781` y abrir <http://localhost:8781/>.
Capturas y pruebas: `/workspace/pwenv/bin/python tools/capturas.py` y `.../tools/prueba.py` (usan perfiles temporales limpios).

**Al publicar, sube `CACHE_VERSION` en `sw.js`** (ahora `mi-armario-v2`) para que los móviles actualicen la caché. Si añades ficheros JS, inclúyelos en la lista `SHELL`.
