import { Router } from 'express';
import fs from 'fs';
import { v4 as uuid } from 'uuid';
import { store } from '../db/store.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { generateOrderItemPrintFiles } from '../services/printFileGenerator.js';
import { sendNotificationEmail } from '../services/emailService.js';
const router = Router();
router.use(requireAuth, requireAdmin);
const PIPELINE_ORDER = ['QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED'];
router.get('/reports', (_req, res) => {
    const orders = store.db.orders;
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const completedOrders = orders.filter((o) => o.status === 'COMPLETED').length;
    const pendingOrders = orders.filter((o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED').length;
    const statusBreakdown = {};
    for (const stage of PIPELINE_ORDER) {
        statusBreakdown[stage] = orders.filter((o) => o.status === stage).length;
    }
    const categoryPerformance = store.db.categories.map((cat) => {
        let units = 0;
        let revenue = 0;
        let orderCount = 0;
        for (const order of orders) {
            const matchingItems = (order.items || []).filter((item) => item.product_category === cat.name);
            if (matchingItems.length > 0) {
                orderCount++;
                for (const item of matchingItems) {
                    units += item.quantity;
                    revenue += item.total;
                }
            }
        }
        return {
            category_id: cat.id,
            category_name: cat.name,
            division_code: cat.division_code,
            order_count: orderCount,
            units_produced: units,
            revenue: Math.round(revenue * 100) / 100,
        };
    });
    const monthlyMap = new Map();
    for (const o of orders) {
        const month = o.created_at.slice(0, 7);
        const cur = monthlyMap.get(month) || { month, orders: 0, revenue: 0 };
        cur.orders += 1;
        cur.revenue = Math.round((cur.revenue + o.total) * 100) / 100;
        monthlyMap.set(month, cur);
    }
    res.json({
        summary: {
            total_orders: totalOrders,
            total_revenue: Math.round(totalRevenue * 100) / 100,
            pending_orders: pendingOrders,
            completed_orders: completedOrders,
            unlocked_production_jobs: store.db.productionJobs.filter((j) => j.files_unlocked).length,
        },
        status_breakdown: statusBreakdown,
        category_performance: categoryPerformance,
        monthly_stats: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
        recent_orders: orders.slice(0, 8),
    });
});
router.get('/orders', (req, res) => {
    const { search, status, archived, division, proof_status, date_from, date_to } = req.query;
    let orders = [...store.db.orders];
    if (archived === 'true') {
        orders = orders.filter((o) => o.is_archived || o.status === 'COMPLETED');
    }
    else if (archived === 'false') {
        orders = orders.filter((o) => !o.is_archived);
    }
    if (status && status !== 'ALL') {
        orders = orders.filter((o) => o.status === status);
    }
    if (proof_status && proof_status !== 'ALL') {
        orders = orders.filter((o) => o.proof_status === proof_status);
    }
    if (division && division !== 'ALL') {
        orders = orders.filter((o) => (o.items || []).some((i) => i.product_category === division));
    }
    if (date_from) {
        orders = orders.filter((o) => o.created_at.slice(0, 10) >= date_from);
    }
    if (date_to) {
        orders = orders.filter((o) => o.created_at.slice(0, 10) <= date_to);
    }
    if (search && search.trim()) {
        const q = search.toLowerCase().trim();
        orders = orders.filter((o) => o.order_number.toLowerCase().includes(q) ||
            (o.customer_email || '').toLowerCase().includes(q) ||
            (o.customer_name || '').toLowerCase().includes(q) ||
            (o.items || []).some((i) => i.product_name.toLowerCase().includes(q)));
    }
    const enriched = orders.map((o) => {
        const job = store.db.productionJobs.find((j) => j.order_id === o.id);
        const proof = store.db.proofs.find((p) => p.order_id === o.id);
        const files = store.db.productionFiles.filter((f) => f.order_id === o.id);
        return {
            ...o,
            production_job: job,
            proof,
            production_files: files,
        };
    });
    res.json({ orders: enriched });
});
router.patch('/orders/:id/stage', (req, res) => {
    const order = store.db.orders.find((o) => o.id === req.params.id);
    if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    const { stage, notes } = req.body;
    if (!stage || !PIPELINE_ORDER.includes(stage)) {
        res.status(400).json({ error: 'Valid pipeline stage is required' });
        return;
    }
    const job = store.db.productionJobs.find((j) => j.order_id === order.id);
    // Enforce proof approval gate before entering PRODUCTION or COMPLETED
    if ((stage === 'PRODUCTION' || stage === 'COMPLETED') && job && !job.files_unlocked) {
        res.status(422).json({
            error: 'Cannot advance to PRODUCTION: customer proof approval is required to unlock print files.',
        });
        return;
    }
    const oldStage = order.status;
    const now = new Date().toISOString();
    order.status = stage;
    order.updated_at = now;
    if (stage === 'COMPLETED') {
        order.is_archived = false;
    }
    if (job) {
        job.pipeline_stage = stage;
        if (notes)
            job.production_notes = notes;
        if (stage === 'PRODUCTION' && !job.started_at)
            job.started_at = now;
        if (stage === 'COMPLETED')
            job.completed_at = now;
        job.updated_at = now;
    }
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'order',
        entity_id: order.id,
        action: 'PIPELINE_STAGE_CHANGED',
        old_value: { stage: oldStage },
        new_value: { stage, notes },
    });
    if (stage === 'PRODUCTION' || stage === 'COMPLETED') {
        void sendNotificationEmail({
            to: order.customer_email || '',
            userId: order.customer_id,
            event: stage === 'PRODUCTION' ? 'PRODUCTION_STARTED' : 'ORDER_COMPLETED',
            subject: `Order ${order.order_number} is now ${stage}`,
            body: stage === 'PRODUCTION'
                ? `Your order ${order.order_number} has entered active press production.`
                : `Your order ${order.order_number} has been completed and is ready for dispatch.`,
            link: '/dashboard',
        });
    }
    else {
        store.notify({
            user_id: order.customer_id,
            title: `Order ${order.order_number} Update`,
            message: `Your order has moved to ${stage}.`,
            type: 'order',
            link: '/dashboard',
        });
    }
    res.json({ order, production_job: job });
});
router.patch('/orders/:id/archive', (req, res) => {
    const order = store.db.orders.find((o) => o.id === req.params.id);
    if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    const { archived } = req.body;
    order.is_archived = archived ?? true;
    order.updated_at = new Date().toISOString();
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'order',
        entity_id: order.id,
        action: order.is_archived ? 'ORDER_ARCHIVED' : 'ORDER_UNARCHIVED',
    });
    res.json({ order });
});
router.post('/orders/:id/generate-files', async (req, res) => {
    const order = store.db.orders.find((o) => o.id === req.params.id);
    if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    const job = store.db.productionJobs.find((j) => j.order_id === order.id);
    if (!job?.files_unlocked) {
        res.status(403).json({
            error: 'Production files are locked until the customer approves the proof.',
        });
        return;
    }
    const now = new Date().toISOString();
    const createdFiles = [];
    for (const item of order.items || []) {
        const product = store.db.products.find((p) => p.id === item.product_id);
        if (product) {
            const generated = await generateOrderItemPrintFiles(order, item, product);
            const pdfRec = {
                id: `pf-${uuid().slice(0, 8)}`,
                order_id: order.id,
                order_item_id: item.id,
                file_format: 'PDF',
                file_name: generated.pdfFileName,
                storage_path: generated.pdfPath,
                resolution_dpi: generated.resolutionDpi,
                bleed_included: generated.bleedMm > 0,
                is_production_ready: true,
                generated_at: now,
            };
            const pngRec = {
                id: `pf-${uuid().slice(0, 8)}`,
                order_id: order.id,
                order_item_id: item.id,
                file_format: 'PNG',
                file_name: generated.pngFileName,
                storage_path: generated.pngPath,
                resolution_dpi: generated.resolutionDpi,
                bleed_included: generated.bleedMm > 0,
                is_production_ready: true,
                generated_at: now,
            };
            store.db.productionFiles.push(pdfRec, pngRec);
            createdFiles.push(pdfRec, pngRec);
        }
    }
    store.commit();
    res.status(201).json({ files: createdFiles });
});
router.get('/production-files/:fileId/download', (req, res) => {
    const file = store.db.productionFiles.find((f) => f.id === req.params.fileId);
    if (!file) {
        res.status(404).json({ error: 'Production file not found' });
        return;
    }
    if (!fs.existsSync(file.storage_path)) {
        res.status(404).json({ error: 'Generated file missing on disk' });
        return;
    }
    res.download(file.storage_path, file.file_name);
});
router.get('/users', (req, res) => {
    const search = (req.query.search || '').toLowerCase().trim();
    let users = store.db.profiles.map(({ password_hash: _ph, ...u }) => {
        const userOrders = store.db.orders.filter((o) => o.customer_id === u.id);
        return {
            ...u,
            order_count: userOrders.length,
            total_spent: Math.round(userOrders.reduce((s, o) => s + o.total, 0) * 100) / 100,
        };
    });
    if (search) {
        users = users.filter((u) => u.full_name.toLowerCase().includes(search) ||
            u.email.toLowerCase().includes(search) ||
            (u.company_name || '').toLowerCase().includes(search));
    }
    res.json({ users });
});
router.patch('/users/:id', (req, res) => {
    const user = store.db.profiles.find((p) => p.id === req.params.id);
    if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
    }
    const { is_active, role_name } = req.body;
    if (typeof is_active === 'boolean')
        user.is_active = is_active;
    if (role_name && ['customer', 'admin', 'production_staff'].includes(role_name)) {
        user.role_name = role_name;
    }
    user.updated_at = new Date().toISOString();
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'profile',
        entity_id: user.id,
        action: 'USER_UPDATED_BY_ADMIN',
        new_value: { is_active: user.is_active, role_name: user.role_name },
    });
    const { password_hash: _ph, ...safeUser } = user;
    res.json({ user: safeUser });
});
router.get('/pricing-rules', (_req, res) => {
    res.json({ pricing_rules: store.db.pricingRules });
});
router.put('/pricing-rules/:id', (req, res) => {
    const rule = store.db.pricingRules.find((r) => r.id === req.params.id);
    if (!rule) {
        res.status(404).json({ error: 'Pricing rule not found' });
        return;
    }
    const { base_setup_fee, base_rate_per_sqcm, min_unit_price, tax_rate, volume_tiers } = req.body;
    if (base_setup_fee !== undefined) {
        const v = Number(base_setup_fee);
        if (Number.isNaN(v) || v < 0) {
            res.status(400).json({ error: 'Setup fee must be 0 or greater' });
            return;
        }
        rule.base_setup_fee = v;
    }
    if (base_rate_per_sqcm !== undefined) {
        const v = Number(base_rate_per_sqcm);
        if (Number.isNaN(v) || v <= 0) {
            res.status(400).json({ error: 'Rate per sqcm must be greater than 0' });
            return;
        }
        rule.base_rate_per_sqcm = v;
    }
    if (min_unit_price !== undefined) {
        const v = Number(min_unit_price);
        if (Number.isNaN(v) || v <= 0) {
            res.status(400).json({ error: 'Minimum unit price must be greater than 0' });
            return;
        }
        rule.min_unit_price = v;
    }
    if (tax_rate !== undefined) {
        const v = Number(tax_rate);
        if (Number.isNaN(v) || v < 0 || v > 1) {
            res.status(400).json({ error: 'Tax rate must be between 0 and 1 (e.g. 0.20)' });
            return;
        }
        rule.tax_rate = v;
    }
    if (Array.isArray(volume_tiers))
        rule.volume_tiers = volume_tiers;
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'pricing_rule',
        entity_id: rule.id,
        action: 'PRICING_RULE_UPDATED',
        new_value: rule,
    });
    res.json({ pricing_rule: rule });
});
router.get('/audit-logs', (_req, res) => {
    res.json({ audit_logs: store.db.auditLogs.slice(0, 100) });
});
export default router;
