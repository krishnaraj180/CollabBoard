const { BillingProvider } = require("./billingProvider");

class ManualBillingProvider extends BillingProvider {
  constructor() {
    super("manual");
  }

  async createCustomer({ organizationId }) {
    return {
      provider: "manual",
      customerId: `manual_cust_${String(organizationId)}`,
    };
  }
}

module.exports = { ManualBillingProvider };
