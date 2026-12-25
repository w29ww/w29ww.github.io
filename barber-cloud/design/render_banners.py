"""
Рендер баннеров бота: design/banners.html → webapp/banners/*.png и welcome.gif.

Нужны Microsoft Edge (есть в Windows) и Pillow.
Запуск: python design/render_banners.py
"""

import sys
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
HTML = (ROOT / "design" / "banners.html").as_uri()
OUT = ROOT / "webapp" / "banners"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
LANG = 'en' if '--en' in sys.argv else 'ru'
if LANG == 'en':
    OUT = OUT / 'en'
STATIC = ["services", "prices", "day", "time", "confirm", "done", "my", "cancelled", "contacts", "admin"]
GIF_FRAMES = 16


def shot(query: str, dest: Path) -> None:
    profile = Path(tempfile.gettempdir()) / "edge-render-profile"
    subprocess.run(
        [EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={profile}",
         "--window-size=1280,640", "--virtual-time-budget=4000", f"--screenshot={dest}", f"{HTML}?lang={LANG}&{query}"],
        check=True, capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW,
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for key in STATIC:
        png = OUT / f"{key}.png"
        shot(f"b={key}", png)
        # JPEG весит в разы меньше — Telegram быстрее показывает баннер
        Image.open(png).convert("RGB").save(OUT / f"{key}.jpg", quality=88, optimize=True)
        png.unlink()
        print("ok", key)

    frames = []
    with tempfile.TemporaryDirectory() as tmp:
        for f in range(GIF_FRAMES):
            p = Path(tmp) / f"f{f:02d}.png"
            shot(f"b=welcome&f={f}&n={GIF_FRAMES}", p)
            frames.append(Image.open(p).convert("RGB").resize((960, 480), Image.LANCZOS))
        # общая палитра для всех кадров — без мерцания цветов
        palette = frames[0].quantize(colors=64, method=Image.Quantize.MEDIANCUT)
        gif = [fr.quantize(palette=palette, dither=Image.Dither.NONE) for fr in frames]
        gif[0].save(OUT / "welcome.gif", save_all=True, append_images=gif[1:], duration=80, loop=0, optimize=True)
        frames[0].save(OUT / "welcome.jpg", quality=88)
    print("ok welcome.gif")


if __name__ == "__main__":
    main()
