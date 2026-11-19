import type { Core } from '@strapi/strapi';

const demoPrefix = 'Demo — ';
const demoStoreKey = 'business-inventory-demo-seeded-v1';

export async function seedBusinessInventoryDemo(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'avtochexol' });
  if (await store.get({ key: demoStoreKey })) return;

  await strapi.db.connection.transaction(async (trx) => {
    let category = await trx('business_material_categories')
      .where({ name: `${demoPrefix}Materiallar` })
      .first('id');

    if (!category) {
      [category] = await trx('business_material_categories')
        .insert({ name: `${demoPrefix}Materiallar` })
        .returning(['id']);
    }

    const examples = [
      { sku: 'DEMO-TERI-QORA', name: `${demoPrefix}Eko teri, qora`, unit: 'metr', minimum_quantity: '10.000' },
      { sku: 'DEMO-POROLON', name: `${demoPrefix}Porolon`, unit: 'dona', minimum_quantity: '5.000' },
    ];

    for (const material of examples) {
      await trx('business_materials')
        .insert({
          ...material,
          category_id: category.id,
          quantity_on_hand: '0',
          weighted_average_unit_cost_uzs: '0',
          notes: 'Demo namuna. Haqiqiy xarid yoki ombor harakati kiritilmagan.',
        })
        .onConflict('sku')
        .ignore();
    }
  });

  await store.set({ key: demoStoreKey, value: true });
  strapi.log.info('Demo inventory categories and empty materials were seeded.');
}
