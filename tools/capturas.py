#!/usr/bin/env python3
"""Capturas de «Mi armario» en los 5 tamaños, claro/oscuro y todas las pestañas.
Uso: /workspace/pwenv/bin/python tools/capturas.py [salida]   (por defecto /workspace/mi-armario-capturas/)
Cada captura usa un perfil limpio (contexto nuevo: solo la precarga). Dentro del perfil temporal se crea una
prenda de prueba con foto (imagen generada con PIL) para ver la cuadrícula con foto; no toca la app real.
Incluye el Probador (montaje, looks, comparar y «¿Me vale?»), siempre en el perfil temporal. También comprueba que no haya errores de consola ni desbordes horizontales."""
import io, os, subprocess, sys, time, socket, tempfile
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else "/workspace/mi-armario-capturas"
TAMANOS = {"duo-ext-vertical": (466, 678), "duo-ext-horizontal": (678, 466), "duo-int-apaisado": (951, 669),
           "duo-int-vertical": (669, 951), "iphone-390": (390, 844)}
# Medidas de EJEMPLO inventadas (no son de nadie); se cargan con el import por fragmento #medidas=…
MEDIDAS_EJEMPLO = "fecha:2026-01-15,pecho:100,cintura:96,abdomen:94,cadera:98,cuello:39,hombros:112,altura:178,peso:80"
PESTANAS = ["armario", "probador", "lotengo", "vender", "quiero", "mas"]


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


def fotos_probador(dir_):
    """Imágenes sintéticas (PIL) para el probador: silueta de cuerpo entero y prendas de color sobre fondo liso."""
    r = {}
    im = Image.new("RGB", (800, 1400), (222, 226, 232)); d = ImageDraw.Draw(im)
    d.ellipse((330, 90, 470, 250), fill=(222, 178, 150)); d.rectangle((365, 250, 435, 300), fill=(222, 178, 150))
    d.rounded_rectangle((250, 300, 550, 780), 40, fill=(120, 130, 150)); d.rectangle((210, 310, 255, 700), fill=(120, 130, 150)); d.rectangle((545, 310, 590, 700), fill=(120, 130, 150))
    d.rectangle((270, 780, 395, 1280), fill=(70, 80, 110)); d.rectangle((405, 780, 530, 1280), fill=(70, 80, 110)); r["cuerpo"] = os.path.join(dir_, "cuerpo.jpg"); im.save(r["cuerpo"])
    im = Image.new("RGB", (1200, 1000), (235, 230, 215)); d = ImageDraw.Draw(im)
    d.rectangle((350, 150, 850, 900), fill=(40, 70, 140)); d.rectangle((150, 170, 350, 700), fill=(40, 70, 140)); d.rectangle((850, 170, 1050, 700), fill=(40, 70, 140)); r["chaqueta"] = os.path.join(dir_, "chaqueta.jpg"); im.save(r["chaqueta"])
    im = Image.new("RGB", (800, 1200), (245, 245, 245)); d = ImageDraw.Draw(im)
    d.rectangle((200, 100, 600, 450), fill=(35, 35, 55)); d.rectangle((200, 450, 390, 1100), fill=(35, 35, 55)); d.rectangle((410, 450, 600, 1100), fill=(35, 35, 55)); r["pantalon"] = os.path.join(dir_, "pantalon.jpg"); im.save(r["pantalon"])
    return r


def prepara_probador(pg, f):
    """En el perfil temporal: 2 prendas más, foto de cuerpo, 3 capas con fondo quitado y 2 looks guardados."""
    for tipo, marca, ruta in (("pantalón", "Carhartt WIP", f["pantalon"]), ("chaqueta", "Patagonia", f["chaqueta"])):
        pg.click("[data-tab=armario]"); pg.click("[data-accion=nueva]"); pg.fill("#panel input[list=dl-tipo]", tipo); pg.fill("#panel input[list=dl-marca]", marca)
        pg.set_input_files("#panel input[type=file]", ruta); pg.wait_for_selector("#panel .foto img"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden"); pg.wait_for_timeout(250)
    pg.click("[data-tab=probador]"); pg.set_input_files("[data-input=cuerpo]", f["cuerpo"]); pg.wait_for_selector(".pb__foto"); pg.wait_for_function("document.querySelector('.pb__lienzo').width>50")
    for capa in ("abajo", "arriba", "abrigo"):
        pg.click(f"[data-capa={capa}] [data-prenda]:not([disabled])"); pg.wait_for_timeout(150)
        if capa != "arriba":  # quita el fondo por color (rápido y sin red)
            pg.click("[data-accion=quitar-fondo]"); pg.wait_for_selector(".editor__lienzo"); pg.click("[data-herr=color]"); pg.wait_for_timeout(400)
            pg.click("[data-accion=guardar-recorte]"); pg.wait_for_selector(".editor", state="detached"); pg.wait_for_timeout(200)
    def guarda(n):
        pg.click("[data-accion=guardar-look]"); pg.fill("dialog input", n); pg.click("dialog button.btn--primary"); pg.wait_for_timeout(250)
    guarda("Look de domingo"); pg.click("[data-accion=quitar-prenda]") if pg.locator("[data-accion=quitar-prenda]").count() else None
    pg.click("[data-accion=vaciar]"); pg.click("[data-capa=abajo] [data-prenda]:not([disabled])"); pg.click("[data-capa=arriba] [data-prenda]:not([disabled])"); guarda("Camisa y pantalón")
    pg.click("[data-accion=vaciar]")
    for capa in ("abajo", "arriba", "abrigo"): pg.click(f"[data-capa={capa}] [data-prenda]:not([disabled])"); pg.wait_for_timeout(120)
    pg.wait_for_timeout(400)


def capturas_probador(pg, nombre, tema, salida, problemas, ancho):
    def foto(sufijo):
        d = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if d > 0: problemas.append(f"desborde {d}px en {nombre}-{tema}-{sufijo}")
        pg.screenshot(path=os.path.join(salida, f"{nombre}-{tema}-{sufijo}.png"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)  # cierra la ficha que dejó abierta la captura anterior
    pg.click("[data-tab=probador]"); pg.click("[data-sub=montaje]"); pg.wait_for_timeout(400); foto("probador")
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pg.wait_for_timeout(200); foto("probador-prendas"); pg.evaluate("window.scrollTo(0,0)")
    pg.click("[data-sub=looks]"); pg.wait_for_selector(".pl__look canvas"); pg.wait_for_timeout(400); foto("look")
    pg.locator("[data-accion=elegir-look]").nth(0).click(); pg.locator("[data-accion=elegir-look]").nth(1).click(); pg.click("[data-accion=comparar]"); pg.wait_for_selector(".pl__cmp-img"); pg.wait_for_timeout(300); foto("comparar")
    pg.click("[data-accion=cerrar-comparar]")
    pg.click("[data-sub=mevale]"); pg.wait_for_timeout(200)
    pg.select_option(".pm select[aria-label='Prenda del armario']", label="Patagonia Men's Classic Retro-X Fleece Jacket · XL"); pg.click("[data-accion=apuntar-medidas]")
    for k, v in (("sisa", "61"), ("largo", "70"), ("hombros", "50"), ("manga", "66")): pg.fill(f"dialog [data-plano={k}]", v)
    pg.check("dialog #chk-ref"); pg.click("dialog button.btn--primary"); pg.wait_for_timeout(250)
    pg.select_option("[data-campo=tipo]", "chaqueta")
    for k, v in (("sisa", "56"), ("largo", "68"), ("hombros", "48"), ("manga", "64")): pg.fill(f"[data-medida-nueva={k}]", v)
    pg.wait_for_timeout(250); pg.locator(".pm__res").scroll_into_view_if_needed(); pg.evaluate("window.scrollBy(0,-120)"); pg.wait_for_timeout(200); foto("mevale")


def main():
    os.makedirs(SALIDA, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="armario-"); foto = os.path.join(tmp, "prueba.jpg"); foto_prueba(foto); fp = fotos_probador(tmp)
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
                    pg.on("console", lambda m, e=errs: e.append(m.text) if m.type == "error" and not m.text.startswith("INFO:") else None)
                    pg.on("pageerror", lambda x, e=errs: e.append(str(x)))
                    pg.goto(f"http://127.0.0.1:{port}/index.html#medidas={MEDIDAS_EJEMPLO}"); pg.wait_for_selector("dialog[open]"); pg.click("dialog button:has-text('Guardar')"); pg.wait_for_selector(".tile")
                    # prenda de prueba con foto, solo en este perfil temporal
                    pg.click("[data-accion=nueva]"); pg.fill("#panel input[list=dl-tipo]", "camisa")
                    pg.fill("#panel input[list=dl-marca]", "Momotaro"); pg.set_input_files("#panel input[type=file]", foto)
                    pg.wait_for_selector("#panel .foto img"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden"); pg.wait_for_selector(".toast:not(.is-show)", state="attached", timeout=6000)
                    prepara_probador(pg, fp)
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
                    capturas_probador(pg, nombre, tema, SALIDA, problemas, w)
                    errs = [x for x in errs if not x.startswith("INFO:")]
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
