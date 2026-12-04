"""
Обложки проектов для главной страницы: works/<slug>/index.html → works/<slug>/cover.jpg.

Нужны Microsoft Edge (есть в Windows) и Pillow.
Запуск из корня портфолио: python works/render_covers.py
"""

import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
# (страница, куда сохранить, ширина окна, высота окна)
PAGES = [
    ("works/coffee/index.html", "works/coffee/cover.jpg", 1440, 900),
    ("works/fitness/index.html", "works/fitness/cover.jpg", 1440, 900),
    ("works/dental/index.html", "works/dental/cover.jpg", 1440, 900),
    ("works/flowers/index.html", "works/flowers/cover.jpg", 1440, 900),
    ("works/english/index.html", "works/english/cover.jpg", 1440, 900),
    ("works/architect/index.html", "works/architect/cover.jpg", 1440, 900),
    ("landing/index.html", "landing/cover.jpg", 1440, 900),
]
COVER = (1200, 750)


def shot(page: Path, dest: Path, w: int, h: int) -> None:
    profile = Path(tempfile.gettempdir()) / "edge-render-profile"
    subprocess.run(
        [EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={profile}",
         f"--window-size={w},{h}", "--virtual-time-budget=6000", f"--screenshot={dest}", page.as_uri()],
        check=True, capture_output=True,
    )


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        for src, out, w, h in PAGES:
            png = Path(tmp) / "shot.png"
            shot(ROOT / src, png, w, h)
            img = Image.open(png).convert("RGB").resize(COVER, Image.LANCZOS)
            img.save(ROOT / out, quality=84, optimize=True, progressive=True)
            print("ok", out)


if __name__ == "__main__":
    main()
