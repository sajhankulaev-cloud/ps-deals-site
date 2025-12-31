# PS Deals Site (локальный запуск)

Готовый Docker-проект: Postgres + Directus (админка) + Importer (Playwright) + витрина (Next.js).

Importer делает 2 шага:
1) Берёт список скидок со страницы PS Store (TR и UA).
2) Заходит в карточку каждой игры и вытягивает:
   - обложку
   - дату конца скидки (per-region)
   - платформы (PS4/PS5)
   - процент скидки
   - издание
   - подписки (PS+ Extra / EA Play / none / unknown)
   - русский язык (субтитры / озвучка)
   - цены TR и UA

## Запуск
1) Установи Docker Desktop / Docker Engine
2) В корне проекта:
   - скопируй `.env.example` в `.env` и при желании поменяй пароли
3) Запусти:
```bash
docker compose up -d --build
```

## Адреса
- Directus (админка): http://localhost:8055  
- Витрина: http://localhost:3000  
- Importer API: http://localhost:8787  

## Импорт скидок
Пример:
```bash
curl -X POST http://localhost:8787/import \
  -H "Content-Type: application/json" \
  -d '{"url":"https://store.playstation.com/en-us/pages/deals"}'
```

## Настройки Importer (опционально)
ENV в docker-compose:
- `MAX_ITEMS` — ограничение количества карточек
- `SCRAPE_TIMEOUT_MS` — таймаут Playwright
- `CONCURRENCY` — параллельность обхода карточек игр (по умолчанию 3)
