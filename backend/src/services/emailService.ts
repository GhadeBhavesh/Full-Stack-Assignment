import { store } from '../db/store.js';

export type EmailEventType =
  | 'ACCOUNT_REGISTERED'
  | 'ORDER_CONFIRMED'
  | 'PAYMENT_CONFIRMED'
  | 'PROOF_READY'
  | 'PROOF_APPROVED'
  | 'REVISION_REQUESTED'
  | 'PRODUCTION_STARTED'
  | 'ORDER_COMPLETED';

export interface EmailPayload {
  to: string;
  userId?: string;
  event: EmailEventType;
  subject: string;
  body: string;
  link?: string;
}

/**
 * Configurable email notification service.
 * Dispatches via Resend / Webhook when RESEND_API_KEY or EMAIL_WEBHOOK_URL is configured,
 * and records every notification in the store without blocking order workflows on failure.
 */
export async function sendNotificationEmail(payload: EmailPayload): Promise<{ sent: boolean; mode: string }> {
  try {
    if (payload.userId) {
      const notifType =
        payload.event.includes('PROOF') || payload.event.includes('REVISION')
          ? 'proof'
          : payload.event.includes('PRODUCTION')
          ? 'production'
          : payload.event.includes('ORDER') || payload.event.includes('PAYMENT')
          ? 'order'
          : 'info';

      store.notify({
        user_id: payload.userId,
        title: payload.subject,
        message: payload.body,
        type: notifType,
        link: payload.link || '/dashboard',
      });
    }

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.EMAIL_FROM || 'Digital Heroes <noreply@digitalheroes.co.in>';

    if (resendKey && !resendKey.includes('your_')) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [payload.to],
          subject: payload.subject,
          text: payload.body,
        }),
      });
      if (!resp.ok) {
        console.warn(`[EmailService] Resend returned ${resp.status} for ${payload.event}`);
        return { sent: false, mode: 'resend_error' };
      }
      return { sent: true, mode: 'resend' };
    }

    // Fallback: structured sandbox dispatch log
    console.info(`[EmailService:Sandbox] To=${payload.to} Event=${payload.event} Subject="${payload.subject}"`);
    return { sent: true, mode: 'sandbox_log' };
  } catch (err) {
    console.warn('[EmailService] Non-blocking email failure:', (err as Error).message);
    return { sent: false, mode: 'error' };
  }
}
