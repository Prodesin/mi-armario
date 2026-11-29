# MediaPipe Tasks Vision (copia local)

- `vision_bundle.mjs`, `wasm/vision_wasm_internal.{js,wasm}`: paquete npm `@mediapipe/tasks-vision` 1.2.3, licencia Apache-2.0 (texto en `LICENSE`).
- `magic_touch.tflite`: modelo «Interactive Segmenter · magic touch» (float32) publicado por Google en
  `storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/`, distribuido con MediaPipe (Apache-2.0).

Todo se sirve desde este mismo repo; la app no contacta con ningún servidor externo.

## Modificación local (privacidad)

El paquete original incluye un registrador que envía estadísticas de uso a `odml.pa.googleapis.com`.
En `vision_bundle.mjs` está **desactivado**: el constructor de ese registrador arranca en estado de error (nunca envía) y la URL se ha
sustituido por `about:blank`. Además el service worker bloquea cualquier petición a otros orígenes. Las pruebas comprueban
que no sale ninguna petición fuera del propio sitio.
