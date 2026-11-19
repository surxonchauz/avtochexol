import type { Core } from '@strapi/strapi';

const services = [
  ['full-shumoizolyatsiya', 'Full shumoizolyatsiya', 'Eshik, tarpeda, potolok, pol, bagaj'],
  ['eshiklar', 'Eshiklar', 'Shovqin o‘tkazmaydigan qoplama'],
  ['tarpeda', 'Tarpeda (old panel)', 'Shumoizolyatsiya'],
  ['potolok-shumoizolyatsiyasi', 'Potolok shumoizolyatsiyasi', 'Salon shifti'],
  ['pol-shumoizolyatsiyasi', 'Pol shumoizolyatsiyasi', 'Salon poli'],
  ['chexol-qayta-tikish', 'Chexol qayta tikish', 'O‘rindiqlarni tikish yoki almashtirish'],
  ['salon-poliki', 'Salon poliki', 'Suv o‘tkazmaydigan qoplama'],
  ['potolok-matosi', 'Potolok matosi', 'Yangisiga almashtirish'],
  ['full-premium', 'Full Premium', 'Shumoizolyatsiya, chexol, potolok va polik'],
  ['obshivka-eshik-matosi-7', 'Obshivka (eshik matosi), 7 tasi', 'Qo‘shimcha xizmat'],
  ['potolok-matosi-kojali', 'Potolok matosi — to‘liq, kojali', 'Qo‘shimcha xizmat'],
  ['orqa-suyangich-kojali', 'Orqa suyangich (koja)', 'Qo‘shimcha xizmat'],
] as const;

const vehicles = [
  { slug: 'spark', name: 'Spark', prices: [1799999, 800000, 450000, null, 600000, 1000000, 600000, 400000, 4999999] },
  { slug: 'damas', name: 'Damas', prices: [3999999, 800000, 700000, 500000, 800000, 1200000, 500000, 750000, 6449999] },
  { slug: 'matiz', name: 'Matiz', prices: [4000000, 800000, 700000, 500000, 800000, 1200000, 500000, 750000, 6450000] },
  { slug: 'cobalt', name: 'Cobalt', prices: [2999999, 800000, 500000, 500000, 500000, 1000000, 500000, 500000, 4999999] },
  { slug: 'gentra', name: 'Gentra', prices: [4000000, 800000, 700000, 500000, 800000, 1200000, 500000, 750000, 6450000] },
  { slug: 'labo', name: 'Labo', prices: [4000000, 800000, 700000, 500000, 800000, 1200000, 500000, 750000, 6450000] },
  { slug: 'onix', name: 'Onix', prices: [4000000, 800000, 700000, 500000, 800000, 1200000, 500000, 750000, 6450000] },
  { slug: 'tracker', name: 'Tracker', prices: [2000000, 800000, 450000, 300000, 500000, 800000, 450000, 300000, 3550000] },
  { slug: 'tiko', name: 'Tiko', prices: [1000000, 400000, 400000, 0, 200000, 400000, 250000, 200000, 2300000] },
  { slug: 'nexia', name: 'Nexia', prices: [4000000, 800000, 700000, 500000, 800000, 1200000, 500000, 750000, 6450000] },
] as const;

async function findOrCreateService(strapi: Core.Strapi, slug: string, name: string) {
  const existing = await strapi.documents('api::service.service').findFirst({
    filters: { slug },
    status: 'published',
    fields: ['documentId'],
  });
  if (existing) {
    return existing;
  }
  try {
    return await strapi.documents('api::service.service').create({
      status: 'published',
      data: { name, slug },
    });
  } catch (error) {
    const concurrentCreate = await strapi.documents('api::service.service').findFirst({
      filters: { slug },
      status: 'published',
      fields: ['documentId'],
    });
    if (concurrentCreate) {
      return concurrentCreate;
    }
    throw error;
  }
}

async function findOrCreateVehicle(strapi: Core.Strapi, slug: string, name: string) {
  const existing = await strapi.documents('api::vehicle.vehicle').findFirst({
    filters: { slug },
    status: 'published',
    fields: ['documentId'],
  });
  if (existing) {
    return existing;
  }
  try {
    return await strapi.documents('api::vehicle.vehicle').create({
      status: 'published',
      data: { name, slug },
    });
  } catch (error) {
    const concurrentCreate = await strapi.documents('api::vehicle.vehicle').findFirst({
      filters: { slug },
      status: 'published',
      fields: ['documentId'],
    });
    if (concurrentCreate) {
      return concurrentCreate;
    }
    throw error;
  }
}

export async function seedInitialPricing(strapi: Core.Strapi) {
  const seededServices = new Map<string, { documentId: string }>();
  for (const [slug, name, description] of services) {
    const service = await findOrCreateService(strapi, slug, name);
    if (!service.documentId) {
      throw new Error(`Xizmat uchun documentId topilmadi: ${slug}`);
    }
    seededServices.set(slug, { documentId: service.documentId });
    const existing = await strapi.documents('api::service.service').findFirst({
      filters: { slug },
      status: 'published',
      fields: ['description'],
    });
    if (existing && !existing.description && description) {
      await strapi.documents('api::service.service').update({
        documentId: service.documentId,
        data: { description },
      });
    }
  }

  for (let vehicleIndex = 0; vehicleIndex < vehicles.length; vehicleIndex += 1) {
    const vehicleSeed = vehicles[vehicleIndex];
    const vehicle = await findOrCreateVehicle(strapi, vehicleSeed.slug, vehicleSeed.name);
    if (!vehicle.documentId) {
      throw new Error(`Avtomobil uchun documentId topilmadi: ${vehicleSeed.slug}`);
    }

    for (let serviceIndex = 0; serviceIndex < vehicleSeed.prices.length; serviceIndex += 1) {
      const amount = vehicleSeed.prices[serviceIndex];
      const serviceSlug = services[serviceIndex][0];
      const service = seededServices.get(serviceSlug);
      if (!service) {
        throw new Error(`Xizmat topilmadi: ${serviceSlug}`);
      }
      await ensurePrice(strapi, vehicle.documentId, service.documentId, amount);
    }
  }

  await ensurePriceForNamedService(strapi, 'spark', 'obshivka-eshik-matosi-7', 300000);
  await ensurePriceForNamedService(strapi, 'spark', 'potolok-matosi-kojali', 700000);
  await ensurePriceForNamedService(strapi, 'tiko', 'orqa-suyangich-kojali', 450000);
}

async function ensurePrice(
  strapi: Core.Strapi,
  vehicleDocumentId: string,
  serviceDocumentId: string,
  amount: number | null
) {
  const existing = await strapi.documents('api::vehicle-price.vehicle-price').findFirst({
    filters: {
      vehicle: { documentId: vehicleDocumentId },
      service: { documentId: serviceDocumentId },
    },
    status: 'published',
    fields: ['documentId'],
  });
  if (existing) {
    return;
  }

  try {
    await strapi.documents('api::vehicle-price.vehicle-price').create({
      status: 'published',
      data: {
        vehicle: vehicleDocumentId,
        service: serviceDocumentId,
        amount: amount && amount > 0 ? amount : null,
        priceType: amount === null ? 'quote' : amount === 0 ? 'not-set' : 'fixed',
      },
    });
  } catch (error) {
    const concurrentCreate = await strapi.documents('api::vehicle-price.vehicle-price').findFirst({
      filters: {
        vehicle: { documentId: vehicleDocumentId },
        service: { documentId: serviceDocumentId },
      },
      status: 'published',
      fields: ['documentId'],
    });
    if (!concurrentCreate) {
      throw error;
    }
  }
}

async function ensurePriceForNamedService(
  strapi: Core.Strapi,
  vehicleSlug: string,
  serviceSlug: string,
  amount: number
) {
  const vehicle = await strapi.documents('api::vehicle.vehicle').findFirst({
    filters: { slug: vehicleSlug },
    status: 'published',
    fields: ['documentId'],
  });
  const service = await strapi.documents('api::service.service').findFirst({
    filters: { slug: serviceSlug },
    status: 'published',
    fields: ['documentId'],
  });
  if (vehicle && service) {
    await ensurePrice(strapi, vehicle.documentId, service.documentId, amount);
  }
}
