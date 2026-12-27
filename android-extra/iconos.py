"""Pone el icono y la pantalla de arranque de Finanzas en el proyecto Android generado por Capacitor.
Uso: python3 android-extra/iconos.py android/app/src/main/res public"""
import sys, os, glob
from PIL import Image, ImageDraw

res, pub = sys.argv[1], sys.argv[2]
FONDO = (74, 47, 208)                          # #4a2fd0
normal = Image.open(os.path.join(pub, "icon-512.png")).convert("RGBA")
# Primer plano del icono adaptable: el dibujo sobre transparente, dentro de la zona segura de Android.
fg = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "icono-frente.png")).convert("RGBA")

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
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#4A2FD0</color>\n</resources>\n')

# Pantalla de arranque con el dibujo del icono (mismo tamaño que las que trae Capacitor)
for f in glob.glob(os.path.join(res, "drawable*", "splash.png")):
    w, h = Image.open(f).size
    im = Image.new("RGB", (w, h), FONDO); d = int(min(w, h) * .6); logo = fg.resize((d, d), Image.LANCZOS)
    im.paste(logo, ((w - d) // 2, (h - d) // 2), logo); im.save(f)
print("Iconos y pantalla de arranque listos")
