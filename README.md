# Движок OxygenBrowser

Здесь собирается движок для [OxygenBrowser](https://github.com/NEXTSINT/OxygenBrowser): Chromium Embedded Framework (CEF) для Windows x64 с форматами H.264, AAC и HEVC.

В [официальных сборках CEF](https://cef-builds.spotifycdn.com/index.html) этих форматов нет ([cef#3559](https://github.com/chromiumembedded/cef/issues/3559)), поэтому в них не играет видео на TikTok, Instagram, X, Twitch и многих других сайтах.

## Из чего и как

- Исходники официальные: [chromiumembedded/cef](https://github.com/chromiumembedded/cef) и Chromium, без своих изменений в коде.
- Отличие от официальной сборки в двух настройках: `proprietary_codecs=true` и `ffmpeg_branding=Chrome`. Ещё отключены отладочные символы.
- Собирается целиком на серверах GitHub, с нуля около 15 часов.
- Готовый архив, его SHA-256 и список настроек (`args.gn`) лежат в [релизах](https://github.com/NEXTSINT/AeroBrowser-engine/releases).

## Всё происходит само

Четыре раза в день `Watch CEF` смотрит, вышла ли новая версия, и решает, что делать:

- берётся долгая версия Chromium (канал Extended): она месяцами получает исправления безопасности. Ещё отслеживаются две последние собранные ветки, потому что браузер мог остаться на прежней;
- сборка запускается, только если Chromium в новой версии новее собранного;
- прерванная сборка продолжается с того же места, до четырёх попыток;
- когда движок готов или сборка не удаётся, открывается задача в Issues, и GitHub присылает владельцу письмо.

Правила лежат в `scripts/watch.mjs`, проверки к ним в `scripts/watch.test.mjs`.

## Вручную

- Actions → Watch CEF → Run workflow: проверить новые версии сейчас. С `dry_run` только покажет, что сделал бы.
- Actions → Build CEF → Run workflow: собрать любую версию, она указывается в `cef_version`.
- Сборка, остановленная вручную, сама больше не запускается.

## Лицензии

Скрипты сборки взяты из [KodeinKoders/BoCEFwPC](https://github.com/KodeinKoders/BoCEFwPC) (MIT, авторы в файле `LICENSE`). У CEF и Chromium свои лицензии, они лежат внутри архива.

H.264, AAC и HEVC во многих странах защищены патентами. За нужные лицензии отвечает тот, кто распространяет сборку.
