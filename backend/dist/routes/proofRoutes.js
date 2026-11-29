import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { store } from '../db/store.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { generateOrderItemPrintFiles } from '../services/printFileGenerator.js';
import { sendNotificationEmail } from '../services/emailService.js';
const router = Router();
router.get('/', requireAuth, (req, res) => {
    const isAdmin = req.user.role_name === 'admin' || req.user.role_name === 'production_staff';
    const userOrderIds = new Set(store.db.orders
        .filter((o) => isAdmin || o.customer_id === req.user.id)
        .map((o) => o.id));
    const proofs = store.db.proofs
        .filter((p) => userOrderIds.has(p.order_id))
        .map((p) => {
        const order = store.db.orders.find((o) => o.id === p.order_id);
        return {
            ...p,
            order_number: order?.order_number,
            customer_email: order?.customer_email,
        };
    });
    res.json({ proofs });
});
router.post('/:id/approve', requireAuth, async (req, res) => {
    const proof = store.db.proofs.find((p) => p.id === req.params.id);
    if (!proof) {
        res.status(404).json({ error: 'Proof not found' });
        return;
    }
    const order = store.db.orders.find((o) => o.id === proof.order_id);
    if (!order) {
        res.status(404).json({ error: 'Associated order not found' });
        return;
    }
    if (order.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    const latestVersion = proof.versions[proof.versions.length - 1];
    if (!latestVersion) {
        res.status(400).json({ error: 'No proof version available to approve' });
        return;
    }
    const now = new Date().toISOString();
    const approval = {
        id: `pa-${uuid().slice(0, 8)}`,
        proof_id: proof.id,
        proof_version_id: latestVersion.id,
        approved_by: req.user.id,
        approved_by_email: req.user.email,
        approval_notes: req.body?.notes || 'Approved by customer',
        approved_at: now,
    };
    proof.approvals.push(approval);
    proof.status = 'approved';
    proof.updated_at = now;
    order.proof_status = 'approved';
    if (order.status === 'PROOF') {
        order.status = 'PRODUCTION';
    }
    order.updated_at = now;
    // Unlock production job & generate 300 DPI print-ready files
    const job = store.db.productionJobs.find((j) => j.order_id === order.id);
    if (job) {
        job.files_unlocked = true;
        if (job.pipeline_stage === 'PROOF') {
            job.pipeline_stage = 'PRODUCTION';
        }
        job.production_notes = `Proof ${latestVersion.version_label} approved by ${req.user.email}. Print files unlocked.`;
        job.updated_at = now;
    }
    // Generate server-side high-res PDF and PNG for each order item
    for (const item of order.items || []) {
        const product = store.db.products.find((p) => p.id === item.product_id);
        if (product) {
            const generated = await generateOrderItemPrintFiles(order, item, product);
            store.db.productionFiles.push({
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
            }, {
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
            });
        }
    }
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'proof',
        entity_id: proof.id,
        action: 'PROOF_APPROVED',
        new_value: { version: latestVersion.version_label, order_number: order.order_number },
    });
    void sendNotificationEmail({
        to: order.customer_email || req.user.email,
        userId: order.customer_id,
        event: 'PROOF_APPROVED',
        subject: `Proof ${latestVersion.version_label} Approved for ${order.order_number}`,
        body: `Proof ${latestVersion.version_label} has been approved. High-resolution 300 DPI production files are now unlocked for press.`,
        link: '/dashboard',
    });
    res.json({ proof, order, approval });
});
router.post('/:id/revision', requireAuth, (req, res) => {
    const proof = store.db.proofs.find((p) => p.id === req.params.id);
    if (!proof) {
        res.status(404).json({ error: 'Proof not found' });
        return;
    }
    const order = store.db.orders.find((o) => o.id === proof.order_id);
    if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    if (order.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    const { reason } = req.body;
    if (!reason || reason.trim().length < 3) {
        res.status(400).json({ error: 'Please describe the requested revision.' });
        return;
    }
    const latestVersion = proof.versions[proof.versions.length - 1];
    const now = new Date().toISOString();
    const revision = {
        id: `rev-${uuid().slice(0, 8)}`,
        proof_id: proof.id,
        proof_version_id: latestVersion?.id || '',
        requested_by: req.user.id,
        reason: reason.trim(),
        status: 'open',
        created_at: now,
    };
    proof.revisions.push(revision);
    proof.status = 'revision_requested';
    proof.updated_at = now;
    order.proof_status = 'revision_requested';
    order.updated_at = now;
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'proof',
        entity_id: proof.id,
        action: 'PROOF_REVISION_REQUESTED',
        new_value: { version: latestVersion?.version_label, reason: revision.reason },
    });
    void sendNotificationEmail({
        to: order.customer_email || req.user.email,
        userId: order.customer_id,
        event: 'REVISION_REQUESTED',
        subject: `Revision Requested on ${order.order_number}`,
        body: `Your revision comment on proof ${latestVersion?.version_label}: "${revision.reason}". Our pre-press team will upload a new version shortly.`,
        link: '/dashboard',
    });
    res.status(201).json({ proof, revision });
});
router.post('/:id/version', requireAuth, requireAdmin, (req, res) => {
    const proof = store.db.proofs.find((p) => p.id === req.params.id);
    if (!proof) {
        res.status(404).json({ error: 'Proof not found' });
        return;
    }
    const nextVer = proof.current_version + 1;
    const versionLabel = `v${nextVer}`;
    const now = new Date().toISOString();
    const version = {
        id: `pv-${uuid().slice(0, 8)}`,
        proof_id: proof.id,
        version_number: nextVer,
        version_label: versionLabel,
        preview_url: `/api/proofs/${proof.id}/preview/${versionLabel}`,
        notes: req.body?.notes || `Updated proof ${versionLabel} uploaded by pre-press.`,
        created_by: req.user.id,
        created_at: now,
    };
    proof.current_version = nextVer;
    proof.status = 'pending';
    proof.versions.push(version);
    proof.revisions.forEach((r) => {
        r.status = 'resolved';
    });
    proof.updated_at = now;
    const order = store.db.orders.find((o) => o.id === proof.order_id);
    if (order) {
        order.proof_status = 'sent';
        order.updated_at = now;
        void sendNotificationEmail({
            to: order.customer_email || '',
            userId: order.customer_id,
            event: 'PROOF_READY',
            subject: `New Proof ${versionLabel} Ready for ${order.order_number}`,
            body: `Updated proof ${versionLabel} for ${order.order_number} is ready for your review and approval.`,
            link: '/dashboard',
        });
    }
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'proof',
        entity_id: proof.id,
        action: 'PROOF_VERSION_CREATED',
        new_value: { version: versionLabel },
    });
    res.status(201).json({ proof, version });
});
router.get('/:id/preview/:versionLabel', (req, res) => {
    const proof = store.db.proofs.find((p) => p.id === req.params.id);
    const order = proof ? store.db.orders.find((o) => o.id === proof.order_id) : undefined;
    const item = order?.items?.[0];
    const product = item ? store.db.products.find((p) => p.id === item.product_id) : undefined;
    const w = item?.configuration?.width_mm || 210;
    const h = item?.configuration?.height_mm || 148;
    const bleed = product?.bleed_mm ?? 3;
    const safe = product?.safe_margin_mm ?? 5;
    const snapshot = item?.design_snapshot;
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const designLayer = snapshot?.preview_data_url
        ? `<image href="${snapshot.preview_data_url}" x="58" y="106" width="604" height="270" preserveAspectRatio="xMidYMid meet" />`
        : `<text x="80" y="158" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#181A1D">${esc(order?.order_number || 'ORDER PROOF')}</text>
       <text x="80" y="195" font-family="Arial, sans-serif" font-size="15" fill="#4B5563">${esc(item?.product_name || 'Custom Print Product')} · ${w}mm × ${h}mm · Qty ${item?.quantity || 1}</text>
       <text x="80" y="230" font-family="Arial, sans-serif" font-size="13" fill="#6B7280">Material: ${esc(item?.configuration?.material || 'Standard')} | Finish: ${esc(item?.configuration?.finish || 'Standard')}</text>
       <text x="80" y="265" font-family="Arial, sans-serif" font-size="12" fill="#9CA3AF">Status: ${esc(proof?.status?.toUpperCase() || 'PENDING')} · Orientation: ${esc(item?.configuration?.orientation || 'landscape')}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480">
    <rect width="720" height="480" fill="#F4F3EF"/>
    <rect x="40" y="40" width="640" height="400" fill="${esc(snapshot?.background_color || '#FFFFFF')}" stroke="#D95D24" stroke-width="2" stroke-dasharray="6 4"/>
    <rect x="58" y="58" width="604" height="364" fill="none" stroke="#181A1D" stroke-width="1.5"/>
    <rect x="76" y="76" width="568" height="328" fill="none" stroke="#10B981" stroke-width="1" stroke-dasharray="4 4"/>
    <rect x="58" y="58" width="604" height="44" fill="#181A1D"/>
    <text x="78" y="85" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF">DIGITAL HEROES · PRE-PRESS PROOF ${esc(req.params.versionLabel.toUpperCase())} · ${esc(order?.order_number || '')}</text>
    ${designLayer}
    <text x="78" y="395" font-family="Arial, sans-serif" font-size="11" fill="#D95D24">--- Bleed (${bleed}mm)   |   — Trim (${w}×${h}mm)   |   --- Safe Margin (${safe}mm)</text>
  </svg>`;
    res.setHeader('Content-Type', 'image/svg+xml');
    if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${order?.order_number || proof?.id}_proof_${req.params.versionLabel}.svg"`);
    }
    res.send(svg);
});
export default router;
