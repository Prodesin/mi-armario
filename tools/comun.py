"""Utilidades de las pruebas de «Mi armario»: servidor estático, servidor casero (mis-apps) con fuentes SIMULADAS, imágenes de prueba (PIL).
Nada sale a la red: la búsqueda web usa fixtures; los perfiles de Chrome son temporales."""
import io, os, socket, sys, tempfile, threading, functools, subprocess
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from PIL import Image, ImageDraw

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MIS_APPS = os.environ.get("MIS_APPS", "/workspace/mis-apps")
CHROME = "/usr/bin/google-chrome"
TAMANOS = {"duo-ext-vertical": (466, 678), "duo-ext-horizontal": (678, 466), "duo-int-apaisado": (951, 669), "duo-int-vertical": (669, 951),
           "iphone-390": (390, 844), "escritorio": (1440, 900)}


def puerto_libre():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


class _Silencio(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()


def sirve_estatico(directorio, puerto):
    h = functools.partial(_Silencio, directory=directorio)
    srv = ThreadingHTTPServer(("127.0.0.1", puerto), h); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv


def v2_en(directorio):
    """Extrae la v2 publicada (commit 7093cf4) en un directorio nuevo."""
    p = subprocess.run(["git", "-C", RAIZ, "archive", "7093cf4"], capture_output=True, check=True)
    subprocess.run(["tar", "-x", "-C", directorio], input=p.stdout, check=True)
    return directorio


# ---------- imágenes de prenda sobre fondo liso ----------
def prenda_img(tipo="pantalon", color=(22, 34, 72), fondo=(228, 228, 232), lado=1600):
    im = Image.new("RGB", (lado, int(lado * 1.2)), fondo); d = ImageDraw.Draw(im); W, H = im.size; s = lado / 1000
    if tipo == "pantalon":
        d.polygon([(300 * s, 150 * s), (700 * s, 150 * s), (760 * s, 1050 * s), (560 * s, 1050 * s), (500 * s, 400 * s), (440 * s, 1050 * s), (240 * s, 1050 * s)], fill=color)
    elif tipo == "camiseta":
        d.polygon([(330 * s, 150 * s), (670 * s, 150 * s), (860 * s, 330 * s), (760 * s, 440 * s), (700 * s, 380 * s), (700 * s, 1000 * s), (300 * s, 1000 * s), (300 * s, 380 * s), (240 * s, 440 * s), (140 * s, 330 * s)], fill=color)
    elif tipo == "abrigo":
        d.polygon([(320 * s, 130 * s), (680 * s, 130 * s), (900 * s, 330 * s), (840 * s, 1100 * s), (700 * s, 1100 * s), (700 * s, 450 * s), (300 * s, 450 * s), (300 * s, 1100 * s), (160 * s, 1100 * s), (100 * s, 330 * s)], fill=color)
    else:  # calzado
        d.polygon([(150 * s, 600 * s), (500 * s, 560 * s), (700 * s, 700 * s), (900 * s, 760 * s), (900 * s, 860 * s), (150 * s, 860 * s)], fill=color)
    return im


def guarda_prenda(ruta, *a, **k):
    prenda_img(*a, **k).save(ruta, "JPEG", quality=92); return ruta


def png_bytes(*a, **k):
    b = io.BytesIO(); prenda_img(*a, **k).save(b, "PNG"); return b.getvalue()


# ---------- servidor casero con fuentes simuladas ----------
def servidor_casero(origen_pwa):
    """Arranca mis-apps (de /workspace/mis-apps) en un puerto libre con datos temporales y una búsqueda simulada.
    Devuelve (url, cierra). Las 'páginas de tienda' y sus fotos salen de fixtures/PIL; no hay red."""
    sys.path.insert(0, MIS_APPS)
    os.environ["MISAPPS_SILENCIO"] = "1"
    from mis_apps.config import Config
    from mis_apps.server import crear_servidor
    from mis_apps import armario_busqueda as ab
    tmp = tempfile.mkdtemp(prefix="misapps-t-")
    fix = os.path.join(MIS_APPS, "tests", "fixtures", "armario")
    leer = lambda n: open(os.path.join(fix, n), encoding="utf-8").read()
    pag1 = leer("carhartt.html").replace("https://cdn.example-carhartt.test/newel-raven.jpg", "https://img.example-tienda.test/newel-raven.png")
    pag2 = leer("shopify.html").replace("//cdn.example-shop.test/retro.png", "https://img.example-tienda.test/retro.png")
    pag3 = leer("og.html").replace("https://static.example-zara.test/a.jpg", "https://img.example-tienda.test/zara.png")
    paginas = {"https://www.carhartt-wip.com/es/newel": pag1, "https://www.patagonia.com/p2": pag2, "https://www.zara.com/es/p1": pag3}
    imagenes = {"https://img.example-tienda.test/newel-raven.png": png_bytes("pantalon", (30, 30, 32), (255, 255, 255)),
                "https://img.example-tienda.test/retro.png": png_bytes("abrigo", (25, 25, 28), (255, 255, 255), 1400),
                "https://img.example-tienda.test/zara.png": png_bytes("abrigo", (96, 100, 52), (250, 250, 250), 1400)}

    class Falso:
        def obtener(self, url, max_bytes=0, timeout=0, aceptar="", solo_imagen=False):
            if url in imagenes: return 200, {"content-type": "image/png"}, imagenes[url], url
            if url in paginas and not solo_imagen: return 200, {"content-type": "text/html"}, paginas[url].encode(), url
            raise ab.ErrorBusqueda(502, "No se pudo descargar.")
    fuente = lambda q: list(paginas)
    arm = ab.Armario(Falso(), fuentes=[("Simulada", fuente)])
    cfg = Config(datos=__import__("pathlib").Path(tmp), puerto=0, origenes=(origen_pwa, "https://prodesin.github.io"), sembrar_usuarios=False)
    srv = crear_servidor(cfg, armario=arm)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}", srv.shutdown, arm
