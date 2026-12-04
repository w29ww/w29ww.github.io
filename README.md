# Портфолио: Telegram-боты, мини-приложения и сайты

`index.html` — сайт-портфолио. Всё в этой папке публикуется бесплатно и работает вживую.

| Проект | Что делает | Где работает |
|---|---|---|
| [`barber-cloud/`](barber-cloud/README.md) | Бот записи [@barberlab_demo_4821_bot](https://t.me/barberlab_demo_4821_bot) + мини-приложение + база | Telegram Serverless (бесплатно, без сервера) |
| [`landing/`](landing/index.html) | Лендинг барбершопа с виджетом свободного времени; запись открывает мини-приложение с выбранным слотом | GitHub Pages |
| [`parser/`](parser/parser.py) | Парсер каталога → оформленный Excel; GitHub Actions пересобирает отчёт по понедельникам | GitHub Pages + Actions |
| [`bot/`](bot/bot.py) | Та же запись на Python (aiogram 3), с офлайн-тестом сценария | код (локальный запуск) |
| [`integration/`](integration/server.py) | Сервер заявок на FastAPI: валидация, антиспам, Telegram, Google Sheets, CSV | код; при запуске включает форму на лендинге |

## Бесплатный хостинг

- **GitHub Pages** — сайт-портфолио, лендинг, демо мини-приложения, отчёт парсера. Адрес вида `https://<username>.github.io/`, HTTPS бесплатно, код лежит рядом — работодатель видит и результат, и исходники.
- **Telegram Serverless** — бот, мини-приложение (`https://app9041311250.tgcloud.ai/`) и база. Платить за сервер не нужно.
- **GitHub Actions** — еженедельный запуск парсера.

Домен не нужен: хватает бесплатных адресов `*.github.io` и `*.tgcloud.ai`. Свой домен можно подключить позже.

## Локальный запуск

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

- Парсер: `cd parser; python parser.py --pages 3`
- Python-бот: `bot\.env` по образцу `.env.example`, затем `cd bot; python bot.py`; тест: `python test_flow.py`
- Сервер заявок + лендинг с формой: `cd integration; uvicorn server:app --port 8000`
- Serverless-бот: см. [`barber-cloud/README.md`](barber-cloud/README.md)
