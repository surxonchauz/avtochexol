import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::article-comment.article-comment',
  ({ strapi }) => ({
    async findApproved(ctx) {
      const articleDocumentId = ctx.params.articleDocumentId;
      const article = await strapi.documents('api::article.article').findFirst({
        filters: { documentId: articleDocumentId },
        status: 'published',
        fields: ['documentId'],
      });

      if (!article) {
        return ctx.notFound('Maqola topilmadi.');
      }

      const comments = await strapi.documents('api::article-comment.article-comment').findMany({
        filters: {
          article: { documentId: articleDocumentId },
          status: 'approved',
        },
        fields: ['authorName', 'body', 'createdAt'],
        sort: ['createdAt:asc'],
        pagination: { page: 1, pageSize: 100 },
      });

      ctx.body = { data: comments };
    },

    async createPublic(ctx) {
      const { articleDocumentId } = ctx.params;
      const body: unknown = ctx.request.body;
      if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return ctx.badRequest('Izoh ma’lumotlari noto‘g‘ri.');
      }

      const data = body as Record<string, unknown>;
      const authorName =
        typeof data.authorName === 'string' ? data.authorName.trim() : '';
      const commentBody = typeof data.body === 'string' ? data.body.trim() : '';

      if (authorName.length < 2 || authorName.length > 80) {
        return ctx.badRequest('Ism 2–80 ta belgidan iborat bo‘lishi kerak.');
      }
      if (commentBody.length < 2 || commentBody.length > 2000) {
        return ctx.badRequest('Izoh 2–2000 ta belgidan iborat bo‘lishi kerak.');
      }

      const article = await strapi.documents('api::article.article').findFirst({
        filters: { documentId: articleDocumentId },
        status: 'published',
        fields: ['documentId'],
      });
      if (!article) {
        return ctx.notFound('Maqola topilmadi.');
      }

      const comment = await strapi.documents('api::article-comment.article-comment').create({
        data: {
          article: article.documentId,
          authorName,
          body: commentBody,
          status: 'pending',
        },
      });

      ctx.status = 201;
      ctx.body = {
        data: {
          documentId: comment.documentId,
          status: 'pending',
          message: 'Izoh moderator tasdig‘idan keyin ko‘rinadi.',
        },
      };
    },
  })
);
