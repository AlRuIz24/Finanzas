"""Pone el icono y la pantalla de arranque de Finanzas en el proyecto Android generado por Capacitor.
Uso: python3 android-extra/iconos.py android/app/src/main/res public"""
import sys, os, glob
from PIL import Image, ImageDraw

res, pub = sys.argv[1], sys.argv[2]
TEAL = (15, 118, 110, 255)                     # #0f766e
normal = Image.open(os.path.join(pub, "icon-512.png")).convert("RGBA")
maskable = Image.open(os.path.join(pub, "icon-maskable-512.png")).convert("RGBA")

# Primer plano del icono adaptable: solo las barras blancas, sobre transparente.
fg = maskable.copy()
px = fg.load()
for y in range(fg.height):
    for x in range(fg.width):
        r, g, b, a = px[x, y]
        t = max(0, min(255, int((min(r, g, b) - 120) * 255 / 135)))   # blanco = opaco, verde azulado = transparente
        px[x, y] = (255, 255, 255, t)

# Centrar las barras en el lienzo
caja = fg.getchannel("A").getbbox()
if caja:
    barras = fg.crop(caja); fg = Image.new("RGBA", fg.size, (0, 0, 0, 0))
    fg.paste(barras, ((fg.width - barras.width) // 2, (fg.height - barras.height) // 2))

def circular(im):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).ellipse((0, 0, im.width - 1, im.height - 1), fill=255)
    out = im.copy(); out.putalpha(m); return out

dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for d, k in dens.items():
    carpeta = os.path.join(res, f"mipmap-{d}")
    os.makedirs(carpeta, exist_ok=True)
    s, a = round(48 * k), round(108 * k)
    ic = normal.resize((s, s), Image.LANCZOS)
    ic.save(os.path.join(carpeta, "ic_launcher.png"))
    circular(ic).save(os.path.join(carpeta, "ic_launcher_round.png"))
    fg.resize((a, a), Image.LANCZOS).save(os.path.join(carpeta, "ic_launcher_foreground.png"))

# Fondo del icono adaptable
os.makedirs(os.path.join(res, "values"), exist_ok=True)
open(os.path.join(res, "values", "ic_launcher_background.xml"), "w").write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F766E</color>\n</resources>\n')

# Pantalla de arranque lisa (mismo tamaño que las que trae Capacitor)
for f in glob.glob(os.path.join(res, "drawable*", "splash.png")):
    w, h = Image.open(f).size
    Image.new("RGB", (w, h), TEAL[:3]).save(f)
print("Iconos y pantalla de arranque listos")
