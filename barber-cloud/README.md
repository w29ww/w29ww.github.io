# Barber Lab в Telegram Serverless

English is the default. Use /language or the language button to switch between English and Russian. The setting is saved per Telegram user. The Mini App and chat share this setting. Render English banners with `python design/render_banners.py --en`.


Бот записи и мини-приложение, которые работают на инфраструктуре Telegram: без сервера, без оплаты хостинга.
Это JavaScript-версия Python-бота из `../bot` плюс мини-приложение.

- **Бот:** [@barberlab_demo_4821_bot](https://t.me/barberlab_demo_4821_bot) — запись в чате, «Мои записи», отмена, цены, контакты; админу — уведомления, `/admin`, `/broadcast`.
- **Мини-приложение:** кнопка «Запись» рядом с полем ввода в чате с ботом. Свободные слоты из базы, запись в два касания, отмена. Выглядит родным в светлой и тёмной теме Telegram.
- **Ссылка с сайта:** `https://t.me/barberlab_demo_4821_bot?startapp=combo_20261205_1500` открывает приложение с уже выбранными услугой, днём и временем.
- **Демо без Telegram:** `webapp/index.html`, открытый в обычном браузере, работает на тестовых данных.

## Устройство

```
tgcloud/
├─ schema.js                 # таблицы: users, bookings (уникальный индекс на активный слот), dialogs
├─ handlers/message.js       # команды, меню, шаги записи в чате
├─ handlers/callback_query.js# inline-кнопки: услуга → день → время → подтверждение, отмена
├─ endpoints/getState.js     # мини-приложению: услуги, свободные слоты, мои записи
├─ endpoints/book.js         # запись из мини-приложения
├─ endpoints/cancel.js       # отмена из мини-приложения
└─ lib/                      # настройки, время, база, тексты, общая логика записи
webapp/index.html            # мини-приложение (HTML без сборки)
tgcloud.jsonc                # что раздавать как мини-приложение
```

Запись и отмена — одна функция (`lib/booking.js`) для чата и приложения, поэтому правила везде одинаковые.

## Развёртывание

Нужен Node.js 18+. Serverless включается в @BotFather → бот → Serverless. Токен для CLI — там же, в CLI Access (он хранится в `.tgcloud-token` и в git не попадает).

```powershell
npm install
$env:TGCLOUD_TOKEN = Get-Content .tgcloud-token
npx tgcloud push       # код + мини-приложение
npx tgcloud migrate    # создать таблицы (подтвердите изменения)
```

После первого push укажите адрес мини-приложения в @BotFather → бот → Mini Apps → Main App, чтобы работали ссылки `?startapp=`.
