import type { Core } from '@strapi/strapi';
import {
  provisionBusinessAdmin,
  runBusinessMigrations,
} from './api/integrations/services/business-migrations';
import { seedInitialPricing } from './api/integrations/services/initial-pricing';
import { seedDemoContent } from './api/integrations/services/demo-content';
import { seedBusinessInventoryDemo } from './api/integrations/services/business-inventory-demo';
import { configureTelegramWebhook } from './api/integrations/services/telegram';

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register() {},

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await runBusinessMigrations(strapi);
    await provisionBusinessAdmin(strapi);
    if (process.env.SEED_INITIAL_PRICING === 'true') {
      await seedInitialPricing(strapi);
      strapi.log.info('Initial vehicle and service prices are seeded.');
    }
    const shouldSeedDemoContent =
      process.env.SEED_DEMO_CONTENT === 'true' ||
      (process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO_CONTENT !== 'false');
    if (shouldSeedDemoContent) {
      await seedDemoContent(strapi);
      await seedBusinessInventoryDemo(strapi);
    }
    try {
      await configureTelegramWebhook(strapi);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xato.';
      strapi.log.error(`Telegram webhook configuration failed: ${message}`);
    }
  },
};
