# Развёртывание Zungara

На VPS исходники находятся в `/opt/zungara/repo`. Ветка `feature/zungara-apps-and-course-materials` отслеживает публикации в GitHub. Caddy обслуживает платформу на `zungara.halaltrain.shop` и «Книгу имён» на `imena.halaltrain.shop`. Оба адреса проксируют API и материалы уроков к одному FastAPI на loopback. PostgreSQL хранит данные в томе `zungara_data`.

## Telegram

- Платформа Zungara открывается через [@ZungaraFamilyBot](https://t.me/ZungaraFamilyBot?startapp) и использует `https://zungara.halaltrain.shop/`.
- «Книга имён» открывается через [@KnigaImenBot](https://t.me/KnigaImenBot?startapp) и использует `https://imena.halaltrain.shop/`.

## Обновление

После публикации изменений в GitHub запустите на сервере:

```bash
bash /opt/zungara/repo/zunqara/deploy/deploy.sh
```

Команда обновляет checkout только перемоткой вперёд, собирает обе версии фронтенда из lock-файла, запускает миграции Alembic через Compose и проверяет готовность API. Caddy начинает отдавать новый фронтенд после успешной проверки. Для установки конкретного релиза можно передать полный SHA актуальной вершины ветки.

Среда сервера использует Docker с Compose, Caddy, Git, Python 3, Node 22 и pnpm 11.25.0. Пароли PostgreSQL и ключ API создаются при первом запуске в `/etc/zungara/secrets`. TLS обслуживает Caddy. Порт API 8087 доступен через loopback, а PostgreSQL доступен контейнерам по внутренней сети.

## Острова света

Для «Книги имён» на сервере используется `pnpm build:islands`. Платформа собирается отдельно. Текущий выпуск включает пилот «Ар-Рахмана» с тремя записями. Перед первым переходом сохраните закрытую резервную копию PostgreSQL и проверьте обновление схемы на её изолированной копии. Инструкции и состав пилота есть в [описании серверной части](../backend/ISLANDS.md).

В рабочей конфигурации включены группы `route,economy,family,friends`. Включение друзей по-прежнему требует разрешения родителя. Скрипт проверяет контрольную сумму учебных материалов до миграций, затем подтверждает публикацию той же редакции. При отзыве редакции он останавливается до переключения фронтенда.

Для возврата интерфейса переключите символьную ссылку `/srv/zungara/current` на предыдущий проверенный выпуск. Оставьте новую схему и совместимый API. При необходимости отключите игровые операции, задав пустую переменную `ZUNGARA_ISLANDS` в среде Compose и пересоздав только API. Не запускайте старый мигратор на новой схеме.

## Проверка

```bash
curl -fsS https://zungara.halaltrain.shop/health/ready
curl -fsS https://imena.halaltrain.shop/health/ready
```
