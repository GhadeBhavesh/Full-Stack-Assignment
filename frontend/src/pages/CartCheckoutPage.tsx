import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { loadStripe } from '@stripe/stripe-js';
import { CardElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { ArrowRight, CheckCircle2, CreditCard, Lock, ShoppingBag, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { api } from '../services/api';
import { Order } from '../types';

const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '';
const stripePromise =
  publishableKey && publishableKey.startsWith('pk_') ? loadStripe(publishableKey) : null;

export function CartPage() {
  const { items, subtotal, discountTotal, taxTotal, grandTotal, updateQuantity, removeItem } = useCart();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
        Order Summary
      </span>
      <h1 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">Your Print Cart</h1>

      {items.length === 0 ? (
        <div className="mt-8 border border-[#181A1D]/15 bg-white p-12 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#5C626B]" />
          <h2 className="mt-4 font-display text-xl font-bold">Your cart is empty</h2>
          <p className="mt-1 text-sm text-[#5C626B]">
            Configure a product or design custom artwork to add print jobs here.
          </p>
          <Link
            to="/catalogue"
            className="mt-6 inline-block bg-[#D95D24] px-6 py-3 text-sm font-semibold text-white hover:bg-[#BF4E1B]"
          >
            Browse Catalogue
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 border border-[#181A1D]/15 bg-white p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={item.design_preview_url || item.product.image_url}
                    alt={item.product.name}
                    className="h-20 w-20 border border-[#181A1D]/10 object-cover"
                  />
                  <div>
                    <h3 className="font-display text-base font-bold text-[#181A1D]">
                      {item.product.name}
                    </h3>
                    <div className="mt-1 font-mono text-xs text-[#5C626B]">
                      {item.configuration.width_mm}×{item.configuration.height_mm}mm ·{' '}
                      {item.configuration.material || 'Standard'} ·{' '}
                      {item.configuration.finish || 'Standard'}
                    </div>
                    {item.design_name && (
                      <div className="mt-1 font-mono text-[11px] text-[#1E3A2F]">
                        Design: {item.design_name}
                      </div>
                    )}
                    {item.artwork_file_name && (
                      <div className="mt-1 font-mono text-[11px] text-[#1E3A2F]">
                        Artwork: {item.artwork_file_name}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[#5C626B]">
                      Qty
                    </label>
                    <input
                      type="number"
                      min={item.product.min_quantity}
                      value={item.quantity}
                      onChange={(e) => void updateQuantity(item.id, Number(e.target.value))}
                      className="w-24 border border-[#181A1D]/20 px-2.5 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div className="min-w-[85px] text-right">
                    <div className="font-mono text-base font-bold text-[#181A1D]">
                      ₹{item.quote.total.toFixed(2)}
                    </div>
                    <div className="font-mono text-[11px] text-[#5C626B]">
                      ₹{item.quote.unit_price.toFixed(2)}/ea
                    </div>
                  </div>
                  <button
                    onClick={() => removeItem(item.id)}
                    className="p-2 text-[#5C626B] hover:text-red-600"
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="h-fit border border-[#181A1D] bg-white p-6 lg:col-span-4">
            <h3 className="font-display text-lg font-bold">Order Totals</h3>
            <div className="mt-4 space-y-2 border-b border-[#181A1D]/10 pb-4 font-mono text-xs">
              <div className="flex justify-between">
                <span className="text-[#5C626B]">Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              {discountTotal > 0 && (
                <div className="flex justify-between text-[#1E3A2F]">
                  <span>Volume Savings</span>
                  <span>-₹{discountTotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#5C626B]">Tax (20%)</span>
                <span>₹{taxTotal.toFixed(2)}</span>
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between">
              <span className="font-display text-base font-bold">Total</span>
              <span className="font-mono text-2xl font-bold text-[#181A1D]">
                ₹{grandTotal.toFixed(2)}
              </span>
            </div>
            <Link
              to="/checkout"
              className="mt-6 flex w-full items-center justify-center gap-2 bg-[#D95D24] py-3.5 text-sm font-semibold text-white hover:bg-[#BF4E1B]"
            >
              Proceed to Checkout <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function CheckoutForm({ hasStripe }: { hasStripe: boolean }) {
  const { user } = useAuth();
  const { items, subtotal, discountTotal, taxTotal, grandTotal, clearCart } = useCart();
  const navigate = useNavigate();
  const stripe = hasStripe ? useStripe() : null;
  const elements = hasStripe ? useElements() : null;

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [line1, setLine1] = useState(user?.shipping_address?.line1 || '');
  const [city, setCity] = useState(user?.shipping_address?.city || '');
  const [postcode, setPostcode] = useState(user?.shipping_address?.postcode || '');
  const [country, setCountry] = useState(user?.shipping_address?.country || 'India');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to complete checkout</h1>
        <p className="mt-2 text-sm text-[#5C626B]">
          Your configured cart items are saved. Sign in or create an account to place your order.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block bg-[#D95D24] px-6 py-3 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="border border-[#1E3A2F] bg-white p-8">
          <div className="flex items-center gap-3 text-[#1E3A2F]">
            <CheckCircle2 className="h-7 w-7" />
            <h1 className="font-display text-2xl font-bold">Order Confirmed</h1>
          </div>
          <p className="mt-3 text-sm text-[#5C626B]">
            Order <strong className="font-mono text-[#181A1D]">{confirmedOrder.order_number}</strong>{' '}
            has been paid and sent to pre-press. Proof <strong>v1</strong> is ready for your
            review in the Customer Dashboard.
          </p>
          <div className="mt-6 flex gap-3">
            <button
              onClick={() => navigate('/dashboard')}
              className="bg-[#181A1D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#D95D24]"
            >
              Review Proof in Dashboard
            </button>
            <Link
              to="/catalogue"
              className="border border-[#181A1D]/20 px-6 py-3 text-sm font-semibold"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      // 1. Create Stripe Test PaymentIntent on backend
      const intent = await api.post<{
        clientSecret: string;
        paymentIntentId: string;
        mode: string;
      }>('/payments/create-intent', {
        amount: grandTotal,
      });

      // 2. Confirm card payment via Stripe Elements when live test mode is active
      let confirmedIntentId = intent.paymentIntentId;
      if (intent.mode === 'stripe_test' && stripe && elements) {
        const card = elements.getElement(CardElement);
        if (!card) {
          throw new Error('Card payment input is not ready.');
        }
        const { error: stripeErr, paymentIntent } = await stripe.confirmCardPayment(
          intent.clientSecret,
          {
            payment_method: {
              card,
              billing_details: {
                name: fullName,
                email: user.email,
              },
            },
          }
        );
        if (stripeErr) {
          throw new Error(stripeErr.message || 'Card payment failed.');
        }
        if (paymentIntent?.status !== 'succeeded') {
          throw new Error(`Payment not completed (status: ${paymentIntent?.status})`);
        }
        confirmedIntentId = paymentIntent.id;
      }

      // 3. Submit authoritative checkout order
      const res = await api.post<{ order: Order }>('/orders/checkout', {
        payment_intent_id: confirmedIntentId,
        shipping_address: {
          full_name: fullName,
          line1,
          city,
          postcode,
          country,
        },
        customer_notes: notes,
        items: items.map((i) => ({
          product_id: i.product.id,
          design_id: i.design_id || null,
          artwork_file_id: i.artwork_file_id || null,
          quantity: i.quantity,
          configuration: i.configuration,
        })),
      });

      clearCart();
      setConfirmedOrder(res.order);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
        Secure Per-Order Checkout
      </span>
      <h1 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">Checkout & Payment</h1>

      {error && (
        <div className="mt-4 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleCheckout} className="mt-8 grid gap-8 md:grid-cols-12">
        <div className="space-y-4 border border-[#181A1D]/15 bg-white p-6 md:col-span-7">
          <h2 className="font-display text-lg font-bold">Shipping Information</h2>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name / Recipient"
            className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
          />
          <input
            required
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
            placeholder="Street Address"
            className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
            />
            <input
              required
              value={postcode}
              onChange={(e) => setPostcode(e.target.value)}
              placeholder="Postal Code"
              className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
            />
          </div>
          <input
            required
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Country"
            className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Delivery or pre-press notes (optional)"
            className="w-full border border-[#181A1D]/20 px-3 py-2.5 text-sm outline-none focus:border-[#D95D24]"
          />

          <div className="border-t border-[#181A1D]/10 pt-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-display text-base font-bold">
                <CreditCard className="h-4 w-4 text-[#D95D24]" />
                Stripe Card Payment (Test Mode)
              </span>
              <span className="flex items-center gap-1 font-mono text-[11px] text-[#5C626B]">
                <Lock className="h-3 w-3" /> PCI-Compliant
              </span>
            </div>

            {hasStripe ? (
              <div className="mt-3 space-y-2">
                <div className="border border-[#181A1D]/25 bg-[#F5F4F0] p-3.5">
                  <CardElement
                    options={{
                      style: {
                        base: {
                          fontSize: '14px',
                          color: '#181A1D',
                          fontFamily: 'Inter, system-ui, sans-serif',
                        },
                      },
                    }}
                  />
                </div>
                <p className="font-mono text-[11px] text-[#5C626B]">
                  Test Card: 4242 4242 4242 4242 · Any future expiry & 3-digit CVC
                </p>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[#5C626B]">
                Payments are processed securely via server-side Stripe PaymentIntents in test mode.
              </p>
            )}
          </div>
        </div>

        <div className="h-fit border border-[#181A1D] bg-white p-6 md:col-span-5">
          <h2 className="font-display text-lg font-bold">Order Summary ({items.length})</h2>
          <div className="mt-4 space-y-3 border-b border-[#181A1D]/10 pb-4 text-sm">
            {items.map((item) => (
              <div key={item.id} className="flex justify-between">
                <span>
                  {item.quantity}× {item.product.name}
                </span>
                <span className="font-mono font-semibold">₹{item.quote.total.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1 border-b border-[#181A1D]/10 pb-3 font-mono text-xs text-[#5C626B]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            {discountTotal > 0 && (
              <div className="flex justify-between text-[#1E3A2F]">
                <span>Volume Discount</span>
                <span>-₹{discountTotal.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Tax (20%)</span>
              <span>₹{taxTotal.toFixed(2)}</span>
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="font-bold">Total Due</span>
            <span className="font-mono text-2xl font-bold text-[#181A1D]">
              ₹{grandTotal.toFixed(2)}
            </span>
          </div>
          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="mt-6 w-full bg-[#D95D24] py-3.5 text-sm font-semibold text-white hover:bg-[#BF4E1B] disabled:opacity-50"
          >
            {submitting ? 'Confirming Payment...' : `Pay ₹${grandTotal.toFixed(2)} & Place Order`}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CheckoutPage() {
  if (stripePromise) {
    return (
      <Elements stripe={stripePromise}>
        <CheckoutForm hasStripe={true} />
      </Elements>
    );
  }
  return <CheckoutForm hasStripe={false} />;
}
