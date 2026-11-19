# Avtochexol development stack

Loyiha Next.js frontend, Strapi CMS va PostgreSQL ma'lumotlar bazasidan iborat.
Avtomobillar, avtomobil turlari, xizmatlar va narxlar Strapi admin panelida
boshqariladi. Kontent turlari va integratsiyalar bo'yicha batafsil qo'llanma:
[Strapi README](./strapi/README.md).

## Ishga tushirish

Docker va Docker Compose o'rnatilgan bo'lishi kerak. Root papkada:

```sh
docker compose up --build
```

Birinchi ishga tushirishda image'lar va npm paketlari yuklanadi. Keyingi
ishga tushirish uchun `docker compose up` yetarli.

- Next.js: http://localhost:3000
- Strapi boshqaruv paneli: http://localhost:1337/admin
- Strapi API: http://localhost:1337
- PostgreSQL: `localhost:5433` (host portini `.env` orqali o'zgartirish mumkin)

`.env` faylida lokal portlar, PostgreSQL ulanishi va Strapi kalitlari bor.
Compose ushbu faylni ikkala ilovaga ham beradi. Xavfsizroq boshqarish uchun
namuna `.env.example` faylida ham saqlangan. Telegram va Instagram kalitlari
bo'sh turadi; integratsiyalarni yoqishdan oldin ularni kiriting. `.env` ichidagi qiymatlar faqat
lokal ishlab chiqish uchun; production'ga chiqarishdan oldin parol va barcha
Strapi secret'larini almashtiring. `NEXT_PUBLIC_STRAPI_URL` brauzerdan
foydalaniladigan manzil, `STRAPI_API_URL` esa Docker tarmog'idagi manzildir.

## Media va Cloudflare R2

Lokal ishlab chiqishda `UPLOAD_PROVIDER=local` media fayllarni Strapi diskida
saqlaydi. Production'da `UPLOAD_PROVIDER=r2` qilib, shu env sozlamalarini
Strapi serveriga kiriting: `R2_ENDPOINT`, `R2_BUCKET`, `R2_PUBLIC_URL`,
`R2_ACCESS_KEY_ID` va `R2_SECRET_ACCESS_KEY`. Secret'larni `.env.example`,
source control yoki brauzerga beriladigan `NEXT_PUBLIC_*` o'zgaruvchilariga
yozmang; production secret manager'dan bering. R2 kalitlari faqat kerakli
bucket uchun S3 Object Read/Write huquqiga ega bo'lsin.

Bucket rasmlarni ommaviy ko'rsatish uchun public bo'lishi yoki unga Cloudflare
custom domain ulangani kerak. `R2_PUBLIC_URL` sifatida shu HTTPS media domenini
bering; shu qiymatni production frontend uchun `NEXT_PUBLIC_MEDIA_URL` ga ham
bering. Production uchun custom domain tavsiya qilinadi. R2 S3 API endpoint'i
va public media URL'i alohida manzillardir. Lokal va production frontendlarda
`NEXT_PUBLIC_STRAPI_URL` tashqaridan ochiladigan Strapi URL'i bo'lishi kerak;
`STRAPI_API_URL` esa faqat serverlar orasidagi ichki ulanish uchun. Shu
ajratish R2'ga o'tishdan oldingi lokal uploadlarni ham, yangi R2 media
URL'larini ham brauzerga to'g'ri yetkazadi. R2'ga o'tishdan avval
`strapi/public/uploads/` dagi mavjud fayllarni bucket ichidagi `uploads/`
prefixiga ko'chiring; yangi yuklamalar ham shu prefixda saqlanadi.

## GitHub va Railway production deploy

Loyiha bitta GitHub repository ichida qoladi, Railway'da esa uchta alohida
service bo'ladi: PostgreSQL, Strapi va Next.js. `next/railway.json` va
`strapi/railway.json` Dockerfile build, start va health check sozlamalarini
beradi. Railway'da GitHub repository'ni ikkita app service'ga ulang va Root
Directory'ni mos ravishda `/strapi` hamda `/next` qiling. Ikkala service ham
o'z papkasidagi `railway.json` va Dockerfile'dan foydalanadi. PostgreSQL uchun
Railway PostgreSQL service yarating; Docker Compose production uchun kerak emas.

**Strapi Railway service variables:**

- `NODE_ENV=production`, `HOST=0.0.0.0`, `DATABASE_CLIENT=postgres`.
- `DATABASE_URL` qiymatini Railway PostgreSQL service'ining private
  `DATABASE_URL` reference'iga ulang. Railway'dagi database SSL talabiga
  mos ravishda `DATABASE_SSL` ni sozlang.
- `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT`,
  `JWT_SECRET`, `ENCRYPTION_KEY`: har biri uchun yangi, takrorlanmaydigan
  secret yarating va Railway Variables'da saqlang. `APP_KEYS` vergul bilan
  ajratilgan ikkita secret bo'ladi.
- `UPLOAD_PROVIDER=r2`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_PUBLIC_URL`,
  `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`: R2 bo'limida ko'rsatilganidek.
  S3 credentials'ni faqat Railway Variables'da maxfiy qiymat sifatida saqlang.
- `STRAPI_PUBLIC_URL=https://<strapi-domain>` va
  `NEXT_PUBLIC_SITE_URL=https://<site-domain>`.
- Telegram/Instagram integratsiyalaridan foydalansangiz, quyidagi ixtiyoriy
  o'zgaruvchilarni ham kiriting.

**Next.js Railway service variables:**

- `NEXT_PUBLIC_STRAPI_URL=https://<strapi-domain>`: ommaga ochiq Strapi URL'i.
- `NEXT_PUBLIC_SITE_URL=https://<site-domain>` ба
  `NEXT_PUBLIC_MEDIA_URL=https://storage.avtochexol.uz`.
- `STRAPI_API_URL=http://<strapi-private-domain>:1337`: Next.js serveridan
  Strapi'ga private network orqali ulanish URL'i.

`NEXT_PUBLIC_*` qiymatlari Docker build vaqtida Next.js bundle'ga yoziladi.
Shuning uchun avval Railway Variables'da sozlang, keyin service'ni redeploy
qiling. Avval Railway public domain'larini yarating, so'ng Strapi URL'ni
Next.js'ga, sayt URL'ni Strapi'ga kiriting. `STRAPI_API_URL` uchun Strapi
service'ining Railway private domain'idan foydalaning; `.railway.internal`
manzilini brauzerga beriladigan `NEXT_PUBLIC_*` qiymatlariga qo'ymang.

**Ixtiyoriy ijtimoiy tarmoq integratsiyalari:** `TELEGRAM_BOT_TOKEN`,
`TELEGRAM_ORDERS_CHAT_ID`, `TELEGRAM_CHANNEL_ID`,
`TELEGRAM_CHANNEL_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`,
`INSTAGRAM_GRAPH_API_VERSION`, `INSTAGRAM_ACCESS_TOKEN`,
`INSTAGRAM_BUSINESS_ACCOUNT_ID`, `INSTAGRAM_HASHTAGS`. Token va webhook
secret'ni faqat Railway Variables'da saqlang. Telegram webhook manzili:
`https://<strapi-domain>/api/integrations/telegram/webhook`. Webhook'ni
sozlayotganda Telegram'ga `TELEGRAM_WEBHOOK_SECRET` bilan bir xil secret bering.

Repository'ga `.env` fayl yoki credential'larni push qilmang. Root
`.gitignore` `.env` fayllarini, app ignore fayllari esa o'z app ichidagi env
fayllarini chiqarib tashlaydi; GitHub'ga faqat `.env.example` namunalarini
yuboring. GitHub Actions CI Next.js lint/typecheck/build va Strapi
typecheck/build tekshiruvlarini bajaradi. Production'ga chiqarishdan avval
Railway service variables, custom domain'lar, PostgreSQL ulanishi, R2 upload va
read, Telegram buyurtma xabari hamda Instagram media publication'ni alohida
sinab chiqing.

## Sayt frontend

Next.js bosh sahifasi taqdim etilgan HTML shablon uslubida moslashtirilgan:
narxnoma va xizmatlar tanlash, oldin/keyin portfolio, maqolalar, videolar,
market savati, aloqa va mobil ko'rinish. Kontent Strapi API'dan olinadi;
Strapi'dagi rasmlar va videolar admin panelida boshqariladi. Public rolida
frontend o'qiydigan kontent turlari uchun `find`/`findOne` ruxsatlarini yoqish
bo'yicha ko'rsatmalar [Strapi README](./strapi/README.md) faylida bor.

Market buyurtmasi `POST /api/orders` orqali Next.js serveridan Strapi'ga
uzatiladi. Narxlarni frontenddan ishonchli deb qabul qilmaymiz: backend savat
narxlarini qayta tekshiradi, buyurtmani saqlaydi va sozlangan Telegram botga
xabar yuboradi. Maqola havolalari `/maqola/<slug>` ko'rinishida; izohlar
moderatsiya uchun Strapi'ga yuboriladi. Ijtimoiy tarmoqdan import qilingan
postlar Instagram/Telegram manbalariga havola sifatida ko'rsatiladi.

Ichki foydalanish uchun `/kalkulyator` sahifasi Strapi'dagi avtomobil
narxnomasini olib, xizmat narxlarini belgilash va qo'shimcha xarajatlarni
hisoblash imkonini beradi. Sahifa umumiy navigatsiyada ko'rsatilmaydi; manzilni
to'g'ridan-to'g'ri ochib foydalaniladi.

## Buyruqlar

```sh
docker compose logs -f          # Loglarni ko'rish
docker compose down             # Konteynerlarni to'xtatish
docker compose up --build       # Kod yoki Docker sozlamalarini yangilash
```

PostgreSQL ma'lumotlari `postgres_data` nomli Docker volume'da saqlanadi va
oddiy `docker compose down` vaqtida o'chmaydi.
