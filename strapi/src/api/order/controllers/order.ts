import { factories } from '@strapi/strapi';

import { sendOrderNotification } from '../../integrations/services/telegram';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const invalid = (ctx: { status: number; body: unknown }, message: string) => {
  ctx.status = 400;
  ctx.body = { error: message };
};

export default factories.createCoreController('api::order.order', ({ strapi }) => ({
  async create(ctx) {
    const body: unknown = ctx.request.body;

    if (!isRecord(body)) {
      return invalid(ctx, 'Buyurtma ma’lumotlari noto‘g‘ri.');
    }

    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const note = typeof body.note === 'string' ? body.note.trim() : '';

    if (customerName.length < 2 || customerName.length > 80) {
      return invalid(ctx, 'Ism 2–80 ta belgidan iborat bo‘lishi kerak.');
    }
    if (!/^\+?[0-9][0-9\s()-]{7,22}$/.test(phone)) {
      return invalid(ctx, 'Telefon raqami noto‘g‘ri.');
    }
    if (note.length > 1000) {
      return invalid(ctx, 'Izoh 1000 ta belgidan oshmasligi kerak.');
    }
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 20) {
      return invalid(ctx, 'Savatda 1–20 ta mahsulot bo‘lishi kerak.');
    }

    const quantities = new Map<string, number>();
    for (const rawItem of body.items) {
      if (!isRecord(rawItem)) {
        return invalid(ctx, 'Savatdagi mahsulot ma’lumotlari noto‘g‘ri.');
      }

      const documentId = rawItem.documentId;
      const quantity = rawItem.quantity;
      if (
        typeof documentId !== 'string' ||
        documentId.length < 1 ||
        documentId.length > 128 ||
        !Number.isInteger(quantity) ||
        (quantity as number) < 1 ||
        (quantity as number) > 50
      ) {
        return invalid(ctx, 'Mahsulot yoki uning soni noto‘g‘ri.');
      }

      const combinedQuantity = (quantities.get(documentId) ?? 0) + (quantity as number);
      if (combinedQuantity > 50) {
        return invalid(ctx, 'Bitta mahsulotdan 50 donadan ortiq buyurtma qilib bo‘lmaydi.');
      }
      quantities.set(documentId, combinedQuantity);
    }

    const productIds = [...quantities.keys()];
    const products = await strapi.documents('api::market-item.market-item').findMany({
      filters: { documentId: { $in: productIds }, isAvailable: true },
      status: 'published',
      fields: ['documentId', 'title', 'price'],
    });
    const productsById = new Map(products.map((product) => [product.documentId, product]));

    if (productsById.size !== productIds.length) {
      return invalid(ctx, 'Savatda mavjud bo‘lmagan yoki sotuvdan olingan mahsulot bor.');
    }

    const items: Array<{
      documentId: string;
      title: string;
      unitPrice: number;
      quantity: number;
      lineTotal: number;
    }> = [];
    let totalAmount = 0;

    for (const [documentId, quantity] of quantities) {
      const product = productsById.get(documentId);
      const unitPrice = Number(product?.price);
      if (!product || !product.title || !Number.isSafeInteger(unitPrice) || unitPrice < 0) {
        return invalid(ctx, 'Mahsulot narxi noto‘g‘ri sozlangan.');
      }

      const lineTotal = unitPrice * quantity;
      if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(totalAmount + lineTotal)) {
        return invalid(ctx, 'Buyurtma summasi ruxsat etilgan chegaradan oshdi.');
      }
      totalAmount += lineTotal;
      items.push({ documentId, title: product.title, unitPrice, quantity, lineTotal });
    }

    const order = await strapi.documents('api::order.order').create({
      data: {
        customerName,
        phone,
        note: note || null,
        items,
        totalAmount,
        status: 'new',
        telegramStatus: 'pending',
      },
    });

    try {
      await sendOrderNotification(strapi, {
        documentId: order.documentId,
        customerName,
        phone,
        note,
        items,
        totalAmount,
      });

      await strapi.documents('api::order.order').update({
        documentId: order.documentId,
        data: { telegramStatus: 'sent', telegramError: null },
      });

      ctx.status = 201;
      ctx.body = { data: { documentId: order.documentId, telegramStatus: 'sent' } };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Telegram xabari yuborilmadi.';
      strapi.log.error(`Telegram order notification failed for ${order.documentId}: ${message}`);
      await strapi.documents('api::order.order').update({
        documentId: order.documentId,
        data: { telegramStatus: 'failed', telegramError: message.slice(0, 1000) },
      });
      ctx.status = 503;
      ctx.body = {
        error: 'Buyurtma saqlandi, lekin Telegramga xabar yuborilmadi. Administrator bilan bog‘laning.',
        data: { documentId: order.documentId, telegramStatus: 'failed' },
      };
    }
  },
}));
