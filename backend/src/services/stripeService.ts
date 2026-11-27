import Stripe from 'stripe';
import { env } from '../config/env.js';

const stripe = env.isStripeConfigured ? new Stripe(env.stripeSecretKey) : null;

export interface PaymentIntentResult {
  clientSecret: string;
  paymentIntentId: string;
  mode: 'stripe_test' | 'local_test_simulation';
}

/**
 * Creates a Stripe PaymentIntent in test mode (or a deterministic local test intent
 * when STRIPE_SECRET_KEY is not yet populated in .env).
 */
export async function createPaymentIntent(
  amountGbp: number,
  metadata: Record<string, string>
): Promise<PaymentIntentResult> {
  const amountPence = Math.max(50, Math.round(amountGbp * 100));

  if (stripe) {
    const intent = await stripe.paymentIntents.create({
      amount: amountPence,
      currency: 'gbp',
      automatic_payment_methods: { enabled: true },
      metadata,
    });

    return {
      clientSecret: intent.client_secret || '',
      paymentIntentId: intent.id,
      mode: 'stripe_test',
    };
  }

  // Local test-mode simulation when Stripe test secret is not yet provided
  const simId = `pi_test_sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    clientSecret: `${simId}_secret_test`,
    paymentIntentId: simId,
    mode: 'local_test_simulation',
  };
}
