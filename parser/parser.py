"""
Парсер каталога книг -> Excel.

Собирает название, цену, рейтинг, наличие и ссылку на каждую книгу
с учебного сайта books.toscrape.com (создан специально для практики парсинга)
и сохраняет оформленный Excel-отчёт с листом сводки.

Запуск:
    python parser.py                  # все страницы (~1000 книг)
    python parser.py --pages 3        # только первые 3 страницы
    python parser.py --out books.xlsx --delay 0.5
"""

from __future__ import annotations

import argparse
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

BASE_URL = "https://books.toscrape.com/catalogue/"
START_URL = urljoin(BASE_URL, "page-1.html")
RATINGS = {"One": 1, "Two": 2, "Three": 3, "Four": 4, "Five": 5}
HEADERS = {"User-Agent": "Mozilla/5.0 (portfolio-parser)"}


@dataclass
class Book:
    title: str
    price: float
    rating: int
    in_stock: bool
    url: str


def fetch(session: requests.Session, url: str, retries: int = 3) -> str:
    """Скачивает страницу с повторами при сетевых ошибках."""
    for attempt in range(1, retries + 1):
        try:
            resp = session.get(url, headers=HEADERS, timeout=15)
            resp.raise_for_status()
            resp.encoding = "utf-8"
            return resp.text
        except requests.RequestException as exc:
            if attempt == retries:
                raise
            print(f"  ошибка ({exc}), повтор {attempt}/{retries}...")
            time.sleep(2 * attempt)
    raise RuntimeError("unreachable")


def parse_page(html: str, page_url: str) -> tuple[list[Book], str | None]:
    """Возвращает книги со страницы и ссылку на следующую страницу."""
    soup = BeautifulSoup(html, "html.parser")
    books: list[Book] = []
    for card in soup.select("article.product_pod"):
        link = card.select_one("h3 a")
        price_text = card.select_one(".price_color").get_text(strip=True)
        rating_word = card.select_one("p.star-rating")["class"][1]
        availability = card.select_one(".availability").get_text(strip=True)
        books.append(
            Book(
                title=link["title"],
                price=float(price_text.lstrip("£Â")),
                rating=RATINGS.get(rating_word, 0),
                in_stock="In stock" in availability,
                url=urljoin(page_url, link["href"]),
            )
        )
    next_link = soup.select_one("li.next a")
    next_url = urljoin(page_url, next_link["href"]) if next_link else None
    return books, next_url


def scrape(max_pages: int | None, delay: float) -> list[Book]:
    session = requests.Session()
    url: str | None = START_URL
    all_books: list[Book] = []
    page = 0
    while url and (max_pages is None or page < max_pages):
        page += 1
        print(f"Страница {page}: {url}")
        books, url = parse_page(fetch(session, url), url)
        all_books.extend(books)
        if url and delay:
            time.sleep(delay)  # бережём чужой сервер
    return all_books


def save_excel(books: list[Book], path: Path) -> None:
    wb = Workbook()
    header_fill = PatternFill("solid", fgColor="1F4E78")
    header_font = Font(bold=True, color="FFFFFF")

    # --- Лист с данными ---
    ws = wb.active
    ws.title = "Книги"
    headers = ["№", "Название", "Цена, £", "Рейтинг", "В наличии", "Ссылка"]
    ws.append(headers)
    for i, b in enumerate(books, 1):
        ws.append([i, b.title, b.price, "★" * b.rating, "да" if b.in_stock else "нет", b.url])
        cell = ws.cell(row=i + 1, column=6)
        cell.hyperlink = b.url
        cell.font = Font(color="0563C1", underline="single")
        ws.cell(row=i + 1, column=3).number_format = "0.00"

    for col, width in zip("ABCDEF", (6, 60, 10, 10, 11, 70)):
        ws.column_dimensions[col].width = width
    for cell in ws[1]:
        cell.fill, cell.font = header_fill, header_font
        cell.alignment = Alignment(horizontal="center")
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{len(books) + 1}"

    # --- Лист сводки ---
    s = wb.create_sheet("Сводка")
    s.append(["Отчёт сформирован", datetime.now().strftime("%d.%m.%Y %H:%M")])
    s.append(["Всего книг", len(books)])
    if books:
        prices = [b.price for b in books]
        s.append(["Средняя цена, £", round(sum(prices) / len(prices), 2)])
        s.append(["Мин. цена, £", min(prices)])
        s.append(["Макс. цена, £", max(prices)])
    s.append([])
    s.append(["Рейтинг", "Кол-во книг", "Средняя цена, £"])
    for cell in s[s.max_row]:
        cell.fill, cell.font = header_fill, header_font
    for r in range(5, 0, -1):
        group = [b.price for b in books if b.rating == r]
        avg = round(sum(group) / len(group), 2) if group else 0
        s.append(["★" * r, len(group), avg])
    s.column_dimensions["A"].width = 22
    s.column_dimensions["B"].width = 18
    s.column_dimensions["C"].width = 18

    wb.save(path)


def save_preview(books: list[Book], path: Path, rows: int = 6) -> None:
    """Короткая выжимка отчёта для сайта-портфолио: первые строки и сводка."""
    import json

    prices = [b.price for b in books] or [0]
    data = {
        "updated": datetime.now().strftime("%d.%m.%Y"),
        "total": len(books),
        "avg_price": round(sum(prices) / len(prices), 2),
        "rows": [
            {"title": b.title, "price": b.price, "rating": b.rating, "in_stock": b.in_stock}
            for b in books[:rows]
        ],
    }
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description="Парсер books.toscrape.com -> Excel")
    ap.add_argument("--pages", type=int, default=None, help="сколько страниц собрать (по умолчанию все)")
    ap.add_argument("--delay", type=float, default=0.3, help="пауза между запросами, сек")
    ap.add_argument("--out", default="books.xlsx", help="имя выходного файла")
    args = ap.parse_args()

    started = time.time()
    books = scrape(args.pages, args.delay)
    out = Path(args.out).resolve()
    save_excel(books, out)
    save_preview(books, out.with_name(out.stem + "_preview.json"))
    print(f"\nГотово: {len(books)} книг за {time.time() - started:.1f} c -> {out}")


if __name__ == "__main__":
    main()
