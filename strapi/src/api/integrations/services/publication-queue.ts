import type { Core } from '@strapi/strapi';

import { publishArticleToTelegram } from './telegram';

export async function processTelegramPublications(strapi: Core.Strapi) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const channelId = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !channelId) {
    return;
  }

  const articles = await strapi.documents('api::article.article').findMany({
    filters: {
      publishToTelegram: true,
      telegramPublishAttempts: { $lt: 3 },
      telegramPublishStatus: { $ne: 'published' },
    },
    status: 'published',
    fields: ['documentId', 'title', 'excerpt', 'body', 'telegramPublishAttempts'],
    pagination: { page: 1, pageSize: 10 },
  });

  for (const article of articles) {
    if (!article.title || !article.body) {
      strapi.log.error(`Telegram article publish skipped (${article.documentId}): title or body is empty.`);
      await strapi.documents('api::article.article').update({
        documentId: article.documentId,
        data: {
          telegramPublishStatus: 'failed',
          telegramLastError: 'Maqola sarlavhasi yoki matni bo‘sh.',
        },
      });
      continue;
    }

    await strapi.documents('api::article.article').update({
      documentId: article.documentId,
      data: {
        telegramPublishAttempts: (article.telegramPublishAttempts ?? 0) + 1,
        telegramPublishStatus: 'pending',
      },
    });
    try {
      const messageId = await publishArticleToTelegram(strapi, {
        documentId: article.documentId,
        title: article.title,
        excerpt: article.excerpt,
        body: article.body,
      });
      const username = process.env.TELEGRAM_CHANNEL_USERNAME?.replace(/^@/, '');
      await strapi.documents('api::article.article').update({
        documentId: article.documentId,
        data: {
          telegramPublishStatus: 'published',
          telegramLastError: null,
          telegramMessageId: messageId,
          telegramPermalink: messageId && username ? `https://t.me/${username}/${messageId}` : null,
          socialPublishedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xato.';
      strapi.log.error(`Telegram article publish failed (${article.documentId}): ${message}`);
      await strapi.documents('api::article.article').update({
        documentId: article.documentId,
        data: {
          telegramPublishStatus: 'failed',
          telegramLastError: message.slice(0, 1000),
        },
      });
    }
  }
}
