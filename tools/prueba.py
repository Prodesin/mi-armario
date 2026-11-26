#!/usr/bin/env python3
"""Pruebas funcionales de «Mi armario» con Chrome headless (perfil limpio, nada se toca fuera del contexto temporal).
Uso: /workspace/pwenv/bin/python tools/prueba.py"""
import os, subprocess, sys, time, tempfile, json
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
import socket
with socket.socket() as _s:
    _s.bind(("127.0.0.1", 0)); PORT = _s.getsockname()[1]
fallos = []
def ok(c, msg):
    print(("OK   " if c else "FALLA ") + msg)
    if not c: fallos.append(msg)

tmp = tempfile.mkdtemp(prefix="armario-t-"); foto = os.path.join(tmp, "p.jpg")
im = Image.new("RGB", (3000, 2000), (40, 120, 90)); ImageDraw.Draw(im).ellipse((800, 400, 2200, 1600), fill=(250, 220, 80)); im.save(foto, "JPEG")
srv = subprocess.Popen(["python3", "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = br.new_context(viewport={"width": 466, "height": 678}, accept_downloads=True, permissions=["clipboard-read", "clipboard-write"], service_workers="block")
        pg = ctx.new_page(); errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        url = f"http://127.0.0.1:{PORT}/index.html"; pg.goto(url); pg.wait_for_selector(".tile")
        ok(pg.locator(".tile").count() == 2, "precarga: 2 prendas")
        pg.reload(); pg.wait_for_selector(".tile"); ok(pg.locator(".tile").count() == 2, "recarga no duplica la precarga")
        # borrar una precargada: no reaparece
        pg.click(".tile >> nth=0"); pg.click("#panel >> text=Borrar"); pg.click("dialog button:has-text('Borrar')"); pg.wait_for_timeout(300)
        pg.reload(); pg.wait_for_selector(".tile"); ok(pg.locator(".tile").count() == 1, "precarga borrada no reaparece")
        # restaurar vía importación luego; ahora alta con foto
        pg.click("[data-accion=nueva]"); pg.fill("#panel input[list=dl-tipo]", "pantalón")
        ok(pg.input_value("#panel input[placeholder='Ej. W33, XL']") == "W33", "sugiere talla W33 para pantalón")
        pg.fill("#panel input[list=dl-marca]", "Momotaro"); pg.fill("#panel input[placeholder='Nombre del modelo']", "0705 vaquero")
        pg.set_input_files("#panel input[type=file]", foto); pg.wait_for_selector("#panel .foto img")
        pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden")
        pg.reload(); pg.wait_for_selector(".tile img")
        ok(pg.locator(".tile img").count() == 1 and pg.evaluate("document.querySelector('.tile img').naturalWidth") > 0, "foto persiste tras recargar (IndexedDB)")
        dims = pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});
          const get=(s)=>new Promise(r=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});
          const out=[];for(const s of ['fotos','minis']){const [f]=await get(s);const b=await createImageBitmap(new Blob([f.buf],{type:f.type}));out.push(Math.max(b.width,b.height))}return out}""")
        ok(dims == [1280, 360], f"foto reducida a 1280 y miniatura 360 ({dims})")
        ok("mi-armario:v1" in pg.evaluate("Object.keys(localStorage)") and "base64" not in pg.evaluate("localStorage.getItem('mi-armario:v1')"), "metadatos en localStorage sin fotos")
        # ¿Lo tengo?  (la precarga del Carhartt sigue)
        pg.click("[data-tab=lotengo]"); pg.fill("#q-lotengo", "pantalón pana negro"); pg.wait_for_timeout(200)
        t = pg.inner_text("[data-resultado]"); print("   ", t)
        ok("Ya tienes" in t and "pana negro" in t and "Carhartt" in pg.inner_text("#tab-lotengo"), "«pantalón pana negro» encuentra el Carhartt")
        pg.fill("#q-lotengo", "camiseta blanca"); pg.wait_for_timeout(200); ok("No tienes nada parecido" in pg.inner_text("[data-resultado]"), "mensaje de «nada parecido»")
        # Vinted
        pg.click("[data-tab=vender]"); pg.select_option("#tab-vender select", label="Momotaro 0705 vaquero · W33"); pg.click("[data-accion=poner-venta]"); pg.wait_for_selector("#sec-vinted")
        pg.click("#panel button:has-text('Muy bueno')") if False else None
        pg.fill("#panel input[placeholder='Ej. me queda grande']", "me queda grande")
        pg.click("[data-accion=copiar-descripcion]"); pg.wait_for_timeout(300)
        cb = pg.evaluate("navigator.clipboard.readText()"); print("   ---\n" + cb + "\n   ---")
        ok("Vendo" in cb and "Momotaro" in cb and "Estado: muy bueno, con muy poco uso." in cb and "me queda grande" in cb, "descripción de Vinted copiada")
        pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden")
        pg.click("[data-accion=vendida]"); pg.wait_for_selector("#sec-vinted"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden")
        # Quiero → comprado
        pg.click("[data-tab=quiero]"); pg.click("[data-accion=nuevo-deseo]"); pg.fill("#panel input[list=dl-tipo]", "forro polar"); pg.fill("#panel input[list=dl-marca]", "Patagonia")
        pg.click("#panel [data-accion=lo-tengo]"); pg.wait_for_selector("#panel [data-resultado]"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden")
        ok(pg.locator("#tab-quiero .item").count() == 1, "deseo guardado")
        pg.click("#tab-quiero >> text=Lo he comprado"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden"); pg.wait_for_timeout(200)
        ok(pg.locator("#tab-quiero .item").count() == 0, "«Lo he comprado» pasa al armario")
        # Exportar / importar de ida y vuelta
        pg.click("[data-tab=mas]")
        with pg.expect_download() as dl: pg.click("[data-accion=exportar]")
        ruta = os.path.join(tmp, "copia.json"); dl.value.save_as(ruta); j = json.load(open(ruta))
        ok(j["app"] == "mi-armario" and len(j["fotos"]) == 1 and len(j["datos"]["prendas"]) == 3, f"copia: {len(j['datos']['prendas'])} prendas, {len(j['fotos'])} foto(s)")
        # perfil nuevo → importar
        ctx2 = br.new_context(viewport={"width": 466, "height": 678}, service_workers="block"); p2 = ctx2.new_page(); e2 = []
        p2.on("pageerror", lambda e: e2.append(str(e))); p2.goto(url); p2.wait_for_selector(".tile"); p2.click("[data-tab=mas]")
        p2.set_input_files("#file-import", ruta); p2.wait_for_selector("dialog"); print("   ", p2.inner_text("dialog").replace("\n", " | "))
        p2.click("dialog button:has-text('Reemplazar')"); p2.wait_for_timeout(800); p2.click("[data-tab=armario]"); p2.reload(); p2.wait_for_selector(".tile")
        ok(p2.locator(".tile").count() == 3, "importar reemplaza: 3 prendas")
        ok(p2.locator(".tile img").count() == 1 and p2.evaluate("document.querySelector('.tile img').naturalWidth") > 0, "la foto vuelve con la importación")
        p2.click("[data-tab=mas]"); p2.set_input_files("#file-import", ruta); p2.wait_for_selector("dialog"); p2.click("dialog button:has-text('Fusionar')"); p2.wait_for_timeout(500)
        p2.click("[data-tab=armario]"); ok(p2.locator(".tile").count() == 3, "fusionar no duplica")
        p2.click("[data-tab=mas]"); bad = os.path.join(tmp, "mal.json"); open(bad, "w").write('{"app":"otra"}'); p2.set_input_files("#file-import", bad); p2.wait_for_timeout(400)
        ok("no es una copia" in p2.inner_text("#tab-mas"), "importación inválida rechazada")
        ok(not e2, f"sin errores en perfil 2 {e2}")
        ok(not errs, f"sin errores de consola {errs}")
        br.close()
finally:
    srv.terminate()
print("\nTODO OK" if not fallos else f"\n{len(fallos)} fallos")
sys.exit(1 if fallos else 0)
