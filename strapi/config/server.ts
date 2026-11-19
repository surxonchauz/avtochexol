import type { Core } from '@strapi/strapi';

import {
  processInstagramPublications,
  syncInstagramHashtags,
} from '../src/api/integrations/services/instagram';
import { processTelegramPublications } from '../src/api/integrations/services/publication-queue';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  app: {
    keys: env.array('APP_KEYS')!,
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
  cron: {
    enabled: true,
    tasks: {
      'sync-instagram-and-publish-social-content': {
        task: async ({ strapi }) => {
          await syncInstagramHashtags(strapi);
          await processInstagramPublications(strapi);
          await processTelegramPublications(strapi);
        },
        options: { rule: '*/15 * * * *' },
      },
    },
  },
});

export default config;
