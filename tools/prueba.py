#!/usr/bin/env python3
"""Pruebas de «Mi armario» v3 con Chrome headless. Todo en perfiles temporales; la búsqueda web va contra un servidor mis-apps LOCAL
con fuentes simuladas (fixtures), sin red. Uso: /workspace/pwenv/bin/python tools/prueba.py [--rapido]"""
import json, os, sys, tempfile, shutil, time, re
sys.path.insert(0, os.path.dirname(__file__))
from comun import *
from playwright.sync_api import sync_playwright

RAPIDO = "--rapido" in sys.argv
fallos = []
def ok(c, msg):
    print(("OK   " if c else "FALLA ") + msg, flush=True)
    if not c: fallos.append(msg)

tmp = tempfile.mkdtemp(prefix="armario-t-")
F = lambda n: os.path.join(tmp, n)
guarda_prenda(F("navy.jpg"), "pantalon", (22, 34, 72))
guarda_prenda(F("camiseta.jpg"), "camiseta", (235, 235, 232), (60, 60, 64))      # camiseta blanca sobre fondo oscuro liso
guarda_prenda(F("oliva.jpg"), "abrigo", (100, 105, 45), (240, 236, 228))
guarda_prenda(F("zapa.jpg"), "calzado", (110, 70, 40))
guarda_prenda(F("beige.jpg"), "pantalon", (214, 198, 168))
guarda_prenda(F("v2.jpg"), "camiseta", (200, 40, 50), (230, 230, 230))
PORT = puerto_libre()
URL = f"http://127.0.0.1:{PORT}/index.html"
ORIGEN = f"http://127.0.0.1:{PORT}"

def nuevo(br, w=466, h=678, esquema="light", **kw):
    ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=esquema, accept_downloads=True, service_workers="block", **kw)
    pg = ctx.new_page(); pg.errs = []
    pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" and "TensorFlow Lite" not in m.text else None); pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return ctx, pg

def sin_desborde(pg): return pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1")
def esperar_panel_cerrado(pg): pg.wait_for_selector("#panel", state="hidden")
def alta_foto(pg, ruta, tipo=None, marca=None, modelo=None):
    pg.click("[data-accion=nueva]"); pg.set_input_files("[data-accion=foto-input]", ruta)
    pg.wait_for_selector("#panel [data-zona=foto]:not([data-estado=sin-foto])", timeout=30000)
    if tipo: pg.fill("#panel input[list=dl-tipo]", tipo)
    if marca: pg.fill("#panel input[list=dl-marca]", marca)
    if modelo: pg.fill("#panel input[placeholder='Nombre del modelo']", modelo)
def usa_tarjeta(pg, sel):
    """Toca una tarjeta de resultado; si ofrece varias fotos/colores, confirma «Usar esta foto»."""
    pg.click(sel); pg.wait_for_timeout(300)
    if pg.locator("[data-zona=paso-foto]:not([hidden])").count(): pg.click("[data-accion=usar-foto]")
def guarda_ficha(pg): pg.click("#panel [data-accion=guardar]"); esperar_panel_cerrado(pg)
JS_ALFA = """async(sel)=>{const im=document.querySelector(sel);await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext('2d');x.drawImage(im,0,0);
 const d=x.getImageData(0,0,c.width,c.height).data;let t=0,o=0;for(let i=3;i<d.length;i+=4){if(d[i]<10)t++;else if(d[i]>245)o++}
 const cx=x.getImageData(c.width>>1,Math.floor(c.height*0.25),1,1).data[3];return {w:c.width,h:c.height,transp:t/(d.length/4),opaco:o/(d.length/4),centro:cx}}"""

URL_CASERO, cierra_casero, ARM = servidor_casero(ORIGEN)

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

    # ===================== 1. MIGRACIÓN desde la v2 (mismo origen, perfil persistente) =====================
    print("== migración v2 → v3 ==")
    v2dir = v2_en(tempfile.mkdtemp(prefix="armario-v2-")); perfil = tempfile.mkdtemp(prefix="perfil-")
    srv2 = sirve_estatico(v2dir, PORT)
    ctx = pw.chromium.launch_persistent_context(perfil, executable_path=CHROME, args=["--no-sandbox"], viewport={"width": 466, "height": 678}, service_workers="block", accept_downloads=True)
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_selector(".tile")
    pg.click("[data-accion=nueva]"); pg.fill("#panel input[list=dl-tipo]", "camiseta"); pg.fill("#panel input[list=dl-marca]", "Momotaro"); pg.fill("#panel input[placeholder='Nombre del modelo']", "Tee roja")
    pg.set_input_files("#panel input[type=file]", F("v2.jpg")); pg.wait_for_selector("#panel .foto img"); pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden")
    pg.reload(); pg.wait_for_selector(".tile img")
    # un look y un recorte del probador de la v2 (datos antiguos que NO deben perderse)
    pg.evaluate("""async()=>{const j=JSON.parse(localStorage.getItem('mi-armario:v1'));const p=j.prendas.find(x=>x.marca==='Momotaro');
      j.probador.looks.push({id:'look-v2',nombre:'Look de la v2',foto:'',items:[{prendaId:p.id,capa:'arriba',x:.5,y:.4,w:.4,r:0}],creado:1});
      j.probador.recortes[p.id]={foto:p.fotos[0],v:1,bx:10,by:10,bw:200,bh:300,W:1024,H:1024};
      j.probador.medidas.pecho=101;localStorage.setItem('mi-armario:v1',JSON.stringify(j));
      const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});
      const c=document.createElement('canvas');c.width=200;c.height=300;const x=c.getContext('2d');x.fillStyle='#c82832';x.fillRect(0,0,200,300);
      const b=await new Promise(r=>c.toBlob(r,'image/png'));const buf=await b.arrayBuffer();
      await new Promise(r=>{const t=db.transaction('recortes','readwrite');t.objectStore('recortes').put({id:p.id,buf,type:'image/png'});t.oncomplete=r});db.close()}""")
    # copia de seguridad de la v2 (para probar la importación después)
    pg.click("[data-tab=mas]")
    with pg.expect_download() as dl: pg.click("[data-accion=exportar]")
    dl.value.save_as(F("copia-v2.json"))
    v2 = pg.evaluate("localStorage.getItem('mi-armario:v1')"); n_antes = len(json.loads(v2)["prendas"])
    ids_antes = [p["id"] for p in json.loads(v2)["prendas"]]
    ok(n_antes == 3, f"perfil v2 con 3 prendas (2 precargadas + 1 con foto): {n_antes}")
    ctx.close(); srv2.shutdown(); srv2.server_close(); time.sleep(.3)
    sirve_estatico(RAIZ, PORT)  # ahora la v3, en el mismo puerto (mismo origen y mismos datos)
    ctx = pw.chromium.launch_persistent_context(perfil, executable_path=CHROME, args=["--no-sandbox"], viewport={"width": 466, "height": 678}, service_workers="block", accept_downloads=True)
    pg = ctx.new_page(); pg.errs = []; pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" else None); pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector(".tile"); pg.wait_for_timeout(500)
    ok(pg.locator(".tile").count() == 3, "v3 muestra las 3 prendas de la v2")
    ok(pg.evaluate("[...document.querySelectorAll('.tile img')].filter(i=>i.complete&&i.naturalWidth>0).length") >= 1, "la prenda de la v2 sigue apareciendo con su foto")
    ok(json.loads(pg.evaluate("localStorage.getItem('mi-armario:v1')"))["prendas"][2]["id"] in ids_antes, "mismos ids")
    info = pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});const o={v:db.version,s:[...db.objectStoreNames].sort()};
      const n=(s)=>new Promise(r=>{const q=db.transaction(s).objectStore(s).count();q.onsuccess=()=>r(q.result)});o.fotos=await n('fotos');o.minis=await n('minis');o.rec=await n('recortes');db.close();return o}""")
    ok(info["v"] == 3 and info["s"] == ["cuerpo", "fotos", "limpias", "minis", "recortes"], f"IndexedDB v3 solo AÑADE almacenes: {info}")
    ok(info["fotos"] == 1 and info["minis"] == 1 and info["rec"] == 1, "fotos y recorte antiguos intactos en IndexedDB")
    # el recorte de la v2 se usa como foto limpia
    ok(pg.evaluate("!!document.querySelector('.tile .pimg.is-cut')"), "el recorte de la v2 se muestra como foto limpia")
    # guardar algo en la v3 no pierde el probador antiguo
    pg.click(".tile[data-id] >> nth=2"); pg.wait_for_selector("#panel [data-accion=guardar]"); pg.fill("#panel input[placeholder='Nombre del modelo']", "Tee roja v3"); guarda_ficha(pg)
    j = json.loads(pg.evaluate("localStorage.getItem('mi-armario:v1')"))
    ok(j["schema"] == 3 and j["probador"]["looks"][0]["nombre"] == "Look de la v2" and j["probador"]["medidas"]["pecho"] == 101 and len(j["probador"]["recortes"]) == 1, "looks, medidas y recortes antiguos se conservan al guardar")
    ok(all(k in j for k in ["conjuntos", "calendario", "categorias", "ajustes"]), "campos nuevos añadidos")
    pg.click("[data-tab=mas]")
    with pg.expect_download() as dl: pg.click("[data-accion=exportar]")
    dl.value.save_as(F("copia-v3-migrada.json")); cj = json.load(open(F("copia-v3-migrada.json")))
    ok(cj["datos"]["probador"]["looks"][0]["id"] == "look-v2" and len(cj["recortes"]) == 1 and len(cj["fotos"]) == 1, "la copia incluye lo antiguo (looks, recortes, fotos)")
    ok(pg.errs == [], f"sin errores de consola en la migración {pg.errs}")
    ctx.close()

    # ===================== 2. FLUJOS v3 =====================
    print("== flujos v3 (466×678 claro) ==")
    ctx, pg = nuevo(br); pg.goto(URL); pg.wait_for_selector(".tile")
    ok(pg.locator(".tile").count() == 2 and pg.locator("[data-tab]").count() == 4, "precarga: 2 prendas y rail con 4 pestañas")
    pg.reload(); pg.wait_for_selector(".tile"); ok(pg.locator(".tile").count() == 2, "recargar no duplica la precarga")
    ok(pg.evaluate("document.documentElement.dataset.rail") in ("right", "left"), "data-rail presente")
    pg.click(".tile >> nth=0"); pg.click("#panel [data-accion=borrar]"); pg.click("dialog button:has-text('Borrar')"); esperar_panel_cerrado(pg)
    pg.reload(); pg.wait_for_selector(".tile"); ok(pg.locator(".tile").count() == 1, "una precargada borrada no reaparece")
    # --- alta con foto: recorte + color ---
    alta_foto(pg, F("navy.jpg"), marca="Prueba", modelo="Pantalón marino")
    ok(pg.get_attribute("#panel [data-zona=foto]", "data-estado") == "limpia", "alta con foto: fondo quitado (foto limpia)")
    alfa = pg.evaluate(JS_ALFA, "#panel [data-zona=foto] img.cut")
    ok(alfa["transp"] > 0.15 and alfa["centro"] == 255, f"el recorte tiene píxeles transparentes y la prenda opaca {alfa}")
    ok("azul marino" in pg.input_value("#panel input[list=dl-color]").lower(), f"color detectado: {pg.input_value('#panel input[list=dl-color]')}")
    pg.fill("#panel input[list=dl-tipo]", "pantalón")
    ok(pg.get_attribute("#panel .chips--wrap button[data-v='Pantalones']", "aria-pressed") == "true", "categoría por reglas: Pantalones")
    ok(pg.input_value("#panel input[placeholder='W33, XL']") == "W33", "sugiere mi talla")
    guarda_ficha(pg)
    d = pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});
      const g=(s)=>new Promise(r=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});const l=await g('limpias');const f=await g('fotos');
      const b=await createImageBitmap(new Blob([l[0].buf],{type:l[0].type}));const o=await createImageBitmap(new Blob([f[0].buf],{type:f[0].type}));db.close();return {l:l.length,f:f.length,tipo:l[0].type,ow:Math.max(o.width,o.height),cw:Math.max(b.width,b.height)}}""")
    ok(d["l"] == 1 and d["f"] == 1 and d["tipo"] == "image/png" and d["ow"] == 1280, f"se guardan recorte (PNG) y original (1280 px) en IndexedDB {d}")
    # --- más prendas ---
    for ruta, tipo, marca in [("camiseta.jpg", "camiseta", "Prueba"), ("oliva.jpg", "abrigo", "Prueba"), ("zapa.jpg", "zapatillas", "Prueba"), ("beige.jpg", "chino", "Prueba")]:
        alta_foto(pg, F(ruta), tipo, marca, "Pieza " + tipo)
        if ruta == "camiseta.jpg": ok("blanco" in pg.input_value("#panel input[list=dl-color]").lower() or "crudo" in pg.input_value("#panel input[list=dl-color]").lower(), f"color camiseta: {pg.input_value('#panel input[list=dl-color]')}")
        if ruta == "oliva.jpg": ok("oliva" in pg.input_value("#panel input[list=dl-color]").lower(), f"color abrigo: {pg.input_value('#panel input[list=dl-color]')}")
        if ruta == "beige.jpg": ok("beige" in pg.input_value("#panel input[list=dl-color]").lower(), f"color pantalón: {pg.input_value('#panel input[list=dl-color]')}")
        guarda_ficha(pg)
    ok(pg.locator(".tile").count() == 6, "6 prendas en el armario")
    ok(pg.evaluate("[...document.querySelectorAll('.pimg.has-img > .ph')].every(e=>getComputedStyle(e).display==='none') && document.querySelectorAll('.pimg.has-img').length>=4"), "el marcador no se ve detrás de las fotos recortadas")
    cats = pg.evaluate("[...document.querySelectorAll('.grupo')].map(g=>g.dataset.cat)")
    ok(cats == ["Partes de arriba", "Pantalones", "Abrigos y cazadoras", "Calzado"], f"agrupado por categorías {cats}")
    ok(sin_desborde(pg), "armario sin desborde horizontal")
    # --- filtros y búsqueda ---
    pg.click("#tab-armario .scrollx button[data-cat='Pantalones']"); ok(pg.locator(".tile").count() == 2 and pg.locator(".grupo").count() == 1, "filtro por categoría")
    pg.click("#tab-armario .scrollx button[data-cat='']")
    pg.click("[data-accion=filtros]"); pg.click("[data-filtro=color][data-v='azul marino']"); ok(pg.locator(".tile").count() == 1, "filtro por color")
    pg.click("[data-filtro=color][data-v='azul marino']"); pg.click("[data-filtro=temp][data-v=verano]"); n_v = pg.locator(".tile").count(); ok(0 < n_v < 6, f"filtro por temporada ({n_v})")
    pg.click("[data-filtro=temp][data-v=verano]"); pg.click("[data-filtro=marca][data-v=Prueba]"); ok(pg.locator(".tile").count() == 5, "filtro por marca")
    pg.click("[data-accion=quitar-filtros]"); pg.fill("#tab-armario input[type=search]", "newel"); ok(pg.locator(".tile").count() <= 1, "búsqueda de texto")
    pg.click("[data-accion=quitar-filtros]"); ok(pg.locator(".tile").count() == 6, "quitar filtros")
    # --- conjuntos sugeridos por reglas ---
    pg.click("[data-tab=conjuntos]"); pg.wait_for_selector("[data-sugerencia]")
    ok(pg.locator("[data-sugerencia]").count() >= 1 and pg.locator("[data-sugerencia] .collage .pimg").count() >= 2, "conjuntos sugeridos con collage de prendas")
    ids_sug = pg.evaluate("[...document.querySelectorAll('[data-sugerencia] .pimg[data-id]')].map(e=>e.dataset.id)"); idsP = pg.evaluate("JSON.parse(localStorage.getItem('mi-armario:v1')).prendas.map(p=>p.id)")
    ok(all(i in idsP for i in ids_sug), "solo usa prendas del armario")
    antes = pg.inner_html("[data-sugerencia='0']"); pg.click("[data-sugerencia='0'] [data-accion=otra]"); ok(pg.inner_html("[data-sugerencia='0']") != antes, "«Otra» cambia la sugerencia")
    for o in ["Trabajo", "Cena", "Fin de semana", "Frío y lluvia", "Diario"]:
        pg.click(f"#tab-conjuntos .scrollx button:has-text('{o}')"); ok(pg.locator("[data-sugerencia]").count() >= 1, f"sugerencias para «{o}»")
    pg.click("[data-sugerencia='0'] [data-accion=guardar-sug]"); ok(pg.evaluate("JSON.parse(localStorage.getItem('mi-armario:v1')).conjuntos.length") == 1, "sugerencia guardada")
    # --- conjunto a mano: montar, guardar, editar, borrar ---
    pg.click("[data-accion=montar]"); pg.wait_for_selector("#panel .capa__p")
    pg.click("#panel [data-capa=arriba] .capa__p >> nth=0"); pg.click("#panel [data-capa=abajo] .capa__p >> nth=0"); pg.click("#panel [data-capa=calzado] .capa__p >> nth=0")
    ok(pg.locator("#panel .cj__vista .pimg").count() == 3, "vista previa del conjunto con 3 prendas")
    pg.fill("#panel input[aria-label='Nombre del conjunto']", "Mi look de prueba"); pg.click("#panel [data-accion=guardar-conjunto]"); esperar_panel_cerrado(pg)
    pg.click("#tab-conjuntos .seg button[data-v=guardados]"); ok(pg.locator(".cj[data-id]").count() == 2, "lista de guardados en cuadrícula")
    pg.click(".cj[data-id]:has-text('Mi look de prueba')"); pg.wait_for_selector("#panel .capa__p")
    pg.fill("#panel input[aria-label='Nombre del conjunto']", "Look editado"); pg.click("#panel [data-capa=calzado] .capa__p[aria-pressed=true]"); pg.click("#panel [data-accion=guardar-conjunto]"); esperar_panel_cerrado(pg)
    c = json.loads(pg.evaluate("localStorage.getItem('mi-armario:v1')"))["conjuntos"]; e = [x for x in c if x["nombre"] == "Look editado"]
    ok(len(e) == 1 and len(e[0]["prendas"]) == 2, "conjunto renombrado y editado")
    # --- calendario ---
    pg.click("[data-tab=calendario]"); ok(pg.locator(".dia").count() == 7, "semana con 7 días"); 
    pg.click(".dia.is-hoy"); pg.wait_for_selector("#panel .cjgrid .cj"); pg.click("#panel .cjgrid .cj:has-text('Look editado')"); pg.click("#panel [data-accion=guardar-dia]"); esperar_panel_cerrado(pg)
    ok(pg.locator(".dia.is-hoy.has-uso").count() == 1, "conjunto asignado al día de hoy")
    pg.click("[data-tab=armario]"); pg.click(".tile[data-id] >> nth=0"); pg.wait_for_selector("#panel .uso")
    pg.click("#panel [data-accion=cerrar-panel]")
    uso = pg.evaluate("""()=>{const j=JSON.parse(localStorage.getItem('mi-armario:v1'));const c=j.conjuntos.find(x=>x.nombre==='Look editado');return c.prendas[0]}""")
    pg.click(f".tile[data-id='{uso}']"); pg.wait_for_selector("#panel .uso"); ok("hoy" in pg.inner_text("#panel .uso"), f"la ficha dice cuándo la usaste: {pg.inner_text('#panel .uso')}")
    pg.click("#panel [data-accion=cerrar-panel]")
    pg.click("[data-tab=calendario]"); pg.click(".seg button[data-v=mes]"); ok(pg.locator(".dia").count() >= 28 and sin_desborde(pg), "vista de mes"); 
    ok("sin apuntar" in pg.inner_text(".sinponer") or "hace" in pg.inner_text(".sinponer"), "bloque «sin ponerte desde hace»")
    ok(pg.errs == [], f"sin errores de consola {pg.errs}")
    ctx.close()


    # ===================== 2b. Retocar, usar original, Vinted, Quiero, Buscar foto, service worker =====================
    print("== extras ==")
    ctx = br.new_context(viewport={"width": 951, "height": 669}, accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])  # con service worker
    pg = ctx.new_page(); pg.errs = []; pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" and "TensorFlow" not in m.text else None); pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector(".tile"); pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); pg.wait_for_timeout(1500)
    sw = pg.evaluate("""async()=>{const k=await caches.keys();const c=await caches.open('mi-armario-v3-2');const n=(await c.keys()).length;return {k,n}}""")
    shell = len(re.findall(r"^\s+'\./", open(os.path.join(RAIZ, "sw.js")).read(), re.M))
    ok(sw["k"] == ["mi-armario-v3-2"] and sw["n"] == shell, f"service worker v3.2 precachea el shell completo ({sw['n']}/{shell})")
    ok(all(os.path.exists(os.path.join(RAIZ, m.group(1))) for m in re.finditer(r"'\./([^']+)'", open(os.path.join(RAIZ, "sw.js")).read()) if m.group(1)), "todos los ficheros del shell existen")
    ctx.set_offline(True); pg.reload(); pg.wait_for_selector(".tile", timeout=8000); ok(True, "funciona sin conexión"); ctx.set_offline(False)
    pg.click("[data-tab=mas]"); pg.fill("[data-accion=servidor-url]", URL_CASERO); pg.press("[data-accion=servidor-url]", "Tab")
    pg.click("[data-tab=armario]"); alta_foto(pg, F("navy.jpg"), "pantalón", "Extra", "Para retocar"); guarda_ficha(pg)
    pg.click(".tile:has-text('Para retocar')"); pg.wait_for_selector("#panel [data-zona=foto] img.cut")
    antes = pg.evaluate(JS_ALFA, "#panel [data-zona=foto] img.cut")
    pg.click("#panel [data-accion=retocar]"); pg.wait_for_selector(".editor canvas"); pg.click(".editor [data-herr=borrar]")
    bb = pg.locator(".editor__lienzo").bounding_box(); pg.mouse.move(bb["x"] + bb["width"] * .5, bb["y"] + bb["height"] * .22); pg.mouse.down(); pg.mouse.move(bb["x"] + bb["width"] * .5, bb["y"] + bb["height"] * .30, steps=8); pg.mouse.up()
    pg.click(".editor [data-accion=guardar-recorte]"); pg.wait_for_selector(".editor", state="detached")
    pg.wait_for_function("document.querySelector('#panel [data-zona=foto] img.cut')"); despues = pg.evaluate(JS_ALFA, "#panel [data-zona=foto] img.cut")
    ok(despues["transp"] > antes["transp"], f"retocar con el pincel borra más fondo ({antes['transp']:.3f} → {despues['transp']:.3f})")
    pg.click("#panel [data-accion=alternar-fondo]"); pg.wait_for_selector("#panel [data-zona=foto][data-estado=original] img.orig"); ok(True, "«Usar original»")
    pg.click("#panel [data-accion=alternar-fondo]"); pg.wait_for_selector("#panel [data-zona=foto][data-estado=limpia] img.cut"); ok(True, "«Usar foto limpia»")
    pg.click("#panel summary:has-text('Vender en Vinted')"); pg.click("#panel .seg button[data-v=venta]"); pg.fill("#panel input[placeholder='Me queda grande']", "me queda grande")
    pg.click("[data-accion=copiar-descripcion]"); pg.wait_for_timeout(300); cb = pg.evaluate("navigator.clipboard.readText()")
    ok("Vendo" in cb and "Extra" in cb and "me queda grande" in cb, "«Vender en Vinted» dentro de la ficha genera el texto")
    guarda_ficha(pg)
    pg.click("[data-tab=mas]"); pg.click("[data-accion=nuevo-deseo]"); pg.fill("#panel input[list=dl-tipo]", "forro polar"); pg.fill("#panel input[list=dl-marca]", "Patagonia")
    pg.click("#panel [data-accion=lo-tengo]"); ok(pg.locator("#panel [data-resultado]").count() == 1, "Quiero: «¿Ya tengo algo así?»"); pg.click("#panel [data-accion=guardar]"); esperar_panel_cerrado(pg)
    ok(pg.locator(".fila[data-id]").count() == 1, "Quiero: deseo guardado dentro de Más")
    # Buscar foto para una prenda precargada (sin foto)
    pg.click("[data-tab=armario]"); pg.click(".tile:has-text('Carhartt')"); pg.click("#panel [data-accion=buscar-foto-web]"); pg.wait_for_selector("[data-accion=elegir-resultado]", timeout=15000)
    usa_tarjeta(pg, "[data-accion=elegir-resultado][data-url*=carhartt]"); pg.wait_for_selector("#panel [data-zona=foto][data-estado=limpia]", timeout=30000)
    ok(pg.input_value("#panel input[placeholder='De la etiqueta']") != "", "«Buscar foto» en la ficha de la precargada añade foto y rellena la referencia"); guarda_ficha(pg)
    ok(pg.errs == [], f"sin errores de consola {pg.errs}")
    ctx.close()

    # ===================== 3. BÚSQUEDA WEB contra mis-apps local =====================
    print("== búsqueda web ==")
    ctx, pg = nuevo(br); pg.goto(URL); pg.wait_for_selector(".tile")
    pg.click("[data-tab=mas]"); pg.fill("[data-accion=servidor-url]", URL_CASERO); pg.press("[data-accion=servidor-url]", "Tab")
    pg.click("[data-accion=probar-servidor]"); pg.wait_for_function("document.querySelector('[data-zona=servidor] .hint[role=status]').textContent.includes('Conectado')", timeout=8000); ok(True, "Más: el servidor responde")
    pg.click("[data-tab=armario]"); pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "Carhartt WIP Newel Pant Corduroy Raven"); pg.press("#q-web", "Enter")
    pg.wait_for_selector("[data-accion=elegir-resultado]", timeout=15000); ok(pg.locator("[data-accion=elegir-resultado]").count() == 1, f"solo la ficha de Carhartt (las demás marcas se descartan): {pg.locator('[data-accion=elegir-resultado]').count()}")
    txt = pg.inner_text(".webres"); ok("Carhartt WIP" in txt and "I033000_0D2_02" in txt and "139" in txt, "tarjetas con marca, referencia y precio")
    ok(pg.evaluate("[...document.querySelectorAll('.webcard img')].filter(i=>i.complete&&i.naturalWidth>0).length") >= 1, "miniaturas servidas por el proxy de imágenes")
    pg.click("#q-web"); pg.click("[data-accion=ya-tengo]"); ok(pg.locator("[data-resultado]").count() == 1, "«¿Ya tengo algo así?» dentro de la búsqueda")
    pg.screenshot(path=F("web.png"))
    usa_tarjeta(pg, "[data-accion=elegir-resultado][data-url*=carhartt]"); pg.wait_for_selector("#panel [data-zona=foto]:not([data-estado=sin-foto])", timeout=30000)
    ok(pg.input_value("#panel input[list=dl-marca]") == "Carhartt WIP" and pg.input_value("#panel input[placeholder='De la etiqueta']") == "I033000_0D2_02", "ficha rellenada: marca y referencia")
    ok(pg.get_attribute("#panel [data-zona=foto]", "data-estado") == "limpia", "foto de tienda sobre blanco: fondo quitado")
    ok("negro" in pg.input_value("#panel input[list=dl-color]").lower(), f"color: {pg.input_value('#panel input[list=dl-color]')}")
    pg.click("#panel summary:has-text('Compra')"); ok(pg.input_value("#panel input[placeholder='0,00'] >> nth=0") in ("139", "139,00") or "139" in pg.input_value("#panel input[placeholder='0,00'] >> nth=0"), "precio de la tienda rellenado")
    pg.fill("#panel input[placeholder='Nombre del modelo']", "Newel Pant (web)"); guarda_ficha(pg)
    ok(pg.locator(".tile:has-text('Newel Pant (web)')").count() == 1, "prenda de la web guardada")
    alfa = pg.evaluate("""async()=>{const im=document.querySelector(".tile[data-id] .pimg.is-cut img");return im?1:0}"""); ok(alfa == 1, "se ve con foto limpia en la cuadrícula")
    # --- Uniqlo: adaptador de la marca (API oficial simulada) con errata en la consulta
    pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "jersey cashemire hombre Uniqlo"); pg.press("#q-web", "Enter")
    pg.wait_for_selector("[data-accion=elegir-resultado][data-url*='E487931']", timeout=15000)
    ok("jersey cachemira hombre uniqlo" in pg.inner_text("[data-zona=buscando]"), "línea «Buscando: jersey cachemira hombre uniqlo» al corregir la consulta")
    pg.wait_for_function("[...document.querySelectorAll('.webcard img')].every(i=>i.complete&&i.naturalWidth>0)", timeout=10000)
    tj = pg.inner_text("[data-accion=elegir-resultado][data-url*='E487931']")
    ok("Uniqlo" in tj and "cashmere" in tj and "129,90" in tj and "Amarillo" in tj and "Web oficial" in tj, f"tarjeta de Uniqlo con marca, nombre, color, precio y «Web oficial»: {tj!r}")
    ok(pg.locator("[data-accion=elegir-resultado][data-oficial=\"1\"]").count() == 3, "tres fichas de Uniqlo, todas «Web oficial»")
    caja = pg.locator("[data-accion=elegir-resultado][data-url*='E487931']").first.bounding_box(); ok(caja["height"] >= 44 and caja["width"] >= 44, "tarjeta táctil ≥ 44 px")
    ok(pg.evaluate("document.querySelector('.webcard img').naturalHeight > 100"), "foto de producto real (imagen proxy de image.uniqlo.com)")
    ok(sin_desborde(pg), "búsqueda sin desbordes"); pg.screenshot(path=F("uniqlo.png"))
    pg.click("[data-accion=elegir-resultado][data-url*='E487931']"); pg.wait_for_selector("[data-zona=paso-foto]:not([hidden])")
    ok(pg.locator("[data-zona=colores] [data-color]").count() == 6 and pg.locator("[data-zona=fotos] [data-foto]").count() >= 2, "varios colores y fotos para elegir antes de guardar")
    pg.click("[data-color='Gris oscuro']"); ok(pg.locator("[data-color='Gris oscuro'].is-sel").count() == 1, "se cambia el color/foto")
    pg.click("[data-accion=usar-foto]"); pg.wait_for_selector("#panel [data-zona=foto]:not([data-estado=sin-foto])", timeout=30000)
    ok(pg.input_value("#panel input[list=dl-marca]") == "Uniqlo" and pg.input_value("#panel input[placeholder='De la etiqueta']") == "E487931-000", "ficha de Uniqlo: marca y referencia")
    ok("gris" in pg.input_value("#panel input[list=dl-color]").lower(), f"color elegido en la ficha: {pg.input_value('#panel input[list=dl-color]')}")
    pg.fill("#panel input[placeholder='Nombre del modelo']", "Jersey cashmere Uniqlo"); guarda_ficha(pg)
    ok(pg.locator(".tile:has-text('Jersey cashmere Uniqlo')").count() == 1, "prenda de Uniqlo guardada")
    # --- v3.2: listado de tienda + web oficial bloqueada (403) → ficha «Sin verificar» sin foto
    pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "Levi's 501 hombre"); pg.press("#q-web", "Enter")
    pg.wait_for_selector("[data-accion=elegir-resultado][data-confianza=baja]", timeout=20000)
    ok(pg.locator("[data-accion=elegir-resultado][data-confianza=alta]").count() == 2, "dos 501 sacados del listado de la tienda (Wrangler fuera)")
    pg.wait_for_function("[...document.querySelectorAll('.webcard img')].every(i=>i.complete&&i.naturalWidth>0)", timeout=10000)
    ok("Sin verificar" in pg.inner_text("[data-accion=elegir-resultado][data-confianza=baja]") and pg.locator("[data-chip=sin-verificar]").count() == 1, "chip «Sin verificar» en la ficha de baja confianza")
    ok(pg.locator("[data-accion=elegir-resultado][data-confianza=baja] .webcard__nofoto").count() == 1, "la ficha sin verificar puede no tener foto")
    ok(sin_desborde(pg), "sin desbordes con fichas sin verificar"); pg.screenshot(path=F("sin-verificar.png"))
    pg.click("[data-accion=elegir-resultado][data-confianza=baja]"); pg.wait_for_selector("#panel [data-zona=foto][data-estado=sin-foto]", timeout=15000)
    ok(pg.input_value("#panel input[list=dl-marca]") in ("Levi's", ""), "elegir una sin foto abre la ficha sin foto para que Jorge la añada")
    pg.click("#panel [data-accion=cerrar-panel]"); pg.wait_for_timeout(200)
    for d in pg.locator("dialog[open] button:has-text('Descartar')").all(): d.click()
    # marca con web bloqueada y nada que coincida → «No he podido leer la web de …»
    pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "Dockers 4412 hombre"); pg.press("#q-web", "Enter")
    pg.wait_for_selector("[data-zona=sin-resultados]:not([hidden])", timeout=15000)
    ok("No he podido leer la web de Dockers. Añade con foto." in pg.inner_text("[data-zona=sin-resultados]"), f"fallback de web bloqueada: {pg.inner_text('[data-zona=sin-resultados]')[:80]!r}")
    ok("dockers.com" in pg.get_attribute("[data-accion=web-marca]", "href"), "enlace a la web oficial de la marca")
    pg.click("[data-accion=cerrar-hoja]"); pg.wait_for_timeout(200)
    # --- estado vacío: sin resultados → fallback claro
    pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "Mango abriigo rojo"); pg.press("#q-web", "Enter")
    pg.wait_for_selector("[data-zona=sin-resultados]:not([hidden])", timeout=15000)
    tv = pg.inner_text("[data-zona=sin-resultados]")
    ok("No he encontrado «Mango abriigo rojo». Prueba con marca y modelo." in tv, f"fallback: línea clara {tv[:90]!r}")
    ok(pg.locator("[data-accion=probar-sugerida]").inner_text() == "Probar: mango abrigo rojo", "sugerencia de la consulta corregida")
    ok(pg.locator("[data-accion=anadir-con-foto]").count() == 1 and "Mango" in pg.inner_text("[data-accion=web-marca]") and "mango.com" in pg.get_attribute("[data-accion=web-marca]", "href"), "botones «Añadir con foto» y «Buscar en la web de Mango»")
    ok(pg.get_attribute("[data-accion=web-marca]", "target") == "_blank" and "noopener" in pg.get_attribute("[data-accion=web-marca]", "rel"), "enlace externo seguro")
    ok(all(pg.locator(s).first.bounding_box()["height"] >= 44 for s in ("[data-accion=anadir-con-foto]", "[data-accion=web-marca]", "[data-accion=probar-sugerida]")), "botones del fallback ≥ 44 px")
    pg.screenshot(path=F("vacio.png"))
    pg.set_input_files("[data-accion=foto-input-web]", F("zapa.jpg")); pg.wait_for_selector("#panel [data-zona=foto]:not([data-estado=sin-foto])", timeout=30000)
    ok(pg.input_value("#panel input[list=dl-marca]") == "Mango", "«Añadir con foto» abre la ficha con la marca detectada")
    pg.click("#panel [data-accion=cerrar-panel]")
    pg.wait_for_timeout(200)
    for d in pg.locator("dialog[open] button:has-text('Descartar')").all(): d.click()
    # sin servidor: mensaje claro y la app sigue
    pg.click("[data-tab=mas]"); pg.fill("[data-accion=servidor-url]", "http://127.0.0.1:1"); pg.press("[data-accion=servidor-url]", "Tab")
    pg.click("[data-tab=armario]"); pg.click("[data-accion=nueva]"); pg.click("[data-accion=anadir-web]"); pg.fill("#q-web", "pantalon pana negro"); pg.press("#q-web", "Enter")
    pg.wait_for_function("document.querySelector('[data-zona=estado-web]').textContent.includes('Tailscale')", timeout=15000); ok(True, "sin servidor: «Conecta Tailscale para buscar en la web»")
    pg.click("[data-accion=cerrar-hoja]"); pg.click("[data-accion=nueva]"); ok(pg.locator("[data-accion=anadir-foto]").count() == 1, "se puede seguir con foto")
    pg.keyboard.press("Escape")
    ok(not any("Failed to load resource" not in e and "net::" not in e for e in pg.errs), f"errores de consola ajenos a la red caída: {[e for e in pg.errs if 'net::' not in e and 'Failed to load' not in e]}")
    ctx.close()

    # ===================== 4. IA opcional (proveedor simulado) =====================
    print("== IA opcional ==")
    ctx, pg = nuevo(br); pg.goto(URL); pg.wait_for_selector(".tile"); peticiones = []
    def anthropic(route):
        req = route.request; body = json.loads(req.post_data or "{}"); peticiones.append({"headers": req.headers, "body": body})
        txt = ""
        if body.get("messages") and any(c.get("type") == "image" for c in body["messages"][0]["content"] if isinstance(c, dict)):
            txt = json.dumps({"tipo": "camisa", "categoria": "Partes de arriba", "colores": ["azul claro"], "temporada": ["primavera", "verano"], "material": "algodón oxford", "estilo": "elegante"})
        else:
            ids = re.findall(r'"id":"([^"]+)"', body["messages"][0]["content"][0]["text"])
            txt = json.dumps({"conjuntos": [{"nombre": "IA uno", "prendas": ids[:2], "motivo": "porque sí"}, {"nombre": "IA malo", "prendas": [ids[0], "id-inventado"], "motivo": "x"}]})
        route.fulfill(status=200, headers={"access-control-allow-origin": "*", "content-type": "application/json"}, body=json.dumps({"content": [{"type": "text", "text": txt}]}))
    def preflight(route):
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, GET, OPTIONS"})
    pg.route("https://api.anthropic.com/**", lambda r: preflight(r) if r.request.method == "OPTIONS" else anthropic(r))
    pg.click("[data-tab=mas]"); pg.check("[data-accion=ia-usar]"); pg.fill("[data-accion=ia-clave]", "sk-ant-CLAVE-DE-PRUEBA"); pg.press("[data-accion=ia-clave]", "Tab")
    ok("sk-ant-CLAVE" not in pg.evaluate("localStorage.getItem('mi-armario:v1')") and "sk-ant-CLAVE" in pg.evaluate("localStorage.getItem('mi-armario:secretos')"), "la clave va en su propia clave de localStorage, no en los datos")
    pg.click("[data-tab=armario]"); alta_foto(pg, F("navy.jpg"), marca="IA")
    pg.wait_for_function("document.querySelector('#panel input[list=dl-tipo]').value==='camisa'", timeout=15000); ok(True, "la IA rellena el tipo")
    ok("azul claro" in pg.input_value("#panel input[list=dl-color]") and pg.get_attribute("#panel .chips--wrap button[data-v='Partes de arriba']", "aria-pressed") == "true", "…y color y categoría")
    ok(peticiones[0]["headers"].get("anthropic-dangerous-direct-browser-access") == "true" and peticiones[0]["headers"].get("x-api-key", "").startswith("sk-ant"), "cabeceras de Claude correctas")
    ok(any(c["type"] == "image" for c in peticiones[0]["body"]["messages"][0]["content"]), "se envía la miniatura")
    guarda_ficha(pg)
    pg.click("[data-tab=conjuntos]"); pg.wait_for_selector("[data-accion=pedir-ia]"); ok("sin fotos" in pg.inner_text(".iabox"), "se indica qué se envía a la IA")
    pg.click("[data-accion=pedir-ia]"); pg.wait_for_selector("[data-sugerencia]"); pg.wait_for_timeout(300)
    ult = peticiones[-1]["body"]; ok(not any(c.get("type") == "image" for c in ult["messages"][0]["content"] if isinstance(c, dict)), "para conjuntos no se envían fotos")
    ok(pg.locator("[data-sugerencia]").count() == 1 and "IA uno" in pg.inner_text("[data-sugerencia]"), "se descartan conjuntos con ids inventados")
    pg.click("[data-tab=mas]")
    with pg.expect_download() as dl: pg.click("[data-accion=exportar]")
    dl.value.save_as(F("copia-ia.json")); ok("sk-ant-CLAVE" not in open(F("copia-ia.json")).read(), "la clave de API no entra en la copia de seguridad")
    ctx.close()

    # ===================== 5. EXPORTAR / IMPORTAR =====================
    print("== exportar / importar ==")
    ctx, pg = nuevo(br); pg.goto(URL); pg.wait_for_selector(".tile")
    c3 = json.load(open(F("copia-v3-migrada.json"))); ok(c3["schema"] == 3 and all(k in c3["datos"] for k in ["conjuntos", "calendario", "categorias", "ajustes"]) and "limpias" in c3, "la copia v3 trae conjuntos, calendario, categorías, ajustes y fotos limpias")
    # importar la copia v2 reemplazando
    pg.click("[data-tab=mas]"); pg.set_input_files("#file-import", F("copia-v2.json")); pg.click("dialog button:has-text('Reemplazar')"); pg.wait_for_timeout(1200)
    pg.click("[data-tab=armario]"); pg.wait_for_selector(".tile"); ok(pg.locator(".tile").count() == 3, "importa una copia v2 (3 prendas)")
    pg.locator(".tile").last.scroll_into_view_if_needed(); pg.wait_for_timeout(600)
    ok(pg.evaluate("[...document.querySelectorAll('.tile img')].filter(i=>i.complete&&i.naturalWidth>0).length") >= 1, "con su foto")
    # importar copia v3 (con recorte) fusionando sobre otro perfil limpio
    ctx.close(); ctx, pg = nuevo(br); pg.goto(URL); pg.wait_for_selector(".tile"); pg.click("[data-tab=mas]")
    pg.set_input_files("#file-import", F("copia-v3-migrada.json")); pg.click("dialog button:has-text('Fusionar')"); pg.wait_for_timeout(1200)
    pg.click("[data-tab=armario]"); ok(pg.locator(".tile").count() == 3, "importa y fusiona una copia v3 (la precarga no se duplica)")
    # copia v1 mínima
    v1 = {"app": "mi-armario", "schema": 1, "exportado": "2026-11-20T10:00:00Z", "datos": {"prendas": [{"id": "p-v1", "tipo": "vaquero", "marca": "Momotaro", "modelo": "0705", "fotos": []}], "deseos": [], "tallas": [], "sembrados": []}, "fotos": []}
    json.dump(v1, open(F("copia-v1.json"), "w")); pg.click("[data-tab=mas]"); pg.set_input_files("#file-import", F("copia-v1.json")); pg.click("dialog button:has-text('Fusionar')"); pg.wait_for_timeout(800)
    pg.click("[data-tab=armario]"); ok(pg.locator(".tile").count() == 4, "importa una copia v1")
    # copia inválida
    json.dump({"app": "otra"}, open(F("mala.json"), "w")); pg.click("[data-tab=mas]"); pg.set_input_files("#file-import", F("mala.json")); pg.wait_for_timeout(400)
    ok("no es una copia" in pg.inner_text("[data-zona=msg-copia]"), "copia inválida rechazada con mensaje")
    ok(pg.errs == [], f"sin errores de consola {pg.errs}")
    ctx.close()

    # ===================== 6. MATRIZ DE TAMAÑOS, claro y oscuro =====================
    print("== desbordes y consola en todos los tamaños ==")
    tamanos = {k: v for k, v in TAMANOS.items() if not RAPIDO or k in ("duo-ext-vertical", "duo-int-apaisado")}
    for nombre, (w, h) in tamanos.items():
        for esq in ("light", "dark"):
            ctx, pg = nuevo(br, w, h, esq); pg.goto(URL); pg.wait_for_selector(".tile")
            ok(pg.evaluate("matchMedia('(prefers-color-scheme: dark)').matches") == (esq == "dark"), f"{nombre}: esquema {esq} activo")
            # prendas de prueba con foto
            for ruta, tipo in [("navy.jpg", "pantalón"), ("camiseta.jpg", "camiseta"), ("oliva.jpg", "abrigo"), ("zapa.jpg", "zapatillas")]:
                alta_foto(pg, F(ruta), tipo, "Prueba", "Pieza " + tipo); guarda_ficha(pg)
            malos = []
            for tab in ["armario", "conjuntos", "calendario", "mas"]:
                pg.click(f"[data-tab={tab}]"); pg.wait_for_timeout(150)
                if not sin_desborde(pg): malos.append(tab)
            pg.click("[data-tab=armario]"); pg.click(".tile[data-id] >> nth=0"); pg.wait_for_selector("#panel [data-accion=guardar]"); pg.wait_for_timeout(200)
            if not sin_desborde(pg): malos.append("ficha")
            panel_ok = pg.evaluate("(()=>{const r=document.querySelector('#panel').getBoundingClientRect();return r.right<=innerWidth+1&&r.left>=-1})()")
            if not panel_ok: malos.append("panel-fuera")
            pg.click("#panel [data-accion=cerrar-panel]")
            pg.click("[data-tab=conjuntos]"); pg.click("[data-accion=montar]"); pg.wait_for_selector("#panel .capa__p"); 
            if not sin_desborde(pg): malos.append("editor-conjunto")
            pg.click("#panel [data-accion=cerrar-panel]")
            # al plegar/desplegar (cambio de viewport) se conserva el estado
            pg.click("[data-tab=armario]"); pg.click("[data-accion=filtros]"); pg.click("#tab-armario .scrollx button[data-cat='Pantalones']")
            pg.set_viewport_size({"width": h, "height": w}); pg.wait_for_timeout(250)
            if pg.locator("#tab-armario .scrollx button[data-cat='Pantalones'][aria-pressed=true]").count() != 1 or not sin_desborde(pg): malos.append("re-layout")
            pg.set_viewport_size({"width": w, "height": h})
            cols = pg.evaluate("(()=>{const g=document.querySelector('.grid');return g?getComputedStyle(g).gridTemplateColumns.split(' ').length:0})()")
            touch = pg.evaluate("(()=>{const b=[...document.querySelectorAll('.tabbar button,.mas-btn,.btn')].filter(e=>e.offsetParent);return b.filter(e=>{const r=e.getBoundingClientRect();return r.height<43.5||r.width<43.5}).length})()")
            ok(not malos and not pg.errs, f"{nombre} {w}×{h} {esq}: sin desbordes ni errores (cols={cols}, táctil<44={touch}) {malos} {pg.errs[:2]}")
            if touch: ok(False, f"{nombre} {esq}: {touch} controles < 44 px")
            ctx.close()
    br.close()

cierra_casero(); shutil.rmtree(tmp, ignore_errors=True)
print("\nRESULTADO:", "TODO OK" if not fallos else f"{len(fallos)} FALLOS"); [print(" -", f) for f in fallos]
sys.exit(1 if fallos else 0)
