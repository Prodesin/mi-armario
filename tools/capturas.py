#!/usr/bin/env python3
"""Capturas de «Mi armario» v3: 6 tamaños × claro/oscuro × pantallas, con perfil limpio (precarga + prendas de prueba creadas con PIL
en el perfil temporal) y la búsqueda web contra un servidor mis-apps local con fuentes simuladas.
Uso: /workspace/pwenv/bin/python tools/capturas.py [salida]  (por defecto /workspace/mi-armario-capturas/)"""
import os, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from comun import *
from playwright.sync_api import sync_playwright

SALIDA = sys.argv[1] if len(sys.argv) > 1 else "/workspace/mi-armario-capturas"
os.makedirs(SALIDA, exist_ok=True)
tmp = tempfile.mkdtemp(prefix="armario-cap-")
PRENDAS = [("camiseta", (235, 235, 232), (62, 62, 66), "camiseta", "Momotaro", "Tee blanca"), ("camiseta", (22, 34, 72), (236, 236, 238), "jersey", "Prueba", "Jersey marino"),
           ("pantalon", (22, 34, 72), (232, 232, 236), "vaquero", "Momotaro", "0705 vaquero"), ("pantalon", (214, 198, 168), (232, 232, 236), "chino", "Prueba", "Chino beige"),
           ("abrigo", (100, 105, 45), (242, 238, 230), "cazadora", "Prueba", "Cazadora oliva"), ("calzado", (110, 70, 40), (232, 232, 236), "zapatillas", "Prueba", "Zapatillas marrones")]
rutas = []
for i, (t, c, f, *_r) in enumerate(PRENDAS):
    rutas.append(guarda_prenda(os.path.join(tmp, f"p{i}.jpg"), t, c, f))
PORT = puerto_libre(); ORIGEN = f"http://127.0.0.1:{PORT}"; URL = ORIGEN + "/index.html"
sirve_estatico(RAIZ, PORT); URL_CASERO, cierra, _ = servidor_casero(ORIGEN)
malos = []

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for nombre, (w, h) in TAMANOS.items():
        for esq in ("light", "dark"):
            ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=esq, service_workers="block"); pg = ctx.new_page(); errs = []
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "TensorFlow" not in m.text else None); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(URL); pg.wait_for_selector(".tile")
            for r, (_t, _c, _f, tipo, marca, modelo) in zip(rutas, PRENDAS):
                pg.click("[data-accion=nueva]"); pg.set_input_files("[data-accion=foto-input]", r); pg.wait_for_selector("#panel [data-zona=foto]:not([data-estado=sin-foto])", timeout=30000)
                pg.fill("#panel input[list=dl-tipo]", tipo); pg.fill("#panel input[list=dl-marca]", marca); pg.fill("#panel input[placeholder='Nombre del modelo']", modelo)
                pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden")
            def foto(pantalla):
                pg.wait_for_function("!document.querySelector('.toast.is-show')", timeout=6000); pg.wait_for_timeout(350); pg.screenshot(path=f"{SALIDA}/v3-{nombre}-{esq}-{pantalla}.png")
                if not pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"): malos.append(f"{nombre}-{esq}-{pantalla}")
            pg.click("[data-tab=armario]"); pg.locator(".tile").last.scroll_into_view_if_needed(); pg.evaluate("window.scrollTo(0,0)"); foto("armario")
            pg.click("[data-accion=filtros]"); foto("armario-filtros"); pg.click("[data-accion=filtros]")
            pg.click(".tile[data-id]:has-text('Tee blanca')"); pg.wait_for_selector("#panel [data-zona=foto] img"); foto("ficha")
            pg.click("#panel summary:has-text('Detalles')"); pg.click("#panel [data-accion=cerrar-panel]")
            pg.click("[data-tab=conjuntos]"); pg.wait_for_selector("[data-sugerencia]"); foto("conjuntos")
            pg.click("[data-sugerencia='0'] [data-accion=guardar-sug]"); pg.click("[data-accion=montar]"); pg.wait_for_selector("#panel .capa__p")
            for capa in ("arriba", "abajo", "calzado"): pg.click(f"#panel [data-capa={capa}] .capa__p >> nth=0")
            foto("conjunto-editor"); pg.click("#panel [data-accion=guardar-conjunto]"); pg.wait_for_selector("#panel", state="hidden")
            pg.click("#tab-conjuntos .seg button[data-v=guardados]"); foto("conjuntos-guardados")
            pg.click("[data-tab=calendario]"); pg.click(".dia.is-hoy"); pg.wait_for_selector("#panel .cjgrid .cj"); pg.click("#panel .cjgrid .cj >> nth=0"); pg.click("#panel [data-accion=guardar-dia]"); pg.wait_for_selector("#panel", state="hidden")
            foto("calendario"); pg.click(".seg button[data-v=mes]"); foto("calendario-mes")
            pg.click("[data-tab=mas]"); foto("mas")
            pg.fill("[data-accion=servidor-url]", URL_CASERO); pg.press("[data-accion=servidor-url]", "Tab")
            pg.click("[data-tab=armario]"); pg.click("[data-accion=nueva]"); foto("anadir")
            pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "Carhartt WIP Newel Pant Corduroy Raven"); pg.press("#q-web", "Enter"); pg.wait_for_selector("[data-accion=elegir-resultado]", timeout=15000)
            pg.wait_for_function("[...document.querySelectorAll('.webcard img')].every(i=>i.complete)", timeout=10000); foto("busqueda-web")
            print(nombre, esq, "ok" if not errs else errs[:2], flush=True)
            if errs: malos.append(f"{nombre}-{esq}: consola {errs[:2]}")
            ctx.close()
    br.close()
cierra()
print("DESBORDES/ERRORES:", malos or "ninguno"); sys.exit(1 if malos else 0)
