# Бот заявок @armen_dev_requests_bot

English is the default. Use /language or the language button to switch between English and Russian. The setting is saved per Telegram user.


Клиенты пишут не в личку, а боту. Бот пересылает каждое сообщение владельцу с подписью
(кто, тема, откуда пришёл), а ответ владельца реплаем отправляет клиенту от имени бота.
Хостинг — Telegram Serverless: бесплатно, без сервера.

- **Клиент:** `/start` → выбор темы (бот, мини-приложение, сайт, парсер, другое) → описание задачи.
  Подходит любой тип сообщения: текст, фото, файлы, голосовые. Подтверждение «Передал Армену» — не чаще раза в 30 минут.
- **Владелец:** сообщения клиентов приходят подряд; новая «шапка» с данными клиента — если он молчал больше 10 минут.
  Ответ — реплаем на любое сообщение клиента; бот ставит 👍, когда ответ доставлен. `/setup` — обновить описание и меню бота.
- **С сайта:** ссылка `https://t.me/armen_dev_requests_bot?start=site` — в шапке будет «пришёл с сайта».

## Развёртывание

```powershell
Copy-Item private.example.js tgcloud/lib/private.js   # и вписать свой Telegram ID
npm install
$env:TGCLOUD_TOKEN = Get-Content .tgcloud-token
npx tgcloud push
npx tgcloud migrate
```
