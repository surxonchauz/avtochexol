export default {
  routes: [
    {
      method: 'GET',
      path: '/articles/:articleDocumentId/comments',
      handler: 'article-comment.findApproved',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },
    {
      method: 'POST',
      path: '/articles/:articleDocumentId/comments',
      handler: 'article-comment.createPublic',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },
  ],
};
