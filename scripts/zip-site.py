#!/usr/bin/env python3
"""Archive prête à déposer sur Netlify Drop / Cloudflare Pages / n'importe quel hébergeur."""
import os
import shutil
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "_site")
OUT_DIR = os.path.join(ROOT, "deploy")
OUT = os.path.join(OUT_DIR, "nova-studio-ultimate.zip")

if not os.path.isdir(SITE):
    raise SystemExit("_site absent : lancez d'abord `node scripts/build-site.mjs`")

os.makedirs(OUT_DIR, exist_ok=True)
if os.path.exists(OUT):
    os.remove(OUT)

with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(SITE):
        for name in files:
            full = os.path.join(base, name)
            z.write(full, os.path.relpath(full, SITE))

print(f"Archive prête : {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT)/1024:.1f} Ko)")
