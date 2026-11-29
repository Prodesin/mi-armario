#!/usr/bin/env python3
"""Pruebas del Probador y de «¿Me vale?» con Chrome headless (perfiles temporales limpios; no toca nada fuera).
Uso: /workspace/pwenv/bin/python tools/prueba_probador.py
Cubre: fotos de cuerpo, prendas con foto, quitar fondo (MediaPipe local, por color y borrador/pincel), capas, gestos (arrastre,
pellizco, rueda, tirador), orden de capas, looks (guardar, persistir, comparar, borrar), «¿Me vale?», calibración a escala real,
copia de seguridad (con datos nuevos y copias antiguas), sin peticiones a otros orígenes, sin errores de consola ni desbordes,
y funcionamiento sin conexión tras el primer uso (service worker)."""
import base64, json, math, os, socket, subprocess, sys, tempfile, time
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
with socket.socket() as _s:
    _s.bind(("127.0.0.1", 0)); PORT = _s.getsockname()[1]
ORIGEN = f"http://127.0.0.1:{PORT}"
fallos = []
# Medidas de EJEMPLO (inventadas; no son de nadie). Se cargan por el propio import de #medidas=…
MEDIDAS_EJEMPLO = "fecha:2026-01-15,pecho:100,cintura:96,abdomen:94,cadera:98,cuello:39,hombros:112,altura:178,peso:80"


def ok(c, msg):
    print(("OK   " if c else "FALLA ") + msg)
    if not c: fallos.append(msg)


tmp = tempfile.mkdtemp(prefix="armario-pb-")
F = {k: os.path.join(tmp, k + ".jpg") for k in ("cuerpo", "chaqueta", "camisa", "pantalon")}


def genera():
    im = Image.new("RGB", (800, 1400), (225, 228, 232)); d = ImageDraw.Draw(im)  # silueta de cuerpo entero
    d.ellipse((330, 90, 470, 250), fill=(222, 178, 150)); d.rectangle((365, 250, 435, 300), fill=(222, 178, 150))
    d.rounded_rectangle((250, 300, 550, 780), 40, fill=(120, 130, 150)); d.rectangle((210, 310, 255, 700), fill=(120, 130, 150)); d.rectangle((545, 310, 590, 700), fill=(120, 130, 150))
    d.rectangle((270, 780, 395, 1280), fill=(70, 80, 110)); d.rectangle((405, 780, 530, 1280), fill=(70, 80, 110)); d.rectangle((260, 1280, 395, 1340), fill=(40, 40, 40)); d.rectangle((405, 1280, 540, 1340), fill=(40, 40, 40))
    im.save(F["cuerpo"], "JPEG")
    im = Image.new("RGB", (1200, 1000), (235, 230, 215)); d = ImageDraw.Draw(im)  # chaqueta azul sobre fondo liso
    d.rectangle((350, 150, 850, 900), fill=(40, 70, 140)); d.rectangle((150, 170, 350, 700), fill=(40, 70, 140)); d.rectangle((850, 170, 1050, 700), fill=(40, 70, 140)); d.rectangle((560, 150, 640, 900), fill=(25, 45, 100)); im.save(F["chaqueta"], "JPEG")
    im = Image.new("RGB", (1000, 1000), (205, 205, 205)); d = ImageDraw.Draw(im)  # camisa roja
    d.rectangle((300, 200, 700, 850), fill=(190, 40, 50)); d.rectangle((140, 210, 300, 520), fill=(190, 40, 50)); d.rectangle((700, 210, 860, 520), fill=(190, 40, 50)); im.save(F["camisa"], "JPEG")
    im = Image.new("RGB", (800, 1200), (245, 245, 245)); d = ImageDraw.Draw(im)  # pantalón oscuro
    d.rectangle((200, 100, 600, 450), fill=(35, 35, 55)); d.rectangle((200, 450, 390, 1100), fill=(35, 35, 55)); d.rectangle((410, 450, 600, 1100), fill=(35, 35, 55)); im.save(F["pantalon"], "JPEG")


genera()
srv = subprocess.Popen(["python3", "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)


def nueva_ctx(br, w=466, h=678, sw=False, **kw):
    ctx = br.new_context(viewport={"width": w, "height": h}, accept_downloads=True, service_workers="allow" if sw else "block", **kw)
    pg = ctx.new_page(); errs = []; ext = []
    def con(m):
        # MediaPipe escribe sus trazas informativas («INFO: Created TensorFlow Lite…») por console.error; no son errores.
        if m.type == "error" and not m.text.startswith("INFO:"): errs.append(m.text)
    pg.on("console", con); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("request", lambda r: ext.append(r.url) if not r.url.startswith(ORIGEN) and not r.url.startswith(("data:", "blob:")) else None)
    pg.errs, pg.ext = errs, ext
    return ctx, pg


def borrador(pg):
    pg.wait_for_timeout(600)
    return pg.evaluate("JSON.parse(localStorage.getItem('mi-armario:v1')).probador.borrador")


def desborde(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")


def alta_prenda(pg, tipo, marca, foto):
    pg.click("[data-tab=armario]"); pg.click("[data-accion=nueva]"); pg.fill("#panel input[list=dl-tipo]", tipo); pg.fill("#panel input[list=dl-marca]", marca)
    pg.set_input_files("#panel input[type=file]", foto); pg.wait_for_selector("#panel .foto img")
    pg.click("#panel [data-accion=guardar]"); pg.wait_for_selector("#panel", state="hidden"); pg.wait_for_timeout(250)


def sube_cuerpo(pg):
    pg.click("[data-tab=probador]"); pg.set_input_files("[data-input=cuerpo]", F["cuerpo"]); pg.wait_for_selector(".pb__foto"); pg.wait_for_function("document.querySelector('.pb__lienzo').width > 50")


def caja_lienzo(pg):
    pg.locator(".pb__lienzo").scroll_into_view_if_needed(); pg.wait_for_timeout(120)
    return pg.evaluate("(()=>{const r=document.querySelector('.pb__lienzo').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()")


def alfa_recorte(pg, prenda_id):
    return pg.evaluate("""async(id)=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});
      const f=await new Promise(r=>{const q=db.transaction('recortes').objectStore('recortes').get(id);q.onsuccess=()=>r(q.result)}); if(!f) return null;
      const b=await createImageBitmap(new Blob([f.buf],{type:f.type})); const c=document.createElement('canvas'); c.width=b.width; c.height=b.height; const x=c.getContext('2d'); x.drawImage(b,0,0);
      const d=x.getImageData(0,0,b.width,b.height).data; let t=0,o=0; for(let i=3;i<d.length;i+=4){ if(d[i]<255) t++; if(d[i]>200) o++; } return {w:b.width,h:b.height,transparentes:t,opacos:o,tipo:f.type}}""", prenda_id)


def prenda_id(pg, tipo):
    return pg.evaluate("(t)=>JSON.parse(localStorage.getItem('mi-armario:v1')).prendas.find(p=>p.tipo===t&&p.fotos.length).id", tipo)


def selecciona(pg, capa):
    it = [i for i in borrador(pg)["items"] if i["capa"] == capa][0]; c = caja_lienzo(pg)
    pg.mouse.click(c["x"] + it["x"] * c["w"], c["y"] + it["y"] * c["h"]); pg.wait_for_timeout(150)


def pellizco(pg, c, cx, cy, d0, d1, giro=0.0):
    pg.evaluate("""([c,cx,cy,d0,d1,giro])=>{const el=document.querySelector('.pb__lienzo');
      const ev=(t,id,x,y)=>el.dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:c.x+x,clientY:c.y+y,bubbles:true,cancelable:true,pointerType:'touch',isPrimary:id===11}));
      const p=(d,s)=>[[cx-d/2*Math.cos(s),cy-d/2*Math.sin(s)],[cx+d/2*Math.cos(s),cy+d/2*Math.sin(s)]];
      let [a,b]=p(d0,0); ev('pointerdown',11,a[0],a[1]); ev('pointerdown',12,b[0],b[1]);
      for(let i=1;i<=8;i++){const d=d0+(d1-d0)*i/8,s=giro*i/8;[a,b]=p(d,s);ev('pointermove',11,a[0],a[1]);ev('pointermove',12,b[0],b[1]);}
      ev('pointerup',11,a[0],a[1]); ev('pointerup',12,b[0],b[1]);}""", [c, cx, cy, d0, d1, giro])


try:
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

        # ======================= 466×678: flujo completo =======================
        ctx, pg = nueva_ctx(br, permissions=["clipboard-read", "clipboard-write"])
        pg.goto(ORIGEN + "/index.html"); pg.wait_for_selector(".tile")
        # --- Medidas: vacías por defecto e importación por fragmento (#medidas=…)
        pg.click("[data-tab=probador]"); pg.click("[data-sub=mevale]")
        ok(all(pg.input_value(f"[data-medida={k}]") == "" for k in ("pecho", "cintura", "hombros", "altura", "peso")), "«Mis medidas» empieza vacío")
        ok("rellena" in pg.inner_text(".pm").lower(), "mensaje corto invitando a rellenar las medidas")
        def abre_frag(frag):
            pg.goto("about:blank"); pg.goto(ORIGEN + "/index.html" + frag); pg.wait_for_function("document.querySelector('dialog[open]') || document.querySelector('.toast.is-show') || document.querySelector('.tile')")
        def medidas_ls(): return pg.evaluate("JSON.parse(localStorage.getItem('mi-armario:v1')).probador.medidas")
        for malo in ("#medidas=pecho:abc,cintura:90", "#medidas=pecho:-5", "#medidas=pecho:101,altura:", "#medidas=%7B%22pecho%22%3A%22cien%22%7D", "#medidas=pecho:1e3", "#medidas=peso:80kg", "#medidas=fecha:2026-13-45,pecho:90", "#medidas=ojos:5"):
            abre_frag(malo); pg.wait_for_selector(".tile"); pg.wait_for_timeout(150)
            ok(pg.locator("dialog[open]").count() == 0 and medidas_ls()["pecho"] is None and "#" not in pg.url, f"valor no válido rechazado sin guardar nada: {malo[:40]}")
        ok("no he guardado nada" in pg.locator(".toast").inner_text().lower(), "al rechazar se avisa con un mensaje")
        abre_frag("#medidas=" + MEDIDAS_EJEMPLO.replace(",", "%2C")); pg.wait_for_selector("dialog[open]")
        dt = pg.inner_text("dialog")
        ok("¿Guardar estas medidas?" in dt and "100 cm" in dt and "178 cm" in dt and "80 kg" in dt and "sustituir" not in dt, "diálogo con la lista de medidas (sin aviso de sustitución si no había)")
        ok(pg.url.endswith("/index.html") and medidas_ls()["pecho"] is None, "el fragmento desaparece de la URL y aún no se ha guardado nada")
        pg.click("dialog button:has-text('Cancelar')"); pg.wait_for_timeout(200); ok(medidas_ls()["pecho"] is None, "cancelar no guarda")
        abre_frag("#medidas=" + MEDIDAS_EJEMPLO); pg.wait_for_selector("dialog[open]"); pg.click("dialog button:has-text('Guardar')"); pg.wait_for_selector(".tile"); pg.wait_for_timeout(200)
        m = medidas_ls(); ok(m["pecho"] == 100 and m["altura"] == 178 and m["peso"] == 80 and m["fecha"] == "2026-01-15" and "#" not in pg.url, f"pares guardados en local y fragmento borrado: {m}")
        abre_frag("#medidas=%7B%22pecho%22%3A101.5%2C%22altura%22%3A178%7D"); pg.wait_for_selector("dialog[open]")
        ok("sustituir" in pg.inner_text("dialog") and "101,5 cm" in pg.inner_text("dialog"), "con medidas previas, avisa de que las sustituye (formato JSON)")
        pg.click("dialog button:has-text('Guardar')"); pg.wait_for_selector(".tile"); pg.wait_for_timeout(200); m = medidas_ls()
        ok(m["pecho"] == 101.5 and m["cintura"] is None and m["fecha"] != "2026-01-15", f"sustituye por completo: {m}")
        abre_frag("#medidas=" + MEDIDAS_EJEMPLO); pg.wait_for_selector("dialog[open]"); pg.click("dialog button:has-text('Guardar')"); pg.wait_for_selector(".tile"); pg.wait_for_timeout(200)
        ok(not pg.ext, f"el import no hace peticiones externas {pg.ext}")
        ok(pg.locator(".tabbar button").count() == 6, "el rail tiene 6 pestañas")
        b = pg.evaluate("(()=>{const r=[...document.querySelectorAll('.tabbar button')].map(x=>x.getBoundingClientRect());return [r[0].top,r[5].bottom,innerHeight]})()")
        ok(b[0] >= 0 and b[1] <= b[2], f"las 6 pestañas caben en el rail (466×678): {b}")
        alta_prenda(pg, "camisa", "Momotaro", F["camisa"]); alta_prenda(pg, "pantalón", "Carhartt WIP", F["pantalon"]); alta_prenda(pg, "chaqueta", "Patagonia", F["chaqueta"])
        pg.click("[data-tab=probador]"); ok(pg.locator("#tab-probador .pb__vacio").is_visible(), "sin fotos: pantalla de invitación a subir una foto")
        sube_cuerpo(pg)
        ok(pg.locator(".pb__foto").count() == 1 and caja_lienzo(pg)["h"] > 200, "foto de cuerpo subida y visible en el escenario")
        dims = pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});
          const f=await new Promise(r=>{const q=db.transaction('cuerpo').objectStore('cuerpo').getAll();q.onsuccess=()=>r(q.result)}); const b=await createImageBitmap(new Blob([f[0].buf],{type:f[0].type})); return [f.length,b.width,b.height]}""")
        ok(dims[0] == 1 and max(dims[1:]) == 1280, f"la foto de cuerpo se guarda reducida (≈1280 px) en IndexedDB {dims}")

        # capas
        for capa in ("abajo", "arriba", "abrigo"):
            pg.click(f"[data-capa={capa}] [data-prenda]"); pg.wait_for_timeout(200)
        items = borrador(pg)["items"]
        ok([i["capa"] for i in items] == ["abajo", "arriba", "abrigo"], f"3 capas superpuestas en orden por defecto {[i['capa'] for i in items]}")
        # el lienzo tiene píxeles pintados de la prenda (azul de la chaqueta) sobre la foto
        azul = pg.evaluate("""()=>{const c=document.querySelector('.pb__lienzo');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4){if(d[i+2]>110&&d[i]<70&&d[i+1]<100)n++}return n}""")
        ok(azul > 500, f"las prendas se dibujan sobre la foto ({azul} px azules)")

        # --- quitar fondo con MediaPipe (chaqueta seleccionada: es la última añadida)
        pg.click("[data-accion=quitar-fondo]"); pg.wait_for_selector(".editor__lienzo")
        bx = pg.locator(".editor__lienzo").bounding_box()
        pg.mouse.click(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .5)
        pg.wait_for_selector(".editor__lienzo[data-segmentado='1']", timeout=90000)
        pg.click("[data-accion=guardar-recorte]"); pg.wait_for_selector(".editor", state="detached"); pg.wait_for_timeout(300)
        pid_ch = prenda_id(pg, "chaqueta"); a = alfa_recorte(pg, pid_ch)
        ok(a and a["tipo"] == "image/png" and a["transparentes"] > 1000 and a["opacos"] > 1000, f"recorte con IA local: PNG con transparencia {a}")
        ok(a and a["w"] < 1024 * 1 and a["h"] <= 1024, "el recorte se ajusta al contorno de la prenda")
        pg.reload(); pg.wait_for_selector(".tile"); ok(alfa_recorte(pg, pid_ch) is not None, "el recorte persiste tras recargar")

        # --- alternativa por color + pincel (pantalón)
        pg.click("[data-tab=probador]"); pg.wait_for_selector(".pb__lienzo")
        pg.wait_for_timeout(500); selecciona(pg, "abajo")
        pg.click("[data-accion=quitar-fondo]"); pg.wait_for_selector(".editor__lienzo")
        pg.click("[data-herr=color]"); pg.wait_for_timeout(500)
        pg.click("[data-herr=borrar]"); bx = pg.locator(".editor__lienzo").bounding_box()
        pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .2); pg.mouse.down(); pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .3, steps=6); pg.mouse.up()
        pg.click("[data-herr=restaurar]"); pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .2); pg.mouse.down(); pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .25, steps=4); pg.mouse.up()
        pg.click("[data-accion=deshacer]")
        pg.click("[data-accion=guardar-recorte]"); pg.wait_for_selector(".editor", state="detached"); pg.wait_for_timeout(300)
        pid_pa = prenda_id(pg, "pantalón"); a = alfa_recorte(pg, pid_pa)
        ok(a and a["transparentes"] > 1000 and a["opacos"] > 1000, f"recorte por color + borrador/pincel: transparencia {a}")
        pg.wait_for_function("document.querySelectorAll('.pb__tick').length>=2")

        # --- gestos (escritorio): arrastre, rueda, tirador, pellizco (sobre el abrigo, la capa de arriba)
        C = lambda: [i for i in borrador(pg)["items"] if i["capa"] == "abrigo"][0]
        c = caja_lienzo(pg); it = C()
        px, py = c["x"] + it["x"] * c["w"], c["y"] + it["y"] * c["h"]
        pg.mouse.move(px, py); pg.mouse.down(); pg.mouse.move(px + 40, py + 30, steps=5); pg.mouse.up()
        it2 = C()
        ok(abs(it2["x"] - it["x"] - 40 / c["w"]) < .02 and abs(it2["y"] - it["y"] - 30 / c["h"]) < .02, f"arrastrar con 1 dedo/ratón mueve la prenda ({it['x']:.3f},{it['y']:.3f}) → ({it2['x']:.3f},{it2['y']:.3f})")
        pg.mouse.move(px + 40, py + 30); pg.mouse.wheel(0, -300); it3 = C()
        ok(it3["w"] > it2["w"] * 1.1, f"la rueda escala la prenda ({it2['w']:.3f} → {it3['w']:.3f})")
        pellizco(pg, c, c["w"] * it3["x"], c["h"] * it3["y"], 160, 100, .5)
        it4 = C()
        ok(it4["w"] < it3["w"] * .75 and abs(it4["r"] - .5) < .1, f"dos dedos escalan y giran (w {it3['w']:.3f}→{it4['w']:.3f}, giro {it4['r']:.2f})")
        # tirador: arrastrar la esquina inferior derecha escala y gira
        im = pg.evaluate("async(id)=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});const f=await new Promise(r=>{const q=db.transaction('recortes').objectStore('recortes').get(id);q.onsuccess=()=>r(q.result)});const b=await createImageBitmap(new Blob([f.buf]));return b.height/b.width}", pid_ch)
        dw = it4["w"] * c["w"]; dh = dw * im; cx, cy = c["x"] + it4["x"] * c["w"], c["y"] + it4["y"] * c["h"] if False else c["y"] + it4["y"] * c["h"]
        ang = it4["r"]; ex, ey = dw / 2, dh / 2; tx, ty = cx + ex * math.cos(ang) - ey * math.sin(ang), cy + ex * math.sin(ang) + ey * math.cos(ang)
        pg.mouse.move(tx, ty); pg.mouse.down(); pg.mouse.move(cx + (tx - cx) * 1.3, cy + (ty - cy) * 1.3, steps=6); pg.mouse.up(); it5 = C()
        ok(it5["w"] > it4["w"] * 1.15, f"el tirador de la esquina escala la prenda ({it4['w']:.3f}→{it5['w']:.3f})")
        pg.click("[data-accion=restablecer]"); it6 = C()
        ok(it6["r"] == 0 and abs(it6["x"] - .5) < .001 and abs(it6["y"] - .38) < .001, "Restablecer devuelve la prenda a su sitio")
        # orden de capas: bajar el abrigo por debajo de la camisa
        antes = [i["capa"] for i in borrador(pg)["items"]]; pg.click("[data-accion=bajar]"); despues = [i["capa"] for i in borrador(pg)["items"]]
        ok(antes != despues and despues.index("abrigo") < antes.index("abrigo"), f"bajar capa reordena {antes} → {despues}")
        pg.click("[data-accion=subir]"); ok([i["capa"] for i in borrador(pg)["items"]] == antes, "subir capa lo devuelve")
        # quitar y volver a poner
        pg.click("[data-accion=quitar-prenda]"); ok(len(borrador(pg)["items"]) == 2, "quitar prenda de la foto")
        pg.click("[data-capa=abrigo] [data-prenda]"); ok(len(borrador(pg)["items"]) == 3, "volver a ponerla")

        # --- looks
        pg.click("[data-accion=guardar-look]"); pg.fill("dialog input", "Look de domingo"); pg.click("dialog button.btn--primary"); pg.wait_for_timeout(300)
        pg.click("[data-accion=vaciar]"); pg.click("[data-capa=abajo] [data-prenda]"); pg.click("[data-capa=arriba] [data-prenda]")
        pg.click("[data-accion=guardar-look]"); pg.fill("dialog input", "Camisa y vaquero"); pg.click("dialog button.btn--primary"); pg.wait_for_timeout(300)
        pg.reload(); pg.wait_for_selector(".tile"); pg.click("[data-tab=probador]"); pg.click("[data-sub=looks]"); pg.wait_for_selector(".pl__look canvas")
        ok(pg.locator(".pl__look").count() == 2, "los 2 looks persisten tras recargar")
        pxs = pg.evaluate("""()=>{const c=document.querySelector('.pl__look canvas');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return [c.width,c.height,n]}""")
        ok(pxs[2] > pxs[0] * pxs[1] * .9, f"miniatura renderizada del look {pxs[:2]}")
        pg.locator("[data-accion=elegir-look]").nth(0).click(); pg.locator("[data-accion=elegir-look]").nth(1).click(); pg.click("[data-accion=comparar]"); pg.wait_for_selector(".pl__cmp-img")
        ok(pg.locator(".pl__cmp-img").count() == 2 and desborde(pg) == 0, "comparar dos looks lado a lado")
        bs = pg.evaluate("[...document.querySelectorAll('.pl__cmp-img')].map(c=>{const r=c.getBoundingClientRect();return [r.left,r.right]})"); ok(bs[0][1] <= bs[1][0] + 1, "los dos looks están uno al lado del otro")
        pg.click("[data-accion=cerrar-comparar]")
        pg.locator("[data-accion=abrir-look]").nth(1).click(); pg.wait_for_selector(".pb__lienzo", state="visible"); pg.wait_for_timeout(400)
        ok(len(borrador(pg)["items"]) >= 2, "abrir un look lo carga en el montaje para editarlo")
        pg.click("[data-sub=looks]"); pg.wait_for_selector(".pl__look")
        pg.locator("[data-accion=borrar-look]").nth(0).click(); pg.wait_for_selector("dialog"); pg.click("dialog button:has-text('Borrar')"); pg.wait_for_timeout(300)
        ok(pg.locator(".pl__look").count() == 1, "borrar un look (con confirmación)")

        # --- ¿Me vale?
        pg.click("[data-sub=mevale]")
        ok(pg.input_value("[data-medida=pecho]") == "100" and pg.input_value("[data-medida=altura]") == "178" and pg.input_value("[data-medida=hombros]") == "112", "medidas de ejemplo importadas")
        ok("15/01/2026" in pg.inner_text(".pm"), "se indica la fecha de las medidas")
        # referencia de abrigo: el forro polar Patagonia de la precarga
        pg.select_option(".pm select[aria-label='Prenda del armario']", label="Patagonia Men's Classic Retro-X Fleece Jacket · XL"); pg.click("[data-accion=apuntar-medidas]")
        for k, v in (("sisa", "61"), ("largo", "70"), ("hombros", "50"), ("manga", "66")): pg.fill(f"dialog [data-plano={k}]", v)
        pg.check("dialog #chk-ref"); pg.click("dialog button.btn--primary"); pg.wait_for_timeout(300)
        ok(pg.locator("[data-ref]").count() == 1 and "sisa 61" in pg.inner_text("[data-ref]"), "prenda de referencia guardada con sus medidas")

        def pon(tipo, **m):
            pg.select_option("[data-campo=tipo]", tipo)
            for k in ("contornoPecho", "sisa", "largo", "hombros", "manga", "contornoCintura", "cintura", "tiro", "entrepierna", "bajo"):
                if pg.locator(f"[data-medida-nueva={k}]").count(): pg.fill(f"[data-medida-nueva={k}]", str(m.get(k, "")).replace(".", ","))
            pg.wait_for_timeout(150)
        def res(): return pg.locator(".pm__veredicto h3").inner_text()
        def est(k): return pg.get_attribute(f"[data-medida-res={k}]", "data-estado")

        pon("chaqueta", sisa=60, largo=70, hombros=50, manga=65)
        ok(res() == "Te vale" and est("pecho") == "0", f"chaqueta parecida a la referencia: «{res()}»")
        ok("vs tu referencia" in pg.inner_text("[data-medida-res=pecho]") and "referencia" in pg.inner_text(".pm__res"), "muestra la diferencia en cm frente a la referencia")
        print("   ", pg.inner_text(".pm__veredicto").replace("\n", " | "))
        pon("chaqueta", sisa=52, largo=70, hombros=50, manga=65)
        ok(res() == "Te quedará justa" and est("pecho") == "-1", f"chaqueta pequeña: «{res()}»")
        ok("capas" in pg.inner_text(".pm__veredicto") or "camisa" in pg.inner_text(".pm__veredicto"), "el motivo menciona el margen para capas")
        pon("chaqueta", sisa=70, largo=70, hombros=50, manga=65)
        ok(res() == "Te quedará holgada" and est("pecho") == "1", f"chaqueta grande: «{res()}»")
        pon("chaqueta", contornoPecho=120, hombros=50)
        ok(res() == "Te vale", f"contorno de la tabla de la marca (120): «{res()}»")
        # sin referencia (camiseta): umbral contra el cuerpo
        pon("camiseta", sisa=55); ok(est("pecho") == "0" and res() == "Te vale", f"camiseta sin referencia, sisa 55 (holgura +10): bien «{res()}»")
        pon("camiseta", sisa=48); ok(est("pecho") == "-1" and res() == "Te quedará justa", f"camiseta sisa 48 (holgura −4): justa «{res()}»")
        pon("camiseta", sisa=62); ok(est("pecho") == "1" and res() == "Te quedará holgada", f"camiseta sisa 62 (holgura +24): holgada «{res()}»")
        pon("camiseta", sisa=55); ok("+10" in pg.inner_text("[data-medida-res=pecho]"), "holgura sobre el cuerpo en cm (+10)")
        # una chaqueta sin referencia contra el cuerpo: más exigente que una camiseta
        pg.select_option(".pm select[aria-label='Comparar con']", index=0)
        # pantalón: referencia Carhartt de la precarga
        pg.select_option(".pm select[aria-label='Prenda del armario']", label="Carhartt WIP Newel Pant Corduroy · W33"); pg.click("[data-accion=apuntar-medidas]")
        for k, v in (("cintura", "42"), ("tiro", "28"), ("entrepierna", "80"), ("bajo", "20")): pg.fill(f"dialog [data-plano={k}]", v)
        pg.check("dialog #chk-ref"); pg.click("dialog button.btn--primary"); pg.wait_for_timeout(300)
        pon("pantalón", cintura=42, tiro=28, entrepierna=80, bajo=20); ok(res() == "Te vale" and est("entrepierna") == "0", f"pantalón igual a la referencia: «{res()}»")
        pon("pantalón", cintura=36, tiro=28, entrepierna=80, bajo=20); ok(res() == "Te quedará justa" and est("cintura") == "-1", f"pantalón con cintura 36: «{res()}»")
        pon("pantalón", cintura=50, tiro=28, entrepierna=80, bajo=20); ok(res() == "Te quedará holgada" and est("cintura") == "1", f"pantalón con cintura 50: «{res()}»")
        pon("pantalón", cintura=42, tiro=28, entrepierna=90, bajo=20); ok(est("entrepierna") == "1" and "+10" in pg.inner_text("[data-medida-res=entrepierna]"), "entrepierna larga: +10 cm vs referencia")
        pon("pantalón", cintura=42, tiro=28, entrepierna=80, bajo=20)
        ok(pg.locator(".pm__gauge").count() >= 3, "barras visuales por medida")
        pg.click("[data-accion=guardar-comprobacion]"); ok(pg.locator("[data-comprobacion]").count() == 1, "comprobación guardada")
        pg.click("[data-accion=a-quiero]"); pg.click("[data-tab=quiero]"); ok("pantal" in pg.inner_text("#tab-quiero").lower(), "se puede apuntar en Quiero")
        ok(desborde(pg) == 0, "sin desborde horizontal en ¿Me vale?")

        # --- A escala real
        pg.click("[data-tab=probador]"); pg.click("[data-sub=mevale]")
        pg.select_option(".pm select[aria-label='Prenda del armario']", label="Patagonia · XL") if False else None
        pid_ch = prenda_id(pg, "chaqueta")
        pg.evaluate("""(id)=>{const k='mi-armario:v1';const s=JSON.parse(localStorage.getItem(k));const p=s.prendas.find(x=>x.id===id);p.plano.largo=72;p.plano.sisa=60;localStorage.setItem(k,JSON.stringify(s));}""", pid_ch)
        pg.reload(); pg.wait_for_selector(".tile"); pg.click("[data-tab=probador]"); pg.click("[data-sub=montaje]"); pg.wait_for_selector(".pb__lienzo")
        if pg.locator("[data-capa=abrigo] .is-on").count() == 0: pg.click("[data-capa=abrigo] [data-prenda]")
        pg.wait_for_timeout(500); selecciona(pg, "abrigo")
        pg.click("[data-accion=escala-real]"); ok("calibra" in pg.locator(".toast").inner_text().lower(), "sin calibrar, «A escala real» lo explica")
        pg.click("[data-accion=calibrar]"); ok("cabeza" in pg.inner_text(".pb__pista").lower(), "calibración: primero la cabeza")
        c = caja_lienzo(pg); pg.mouse.click(c["x"] + c["w"] * .5, c["y"] + c["h"] * .06); ok("pies" in pg.inner_text(".pb__pista").lower(), "calibración: luego los pies")
        pg.mouse.click(c["x"] + c["w"] * .5, c["y"] + c["h"] * .96); pg.wait_for_timeout(300)
        cal = pg.evaluate("JSON.parse(localStorage.getItem('mi-armario:v1')).probador.fotos[0].cal"); ok(cal and abs(cal["y0"] - .06) < .02 and abs(cal["y1"] - .96) < .02, f"calibración guardada {cal}")
        # el abrigo está seleccionado al añadirse; si no, lo seleccionamos pulsando su centro
        it = [i for i in borrador(pg)["items"] if i["capa"] == "abrigo"][0]
        pg.mouse.click(c["x"] + it["x"] * c["w"], c["y"] + it["y"] * c["h"]); pg.click("[data-accion=escala-real]"); pg.wait_for_timeout(300)
        it = [i for i in borrador(pg)["items"] if i["capa"] == "abrigo"][0]
        med = pg.evaluate("""async(id)=>{const db=await new Promise(r=>{const q=indexedDB.open('mi-armario');q.onsuccess=()=>r(q.result)});
          const g=(s,k)=>new Promise(r=>{const q=db.transaction(s).objectStore(s).get(k);q.onsuccess=()=>r(q.result)});
          const ps=JSON.parse(localStorage.getItem('mi-armario:v1')).probador; const cu=await g('cuerpo',ps.fotos[0].id); const re=await g('recortes',id);
          const a=await createImageBitmap(new Blob([cu.buf])),b=await createImageBitmap(new Blob([re.buf])); return {W:a.width,H:a.height,rw:b.width,rh:b.height}}""", pid_ch)
        alto_px = it["w"] * med["W"] * med["rh"] / med["rw"]; esperado = 72 * ((cal["y1"] - cal["y0"]) * med["H"]) / 178
        ok(abs(alto_px / esperado - 1) < .03, f"a escala real: el largo de 72 cm mide {alto_px:.0f}px (esperado {esperado:.0f}px)")
        # prenda sin medidas: se explica en una línea
        pg.click("[data-accion=quitar-prenda]")  # quita el abrigo (seleccionado) para tocar la camisa
        pg.click("[data-capa=arriba] [data-prenda]") if pg.locator("[data-capa=arriba] .is-on").count() == 0 else None
        itc = [i for i in borrador(pg)["items"] if i["capa"] == "arriba"][0]
        pg.click("[data-accion=quitar-prenda]") if False else None
        c = caja_lienzo(pg); pg.mouse.click(c["x"] + itc["x"] * c["w"], c["y"] + itc["y"] * c["h"]); pg.click("[data-accion=escala-real]")
        ok("no puedo escalar" in pg.inner_text(".pb__pista").lower(), "sin medidas, se explica en una línea: " + pg.inner_text(".pb__pista")[:70])
        ok(desborde(pg) == 0, "sin desborde en el montaje (466×678)")

        # --- exportar / importar con los datos nuevos
        pg.click("[data-tab=mas]")
        with pg.expect_download() as dl: pg.click("[data-accion=exportar]")
        ruta = os.path.join(tmp, "copia.json"); dl.value.save_as(ruta); j = json.load(open(ruta))
        ok(j["schema"] == 2 and len(j["cuerpo"]) == 1 and len(j["recortes"]) >= 2 and len(j["datos"]["probador"]["looks"]) == 1 and j["datos"]["probador"]["medidas"]["pecho"] == 100,
           f"la copia incluye fotos de cuerpo ({len(j['cuerpo'])}), recortes ({len(j['recortes'])}), looks y medidas")
        ok(any(p["referencia"] and p["plano"]["sisa"] == 61 for p in j["datos"]["prendas"]), "la copia incluye las medidas de las prendas de referencia")
        ctx2, p2 = nueva_ctx(br); p2.goto(ORIGEN + "/index.html"); p2.wait_for_selector(".tile"); p2.click("[data-tab=mas]")
        p2.set_input_files("#file-import", ruta); p2.wait_for_selector("dialog"); ok("del probador" in p2.inner_text("dialog"), "el resumen de importación cuenta lo del probador")
        p2.click("dialog button:has-text('Reemplazar')"); p2.wait_for_timeout(1000); p2.reload(); p2.wait_for_selector(".tile")
        p2.click("[data-tab=probador]"); p2.wait_for_selector(".pb__foto"); p2.wait_for_function("document.querySelector('.pb__lienzo').width>50"); p2.click("[data-sub=looks]"); p2.wait_for_selector(".pl__look canvas")
        ok(p2.locator(".pl__look").count() == 1 and p2.locator(".pb__foto").count() == 1, "importar restaura looks y foto de cuerpo")
        ok(alfa_recorte(p2, pid_ch) is not None, "importar restaura los recortes")
        p2.click("[data-sub=mevale]"); ok(p2.input_value("[data-medida=pecho]") == "100" and p2.locator("[data-ref]").count() == 2, "importar restaura medidas y referencias")
        # copia antigua (esquema 1, sin datos del probador)
        viejo = json.loads(json.dumps(j)); viejo["schema"] = 1
        for k in ("cuerpo", "recortes"): viejo.pop(k)
        viejo["datos"].pop("probador")
        for p in viejo["datos"]["prendas"]: p.pop("plano", None); p.pop("referencia", None)
        rv = os.path.join(tmp, "vieja.json"); json.dump(viejo, open(rv, "w"))
        p2.click("[data-tab=mas]"); p2.set_input_files("#file-import", rv); p2.wait_for_selector("dialog"); p2.click("dialog button:has-text('Reemplazar')"); p2.wait_for_timeout(900); p2.reload(); p2.wait_for_selector(".tile")
        p2.click("[data-tab=probador]"); p2.wait_for_selector(".pb__vacio"); p2.click("[data-sub=mevale]")
        ok(p2.input_value("[data-medida=pecho]") == "" and p2.locator("[data-ref]").count() == 0, "copia antigua sin probador: se importa y las medidas quedan vacías")
        mal = json.loads(json.dumps(j)); mal["datos"]["probador"] = "roto"; rm = os.path.join(tmp, "mala.json"); json.dump(mal, open(rm, "w"))
        p2.click("[data-tab=mas]"); p2.set_input_files("#file-import", rm); p2.wait_for_timeout(500); ok("no son válidos" in p2.inner_text("#tab-mas"), "datos del probador inválidos: importación rechazada")
        p2.set_input_files("#file-import", ruta); p2.wait_for_selector("dialog"); p2.click("dialog button:has-text('Fusionar')"); p2.wait_for_timeout(900)
        p2.click("[data-tab=probador]"); p2.click("[data-sub=looks]"); p2.wait_for_timeout(500); ok(p2.locator(".pl__look").count() == 1, "fusionar añade el look de la copia a un perfil sin looks")
        ok(not p2.errs, f"sin errores de consola en el perfil importado {p2.errs}")
        ctx2.close()

        ok(not pg.errs, f"sin errores de consola en el flujo completo {pg.errs}")
        ok(not pg.ext, f"ninguna petición fuera del propio sitio {pg.ext}")
        ctx.close()

        # ======================= Otros tamaños =======================
        for w, h in ((951, 669), (390, 844), (678, 466), (1440, 900), (669, 951)):
            ctx, pg = nueva_ctx(br, w, h)
            pg.goto(ORIGEN + "/index.html"); pg.wait_for_selector(".tile"); alta_prenda(pg, "camisa", "Momotaro", F["camisa"]); sube_cuerpo(pg)
            pg.click("[data-capa=arriba] [data-prenda]"); pg.wait_for_timeout(300)
            b = pg.evaluate("(()=>{const r=[...document.querySelectorAll('.tabbar button')].map(x=>x.getBoundingClientRect());return [r[0].top,r[5].bottom,innerHeight]})()")
            c = caja_lienzo(pg); okpos = c["w"] > 100 and c["h"] > 150 and c["x"] >= 0 and c["x"] + c["w"] <= w
            ok(b[0] >= 0 and b[1] <= b[2] and desborde(pg) == 0 and okpos, f"{w}×{h}: rail con 6 pestañas, sin desborde, escenario {c['w']:.0f}×{c['h']:.0f}")
            it = borrador(pg)["items"][0]; pg.mouse.move(c["x"] + it["x"] * c["w"], c["y"] + it["y"] * c["h"]); pg.mouse.down(); pg.mouse.move(c["x"] + it["x"] * c["w"] + 30, c["y"] + it["y"] * c["h"] + 20, steps=4); pg.mouse.up()
            it2 = borrador(pg)["items"][0]; ok(it2["x"] > it["x"] and it2["y"] > it["y"], f"{w}×{h}: el gesto de arrastre funciona")
            tam = pg.evaluate("[...document.querySelectorAll('#tab-probador button, #tab-probador select, #tab-probador input:not([type=file])')].filter(e=>e.offsetParent&&!e.closest('.pb__hilera')).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),e.className]}).filter(x=>x[1]<44&&!x[2].includes('pb__quita'))")
            ok(not tam, f"{w}×{h}: controles táctiles ≥ 44 px {tam[:3]}")
            for s in ("looks", "mevale"):
                pg.click(f"[data-sub={s}]"); pg.wait_for_timeout(250); ok(desborde(pg) == 0, f"{w}×{h}: sin desborde en «{s}»")
            tamf = pg.evaluate("[...document.querySelectorAll('#tab-probador input[type=text]')].filter(e=>e.offsetParent).map(e=>parseFloat(getComputedStyle(e).fontSize)).filter(f=>f<16)"); ok(not tamf, f"{w}×{h}: inputs a 16 px")
            ok(not pg.errs and not pg.ext, f"{w}×{h}: sin errores de consola ni peticiones externas {pg.errs[:2]}")
            ctx.close()

        # ======================= Sin conexión tras el primer uso =======================
        ctx, pg = nueva_ctx(br, sw=True)
        pg.goto(ORIGEN + "/index.html"); pg.wait_for_selector(".tile"); pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); pg.reload(); pg.wait_for_selector(".tile")
        alta_prenda(pg, "chaqueta", "Patagonia", F["chaqueta"]); sube_cuerpo(pg); pg.click("[data-capa=abrigo] [data-prenda]")
        pg.click("[data-accion=quitar-fondo]"); pg.wait_for_selector(".editor__lienzo"); bx = pg.locator(".editor__lienzo").bounding_box(); pg.mouse.click(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .5)
        pg.wait_for_selector(".editor__lienzo[data-segmentado='1']", timeout=90000); pg.click("[data-accion=cancelar]") if False else pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        cach = pg.evaluate("caches.keys().then(async ks=>{const c=await caches.open(ks.find(k=>k.endsWith('v2')));return (await c.keys()).map(r=>new URL(r.url).pathname)})")
        ok(any(p.endswith("magic_touch.tflite") for p in cach) and any(p.endswith(".wasm") for p in cach), "primer uso: modelo y WASM quedan en la caché del service worker")
        ok(any(p.endswith("probador.js") for p in cach) and any(p.endswith("medidas.js") for p in cach) and any(p.endswith("recorte.js") for p in cach), "los JS nuevos están en el precache")
        ctx.set_offline(True); pg.reload(); pg.wait_for_selector(".tile"); pg.click("[data-tab=probador]"); pg.wait_for_selector(".pb__lienzo")
        pg.wait_for_timeout(500); selecciona(pg, "abrigo")
        pg.click("[data-accion=quitar-fondo]"); pg.wait_for_selector(".editor__lienzo"); bx = pg.locator(".editor__lienzo").bounding_box(); pg.mouse.click(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .5)
        try:
            pg.wait_for_selector(".editor__lienzo[data-segmentado='1']", timeout=60000); sinconex = True
        except Exception: sinconex = False
        ok(sinconex, "sin conexión: el recorte con IA local sigue funcionando")
        ctx.close()
        br.close()
finally:
    srv.terminate()
print("\nTODO OK" if not fallos else f"\n{len(fallos)} fallos")
sys.exit(1 if fallos else 0)
