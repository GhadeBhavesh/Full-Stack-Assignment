import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { store } from '../db/store.js';
import { hashPassword } from '../db/seedData.js';
import { requireAuth, signLocalToken } from '../middleware/auth.js';
import { sendNotificationEmail } from '../services/emailService.js';
const router = Router();
const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
    full_name: z.string().min(2),
    company_name: z.string().optional(),
    phone: z.string().optional(),
});
const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
});
router.post('/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
        return;
    }
    const { email, password, full_name, company_name, phone } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    if (store.db.profiles.some((p) => p.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
    }
    // If Supabase Auth is configured, also register in Supabase Auth
    let userId = `user-${uuid()}`;
    if (store.supabase) {
        const { data, error } = await store.supabase.auth.admin.createUser({
            email: normalizedEmail,
            password,
            email_confirm: true,
            user_metadata: { full_name },
        });
        if (error) {
            res.status(400).json({ error: error.message });
            return;
        }
        if (data.user)
            userId = data.user.id;
    }
    const now = new Date().toISOString();
    const profile = {
        id: userId,
        email: normalizedEmail,
        full_name,
        company_name: company_name || '',
        phone: phone || '',
        role_name: 'customer',
        password_hash: hashPassword(password),
        shipping_address: {},
        billing_address: {},
        is_active: true,
        created_at: now,
        updated_at: now,
    };
    store.db.profiles.push(profile);
    store.logAudit({
        actor_id: profile.id,
        actor_email: profile.email,
        entity_type: 'profile',
        entity_id: profile.id,
        action: 'USER_REGISTERED',
    });
    void sendNotificationEmail({
        to: profile.email,
        userId: profile.id,
        event: 'ACCOUNT_REGISTERED',
        subject: 'Welcome to Digital Heroes Print Studio',
        body: `Hi ${profile.full_name}, your Digital Heroes account is active and ready for custom print ordering.`,
        link: '/catalogue',
    });
    const token = signLocalToken({
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role_name: profile.role_name,
    });
    const { password_hash: _ph, ...safeProfile } = profile;
    res.status(201).json({ user: safeProfile, token });
});
router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
    }
    const normalizedEmail = parsed.data.email.toLowerCase().trim();
    const profile = store.db.profiles.find((p) => p.email.toLowerCase() === normalizedEmail);
    if (!profile || profile.password_hash !== hashPassword(parsed.data.password)) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
    }
    if (!profile.is_active) {
        res.status(403).json({ error: 'Account is disabled' });
        return;
    }
    const token = signLocalToken({
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role_name: profile.role_name,
    });
    const { password_hash: _ph, ...safeProfile } = profile;
    res.json({ user: safeProfile, token });
});
router.get('/me', requireAuth, (req, res) => {
    const profile = store.db.profiles.find((p) => p.id === req.user.id);
    if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
    }
    const { password_hash: _ph, ...safeProfile } = profile;
    res.json({ user: safeProfile });
});
router.put('/me', requireAuth, (req, res) => {
    const profile = store.db.profiles.find((p) => p.id === req.user.id);
    if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
    }
    const { full_name, company_name, phone, shipping_address, billing_address } = req.body;
    if (full_name)
        profile.full_name = full_name;
    if (company_name !== undefined)
        profile.company_name = company_name;
    if (phone !== undefined)
        profile.phone = phone;
    if (shipping_address)
        profile.shipping_address = shipping_address;
    if (billing_address)
        profile.billing_address = billing_address;
    profile.updated_at = new Date().toISOString();
    store.commit();
    const { password_hash: _ph, ...safeProfile } = profile;
    res.json({ user: safeProfile });
});
router.post('/reset-password', (req, res) => {
    const { email } = req.body;
    if (!email) {
        res.status(400).json({ error: 'Email is required' });
        return;
    }
    // Always return generic success to prevent email enumeration
    res.json({
        message: 'If an account exists for that email, password reset instructions have been dispatched.',
    });
});
export default router;
