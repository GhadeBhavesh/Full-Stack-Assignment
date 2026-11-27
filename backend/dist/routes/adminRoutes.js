import { Router } from 'express';
import fs from 'fs';
import { v4 as uuid } from 'uuid';
import { store } from '../db/store.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { generateOrderItemPrintFiles } from '../services/printFileGenerator.js';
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
        recent_orders: orders.slice(0, 8),
    });
});
router.get('/orders', (req, res) => {
    const { search, status, archived } = req.query;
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
    if (search && search.trim()) {
        const q = search.toLowerCase().trim();
        orders = orders.filter((o) => o.order_number.toLowerCase().includes(q) ||
            (o.customer_email || '').toLowerCase().includes(q) ||
            (o.customer_name || '').toLowerCase().includes(q));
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
    store.notify({
        user_id: order.customer_id,
        title: `Order ${order.order_number} Update`,
        message: `Your order has moved to ${stage}.`,
        type: 'order',
        link: '/dashboard',
    });
    res.json({ order, production_job: job });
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
router.get('/users', (_req, res) => {
    const users = store.db.profiles.map(({ password_hash: _ph, ...u }) => u);
    res.json({ users });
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
    if (base_setup_fee !== undefined)
        rule.base_setup_fee = Number(base_setup_fee);
    if (base_rate_per_sqcm !== undefined)
        rule.base_rate_per_sqcm = Number(base_rate_per_sqcm);
    if (min_unit_price !== undefined)
        rule.min_unit_price = Number(min_unit_price);
    if (tax_rate !== undefined)
        rule.tax_rate = Number(tax_rate);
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
