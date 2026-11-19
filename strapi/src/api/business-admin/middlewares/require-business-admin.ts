import type { Core } from '@strapi/strapi';

type Context = {
  request: {
    headers: Record<string, string | string[] | undefined>;
    method: string;
  };
  state: Record<string, unknown>;
  status: number;
  body: unknown;
};

type AdminUser = {
  id: number;
  email: string;
  firstname?: string | null;
  lastname?: string | null;
};

type Membership = {
  role: 'admin' | 'operator';
};

export default (
  _config: unknown,
  { strapi }: { strapi: Core.Strapi },
) => async (ctx: Context, next: () => Promise<void>) => {
  const authorization = ctx.request.headers.authorization;
  const match = typeof authorization === 'string'
    ? /^Bearer ([^\s]+)$/.exec(authorization)
    : null;
  if (!match) {
    ctx.status = 401;
    ctx.body = { error: 'Tizimga kiring.' };
    return;
  }

  const sessionManager = strapi.sessionManager?.('admin');
  if (!sessionManager) {
    strapi.log.error('Business admin auth is unavailable: Strapi session manager is not configured.');
    ctx.status = 503;
    ctx.body = { error: 'Kirish xizmati hozircha ishlamayapti.' };
    return;
  }

  const accessToken = sessionManager.validateAccessToken(match[1]);
  if (!accessToken.isValid || !(await sessionManager.isSessionActive(accessToken.payload.sessionId))) {
    ctx.status = 401;
    ctx.body = { error: 'Sessiya tugagan. Qayta kiring.' };
    return;
  }

  const adminUserId = Number(accessToken.payload.userId);
  if (!Number.isSafeInteger(adminUserId) || adminUserId <= 0) {
    ctx.status = 401;
    ctx.body = { error: 'Sessiya yaroqsiz.' };
    return;
  }

  const adminUser = await strapi.db.query('admin::user').findOne({
    where: { id: adminUserId, isActive: true, blocked: false },
    select: ['id', 'email', 'firstname', 'lastname'],
  }) as AdminUser | null;
  if (!adminUser) {
    ctx.status = 401;
    ctx.body = { error: 'Admin hisob faol emas.' };
    return;
  }

  const membership = await strapi.db.connection('business_admin_memberships')
    .where({ admin_user_id: adminUser.id, is_active: true })
    .first() as Membership | undefined;
  if (!membership || !['admin', 'operator'].includes(membership.role)) {
    ctx.status = 403;
    ctx.body = { error: 'Biznes boshqaruviga kirish huquqi berilmagan.' };
    return;
  }
  if (ctx.request.method !== 'GET' && membership.role !== 'admin') {
    ctx.status = 403;
    ctx.body = { error: 'Bu amal uchun administrator huquqi kerak.' };
    return;
  }

  ctx.state.businessAdmin = {
    id: adminUser.id,
    email: adminUser.email,
    firstname: adminUser.firstname ?? '',
    lastname: adminUser.lastname ?? '',
    role: membership.role,
  };
  await next();
};
