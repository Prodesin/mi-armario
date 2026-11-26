#!/usr/bin/env python3
"""Capturas de «Mi armario» en los 5 tamaños, claro/oscuro y todas las pestañas.
Uso: /workspace/pwenv/bin/python tools/capturas.py [salida]   (por defecto /workspace/mi-armario-capturas/)
Cada captura usa un perfil limpio (contexto nuevo: solo la precarga). Dentro del perfil temporal se crea una
prenda de prueba con foto (imagen generada con PIL) para ver la cuadrícula con foto; no toca la app real.
También comprueba que no haya errores de consola ni desbordes horizontales."""
import io, os, subprocess, sys, time, socket, tempfile
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else "/workspace/mi-armario-capturas"
TAMANOS = {"duo-ext-vertical": (466, 678), "duo-ext-horizontal": (678, 466), "duo-int-apaisado": (951, 669),
           "duo-int-vertical": (669, 951), "iphone-390": (390, 844)}
PESTANAS = ["armario", "lotengo", "vender", "quiero", "mas"]


def puerto_libre(p=8781):
    while True:
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", p)) != 0:
                return p
        p += 1


def foto_prueba(ruta):
    im = Image.new("RGB", (1600, 1200), (60, 90, 150)); d = ImageDraw.Draw(im)
    for i in range(0, 1600, 80):
        d.rectangle((i, 0, i + 40, 1200), fill=(70 + i % 120, 100, 160))
    d.ellipse((500, 300, 1100, 900), fill=(230, 200, 90)); im.save(ruta, "JPEG")


def main():
    os.makedirs(SALIDA, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="armario-"); foto = os.path.join(tmp, "prueba.jpg"); foto_prueba(foto)
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable if False else "python3", "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); problemas = []
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
            for tema in ("claro", "oscuro"):
                for nombre, (w, h) in TAMANOS.items():
                    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True, color_scheme="dark" if tema == "oscuro" else "light", service_workers="block")
                    pg = ctx.new_page(); errs = []
                    pg.on("console", lambda m, e=errs: e.append(m.text) if m.type == "error" else None)
                    pg.on("pageerror", lambda x, e=errs: e.append(str(x)))
                    pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_selector(".tile")
                    # prenda de prueba con foto, solo en este perfil temporal
                    pg.click("[data-accion=nueva]"); pg.fill("#panel input[list=dl-tipo]", "camisa")
                    pg.fill("#panel input[list=dl-marca]", "Momotaro"); pg.set_input_files("#panel input[type=file]", foto)
                    pg.wait_for_selector("#panel .foto img"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden"); pg.wait_for_selector(".toast:not(.is-show)", state="attached", timeout=6000)
                    for t in PESTANAS:
                        pg.click(f"[data-tab={t}]"); pg.wait_for_timeout(350)
                        if t == "lotengo":
                            pg.fill("#q-lotengo", "pantalón pana negro"); pg.wait_for_timeout(200)
                        ancho = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                        if ancho > 0: problemas.append(f"desborde {ancho}px en {nombre}-{tema}-{t}")
                        pg.screenshot(path=os.path.join(SALIDA, f"{nombre}-{tema}-{t}.png"))
                    # ficha abierta (maestro-detalle en el interior)
                    pg.click("[data-tab=armario]"); pg.click(".tile >> nth=0"); pg.wait_for_timeout(350)
                    if pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") > 0: problemas.append(f"desborde con ficha en {nombre}-{tema}")
                    pg.screenshot(path=os.path.join(SALIDA, f"{nombre}-{tema}-ficha.png"))
                    if errs: problemas.append(f"errores de consola en {nombre}-{tema}: {errs[:3]}")
                    ctx.close()
            br.close()
    finally:
        srv.terminate()
    print("\n".join(problemas) if problemas else "Sin errores de consola ni desbordes.")
    print("Capturas en", SALIDA)
    return 1 if problemas else 0


if __name__ == "__main__":
    sys.exit(main())
