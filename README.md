# Движок AeroBrowser

Здесь собирается движок для [AeroBrowser](https://github.com/NEXTSINT/AeroBrowser): Chromium Embedded Framework (CEF) для Windows x64 с форматами H.264, AAC и HEVC.

В [официальных сборках CEF](https://cef-builds.spotifycdn.com/index.html) этих форматов нет ([cef#3559](https://github.com/chromiumembedded/cef/issues/3559)), поэтому в них не играет видео на TikTok, Instagram, X, Twitch и многих других сайтах.

## Из чего и как

- Исходники официальные: [chromiumembedded/cef](https://github.com/chromiumembedded/cef) и Chromium, без своих изменений в коде.
- Отличие от официальной сборки в двух настройках: `proprietary_codecs=true` и `ffmpeg_branding=Chrome`. Ещё отключены отладочные символы.
- Собирается целиком на серверах GitHub, около 20 часов. Версия записана в файле `CEF_VERSION`.
- Готовый архив, его SHA-256 и список настроек (`args.gn`) лежат в [релизах](https://github.com/NEXTSINT/AeroBrowser-engine/releases).

## Запуск

Actions → Build CEF → Run workflow. Для другой версии сначала поменять `CEF_VERSION`.

## Лицензии

Скрипты сборки взяты из [KodeinKoders/BoCEFwPC](https://github.com/KodeinKoders/BoCEFwPC) (MIT, авторы в файле `LICENSE`). У CEF и Chromium свои лицензии, они лежат внутри архива.

H.264, AAC и HEVC во многих странах защищены патентами. За нужные лицензии отвечает тот, кто распространяет сборку.
