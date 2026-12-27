# --- ASSEMBLAGE DE L'ATLAS ---
#   python tools/sprites/pack.py <dossier_rendus>
# Réduit les rendus Blender, les range dans assets/sprites.webp et écrit leurs positions
# dans js/render/spriteAtlas.js. Dépendance : Pillow.

import json
import os
import sys

from PIL import Image

SRC = sys.argv[1]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WIDTH, GAP = 2048, 4

sprites = {f[:-5]: json.load(open(os.path.join(SRC, f))) for f in sorted(os.listdir(SRC)) if f.endswith(".json")}
images = {}
for name, s in sprites.items():
    # Réduction en alpha prémultiplié : pas de liseré sombre sur les bords transparents
    im = Image.open(os.path.join(SRC, name + ".png")).convert("RGBA").convert("RGBa")
    images[name] = im.resize((s["w"], s["h"]), Image.LANCZOS).convert("RGBA")

# Rangement par étagères, du plus haut au plus bas
x = y = shelf = 0
frames = {}
for name in sorted(images, key=lambda n: (-images[n].height, n)):
    w, h = images[name].size
    if x + w > WIDTH:
        x, y, shelf = 0, y + shelf + GAP, 0
    frames[name] = [x, y, w, h]
    x += w + GAP
    shelf = max(shelf, h)

atlas = Image.new("RGBA", (WIDTH, y + shelf))
for name, (fx, fy, _, _) in frames.items():
    atlas.paste(images[name], (fx, fy))
out = os.path.join(ROOT, "assets", "sprites.webp")
atlas.save(out, "WEBP", quality=86, alpha_quality=90, method=6)

lines = ",\n".join(f"    {n}: {json.dumps(frames[n])}" for n in sorted(frames))
with open(os.path.join(ROOT, "js", "render", "spriteAtlas.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write("// --- POSITIONS DES SPRITES DANS assets/sprites.webp ---\n"
            "// Fichier généré par tools/sprites/pack.py : ne pas modifier à la main.\n"
            "// nom: [x, y, largeur, hauteur]\n\n"
            f"export const SpriteFrames = {{\n{lines}\n}};\n")
print(f"{len(frames)} sprites, {atlas.size[0]}x{atlas.size[1]}, {os.path.getsize(out) / 1024:.0f} Ko")
