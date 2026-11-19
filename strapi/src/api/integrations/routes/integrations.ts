export default {
  routes: [
    {
      method: 'POST',
      path: '/integrations/telegram/webhook',
      handler: 'integrations.telegramWebhook',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },
  ],
};
