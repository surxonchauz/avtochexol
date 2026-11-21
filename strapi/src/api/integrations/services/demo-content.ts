import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Core } from '@strapi/strapi';

type DemoMedia = { id: number };
type UploadedMedia = { id: number };
type UploadFile = {
  filepath: string;
  originalFilename: string;
  mimetype: string;
  size: number;
};
type UploadService = {
  upload(input: {
    data: { fileInfo: { name: string; alternativeText: string } };
    files: UploadFile[];
  }): Promise<UploadedMedia[]>;
};

const demoPrefix = 'Demo — ';
const demoStoreKey = 'demo-content-seeded-v1';

function demoArtwork(label: string, colors: [string, string], isPortrait = false) {
  const illustration = isPortrait
    ? '<circle cx="180" cy="145" r="55" fill="#d9a987"/><path d="M75 340q4-112 105-112t105 112" fill="#243b53"/><path d="M125 131q8-75 61-70 55 8 55 82-25-35-61-39-22 28-55 27Z" fill="#332820"/>'
    : '<path d="M0 245q135-65 270 0t270 0v135H0Z" fill="#25272d"/><path d="M90 140q0-30 30-30h120q30 0 30 30v135H90Z" fill="#34363d"/><path d="M112 155q0-19 20-19h96q20 0 20 19v70H112Z" fill="#59616d"/><path d="M100 245q80-38 160 0v28H100Z" fill="#17191d"/><path d="M125 153v73m90-73v73" stroke="#f1c27d" stroke-width="4" stroke-dasharray="5 6"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs><rect width="360" height="360" rx="28" fill="url(#bg)"/>${illustration}<text x="180" y="326" fill="white" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" font-weight="700">${label}</text><text x="180" y="348" fill="#ffffffc9" text-anchor="middle" font-family="Arial,sans-serif" font-size="12">NAMUNA · DEMO</text></svg>`;
  return Buffer.from(svg);
}

async function uploadDemoMedia(
  strapi: Core.Strapi,
  directory: string,
  name: string,
  colors: [string, string],
  isPortrait = false,
): Promise<DemoMedia> {
  const existing = await strapi.db.query('plugin::upload.file').findOne({
    where: { name },
    select: ['id'],
  });
  if (existing) return { id: existing.id };

  const filepath = join(directory, `${name.replace(/[^a-z0-9-]/gi, '-')}.png`);
  await sharp(demoArtwork(name, colors, isPortrait)).png().toFile(filepath);
  const fileStats = await stat(filepath);
  const uploadService = strapi.plugin('upload').service('upload') as UploadService;
  const [uploaded] = await uploadService.upload({
    data: {
      fileInfo: {
        name,
        alternativeText: name,
      },
    },
    files: [{
      filepath,
      originalFilename: `${name.replace(/[^a-z0-9-]/gi, '-')}.png`,
      mimetype: 'image/png',
      size: fileStats.size,
    }],
  });
  if (!uploaded) throw new Error(`Demo rasmi yuklanmadi: ${name}`);
  return uploaded;
}

async function findDocumentId(
  strapi: Core.Strapi,
  uid: 'api::vehicle-type.vehicle-type' | 'api::vehicle.vehicle' | 'api::service.service',
  slug: string,
) {
  const document = await strapi.documents(uid).findFirst({
    filters: { slug },
    status: 'published',
    fields: ['documentId'],
  });
  if (!document?.documentId) throw new Error(`Demo uchun yozuv topilmadi: ${uid} (${slug})`);
  return document.documentId;
}

export async function seedDemoContent(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'avtochexol' });
  if (await store.get({ key: demoStoreKey })) return;

  const workDirectory = await mkdtemp(join(tmpdir(), 'avtochexol-demo-'));
  try {
    const [avatarOne, avatarTwo, avatarThree, projectBefore, projectAfter] = await Promise.all([
      uploadDemoMedia(strapi, workDirectory, `${demoPrefix}Xodim 1`, ['#eed9c4', '#b6d2d6'], true),
      uploadDemoMedia(strapi, workDirectory, `${demoPrefix}Xodim 2`, ['#e7d2ca', '#c5c7dc'], true),
      uploadDemoMedia(strapi, workDirectory, `${demoPrefix}Xodim 3`, ['#e7dfc8', '#b6ccc2'], true),
      uploadDemoMedia(strapi, workDirectory, `${demoPrefix}Chexol oldin`, ['#96938e', '#c9c5bf']),
      uploadDemoMedia(strapi, workDirectory, `${demoPrefix}Chexol keyin`, ['#34363a', '#f0f0f3']),
    ]);

    const demoType = await strapi.documents('api::vehicle-type.vehicle-type').create({
      status: 'published',
      data: {
        name: `${demoPrefix}Sedan`,
        slug: 'demo-sedan',
        sortOrder: 999,
      },
    });
    const demoVehicle = await strapi.documents('api::vehicle.vehicle').create({
      status: 'published',
      data: {
        name: `${demoPrefix}Cobalt`,
        slug: 'demo-cobalt',
        sortOrder: 999,
        vehicleType: demoType.documentId,
        image: projectAfter.id,
      },
    });
    const demoService = await strapi.documents('api::service.service').create({
      status: 'published',
      data: {
        name: `${demoPrefix}Salon chexoli`,
        slug: 'demo-salon-chexoli',
        description: `${demoPrefix}Admin paneldagi xizmat namuna yozuvi.`,
        sortOrder: 999,
      },
    });
    await strapi.documents('api::vehicle-price.vehicle-price').create({
      status: 'published',
      data: {
        vehicle: demoVehicle.documentId,
        service: demoService.documentId,
        amount: 1500000,
        priceType: 'fixed',
        note: `${demoPrefix}Haqiqiy narx emas`,
        sortOrder: 999,
      },
    });

    const chexolServiceId = await findDocumentId(
      strapi,
      'api::service.service',
      'chexol-qayta-tikish',
    );
    for (let index = 1; index <= 20; index += 1) {
      const variant = String(index).padStart(2, '0');
      await strapi.documents('api::project.project').create({
        status: 'published',
        data: {
          title: `${demoPrefix}Chexol namunasi ${variant}`,
          slug: `demo-chexol-namunasi-${variant}`,
          description: `${demoPrefix}Fotoalbom ko‘rinishini tekshirish uchun namuna. Haqiqiy bajarilgan ish emas.`,
          vehicle: demoVehicle.documentId,
          services: [chexolServiceId],
          beforeImage: projectBefore.id,
          afterImage: projectAfter.id,
        },
      });
    }

    const articleSamples = [
      ['Avtomobil salonini toza saqlash', 'Chexol va salon parvarishi bo‘yicha foydali tavsiyalar.'],
      ['Chexol matosini tanlash', 'Avtomobilingizga mos material tanlash haqida qisqacha.'],
      ['Safarda qulaylikni oshirish', 'Salon qulayligi uchun bajariladigan ishlar haqida.'],
      ['Salon ranglarini moslashtirish', 'Rang tanlashda e’tibor beriladigan jihatlar.'],
      ['Chexolga kundalik qarov', 'Yangi chexolni uzoq muddat asrash bo‘yicha tavsiyalar.'],
      ['Ustaxonada ish qanday bajariladi', 'Buyurtmadan tayyor natijagacha bo‘lgan jarayon.'],
    ] as const;
    for (let index = 0; index < articleSamples.length; index += 1) {
      const [title, excerpt] = articleSamples[index];
      const slug = `demo-maqola-${index + 1}`;
      await strapi.documents('api::article.article').create({
        status: 'published',
        data: {
          title: `${demoPrefix}${title}`,
          slug,
          excerpt: `${demoPrefix}${excerpt}`,
          body: `${demoPrefix}Bu vaqtinchalik maqola namunasi. O‘zingizning matningiz, rasmingiz va havolangiz bilan almashtiring.\n\nBu yozuv admin panelda sinab ko‘rish uchun qo‘shildi.`,
          cover: projectAfter.id,
        },
      });
    }

    const videoThumbnail = projectAfter;
    for (let index = 1; index <= 6; index += 1) {
      await strapi.documents('api::video.video').create({
        status: 'published',
        data: {
          title: `${demoPrefix}Video namuna ${String(index).padStart(2, '0')}`,
          slug: `demo-video-${index}`,
          description: `${demoPrefix}Keyin o‘zingizning videongiz bilan almashtiring.`,
          videoUrl: `${process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || 'https://avtochexol.uz'}/avtochexol-demo.mp4`,
          thumbnail: videoThumbnail.id,
        },
      });
    }

    const marketSamples = [
      ['Tayyor salon poliki', 'product', 450000],
      ['Salon chexoli tikish', 'service', 1500000],
      ['Salon parvarish to‘plami', 'package', 850000],
      ['Rul qoplamasi', 'product', 250000],
      ['Eshik obshivkasini yangilash', 'service', 600000],
      ['Salon uchun to‘liq xizmat', 'package', 2500000],
    ] as const;
    for (let index = 0; index < marketSamples.length; index += 1) {
      const [title, kind, price] = marketSamples[index];
      await strapi.documents('api::market-item.market-item').create({
        status: 'published',
        data: {
          title: `${demoPrefix}${title}`,
          slug: `demo-market-${index + 1}`,
          kind,
          description: `${demoPrefix}Haqiqiy taklif emas. Demo yozuvni o‘chirib tashlang.`,
          price,
          cover: projectAfter.id,
          isAvailable: true,
          sortOrder: 999 + index,
        },
      });
    }

    const teamSamples = [
      {
        name: `${demoPrefix}Usta 1`,
        position: 'Bosh usta',
        experience: 'Demo tajriba: 8 yil',
        bio: 'Bu vaqtinchalik jamoa profili. Haqiqiy xodim ma’lumotlari bilan almashtiring.',
        phone: '+998900000001',
        instagramUrl: 'https://instagram.com/',
        telegramUrl: 'https://t.me/',
        photo: avatarOne.id,
      },
      {
        name: `${demoPrefix}Usta 2`,
        position: 'Chexol tikish ustasi',
        experience: 'Demo tajriba: 5 yil',
        bio: 'Bu vaqtinchalik jamoa profili. Haqiqiy xodim ma’lumotlari bilan almashtiring.',
        phone: '+998900000002',
        instagramUrl: 'https://instagram.com/',
        telegramUrl: 'https://t.me/',
        photo: avatarTwo.id,
      },
      {
        name: `${demoPrefix}Usta 3`,
        position: 'Salon jihozlash ustasi',
        experience: 'Demo tajriba: 3 yil',
        bio: 'Bu vaqtinchalik jamoa profili. Haqiqiy xodim ma’lumotlari bilan almashtiring.',
        phone: '+998900000003',
        instagramUrl: 'https://instagram.com/',
        telegramUrl: 'https://t.me/',
        photo: avatarThree.id,
      },
    ];
    for (let index = 0; index < teamSamples.length; index += 1) {
      await strapi.documents('api::team-member.team-member').create({
        status: 'published',
        data: {
          ...teamSamples[index],
          sortOrder: index,
        },
      });
    }

    await store.set({ key: demoStoreKey, value: true });
    strapi.log.info('Demo yozuvlar qo‘shildi. Ularni Demo nomi orqali topib o‘chirishingiz mumkin.');
  } finally {
    await rm(workDirectory, { recursive: true, force: true });
  }
}
