import { timingSafeEqual } from 'node:crypto';
import { factories } from '@strapi/strapi';
import { telegramContentKind, telegramHashtags } from '../services/telegram-import';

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
    const expectedChannel = process.env.TELEGRAM_CHANNEL_ID?.replace(/^@/, '').toLowerCase();
    const actualChannel = isRecord(chat) && typeof chat.username === 'string'
      ? chat.username.toLowerCase()
      : '';
    const actualChatId = isRecord(chat) ? String(chat.id) : '';
    const isExpectedChannel = expectedChannel
      ? (expectedChannel.startsWith('-')
        ? actualChatId === expectedChannel
        : actualChannel === expectedChannel)
      : false;
    const text = typeof message.text === 'string' ? message.text : '';
    const caption = typeof message.caption === 'string' ? message.caption : '';
    const postText = (text || caption).trim();
    const mediaGroupId =
      typeof message.media_group_id === 'string' ? message.media_group_id : null;
    const photo = Array.isArray(message.photo)
      ? message.photo.filter(isRecord).at(-1)
      : undefined;
    const video = isRecord(message.video) ? message.video : undefined;
    const document = isRecord(message.document) ? message.document : undefined;
    const media = photo ?? video ?? (
      typeof document?.mime_type === 'string' && document.mime_type.startsWith('video/')
        ? document
        : undefined
    );
    const fileId = typeof media?.file_id === 'string' ? media.file_id : null;
    const hashtags = telegramHashtags(postText);
    const contentKind = telegramContentKind(hashtags);
    if (
      typeof messageId !== 'number' ||
      !isRecord(chat) ||
      (typeof chat.id !== 'string' && typeof chat.id !== 'number') ||
      !isExpectedChannel ||
      (!postText && !mediaGroupId) ||
      (!contentKind && !mediaGroupId)
    ) {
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
    const mediaType = video || (document && fileId) ? 'VIDEO' : photo ? 'IMAGE' : 'TEXT';

    await strapi.documents('api::social-post.social-post').create({
      status: 'published',
      data: {
        platform: 'telegram',
        externalId,
        externalUrl,
        caption: postText,
        mediaType: mediaGroupId ? 'CAROUSEL_ALBUM' : mediaType,
        hashtags,
        ...(contentKind ? { contentKind } : {}),
        ...(mediaGroupId ? { mediaGroupId } : {}),
        ...(fileId ? { telegramFileId: fileId } : {}),
        ...(typeof media?.file_name === 'string' ? { telegramFileName: media.file_name } : {}),
        ...(typeof media?.mime_type === 'string'
          ? { telegramFileMimeType: media.mime_type }
          : photo
            ? { telegramFileMimeType: 'image/jpeg' }
            : {}),
        ...(video &&
        isRecord(video.thumbnail) &&
        typeof video.thumbnail.file_id === 'string'
          ? { telegramThumbnailFileId: video.thumbnail.file_id }
          : {}),
        telegramImportStatus: 'pending',
        externalPublishedAt: timestamp,
        lastSyncedAt: new Date().toISOString(),
      },
    });

    ctx.body = { ok: true, queued: contentKind ?? (mediaGroupId ? 'album' : 'unknown') };
  },
}));
