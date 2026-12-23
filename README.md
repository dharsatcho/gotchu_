# Gotchu

Лендинг на HTML, CSS и JavaScript с графикой из Figma. Размеры и позиции слоёв вёрстки пропорциональны ширине окна.

## Запуск

В папке проекта запусти `node server.mjs` через Node.js 24 и открой [локальный сайт](http://127.0.0.1:3000). Сервер раздаёт сайт и принимает заявки из формы.

## Заявки

По умолчанию сервер хранит заявки в файле `.data/applications.sqlite`. Для другой папки укажи переменную окружения `DATA_DIR`. При переносе сайта на хостинг укажи папку на постоянном диске.

Список заявок можно открыть локально в SQLite. Пример команды для терминала:

```sh
sqlite3 -header -column .data/applications.sqlite 'SELECT id, first_field AS name, second_field AS email, submitted_at FROM applications ORDER BY id DESC;'
```

## Соцсети

Добавь ссылки на профили в объект `socialUrls` в `app.js`. Иконки расположены слева направо в порядке Telegram, TikTok, Дзен, Threads.
