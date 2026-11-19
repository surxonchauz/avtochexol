type Context = {
  state: Record<string, unknown>;
  body: unknown;
};

export default {
  async session(ctx: Context) {
    ctx.body = { data: ctx.state.businessAdmin };
  },
};
