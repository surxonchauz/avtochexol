export default {
  routes: [
    {
      method: 'GET',
      path: '/team-members',
      handler: 'api::team-member.team-member.find',
      config: { auth: false },
    },
    {
      method: 'GET',
      path: '/team-members/:id',
      handler: 'api::team-member.team-member.findOne',
      config: { auth: false },
    },
  ],
};
