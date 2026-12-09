#!/bin/sh
# Собирает публикуемую папку public/ (только файлы приложения, без тестов и скриншотов). Используется Render.
set -e
rm -rf public && mkdir -p public
cp -r index.html styles.css i18n.js icons.js native.js app.js games.js arcade.js lb.js house.js alive.js walk3d.js vendor prototype capybara.svg capybara-plush.png capa64.webp fonts manifest.json sw.js icons locales public/
mkdir -p public/voices/ru public/voices/en
cp -r voices/ru/. public/voices/ru/
cp -r voices/en/. public/voices/en/
cp voices/manifest.json public/voices/
echo "built public/"
