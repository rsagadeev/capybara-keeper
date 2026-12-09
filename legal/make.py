# Генерирует legal/privacy.{ru,en}.html и legal/terms.{ru,en}.html. Запуск: python3 legal/make.py
# Заглушки для Рена помечены [[...]] и выделены жёлтым на странице.
import re, os
D = os.path.dirname(os.path.abspath(__file__))
EFFECTIVE = {'en': '9 December 2026', 'ru': '9 декабря 2026 г.'}
CSS = 'body{font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#23303D;background:#FFF8EC;margin:0}main{max-width:760px;margin:0 auto;padding:24px 20px 60px}h1{font-size:28px;margin:8px 0 4px}h2{font-size:20px;margin:28px 0 8px}table{border-collapse:collapse;width:100%;font-size:14px}td,th{border:1px solid #E6DCC8;padding:6px 8px;vertical-align:top;text-align:left}th{background:#FFF1D6}.ph{background:#FFE08A;padding:0 4px;border-radius:4px;font-weight:700}.top{display:flex;gap:14px;justify-content:flex-end;font-size:14px}.top a{color:#6B7A8C}small{color:#6B7A8C}'
def page(lang, kind, title, body):
    other = 'ru' if lang == 'en' else 'en'
    nav = '<div class="top"><a href="/%s?lang=%s">%s</a><a href="/%s?lang=%s">%s</a><a href="/%s?lang=%s">%s</a></div>' % (
        'terms' if kind == 'privacy' else 'privacy', lang, ('Terms of use' if kind == 'privacy' else 'Privacy policy') if lang == 'en' else ('Условия использования' if kind == 'privacy' else 'Политика конфиденциальности'),
        kind, other, 'Русский' if other == 'ru' else 'English', kind, lang, '')
    nav = nav.replace('<a href="/%s?lang=%s"></a>' % (kind, lang), '')
    body = re.sub(r'\[\[(.+?)\]\]', r'<span class="ph">[\1]</span>', body)
    html = '<!doctype html><html lang="%s"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="index"><title>%s — Capybara</title><style>%s</style></head><body><main>%s%s</main></body></html>\n' % (lang, title, CSS, nav, body)
    open(os.path.join(D, '%s.%s.html' % (kind, lang)), 'w').write(html)

PRIV_EN = '''
<h1>Privacy policy</h1>
<small>Capybara — From Screen Time to Play Time · iOS, Android and web app · Effective: {EFF} · Version 1.0</small>
<p>Capybara is a game for children aged about 5–9 and their parents. A parent sets a screen-time session; when it ends a friendly capybara “calls” the child back, and the child plays with the capybara instead of the screen. This policy explains, in plain words, what data the app uses, why, where it goes and how a parent can delete it.</p>
<p><b>Who we are.</b> The app is provided by [[LEGAL ENTITY — full name of the person or company]], [[POSTAL ADDRESS]] (“we”). Contact for any privacy question or deletion request: [[CONTACT EMAIL]]. We answer within 30 days.</p>
<h2>The short version</h2>
<ul>
<li>No accounts, no sign-in, no e-mail or phone number from the child.</li>
<li>No advertising of any kind, no third-party analytics or tracking SDKs, no selling or sharing of data for marketing.</li>
<li>No chat or messages between users.</li>
<li>Most data stays only on the device. The server receives only what a feature needs and deletes it quickly.</li>
<li>The grown-up area (settings, leaderboard, rewards) is protected by a parental gate.</li>
<li>A parent can delete everything at any time: Settings → “Reset all data”, or by e-mail.</li>
</ul>
<h2>1. Data stored only on the device</h2>
<p>Stored in the app’s private storage on the phone; it is not sent to us unless a feature below needs it: the pet’s name and the child’s first name or nickname if a parent types it; the photo of the child’s toy taken in the app and the cartoon pictures made from it; game scores and the local “Records” table; session history, rewards and settings; a technical microphone log (timestamps and error codes only, no sound and no words). Deleting the app or using “Reset all data” erases all of this.</p>
<h2>2. Data processed on our server</h2>
<table><tr><th>Data</th><th>Why</th><th>How long we keep it</th></tr>
<tr><td>Random device identifier created by the app (not the advertising ID, not linked to any person)</td><td>To tie a request to the same phone, limit abuse (rate limits) and deliver results</td><td>As long as related data below exists</td></tr>
<tr><td>Session schedule: start/end time and the notification texts</td><td>To send the “time is up” reminder (web version)</td><td>Deleted automatically 12 hours after the session ends</td></tr>
<tr><td>Web push subscription (web version only)</td><td>To deliver reminders in the browser</td><td>Until the parent turns notifications off or resets the app</td></tr>
<tr><td>Toy photo, the child’s spoken or typed wish (“make my capybara a rocker”), the voice recording of that wish</td><td>To draw the toy as a cartoon pet and to change its outfit or house (see section 3)</td><td>Not written to disk. The voice recording is forwarded and discarded immediately; pictures are kept in memory for up to 10 minutes so the phone can download them</td></tr>
<tr><td>World leaderboard entry — only if a parent turns it on: first name or nickname (max 16 characters, first word only, filtered for bad words), country flag, a tiny 64×64 picture of the toy, best score, and a one-way hash of the device identifier</td><td>To show a friendly world records table</td><td>Until the parent turns the leaderboard off (the entry is deleted at once), resets the app, or asks us</td></tr>
<tr><td>Technical logs: time, request type, first 6 characters of the device identifier, IP address used for rate limiting, error codes</td><td>Security, abuse prevention and fixing bugs</td><td>Up to 30 days</td></tr>
</table>
<p>In the store version of the app the world leaderboard is <b>off by default</b>; it is enabled only by a parent behind the parental gate. The country is taken from the network location (country only, never the precise location) or from the phone language.</p>
<h2>3. Artificial-intelligence features and OpenAI</h2>
<p>To turn a toy photo into a cartoon pet, to understand a spoken wish and to draw a new outfit or house, the server sends the photo, the recording or the text to <b>OpenAI</b> (OpenAI, L.L.C., USA) as our service provider. Before any picture is drawn, every text wish is checked by a word filter and by OpenAI’s free moderation service, and every resulting picture is checked again; anything unsafe is refused with a friendly message. OpenAI processes this data under its API terms: it does not use API data to train its models and may keep it for up to 30 days only to detect abuse [[CONFIRM: or “zero data retention” if enabled for our account]]. We never send the child’s name, the device identifier or the location to OpenAI. The app asks the child to photograph a <b>toy</b>, not a person; parents should make sure no faces are in the photo. Voice is used only to replace typing and is not kept by us.</p>
<h2>4. Permissions on the phone</h2>
<ul><li><b>Microphone</b> — only while the child holds the microphone button to say a wish.</li><li><b>Camera / photos</b> — only when the toy photo is taken or picked.</li><li><b>Notifications</b> — local reminders on the phone when the screen time is over; scheduled on the device.</li></ul>
<p>Each permission can be refused; the app still works (wishes can be typed, the drawn capybara is used instead of a photo).</p>
<h2>5. Children and parents (COPPA, GDPR-K)</h2>
<p>The app is designed for use by a child together with a parent. We do not knowingly collect more personal information from a child than is reasonably necessary to play. Features that send data outside the phone are controlled by the parent: the toy photo is taken during the parent’s setup, voice and text wishes for outfits and houses work only after a parent agrees once behind the parental gate (store version), and the world leaderboard is off until a parent turns it on. Where the law requires verifiable parental consent (for example COPPA in the USA for children under 13, or the GDPR in the EU for children under 13–16 depending on the country), the parent gives it by setting up the app and enabling these features; a parent may withdraw consent at any time by turning a feature off or resetting the app. Parents can ask us to review, correct or delete their child’s data and to stop further processing: use Settings → “Reset all data” (it deletes the leaderboard entry, the notification subscription and the session schedule on our server at once, then everything on the phone), or write to [[CONTACT EMAIL]].</p>
<h2>6. Legal basis (EU/UK/Cyprus GDPR)</h2>
<p>Performance of the service requested by the parent (Art. 6(1)(b)), parental consent for the optional AI and leaderboard features (Art. 6(1)(a) and Art. 8), and our legitimate interest in security and abuse prevention (Art. 6(1)(f)). You have the right of access, rectification, erasure, restriction, portability and objection, and you may complain to your data-protection authority (in Cyprus: the Commissioner for Personal Data Protection). The data controller is [[LEGAL ENTITY]].</p>
<h2>7. Where the data is processed</h2>
<p>Our server runs on Render (Render Services, Inc.) [[REGION — e.g. Frankfurt, EU / Oregon, USA]]; OpenAI processes AI requests in the USA. Transfers outside the EU rely on the providers’ Standard Contractual Clauses. All traffic is encrypted (HTTPS).</p>
<h2>8. What we never do</h2>
<p>No ads, no in-app purchases, no third-party analytics, no tracking across apps or websites, no profiling, no sale of personal data, no public profiles, no chat, no links out of the app outside the parent area.</p>
<h2>9. Changes</h2>
<p>If we change this policy we will update the date above and, for important changes, show a notice in the parent area of the app.</p>
'''
PRIV_RU = '''
<h1>Политика конфиденциальности</h1>
<small>Capybara — From Screen Time to Play Time · приложение для iOS, Android и веб · Действует с {EFF} · Версия 1.0</small>
<p>Capybara — игра для детей примерно 5–9 лет и их родителей. Взрослый запускает сеанс экранного времени, а когда он заканчивается, добрая капибара «зовёт» ребёнка, и он играет с ней вместо экрана. Здесь простыми словами объяснено, какие данные использует приложение, зачем, куда они попадают и как родитель может их удалить.</p>
<p><b>Кто мы.</b> Приложение предоставляет [[ЮРИДИЧЕСКОЕ ЛИЦО — полное имя или название компании]], [[ПОЧТОВЫЙ АДРЕС]] («мы»). По любым вопросам о данных и для удаления пишите на [[EMAIL ДЛЯ СВЯЗИ]]. Мы отвечаем в течение 30 дней.</p>
<h2>Коротко</h2>
<ul>
<li>Нет аккаунтов и входа, мы не спрашиваем у ребёнка почту или телефон.</li>
<li>Нет никакой рекламы, сторонней аналитики и трекеров, данные не продаются и не передаются для маркетинга.</li>
<li>Нет чата и сообщений между пользователями.</li>
<li>Большая часть данных хранится только на телефоне. Сервер получает лишь то, что нужно функции, и быстро это удаляет.</li>
<li>Взрослый раздел (настройки, таблица рекордов, награды) защищён родительским замком.</li>
<li>Родитель может удалить всё в любой момент: Настройки → «Сбросить все данные» или письмом.</li>
</ul>
<h2>1. Что хранится только на телефоне</h2>
<p>В закрытом хранилище приложения на телефоне, к нам не отправляется, если этого не требует функция ниже: имя питомца и имя или прозвище ребёнка, если его ввёл взрослый; фото игрушки, сделанное в приложении, и мультяшные картинки из него; очки в играх и местная таблица «Рекорды»; история сеансов, награды и настройки; технический журнал микрофона (только время и коды ошибок, без звука и слов). При удалении приложения или «Сбросить все данные» всё это стирается.</p>
<h2>2. Что обрабатывается на нашем сервере</h2>
<table><tr><th>Данные</th><th>Зачем</th><th>Сколько храним</th></tr>
<tr><td>Случайный идентификатор устройства, созданный приложением (не рекламный ID, не связан с человеком)</td><td>Связать запросы одного телефона, ограничить злоупотребления и вернуть результат</td><td>Пока существуют данные ниже</td></tr>
<tr><td>Расписание сеанса: время начала и конца, тексты уведомлений</td><td>Отправить напоминание «время вышло» (веб-версия)</td><td>Удаляется автоматически через 12 часов после конца сеанса</td></tr>
<tr><td>Подписка на веб-пуши (только веб-версия)</td><td>Доставлять напоминания в браузер</td><td>Пока взрослый не выключит уведомления или не сбросит приложение</td></tr>
<tr><td>Фото игрушки, сказанное или написанное желание ребёнка («сделай капибару рокером»), запись голоса с этим желанием</td><td>Нарисовать игрушку мультяшным питомцем, сменить ей наряд или домик (см. раздел 3)</td><td>На диск не записываются. Запись голоса пересылается и сразу удаляется; картинки держатся в памяти до 10 минут, чтобы телефон успел их забрать</td></tr>
<tr><td>Запись в мировой таблице — только если её включил взрослый: имя или прозвище (до 16 знаков, только первое слово, с фильтром плохих слов), флаг страны, крошечная картинка игрушки 64×64, лучший счёт и необратимый хеш идентификатора устройства</td><td>Показать дружелюбную мировую таблицу рекордов</td><td>Пока взрослый не выключит таблицу (запись сразу удаляется), не сбросит приложение или не попросит нас</td></tr>
<tr><td>Технические журналы: время, тип запроса, первые 6 знаков идентификатора, IP-адрес для ограничения частоты, коды ошибок</td><td>Безопасность, защита от злоупотреблений, исправление ошибок</td><td>До 30 дней</td></tr>
</table>
<p>В версии из магазинов мировая таблица <b>по умолчанию выключена</b>, её включает только взрослый за родительским замком. Страна определяется по сети (только страна, никогда не точное место) или по языку телефона.</p>
<h2>3. Функции искусственного интеллекта и OpenAI</h2>
<p>Чтобы превратить фото игрушки в мультяшного питомца, понять сказанное желание и нарисовать новый наряд или домик, сервер отправляет фото, запись или текст в <b>OpenAI</b> (OpenAI, L.L.C., США) как нашему подрядчику. Прежде чем что-то рисовать, каждое желание проверяется фильтром слов и бесплатной модерацией OpenAI, а готовая картинка проверяется ещё раз; всё небезопасное вежливо отклоняется. OpenAI обрабатывает эти данные по условиям своего API: не обучает на них модели и может хранить их до 30 дней только для выявления злоупотреблений [[УТОЧНИТЬ: или «нулевое хранение», если оно включено для нашего аккаунта]]. Мы никогда не отправляем в OpenAI имя ребёнка, идентификатор устройства или местоположение. Приложение просит сфотографировать <b>игрушку</b>, а не человека; родителям стоит следить, чтобы в кадр не попадали лица. Голос используется только вместо набора текста и у нас не хранится.</p>
<h2>4. Разрешения на телефоне</h2>
<ul><li><b>Микрофон</b> — только пока ребёнок держит кнопку микрофона, чтобы сказать желание.</li><li><b>Камера и фото</b> — только когда снимается или выбирается фото игрушки.</li><li><b>Уведомления</b> — местные напоминания на телефоне, когда экранное время закончилось; планируются на самом устройстве.</li></ul>
<p>От любого разрешения можно отказаться, приложение продолжит работать (желание можно написать, вместо фото — нарисованная капибара).</p>
<h2>5. Дети и родители (COPPA, GDPR-K)</h2>
<p>Приложение рассчитано на ребёнка вместе с родителем. Мы сознательно не собираем у ребёнка больше личной информации, чем разумно нужно для игры. Функции, которые отправляют данные за пределы телефона, контролирует взрослый: фото игрушки делается при настройке приложения взрослым, голосовые и текстовые желания для нарядов и домиков работают только после того, как взрослый один раз согласится за родительским замком (версия из магазинов), а мировая таблица выключена, пока её не включит взрослый. Там, где закон требует проверяемого согласия родителя (например, COPPA в США для детей до 13 лет или GDPR в ЕС для детей до 13–16 лет в зависимости от страны), родитель даёт его, настраивая приложение и включая эти функции; согласие можно отозвать в любой момент, выключив функцию или сбросив приложение. Родители могут попросить нас показать, исправить или удалить данные ребёнка и прекратить их обработку: нажмите Настройки → «Сбросить все данные» (сразу удаляет на нашем сервере запись в таблице рекордов, подписку на уведомления и расписание сеанса, затем всё на телефоне) или напишите на [[EMAIL ДЛЯ СВЯЗИ]].</p>
<h2>6. Правовые основания (GDPR ЕС/Великобритании/Кипра)</h2>
<p>Исполнение услуги, о которой просит родитель (ст. 6(1)(b)), согласие родителя на необязательные функции ИИ и таблицу рекордов (ст. 6(1)(a) и ст. 8), наш законный интерес в безопасности и защите от злоупотреблений (ст. 6(1)(f)). У вас есть право на доступ, исправление, удаление, ограничение, переносимость и возражение, а также право пожаловаться в надзорный орган (на Кипре — Комиссар по защите персональных данных). Оператор данных — [[ЮРИДИЧЕСКОЕ ЛИЦО]].</p>
<h2>7. Где обрабатываются данные</h2>
<p>Наш сервер работает на Render (Render Services, Inc.) [[РЕГИОН — например, Франкфурт, ЕС / Орегон, США]]; запросы к ИИ обрабатывает OpenAI в США. Передача за пределы ЕС — на основе стандартных договорных условий поставщиков. Весь обмен зашифрован (HTTPS).</p>
<h2>8. Чего мы никогда не делаем</h2>
<p>Нет рекламы, покупок в приложении, сторонней аналитики, слежки между приложениями и сайтами, профилирования, продажи данных, публичных профилей, чата и ссылок из приложения вне взрослого раздела.</p>
<h2>9. Изменения</h2>
<p>Если политика изменится, мы обновим дату выше, а о важных изменениях сообщим во взрослом разделе приложения.</p>
'''
TERMS_EN = '''
<h1>Terms of use</h1>
<small>Capybara — From Screen Time to Play Time · Effective: {EFF}</small>
<p>These terms are an agreement between you (the parent or legal guardian who installs and sets up the app) and [[LEGAL ENTITY]], [[POSTAL ADDRESS]], contact [[CONTACT EMAIL]]. By using the app you accept them on behalf of yourself and your child.</p>
<h2>1. The service</h2>
<p>Capybara helps families make screen time end gently: a parent starts a timed session, the app reminds the child when it is over and offers playful activities with a virtual capybara. The app is free, has no advertising and no in-app purchases. Some features (drawing the toy as a pet, outfits and houses, voice wishes, world records) need the internet and our server; they may be limited per day, changed or temporarily unavailable.</p>
<h2>2. For parents</h2>
<ul><li>The app is meant for children with a parent’s supervision. The parent decides the screen-time rules and is responsible for using the app with the child.</li><li>The grown-up area is protected by a parental gate; please do not share the answer with the child.</li><li>The app does not technically block other apps on the phone; it is a friendly reminder and game, not a parental-control system.</li></ul>
<h2>3. Acceptable use</h2>
<p>Do not try to break, overload or reverse-engineer the service, submit false scores, or use the app to create harmful, violent, sexual, hateful or illegal content. Photos must be of toys or objects, not of people. We may refuse a wish, remove a leaderboard name, or block a device that misuses the service.</p>
<h2>4. Pictures made in the app</h2>
<p>Pictures are created automatically by artificial intelligence from your toy photo and your child’s wish. You may keep and share them for personal, non-commercial use. They may sometimes look unexpected; you can delete any picture in the app. We do not claim ownership of your photos.</p>
<h2>5. Privacy</h2>
<p>How we handle data is described in the <a href="/privacy">Privacy policy</a>, which is part of these terms.</p>
<h2>6. No warranty, liability</h2>
<p>The app is provided “as is”. To the extent permitted by law we are not liable for indirect damages or for a missed reminder (for example if the phone is off, muted or offline). Nothing in these terms limits rights you have as a consumer under the law of your country.</p>
<h2>7. App stores</h2>
<p>If you downloaded the app from the Apple App Store, these terms are between you and us, not Apple; Apple has no obligation to provide support or maintenance and is a third-party beneficiary of these terms (Apple’s standard Licensed Application End User License Agreement also applies). Google Play’s terms apply to downloads from Google Play.</p>
<h2>8. Changes and contact</h2>
<p>We may update these terms and will change the date above. Questions: [[CONTACT EMAIL]]. Governing law: [[GOVERNING LAW — e.g. Republic of Cyprus]].</p>
'''
TERMS_RU = '''
<h1>Условия использования</h1>
<small>Capybara — From Screen Time to Play Time · Действуют с {EFF}</small>
<p>Эти условия — соглашение между вами (родителем или законным представителем, который устанавливает и настраивает приложение) и [[ЮРИДИЧЕСКОЕ ЛИЦО]], [[ПОЧТОВЫЙ АДРЕС]], связь: [[EMAIL ДЛЯ СВЯЗИ]]. Пользуясь приложением, вы принимаете их за себя и своего ребёнка.</p>
<h2>1. Сервис</h2>
<p>Capybara помогает семье мягко заканчивать экранное время: взрослый запускает сеанс с таймером, приложение напоминает ребёнку, когда время вышло, и предлагает поиграть с виртуальной капибарой. Приложение бесплатное, без рекламы и без покупок внутри. Некоторым функциям (нарисовать игрушку питомцем, наряды и домики, голосовые желания, мировые рекорды) нужны интернет и наш сервер; у них может быть дневной лимит, они могут меняться или временно не работать.</p>
<h2>2. Для родителей</h2>
<ul><li>Приложение предназначено для детей под присмотром родителя. Правила экранного времени решает взрослый, и он отвечает за использование приложения вместе с ребёнком.</li><li>Взрослый раздел защищён родительским замком; пожалуйста, не говорите ребёнку ответ.</li><li>Приложение технически не блокирует другие приложения на телефоне; это дружелюбное напоминание и игра, а не система родительского контроля.</li></ul>
<h2>3. Допустимое использование</h2>
<p>Не пытайтесь взломать, перегрузить или разобрать сервис, отправлять ложные рекорды или создавать с помощью приложения вредный, жестокий, сексуальный, оскорбительный или незаконный контент. Фото должны быть игрушек или предметов, а не людей. Мы можем отклонить желание, убрать имя из таблицы рекордов или заблокировать устройство, которое злоупотребляет сервисом.</p>
<h2>4. Картинки, созданные в приложении</h2>
<p>Картинки создаются автоматически искусственным интеллектом из фото игрушки и желания ребёнка. Вы можете хранить их и делиться ими для личных некоммерческих целей. Иногда они выглядят неожиданно; любую картинку можно удалить в приложении. Мы не претендуем на права на ваши фото.</p>
<h2>5. Конфиденциальность</h2>
<p>Как мы обращаемся с данными, описано в <a href="/privacy?lang=ru">Политике конфиденциальности</a>, она — часть этих условий.</p>
<h2>6. Без гарантий, ответственность</h2>
<p>Приложение предоставляется «как есть». В пределах, разрешённых законом, мы не отвечаем за косвенный ущерб или за пропущенное напоминание (например, если телефон выключен, без звука или без сети). Ничто в этих условиях не ограничивает ваши права потребителя по закону вашей страны.</p>
<h2>7. Магазины приложений</h2>
<p>Если вы скачали приложение в Apple App Store, эти условия заключены между вами и нами, а не Apple; Apple не обязана оказывать поддержку и обслуживание и является третьей стороной-выгодоприобретателем этих условий (также действует стандартное лицензионное соглашение Apple для конечного пользователя). При загрузке из Google Play действуют условия Google Play.</p>
<h2>8. Изменения и связь</h2>
<p>Мы можем обновлять условия и будем менять дату выше. Вопросы: [[EMAIL ДЛЯ СВЯЗИ]]. Применимое право: [[ПРИМЕНИМОЕ ПРАВО — например, Республика Кипр]].</p>
'''
for lang, kind, title, body in [('en','privacy','Privacy policy',PRIV_EN),('ru','privacy','Политика конфиденциальности',PRIV_RU),('en','terms','Terms of use',TERMS_EN),('ru','terms','Условия использования',TERMS_RU)]:
    page(lang, kind, title, body.replace('{EFF}', EFFECTIVE[lang]))
print('ok')
