/**
 * Phase 3-ready billing provider abstraction.
 * Live payment gateways (Razorpay, Stripe) are intentionally unimplemented in Phase 2.
 */
class BillingProvider {
  constructor(name = "base") {
    this.name = name;
  }

  async createCustomer() {
    throw new Error(`${this.name}: createCustomer is not implemented in Phase 2`);
  }

  async createCheckout() {
    throw new Error(`${this.name}: createCheckout is not implemented in Phase 2`);
  }

  async getSubscription() {
    throw new Error(`${this.name}: getSubscription is not implemented in Phase 2`);
  }

  async cancelSubscription() {
    throw new Error(`${this.name}: cancelSubscription is not implemented in Phase 2`);
  }

  async verifyWebhook() {
    throw new Error(`${this.name}: verifyWebhook is not implemented in Phase 2`);
  }
}

module.exports = { BillingProvider };
