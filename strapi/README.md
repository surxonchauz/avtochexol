# Strapi backend

Strapi 5 backend is in this folder. Run it with `docker compose up --build`
from the project root. Admin: http://localhost:1337/admin.

## Admin panelda ma'lumot kiritish

Admin panel: `http://localhost:1337/admin`. Chap menyudan kerakli bo‘limni
tanlang, **Create new entry** (yangi yozuv) tugmasini bosing, maydonlarni
to‘ldiring va **Save** (saqlash) ni bosing. Saytda ko‘rsatish uchun
**Publish** (nashr qilish) ni ham bosing. Keyinroq o‘zgartirsangiz, yana
**Save** va **Publish** qiling. Nashr qilinmagan yozuv saytga chiqmaydi.

## Biznes boshqaruvi (ERP) kirishi

ERP uchun alohida sahifa `http://localhost:3000/business-admin`. U Strapi admin
hisobidan foydalanadi, ammo Strapi admin bo‘lishning o‘zi ERP huquqini
bermaydi. Birinchi sozlashda `.env` dagi `BUSINESS_ADMIN_EMAIL` qiymatiga aktiv
Strapi admin emailini yozing. Strapi ishga tushganda mos admin uchun `admin`
roli birinchi marta beriladi; keyingi ishga tushishlarda roli yoki faolligi
avtomatik tarzda o‘zgartirilmaydi. Qiymat bo‘sh bo‘lsa hech kimga ERP huquqi
avtomatik berilmaydi. Mavjud bo‘lmagan yoki bloklangan admin emaili ko‘rsatilsa,
Strapi xavfsizlik sabab ishga tushishni to‘xtatadi.

Kirish paroli Strapi admin login oqimida tekshiriladi. Next.js brauzerga
`HttpOnly`, `SameSite=Strict` cookie beradi; parol va bearer tokeni JavaScript
orqali o‘qilmaydi. ERP API har safar Strapi admin sessiyasini tekshiradi va
alohida membership bo‘lmasa so‘rovni rad etadi. Foydalanuvchini ERP’dan olib
tashlash uchun membership’ni `is_active=false` qilib belgilang; admin hisobini
o‘chirish shart emas.

### ERP’da mijoz va buyurtmalar

`/business-admin` sahifasidagi **Mijozlar** bo‘limidan mijoz qo‘shing.
**Buyurtmalar** bo‘limida mijozni tanlab, xizmat, miqdor, birlik narxi va
chegirmani kiriting. Buyurtma raqami avtomatik yaratiladi; jami va chegirma
serverda hisoblanadi. Buyurtmaga bir nechta xizmat qo‘shish mumkin. Admin
buyurtma holatini **Yangi → Jarayonda → Tayyor → Topshirildi** tartibida
o‘zgartirishi yoki tugallanmagan buyurtmani bekor qilishi mumkin. Har bir amal
audit jurnalida saqlanadi.

Buyurtmada faqat Strapi admin panelining **Xizmatlar** bo‘limida yaratilgan
va nashr qilingan xizmatlar ko‘rinadi. Xizmat nomi yoki izohini o‘zgartirish
saytdagi narxlar bo‘limiga ham ta’sir qilishi mumkin.
Bu bosqichda buyurtma to‘lovi, material sarfi va xaridlar hali ulanmagan;
buyurtma yaratish pul qabul qilinganini anglatmaydi.

### Ombor va materiallar

`/business-admin` sahifasidagi **Ombor va materiallar** bo‘limida kategoriya,
material va yetkazib beruvchilarni kiriting. Yangi materialning qoldig‘i
avtomatik ravishda **0** bo‘ladi; qoldiqni bevosita tahrirlash o‘rniga
**Xaridlar** yoki **Qoldiqni tuzatish** bo‘limidan foydalaning.

Har bir xaridga yetkazib beruvchi, material, miqdor, birlik narxi va yetkazish
xarajatini kiriting. Tasdiqlangach, material omborga kirim qilinadi va o‘rtacha
tannarx yangilanadi. Bu yozuv yetkazib beruvchiga pul to‘langanini anglatmaydi.
Buyurtma materialini **Buyurtmaga sarf** bo‘limida qayd eting: shu paytdagi
o‘rtacha tannarx olinib, qoldiqdan ayriladi. Topshirilgan buyurtmaga material
qo‘shib bo‘lmaydi; sarf qilingan material bekor qilishda omborga qaytariladi.

`SEED_DEMO_CONTENT=true` үед `Demo — ...` нэртэй материалын ангилал болон
хоёр материал нэмэгдэнэ. Эдгээр нь **0 үлдэгдэлтэй**, худалдан авалт/зарлагын
хийсвэр гүйлгээгүй. Хэрэв санамсаргүйгээр хөдөлгөөн бүртгээгүй бол demo
материалыг устгаад дараа нь ангиллыг нь устгаж болно. Түүхэн хөдөлгөөнтэй
материалыг систем устгахгүй; хөдөлгөөнийг засах/устгахын оронд буцаалтын бичилт
хийнэ. Эхний demo бүртгэлийн seed хийгдсэний дараа marker үлддэг тул устгасан
demo мөрүүд сервер дахин эхлэхэд автоматаар сэргээгдэхгүй.

Yangi biznes jadvallari `business_` prefiksidan foydalanadi va alohida,
transaction/advisory-lock bilan himoyalangan migration ro‘yxatida qayd etiladi.
Mavjud sayt `orders`, `services`, narxlar va boshqa jadvallar o‘zgartirilmaydi.

### Moliya va to‘lovlar

`/business-admin` dagi **Moliya** bo‘limida naqd pul, bank va karta hisoblarini
oching. Boshlang‘ich qoldiqni faqat haqiqiy hisob qoldig‘i bilan kiriting:
qoldiq tranzaksiyalar jurnalidan hisoblanadi va qo‘lda tahrirlanmaydi.
Hisoblar orasidagi o‘tkazma bir hisobdan ayirilib, ikkinchisiga qo‘shiladi;
umumiy pul miqdori o‘zgarmaydi.

Buyurtmadan mijoz to‘lovini, material xarididan yetkazib beruvchiga to‘lovni,
yoki xarajat to‘lovini alohida qayd eting. Qisman to‘lov mumkin; qolgan qarz
avtomatik hisoblanadi. Ortiqcha to‘lov, hisobda mablag‘ yetarli bo‘lmagan chiqim
va takroriy yuborish server tomonidan rad etiladi. Mijozga pul qaytarish alohida
qaytarish yozuvi sifatida kiritiladi. To‘lov yoki qaytarish kiritilgan buyurtmani
bekor qilishdan oldin mijozga qolgan to‘lovni qaytaring.

Xarajatni kiritish pul yechmaydi. Xarajatning sanasi va summasi xarajat
hisobiga yoziladi, to‘lov esa faqat pul amalda berilganda alohida qayd etiladi.
Xarajat toifalari bevosita, operatsion yoki boshqa turga ajratiladi. Yopilgan
hisobot davriga sana qo‘yilgan moliyaviy yozuvlar kiritilmaydi. Bu bosqichda
demo hisoblar, boshlang‘ich qoldiqlar, xarajatlar yoki to‘lovlar avtomatik
yaratilmaydi; ularni faqat haqiqiy ma’lumot bilan kiriting.

### Hisobotlar va oy yakuni

**Moliya → Hisobotlar** bo‘limida kun, hafta, oy, yil yoki o‘zingiz tanlagan
sana oralig‘i uchun daromad-xarajat va pul oqimi alohida ko‘rsatiladi. Hisobot
avvalgi xuddi shu uzunlikdagi davr bilan so‘m va foizda taqqoslanadi; CSV
Excel’da ochiladi, PDF/chop etish brauzer orqali ishlaydi.

Foyda-zarar akkruel asosida: daromad faqat topshirilgan buyurtmalardan,
material sarfi harakat sanasidan, bevosita buyurtma xarajatlari buyurtma
topshirilgan sanadan, boshqa xarajatlar ular kiritilgan sanadan olinadi.
Kassa oqimi haqiqiy to‘lov sanasi bo‘yicha; hisoblar orasidagi o‘tkazma sof pul
oqimiga kirmaydi. Ombor qiymati, kassa qoldig‘i va debitor/kreditor qarzlar
davr oxiridagi tarixiy qiymat emas, hisobot tuzilgan paytdagi joriy snapshot
sifatida beriladi.

Faqat administrator roli tugagan oyni yopishi yoki qayta ochishi mumkin. Yopish
sababi va o‘sha paytdagi hisobot audit jurnalida saqlanadi; yopilgan oy sanasiga
to‘g‘ri keladigan buyurtma, ombor yoki moliyaviy o‘zgarishlar bloklanadi. Qayta
ochishda sabab kiritish shart; o‘zgarishlarning bari audit jurnalidan ko‘rinadi.

Maydon nomlari yonidagi qavs ichidagi nomlar koddagi texnik nomlardir. `slug`
odatda sarlavha yoki nomdan avtomatik tuziladi; uni o‘zgartirish shart emas.
Rasm/video maydonida **Media Library** dan fayl tanlang yoki yangi fayl yuklang.
Bog‘lanish maydonida avval tegishli bo‘limdagi yozuvlarni yarating, so‘ng
ro‘yxatdan tanlang. `Tartib raqami` (`sortOrder`) qancha kichik bo‘lsa,
yozuv shuncha oldin ko‘rinadi.

### Qaysi bo‘limdan boshlash kerak?

Narxnoma uchun: **Avtomobil turlari** (ixtiyoriy) → **Avtomobillar** →
**Xizmatlar** → **Avtomobil va xizmat narxlari**. Har bir narx yozuvida bitta
avtomobil, bitta xizmat va ularning narxini bog‘lang.

| Admin panel bo‘limi | Nima uchun ishlatiladi va maydonlar |
| --- | --- |
| **Avtomobil turlari** | Avtomobil toifasini kiriting. `name` — Sedan yoki Krossover kabi nom; `slug` — havola uchun avtomatik qisqa nom; `sortOrder` — ro‘yxatdagi tartib. |
| **Avtomobillar** | Narxlar uchun avtomobil yarating. `name` — Spark, Cobalt kabi model; `image` — saytdagi avtomobil rasmi (ixtiyoriy, bo‘sh bo‘lsa standart rasm chiqadi); `vehicleType` — avtomobil toifasi; `sortOrder` — tartibi. `slug` avtomatik. |
| **Xizmatlar** | Narxnomaga chiqadigan xizmat yarating. `name` — xizmat nomi; `description` — qisqa izoh; `sortOrder` — narxnomadagi tartib. Narxning o‘zi bu yerga emas, quyidagi **Avtomobil va xizmat narxlari** bo‘limiga kiritiladi. |
| **Avtomobil va xizmat narxlari** | Bitta xizmat narxini bitta avtomobilga belgilang. `vehicle` — avtomobil; `service` — xizmat; `amount` — so‘mdagi son, masalan `1500000` (valyuta belgisini yozmang); `priceType` — narx turi; `note` — izoh yoki shart; `sortOrder` — xizmatlar tartibi. Narx turi: `fixed` — aniq narx, `from` — shu narxdan boshlanadi, `quote` — kelishiladi, `not-set` — narx kiritilmagan. |
| **Bajarilgan ishlar** | Portfolio uchun ish kiriting. `title` — ish sarlavhasi; `description` — izoh; `vehicle` va `services` — tegishli avtomobil va xizmatlar; `beforeImage` — ish boshlanishidan oldingi rasm (ixtiyoriy); `afterImage` — ish tugagandan keyingi rasm (majburiy); `gallery` — qo‘shimcha rasm/video; `publishToInstagram` — Instagram’ga yuborishni so‘rash. `Instagram` holati va xato maydonlarini integratsiya o‘zi to‘ldiradi. |
| **Maqolalar** | Sayt maqolasi yarating. `title` — sarlavha; `excerpt` — qisqa kirish; `body` — maqolaning to‘liq matni (majburiy); `cover` — muqova rasmi; `publishToTelegram` — Telegram kanaliga yuborishni so‘rash. `Telegram` holati, havolasi va xato maydonlari avtomatik. |
| **Videolar** | `title` — video nomi; `description` — izoh; `video` — Strapi’ga yuklangan video yoki `videoUrl` — ommaga ochiq video havolasi; ikkalasidan bittasini ishlating. `thumbnail` — muqova rasmi; `publishToInstagram` — Instagram Reels’ga yuborishni so‘rash. Nashr holati maydonlari avtomatik. |
| **Do‘kon takliflari** | Saytdagi market mahsulotini yarating. `title` — nom; `kind` — `product` (mahsulot), `service` (xizmat) yoki `package` (paket); `description` — izoh; `price` — so‘mdagi narx; `cover` — rasm; `service` — bog‘liq xizmat (bo‘lsa); `isAvailable` — sotuvda bor-yo‘qligi; `sortOrder` — tartib. Xaridorda ko‘rinishi uchun nashr qiling. |
| **Maqola izohlari** | Saytga kelgan izohlarni tekshiring. `article` — izoh tegishli maqola; `authorName` — yozgan odam; `body` — izoh matni; `status` — `pending` (ko‘rib chiqilmoqda), `approved` (saytda ko‘rsatish) yoki `rejected` (rad etish). Faqat tasdiqlangan izoh saytda chiqadi. |
| **Sayt buyurtmalari** | Sayt savatidan kelgan buyurtmalar avtomatik yoziladi. `customerName`, `phone`, `items`, `totalAmount` — mijoz va buyurtma tafsilotlari; ularni qo‘lda yaratmang yoki narxini tahrirlamang. `status` — buyurtma jarayoni (`new`, `contacted`, `completed`, `cancelled`); Telegram yuborish holati ham avtomatik. |
| **Ijtimoiy tarmoq yozuvlari (avtomatik)** | Instagram/Telegram integratsiyasi olib kiradi. Qo‘lda yozuv qo‘shmang; platforma, media havolalari va sinxronlash maydonlarini integratsiya boshqaradi. |
| **Jamoa a'zolari** | “Biz haqimizda” sahifasidagi xodimni kiriting. `name` — ism-familiya; `position` — kasbi/lavozimi; `photo` — rasmi; `bio` — tanishtiruv; `experience` — tajribasi; `phone` — telefon; `instagramUrl` va `telegramUrl` — to‘liq profil havolalari; `sortOrder` — kartochka tartibi. Saytda ko‘rinishi uchun nashr qiling. |

**Fotoalbom** alohida yozuv kiritishni talab qilmaydi. U **Bajarilgan ishlar**
bo‘limidagi `chexol-qayta-tikish` xizmatiga bog‘langan yozuvlardan avtomatik
to‘ldiriladi va `afterImage` (ishdan keyingi rasm) ni ko‘rsatadi. Fotoalbomda
ko‘rinishi uchun ishga shu xizmatni bog‘lab, natija rasmini yuklang va ishni
nashr qiling.

Integratsiya yoki texnik holatni ko‘rsatuvchi, nomida `Status`, `Attempts`,
`Error`, `Permalink`, `PublishedAt`, `MessageId`, `Hashtags` yoki `external`
bo‘lgan maydonlarni odatda qo‘lda o‘zgartirmang. Ular nashr va sinxronlash
jarayonlari uchun xizmat qiladi.

The initial vehicle and service prices are seeded from the provided
`index.html` when `SEED_INITIAL_PRICING=true`. Seeding is additive and
idempotent: it creates missing entries and never overwrites prices edited in
the admin panel. Turn it off after the initial setup if you do not want missing
seed entries to be restored.

In local development, `SEED_DEMO_CONTENT` defaults to enabled unless explicitly
set to `false`. It adds clearly labeled `Demo — ...` examples for the pricing,
portfolio/photo album, articles, videos, shop, and team sections. Demo photos
are generated for the examples; the demo video entries use the site's sample
video. The seeder runs only once and records that it has completed, so deleting
demo entries in the admin panel will not cause them to return on the next
startup. Set `SEED_DEMO_CONTENT=false` to skip demo creation. Production keeps
demo seeding disabled unless `SEED_DEMO_CONTENT=true` is explicitly set.
After deleting demo entries, you can also remove their `Demo — ...` images from
**Media Library** if you no longer need them.

Comments, customer orders, and imported social posts are intentionally not
seeded: these represent real customer activity or are managed by integrations.

## Media storage

The default `UPLOAD_PROVIDER=local` stores uploads on the Strapi server and is
for development only. For production, install the locked Strapi S3 provider
and set `UPLOAD_PROVIDER=r2` along with these environment variables on Strapi:

- `R2_ENDPOINT`: account's jurisdiction-specific S3 API endpoint, for example
  `https://<account-id>.r2.cloudflarestorage.com`.
- `R2_BUCKET`: exact R2 bucket name.
- `R2_PUBLIC_URL`: HTTPS custom domain connected to the bucket, without a
  trailing slash. Use a public `r2.dev` URL only for temporary testing.
- `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: S3 API credentials scoped to
  this bucket with object read/write permissions.

Set `NEXT_PUBLIC_MEDIA_URL` in the Next.js build/runtime environment to the
same public media URL. The S3 provider writes new objects under the `uploads/`
prefix. Before switching an existing site to R2, copy the contents of
`strapi/public/uploads/` to the bucket while preserving that prefix; this keeps
previously saved relative `/uploads/...` URLs working without editing content
records.

The account-level Cloudflare API token is not an S3 credential and is not used.
Do not put any credentials in source files or `NEXT_PUBLIC_*` variables. If an
R2 setting is missing or malformed, Strapi fails at startup instead of
silently switching to local storage. Production defaults to R2; local
development defaults to local storage.

Make the bucket publicly readable through its custom domain so website
visitors can load thumbnails and videos. Do not configure an S3 `ACL`; R2
public access is provided by the bucket/domain configuration. `R2_ENDPOINT`
is the private upload API endpoint; `R2_PUBLIC_URL` is the browser-facing
download host. They serve different purposes.

For local-storage URLs, the browser resolves media against
`NEXT_PUBLIC_STRAPI_URL`; the Docker-only `STRAPI_API_URL` is only for
server-to-server API calls and must not be used by the browser. R2 uploads
return absolute public media URLs, so thumbnails behave the same in local
development and production.

## API

Public website reads use Strapi REST:

```text
GET /api/vehicle-types
GET /api/vehicles?populate[image]=true&populate[vehicleType]=true&populate[prices][populate][service]=true
GET /api/team-members?populate[photo]=true
GET /api/services
GET /api/vehicle-prices?populate[vehicle]=true&populate[service]=true
GET /api/projects?populate=*
GET /api/articles?populate=*
GET /api/videos?populate=*
GET /api/market-items?populate=*
GET /api/social-posts
GET /api/articles/{articleDocumentId}/comments
POST /api/articles/{articleDocumentId}/comments
POST /api/orders
POST /api/integrations/telegram/webhook
```

The order request body is `{ "customerName": "...", "phone": "...", "note": "...", "items": [{ "documentId": "published-market-item-document-id", "quantity": 1 }] }`.
Never send a trusted total from the browser; the API looks up each published
Market item and calculates the amount itself.

In Strapi **Settings -> Users & Permissions -> Roles -> Public**, allow only
`find`/`findOne` for published catalog and content types that the frontend
reads (`vehicle-type`, `vehicle`, `service`, `vehicle-price`, `project`,
`article`, `video`, `market-item`, `social-post`). Do not enable public
create/update/delete for those types, `order`, or `article-comment`. The
team-member website API exposes read-only GET routes for published staff
profiles; public create, update and delete routes are not registered.
The custom comment endpoints expose approved comments and create new pending
comments only. The order endpoint independently validates the cart against
published market prices and saves a price snapshot before sending a Telegram
notification.

## Telegram

Set these in the root `.env` (Docker Compose uses that file):

- `TELEGRAM_BOT_TOKEN`: token from BotFather.
- `TELEGRAM_ORDERS_CHAT_ID`: private operator/group chat to receive new orders.
  Add the bot to the group and grant permission to send messages.
- `TELEGRAM_CHANNEL_ID`: channel username (for example `@channel`) or numeric
  channel ID; add the bot as an administrator with permission to post.
- `TELEGRAM_CHANNEL_USERNAME`: public channel username without `@`, used to
  build article links.
- `TELEGRAM_WEBHOOK_SECRET`: random value containing only letters, digits,
  `_` or `-`.
- `SOCIAL_ARTICLE_HASHTAG`, `SOCIAL_PROJECT_HASHTAG`,
  `SOCIAL_VIDEO_HASHTAG`: tags without `#` that classify incoming channel posts.

After deploying Strapi at a public HTTPS URL, register the bot webhook to
`https://<your-strapi-host>/api/integrations/telegram/webhook` and send the
same secret in Telegram's `secret_token` setting. The bot must be an
administrator of the channel and receive `channel_post` updates. Posts from the
configured channel are sorted by hashtag and imported into the matching
published website collection:

- `#avtochexolmaqola`: article. Use the first caption line as the title and
  following lines as the article text; the first photo becomes its cover.
- `#avtochexoluz`: completed project. Send one photo for the result, or send a
  photo album where photo 1 is the before image and photo 2 is the after image;
  remaining photos become the gallery.
- `#avtochexolvlog`: video. Attach a video file; Telegram's video thumbnail is
  imported when available.

The hashtag must be in the post caption. Telegram media is copied into Strapi's
media library (and the configured upload provider, such as R2), not just linked
to the Telegram post. Files must be 20 MB or smaller. Album items are grouped
after a 20-second settling period and the importer checks for new posts every
minute. Import status and any error are recorded on the automatically managed
`social-post` entries.

Webhook setup command (run from the project root after exporting the Telegram
values from `.env`):

```sh
curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${STRAPI_PUBLIC_URL}/api/integrations/telegram/webhook" \
  --data-urlencode "secret_token=${TELEGRAM_WEBHOOK_SECRET}" \
  --data-urlencode 'allowed_updates=["channel_post"]'
```

## Instagram

The background sync runs every 15 minutes. To enable it, prepare:

1. An Instagram **Business or Creator** account linked to a Facebook Page.
2. A Meta developer app with Instagram Graph API access, hashtag-search and
   content-publishing permissions, and a valid long-lived access token.
3. Set `INSTAGRAM_GRAPH_API_VERSION` to a currently supported version,
   `INSTAGRAM_ACCESS_TOKEN`, and `INSTAGRAM_BUSINESS_ACCOUNT_ID`.
4. Set `INSTAGRAM_HASHTAGS` as comma-separated `hashtag:kind` pairs, without
   `#`, where kind is `project`, `article`, or `video`; for example:
   `avtochexoluz:project,avtochexolvlog:video`.

The API periodically imports matching recent public hashtag media as
`social-post` records, keeping Instagram's media URLs and carousel image URLs.
The links are provided by Meta and are not copied to the Strapi media library.
For publishing, select **Publish to Instagram** on a published project or video.
Projects publish the before image followed by the after image as a two-image
carousel; videos publish as Reels. Each upload needs a publicly reachable HTTPS
media URL so Meta can fetch it. For production, configure `STRAPI_PUBLIC_URL`
and a public media host/storage provider; `localhost` media URLs will not work.
Retries stop after three attempts; check the entry's publish status/error in
the admin panel before retrying.

## Comments and order spam protection

Comments are saved with `pending` status and must be approved in Strapi before
they appear publicly. Add a CAPTCHA or edge-level rate limit before production
to protect public form endpoints from automated spam. The order endpoint does
not trust prices sent by the browser; it calculates the total from current
published Market item prices.

## Development

```sh
docker compose logs -f strapi
docker compose up --build
docker compose down
```
