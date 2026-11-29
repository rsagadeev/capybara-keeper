#!/bin/sh
# Собирает публикуемую папку public/ (только файлы приложения, без тестов и скриншотов). Используется Render.
set -e
rm -rf public && mkdir -p public
cp -r index.html styles.css i18n.js app.js capybara.svg manifest.webmanifest sw.js icons locales public/
echo "built public/"
