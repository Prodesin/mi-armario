#!/usr/bin/env python3
"""Capturas oscuras de la búsqueda por nombre (v3.2): tarjeta de Uniqlo, selección de color/foto, ficha «Sin verificar», web bloqueada y estado vacío, en 390×844 y 951×669.
La búsqueda va contra un servidor mis-apps LOCAL con proveedor simulado (fixtures); sin red.
Uso: /workspace/pwenv/bin/python tools/capturas_busqueda.py [salida]  (por defecto /workspace/mi-armario-capturas/)"""
import os, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from comun import *
from playwright.sync_api import sync_playwright

SALIDA = sys.argv[1] if len(sys.argv) > 1 else "/workspace/mi-armario-capturas"
os.makedirs(SALIDA, exist_ok=True)
PORT = puerto_libre(); ORIGEN = f"http://127.0.0.1:{PORT}"; URL = ORIGEN + "/index.html"
sirve_estatico(RAIZ, PORT); URL_CASERO, cierra, _ = servidor_casero(ORIGEN)
TAM = {"iphone-390": (390, 844), "duo-int-apaisado": (951, 669)}
malos = []

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for nombre, (w, h) in TAM.items():
        ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme="dark", service_workers="block"); pg = ctx.new_page(); errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "TensorFlow" not in m.text else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_selector(".tile")
        pg.click("[data-tab=mas]"); pg.fill("[data-accion=servidor-url]", URL_CASERO); pg.press("[data-accion=servidor-url]", "Tab")
        def foto(sufijo):
            pg.wait_for_function("[...document.querySelectorAll('.hoja img')].every(i=>i.complete)", timeout=10000); pg.wait_for_timeout(300)
            pg.screenshot(path=f"{SALIDA}/v31-{nombre}-dark-{sufijo}.png")
            if not pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"): malos.append(f"{nombre}-{sufijo}")
        pg.click("[data-tab=armario]"); pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]")
        pg.fill("#q-web", "jersey cashemire hombre Uniqlo"); pg.press("#q-web", "Enter"); pg.wait_for_selector("[data-accion=elegir-resultado][data-url*='E487931']", timeout=15000)
        foto("uniqlo")
        pg.click("[data-accion=elegir-resultado][data-url*='E487931']"); pg.wait_for_selector("[data-zona=paso-foto]:not([hidden])"); pg.click("[data-color='Gris oscuro']"); foto("uniqlo-colores")
        pg.click("[data-accion=volver-resultados]")
        pg.fill("#q-web", "Levi's 501 hombre"); pg.press("#q-web", "Enter"); pg.wait_for_selector("[data-accion=elegir-resultado][data-confianza=baja]", timeout=20000); foto("sin-verificar")
        pg.fill("#q-web", "Dockers 4412 hombre"); pg.press("#q-web", "Enter"); pg.wait_for_selector("[data-zona=sin-resultados]:not([hidden])", timeout=15000); foto("web-bloqueada")
        pg.fill("#q-web", "Mango abriigo rojo"); pg.press("#q-web", "Enter"); pg.wait_for_selector("[data-zona=sin-resultados]:not([hidden])", timeout=15000); foto("vacio")
        print(nombre, "ok" if not errs else errs[:2], flush=True)
        if errs: malos.append(f"{nombre}: consola {errs[:2]}")
        ctx.close()
    br.close()
cierra()
print("DESBORDES/ERRORES:", malos or "ninguno"); sys.exit(1 if malos else 0)
