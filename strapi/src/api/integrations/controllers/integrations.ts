import { timingSafeEqual } from 'node:crypto';
import { factories } from '@strapi/strapi';

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function matchesSecret(received: string, expected: string) {
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return (
    receivedBytes.length === expectedBytes.length &&
    timingSafeEqual(receivedBytes, expectedBytes)
  );
}

function hashtagsFrom(text: string) {
  return Array.from(new Set(text.match(/#[\p{L}\p{N}_]+/gu) ?? []));
}

function getContentKind(hashtags: string[]): 'article' | 'project' | 'video' | null {
  const mappings = [
    ['SOCIAL_ARTICLE_HASHTAG', 'article'],
    ['SOCIAL_PROJECT_HASHTAG', 'project'],
    ['SOCIAL_VIDEO_HASHTAG', 'video'],
  ] as const;

  for (const [environmentKey, kind] of mappings) {
    const configured = process.env[environmentKey]?.replace(/^#/, '').toLowerCase();
    if (configured && hashtags.some((tag) => tag.slice(1).toLowerCase() === configured)) {
      return kind;
    }
  }
  return null;
}

export default factories.createCoreController('api::social-post.social-post', ({ strapi }) => ({
  async telegramWebhook(ctx) {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    const receivedSecret = ctx.get('X-Telegram-Bot-Api-Secret-Token');
    if (!expectedSecret || !matchesSecret(receivedSecret, expectedSecret)) {
      return ctx.forbidden('Webhook secret noto‘g‘ri.');
    }

    const body: unknown = ctx.request.body;
    if (!isRecord(body) || !isRecord(body.channel_post)) {
      ctx.body = { ok: true, ignored: true };
      return;
    }

    const message = body.channel_post;
    const messageId = message.message_id;
    const chat = message.chat;
    const text = typeof message.text === 'string' ? message.text : '';
    const caption = typeof message.caption === 'string' ? message.caption : '';
    const postText = (text || caption).trim();
    if (
      typeof messageId !== 'number' ||
      !isRecord(chat) ||
      (typeof chat.id !== 'string' && typeof chat.id !== 'number') ||
      !postText
    ) {
      ctx.body = { ok: true, ignored: true };
      return;
    }

    const hashtags = hashtagsFrom(postText);
    const contentKind = getContentKind(hashtags);
    if (!contentKind) {
      ctx.body = { ok: true, ignored: true };
      return;
    }

    const externalId = `telegram-${chat.id}-${messageId}`;
    const existing = await strapi.documents('api::social-post.social-post').findFirst({
      filters: { platform: 'telegram', externalId },
      status: 'published',
      fields: ['documentId'],
    });
    if (existing) {
      ctx.body = { ok: true, duplicate: true };
      return;
    }

    const channelUsername =
      typeof chat.username === 'string'
        ? chat.username
        : process.env.TELEGRAM_CHANNEL_USERNAME?.replace(/^@/, '');
    const externalUrl = channelUsername
      ? `https://t.me/${channelUsername}/${messageId}`
      : null;
    const timestamp =
      typeof message.date === 'number'
        ? new Date(message.date * 1000).toISOString()
        : new Date().toISOString();
    const mediaType = message.video
      ? 'VIDEO'
      : message.photo
        ? 'IMAGE'
        : 'TEXT';

    if (contentKind === 'article') {
      const title = postText.split('\n')[0].replace(/#[\p{L}\p{N}_]+/gu, '').trim().slice(0, 140);
      const bodyText = postText.replace(/#[\p{L}\p{N}_]+/gu, '').trim();
      if (title && bodyText) {
        const slug = `telegram-${String(chat.id).replace('-', '')}-${messageId}`;
        const existingArticle = await strapi.documents('api::article.article').findFirst({
          filters: { slug },
          status: 'published',
          fields: ['documentId'],
        });
        if (!existingArticle) {
          await strapi.documents('api::article.article').create({
            status: 'published',
            data: {
              title,
              slug,
              excerpt: bodyText.slice(0, 300),
              body: bodyText,
              hashtags,
              publishToTelegram: false,
              telegramPermalink: externalUrl,
            },
          });
        }
      }
    }

    await strapi.documents('api::social-post.social-post').create({
      status: 'published',
      data: {
        platform: 'telegram',
        externalId,
        externalUrl,
        caption: postText,
        mediaType,
        hashtags,
        contentKind,
        externalPublishedAt: timestamp,
        lastSyncedAt: new Date().toISOString(),
      },
    });

    ctx.body = { ok: true, imported: contentKind };
  },
}));
