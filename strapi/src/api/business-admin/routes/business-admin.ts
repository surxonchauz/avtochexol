export default {
  routes: [
    {
      method: 'GET',
      path: '/business-admin/session',
      handler: 'business-admin.session',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/services',
      handler: 'business-operations.services',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/customers',
      handler: 'business-operations.customers',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/customers',
      handler: 'business-operations.createCustomer',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'PATCH',
      path: '/business-admin/customers/:id',
      handler: 'business-operations.updateCustomer',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/orders',
      handler: 'business-operations.orders',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/orders',
      handler: 'business-operations.createOrder',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'PATCH',
      path: '/business-admin/orders/:id',
      handler: 'business-operations.updateOrderStatus',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/orders/:id/materials',
      handler: 'business-inventory.orderMaterials',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/orders/:id/materials',
      handler: 'business-inventory.consumeOrderMaterials',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/material-categories',
      handler: 'business-inventory.categories',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/material-categories',
      handler: 'business-inventory.createCategory',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'DELETE',
      path: '/business-admin/material-categories/:id',
      handler: 'business-inventory.deleteCategory',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/materials',
      handler: 'business-inventory.materials',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/materials',
      handler: 'business-inventory.createMaterial',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'DELETE',
      path: '/business-admin/materials/:id',
      handler: 'business-inventory.deleteMaterial',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/suppliers',
      handler: 'business-inventory.suppliers',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/suppliers',
      handler: 'business-inventory.createSupplier',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/purchases',
      handler: 'business-inventory.purchases',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/purchases',
      handler: 'business-inventory.receivePurchase',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/inventory/adjustments',
      handler: 'business-inventory.adjustStock',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/finance',
      handler: 'business-finance.overview',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/finance/reports',
      handler: 'business-finance.reports',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'GET',
      path: '/business-admin/finance/periods',
      handler: 'business-finance.periods',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/periods/close',
      handler: 'business-finance.closePeriod',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/periods/:id/reopen',
      handler: 'business-finance.reopenPeriod',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/accounts',
      handler: 'business-finance.createAccount',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/expense-categories',
      handler: 'business-finance.createExpenseCategory',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/expenses',
      handler: 'business-finance.createExpense',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/payments',
      handler: 'business-finance.createPayment',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
    {
      method: 'POST',
      path: '/business-admin/finance/transfers',
      handler: 'business-finance.transfer',
      config: {
        auth: false,
        policies: [],
        middlewares: ['api::business-admin.require-business-admin'],
      },
    },
  ],
};
