#!/bin/sh
# Собирает публикуемую папку public/ (только файлы приложения, без тестов и скриншотов). Используется Render.
set -e
rm -rf public && mkdir -p public
cp -r index.html styles.css i18n.js icons.js app.js games.js arcade.js alive.js walk3d.js vendor prototype capybara.svg capybara-plush.png fonts manifest.json sw.js icons locales public/
echo "built public/"
