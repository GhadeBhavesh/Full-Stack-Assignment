import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

export const env = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'digital-heroes-dev-secret-key-change-in-prod',

  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '',
  supabaseServiceRoleKey:
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '',
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'digital-heroes-assets',

  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',

  printStorageDir: path.resolve(
    process.cwd(),
    process.env.PRINT_STORAGE_DIR || (process.env.VERCEL ? '/tmp/digital-heroes-storage' : './storage')
  ),

  get isSupabaseConfigured(): boolean {
    return Boolean(
      this.supabaseUrl &&
      this.supabaseServiceRoleKey &&
      !this.supabaseUrl.includes('your-project')
    );
  },

  get isStripeConfigured(): boolean {
    return Boolean(
      this.stripeSecretKey &&
      this.stripeSecretKey.startsWith('sk_') &&
      !this.stripeSecretKey.includes('your_stripe')
    );
  },
};
