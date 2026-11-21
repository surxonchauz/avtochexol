import type { Core } from '@strapi/strapi';

type OrderNotice = {
  documentId: string;
  customerName: string;
  phone: string;
  note: string;
  items: Array<{
    title: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  totalAmount: number;
};

const telegramApi = (token: string, method: string) =>
  `https://api.telegram.org/bot${token}/${method}`;

export async function configureTelegramWebhook(strapi: Core.Strapi) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const publicUrl = process.env.STRAPI_PUBLIC_URL?.replace(/\/+$/, '');
  const missing = [
    !token && 'TELEGRAM_BOT_TOKEN',
    !secret && 'TELEGRAM_WEBHOOK_SECRET',
    !publicUrl && 'STRAPI_PUBLIC_URL',
  ].filter((key): key is string => Boolean(key));
  if (missing.length > 0) {
    strapi.log.info(`Telegram webhook setup skipped; missing ${missing.join(', ')}.`);
    return;
  }
  if (!token || !secret || !publicUrl) {
    return;
  }
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
    throw new Error('TELEGRAM_WEBHOOK_SECRET Telegram talab qiladigan formatda emas.');
  }

  const webhookUrl = new URL(`${publicUrl}/api/integrations/telegram/webhook`);
  if (webhookUrl.protocol !== 'https:') {
    throw new Error('Telegram webhook uchun STRAPI_PUBLIC_URL HTTPS bo‘lishi kerak.');
  }

  const response = await fetch(telegramApi(token, 'setWebhook'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl.toString(),
      secret_token: secret,
      allowed_updates: ['channel_post', 'message', 'callback_query'],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    typeof result !== 'object' ||
    result === null ||
    !('ok' in result) ||
    result.ok !== true
  ) {
    const description =
      typeof result === 'object' &&
      result !== null &&
      'description' in result &&
      typeof result.description === 'string'
        ? result.description
        : `HTTP ${response.status}`;
    throw new Error(`Telegram webhook тохируулж чадсангүй: ${description}`);
  }

  strapi.log.info('Telegram channel-post webhook configured.');
}

export async function sendTelegramMessage(
  token: string,
  chatId: string,
  text: string,
  replyMarkup?: Record<string, unknown>
): Promise<unknown> {
  const response = await fetch(telegramApi(token, 'sendMessage'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const result: unknown = await response.json();
  if (!response.ok || typeof result !== 'object' || result === null || !('ok' in result) || result.ok !== true) {
    throw new Error(`Telegram API sendMessage failed with HTTP ${response.status}.`);
  }
  return result;
}

export async function answerTelegramCallback(token: string, callbackId: string, text: string) {
  const response = await fetch(telegramApi(token, 'answerCallbackQuery'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackId, text, show_alert: false }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Telegram callback javobi yuborilmadi: HTTP ${response.status}.`);
  }
}

export async function editTelegramMessage(
  token: string,
  chatId: string | number,
  messageId: number,
  text: string
) {
  const response = await fetch(telegramApi(token, 'editMessageText'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      text,
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [] },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Telegram xabari yangilanmadi: HTTP ${response.status}.`);
  }
}

export async function sendOrderNotification(strapi: Core.Strapi, order: OrderNotice) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_ORDERS_CHAT_ID;
  if (!token || !chatId) {
    throw new Error('TELEGRAM_BOT_TOKEN va TELEGRAM_ORDERS_CHAT_ID sozlanmagan.');
  }

  const lines = [
    'Yangi mijoz murojaati',
    `Buyurtma: ${order.documentId}`,
    `Ism: ${order.customerName}`,
    `Telefon: ${order.phone}`,
    ...order.items.map(
      (item) =>
        `- ${item.title} x ${item.quantity}: ${item.lineTotal.toLocaleString('uz-UZ')} so'm`
    ),
    `Jami: ${order.totalAmount.toLocaleString('uz-UZ')} so'm`,
    ...(order.note ? [`Izoh: ${order.note}`] : []),
  ];

  await sendTelegramMessage(token, chatId, lines.join('\n').slice(0, 4000), {
    inline_keyboard: [
      [
        { text: '☎ Bog‘lanildi', callback_data: `order:${order.documentId}:contacted` },
        { text: '✅ Tayyor', callback_data: `order:${order.documentId}:completed` },
      ],
      [
        { text: '✕ Bekor', callback_data: `order:${order.documentId}:cancelled` },
      ],
    ],
  });
  strapi.log.info(`Telegram order notification sent for ${order.documentId}.`);
}

export async function publishArticleToTelegram(
  strapi: Core.Strapi,
  article: { documentId: string; title: string; excerpt?: string | null; body: string }
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !chatId) {
    throw new Error('TELEGRAM_BOT_TOKEN va TELEGRAM_CHANNEL_ID sozlanmagan.');
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '');
  const link = siteUrl ? `\n\nSaytda o‘qish: ${siteUrl}/maqolalar/${article.documentId}` : '';
  const text = `${article.title}\n\n${article.excerpt || article.body}${link}`;
  const result = await sendTelegramMessage(token, chatId, text.slice(0, 4000));

  if (typeof result === 'object' && result !== null && 'result' in result) {
    const message = result.result;
    if (typeof message === 'object' && message !== null && 'message_id' in message) {
      return String(message.message_id);
    }
  }
  return null;
}

export function getTelegramFileId(message: Record<string, unknown>): string | null {
  const photos = message.photo;
  if (Array.isArray(photos) && photos.length > 0) {
    const largest = photos[photos.length - 1];
    if (typeof largest === 'object' && largest !== null && 'file_id' in largest) {
      return typeof largest.file_id === 'string' ? largest.file_id : null;
    }
  }

  const video = message.video;
  if (typeof video === 'object' && video !== null && 'file_id' in video) {
    return typeof video.file_id === 'string' ? video.file_id : null;
  }
  return null;
}
