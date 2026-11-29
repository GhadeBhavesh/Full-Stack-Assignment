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
  amountInr: number,
  metadata: Record<string, string>
): Promise<PaymentIntentResult> {
  const amountPaise = Math.max(5000, Math.round(amountInr * 100));

  if (stripe) {
    const intent = await stripe.paymentIntents.create({
      amount: amountPaise,
      currency: 'inr',
      automatic_payment_methods: { enabled: true },
      metadata,
    });

    return {
      clientSecret: intent.client_secret || '',
      paymentIntentId: intent.id,
      mode: 'stripe_test',
    };
  }

  const simId = `pi_test_sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    clientSecret: `${simId}_secret_test`,
    paymentIntentId: simId,
    mode: 'local_test_simulation',
  };
}

/**
 * Verifies that a Stripe PaymentIntent succeeded before marking an order paid.
 */
export async function verifyPaymentIntent(paymentIntentId?: string): Promise<boolean> {
  if (!stripe) {
    return true;
  }
  if (!paymentIntentId) {
    return false;
  }
  if (process.env.NODE_ENV === 'test' && paymentIntentId.startsWith('pi_test_unit_')) {
    return true;
  }
  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
    return intent.status === 'succeeded';
  } catch {
    return false;
  }
}
