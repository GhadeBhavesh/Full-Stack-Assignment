import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { store } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { calculatePrice } from '../services/pricingEngine.js';
import { createPaymentIntent, verifyPaymentIntent } from '../services/stripeService.js';
import { sendNotificationEmail } from '../services/emailService.js';
const router = Router();
const checkoutItemSchema = z.object({
    product_id: z.string().min(1),
    design_id: z.string().nullable().optional(),
    artwork_file_id: z.string().nullable().optional(),
    quantity: z.number().int().positive(),
    configuration: z.object({
        width_mm: z.number().positive(),
        height_mm: z.number().positive(),
        orientation: z.enum(['portrait', 'landscape', 'square']).default('landscape'),
        material: z.string().optional(),
        finish: z.string().optional(),
        shape: z.string().optional(),
        mounting: z.string().optional(),
        selected_option_ids: z.array(z.string()).default([]),
        custom_notes: z.string().optional(),
    }),
});
const checkoutSchema = z.object({
    items: z.array(checkoutItemSchema).min(1),
    shipping_address: z.object({
        full_name: z.string().min(2),
        line1: z.string().min(2),
        city: z.string().min(2),
        postcode: z.string().min(2),
        country: z.string().min(2),
    }),
    customer_notes: z.string().optional(),
    payment_intent_id: z.string().optional(),
});
router.post('/payments/create-intent', requireAuth, async (req, res) => {
    const { amount } = req.body;
    if (!amount || amount <= 0) {
        res.status(400).json({ error: 'Valid positive amount is required' });
        return;
    }
    const intent = await createPaymentIntent(amount, {
        customer_id: req.user.id,
        customer_email: req.user.email,
    });
    res.json(intent);
});
router.post('/orders/checkout', requireAuth, async (req, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout payload' });
        return;
    }
    const paid = await verifyPaymentIntent(parsed.data.payment_intent_id);
    if (!paid) {
        res.status(402).json({ error: 'Payment confirmation from Stripe is required before order creation.' });
        return;
    }
    const orderId = `ord-${uuid()}`;
    const orderNumber = `DH-${new Date().getFullYear()}-${String(store.db.orders.length + 1001)}`;
    const now = new Date().toISOString();
    let subtotal = 0;
    let discount_amount = 0;
    let tax_amount = 0;
    let total = 0;
    const orderItems = [];
    for (const rawItem of parsed.data.items) {
        const product = store.db.products.find((p) => p.id === rawItem.product_id);
        if (!product) {
            res.status(404).json({ error: `Product not found: ${rawItem.product_id}` });
            return;
        }
        const pricingRule = store.db.pricingRules.find((r) => r.product_id === product.id && r.is_active) ||
            store.db.pricingRules.find((r) => r.category_id === product.category_id && r.is_active) ||
            store.db.pricingRules[0];
        const selectedOptions = store.db.options.filter((o) => o.product_id === product.id && rawItem.configuration.selected_option_ids.includes(o.id));
        // Server-side authoritative price recalculation (never trust client totals)
        const quote = calculatePrice({
            product,
            pricingRule,
            selectedOptions,
            width_mm: rawItem.configuration.width_mm,
            height_mm: rawItem.configuration.height_mm,
            quantity: rawItem.quantity,
        });
        if (!quote.valid) {
            res.status(400).json({ error: quote.errors.join(' ') });
            return;
        }
        const design = rawItem.design_id
            ? store.db.designs.find((d) => d.id === rawItem.design_id)
            : undefined;
        subtotal += quote.subtotal;
        discount_amount += quote.discount_amount;
        tax_amount += quote.tax_amount;
        total += quote.total;
        orderItems.push({
            id: `oi-${uuid().slice(0, 8)}`,
            order_id: orderId,
            product_id: product.id,
            product_name: product.name,
            product_category: product.category_name || 'Print',
            design_id: rawItem.design_id || null,
            artwork_file_id: rawItem.artwork_file_id || null,
            configuration: rawItem.configuration,
            design_snapshot: design
                ? {
                    background_color: design.background_color,
                    canvas_json: design.canvas_json,
                    preview_data_url: design.preview_data_url,
                }
                : null,
            quantity: rawItem.quantity,
            unit_price: quote.unit_price,
            subtotal: quote.subtotal,
            discount_amount: quote.discount_amount,
            tax_amount: quote.tax_amount,
            total: quote.total,
        });
    }
    // Xero-ready accounting invoice payload
    const xeroInvoicePayload = {
        Type: 'ACCREC',
        Contact: {
            Name: parsed.data.shipping_address.full_name,
            EmailAddress: req.user.email,
        },
        Date: now.slice(0, 10),
        Reference: orderNumber,
        Status: 'AUTHORISED',
        CurrencyCode: 'INR',
        LineItems: orderItems.map((oi) => ({
            Description: `${oi.product_name} (${oi.configuration.width_mm}x${oi.configuration.height_mm}mm)`,
            Quantity: oi.quantity,
            UnitAmount: oi.unit_price,
            AccountCode: '200',
            TaxType: 'OUTPUT2',
        })),
    };
    const order = {
        id: orderId,
        order_number: orderNumber,
        customer_id: req.user.id,
        customer_email: req.user.email,
        customer_name: req.user.full_name,
        status: 'PROOF',
        payment_status: 'paid',
        proof_status: 'sent',
        subtotal: Math.round(subtotal * 100) / 100,
        discount_amount: Math.round(discount_amount * 100) / 100,
        tax_amount: Math.round(tax_amount * 100) / 100,
        shipping_amount: 0,
        total: Math.round(total * 100) / 100,
        currency: 'INR',
        shipping_address: parsed.data.shipping_address,
        customer_notes: parsed.data.customer_notes,
        xero_invoice_payload: xeroInvoicePayload,
        is_archived: false,
        items: orderItems,
        created_at: now,
        updated_at: now,
    };
    store.db.orders.unshift(order);
    // Create initial proof v1 for customer review
    const proofId = `proof-${uuid().slice(0, 8)}`;
    const initialProof = {
        id: proofId,
        order_id: orderId,
        order_item_id: orderItems[0]?.id || null,
        current_version: 1,
        status: 'pending',
        versions: [
            {
                id: `pv-${uuid().slice(0, 8)}`,
                proof_id: proofId,
                version_number: 1,
                version_label: 'v1',
                preview_url: `/api/proofs/${proofId}/preview/v1`,
                notes: 'Automated pre-press proof generated at checkout. Please review trim & bleed.',
                created_by: 'system',
                created_at: now,
            },
        ],
        approvals: [],
        revisions: [],
        created_at: now,
        updated_at: now,
    };
    store.db.proofs.unshift(initialProof);
    // Create production job (locked until proof approval!)
    store.db.productionJobs.unshift({
        id: `pj-${uuid().slice(0, 8)}`,
        order_id: orderId,
        pipeline_stage: 'PROOF',
        files_unlocked: false,
        priority: 'normal',
        production_notes: 'Locked pending customer proof approval.',
        created_at: now,
        updated_at: now,
    });
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'order',
        entity_id: orderId,
        action: 'ORDER_CREATED',
        new_value: { order_number: orderNumber, total: order.total, payment_status: 'paid' },
    });
    store.notify({
        user_id: req.user.id,
        title: `Order ${orderNumber} Confirmed`,
        message: 'Your pre-press proof v1 is ready for review in your dashboard.',
        type: 'proof',
        link: '/dashboard',
    });
    void sendNotificationEmail({
        to: req.user.email,
        userId: req.user.id,
        event: 'ORDER_CONFIRMED',
        subject: `Order ${orderNumber} Confirmed & Paid`,
        body: `Thank you for your order ${orderNumber} (Total INR ${order.total.toFixed(2)}). Pre-press proof v1 is ready for review in your dashboard.`,
        link: '/dashboard',
    });
    res.status(201).json({ order, proof: initialProof });
});
router.get('/orders', requireAuth, (req, res) => {
    const orders = store.db.orders.filter((o) => o.customer_id === req.user.id);
    res.json({ orders });
});
router.get('/orders/:id', requireAuth, (req, res) => {
    const order = store.db.orders.find((o) => o.id === req.params.id);
    if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    if (order.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    const proofs = store.db.proofs.filter((p) => p.order_id === order.id);
    res.json({ order, proofs });
});
router.get('/orders/:id/invoice.pdf', requireAuth, (req, res) => {
    const order = store.db.orders.find((o) => o.id === req.params.id);
    if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    if (order.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${order.order_number}_invoice.pdf"`);
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    doc.pipe(res);
    // Header bar
    doc.rect(0, 0, 595.28, 76).fill('#181A1D');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text('DIGITAL HEROES', 48, 22);
    doc
        .fillColor('#D95D24')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('BOUTIQUE INDUSTRIAL PRINT STUDIO · TAX INVOICE / RECEIPT', 48, 46);
    // Invoice metadata
    doc.fillColor('#181A1D').font('Helvetica-Bold').fontSize(13).text(`Invoice: ${order.order_number}`, 48, 102);
    doc
        .fillColor('#4B5563')
        .font('Helvetica')
        .fontSize(10)
        .text(`Date: ${new Date(order.created_at).toLocaleDateString('en-GB')}`, 48, 120)
        .text(`Payment Status: ${order.payment_status.toUpperCase()}`, 48, 135)
        .text(`Order Status: ${order.status}`, 48, 150);
    // Customer / Shipping block
    const addr = order.shipping_address || {};
    doc.fillColor('#181A1D').font('Helvetica-Bold').fontSize(10).text('BILL TO / SHIP TO:', 340, 102);
    doc
        .fillColor('#4B5563')
        .font('Helvetica')
        .fontSize(10)
        .text([
        order.customer_name || addr.full_name || 'Customer',
        order.customer_email || '',
        addr.line1 || '',
        [addr.city, addr.postcode].filter(Boolean).join(', '),
        addr.country || '',
    ]
        .filter(Boolean)
        .join('\n'), 340, 118);
    // Table header
    let y = 205;
    doc.rect(48, y, 499, 24).fill('#F5F4F0');
    doc.fillColor('#181A1D').font('Helvetica-Bold').fontSize(9);
    doc.text('PRODUCT & SPECIFICATION', 56, y + 7);
    doc.text('QTY', 340, y + 7, { width: 50, align: 'right' });
    doc.text('UNIT', 400, y + 7, { width: 65, align: 'right' });
    doc.text('TOTAL', 475, y + 7, { width: 64, align: 'right' });
    y += 32;
    for (const item of order.items || []) {
        const spec = `${item.configuration.width_mm}×${item.configuration.height_mm}mm · ${item.configuration.material || 'Standard'}`;
        doc.fillColor('#181A1D').font('Helvetica-Bold').fontSize(10).text(item.product_name, 56, y, { width: 270 });
        doc.fillColor('#6B7280').font('Helvetica').fontSize(8.5).text(spec, 56, y + 13, { width: 270 });
        doc.fillColor('#181A1D').font('Helvetica').fontSize(10);
        doc.text(String(item.quantity), 340, y + 3, { width: 50, align: 'right' });
        doc.text(`INR ${item.unit_price.toFixed(2)}`, 400, y + 3, { width: 65, align: 'right' });
        doc.text(`INR ${item.total.toFixed(2)}`, 475, y + 3, { width: 64, align: 'right' });
        y += 34;
        doc.moveTo(48, y - 4).lineTo(547, y - 4).strokeColor('#E5E7EB').lineWidth(0.5).stroke();
    }
    // Totals block
    y += 16;
    const drawTotalRow = (label, val, bold = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10).fillColor('#181A1D');
        doc.text(label, 340, y, { width: 125, align: 'right' });
        doc.text(val, 475, y, { width: 64, align: 'right' });
        y += bold ? 22 : 16;
    };
    drawTotalRow('Subtotal:', `INR ${order.subtotal.toFixed(2)}`);
    if (order.discount_amount > 0) {
        drawTotalRow('Volume Discount:', `-INR ${order.discount_amount.toFixed(2)}`);
    }
    drawTotalRow('GST / Tax (20%):', `INR ${order.tax_amount.toFixed(2)}`);
    doc.moveTo(340, y).lineTo(547, y).strokeColor('#181A1D').lineWidth(1).stroke();
    y += 8;
    drawTotalRow('Total Paid (INR):', `INR ${order.total.toFixed(2)}`, true);
    // Footer
    doc
        .fillColor('#6B7280')
        .font('Helvetica')
        .fontSize(8)
        .text(`Digital Heroes Print Studio · Unit 7, Industrial Print Works, Manchester · Xero Accounting Ref: ${order.order_number}`, 48, 760, { width: 499, align: 'center' });
    doc.end();
});
router.post('/orders/:id/reorder', requireAuth, (req, res) => {
    const sourceOrder = store.db.orders.find((o) => o.id === req.params.id);
    if (!sourceOrder) {
        res.status(404).json({ error: 'Order not found' });
        return;
    }
    if (sourceOrder.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    const now = new Date().toISOString();
    const newOrderId = `ord-${uuid()}`;
    const newOrderNumber = `DH-${new Date().getFullYear()}-${String(store.db.orders.length + 1001)}`;
    let subtotal = 0;
    let discount_amount = 0;
    let tax_amount = 0;
    let total = 0;
    const clonedItems = [];
    for (const item of sourceOrder.items || []) {
        const product = store.db.products.find((p) => p.id === item.product_id);
        if (!product)
            continue;
        const pricingRule = store.db.pricingRules.find((r) => r.product_id === product.id && r.is_active) ||
            store.db.pricingRules.find((r) => r.category_id === product.category_id && r.is_active) ||
            store.db.pricingRules[0];
        const selectedOptions = store.db.options.filter((o) => o.product_id === product.id &&
            (item.configuration.selected_option_ids || []).includes(o.id));
        // Recalculate current pricing instead of reusing stale historical totals
        const quote = calculatePrice({
            product,
            pricingRule,
            selectedOptions,
            width_mm: item.configuration.width_mm,
            height_mm: item.configuration.height_mm,
            quantity: item.quantity,
        });
        subtotal += quote.subtotal;
        discount_amount += quote.discount_amount;
        tax_amount += quote.tax_amount;
        total += quote.total;
        clonedItems.push({
            ...item,
            id: `oi-${uuid().slice(0, 8)}`,
            order_id: newOrderId,
            unit_price: quote.unit_price,
            subtotal: quote.subtotal,
            discount_amount: quote.discount_amount,
            tax_amount: quote.tax_amount,
            total: quote.total,
        });
    }
    const newOrder = {
        ...sourceOrder,
        id: newOrderId,
        order_number: newOrderNumber,
        status: 'ORDER',
        payment_status: 'paid',
        proof_status: 'approved',
        subtotal: Math.round(subtotal * 100) / 100,
        discount_amount: Math.round(discount_amount * 100) / 100,
        tax_amount: Math.round(tax_amount * 100) / 100,
        total: Math.round(total * 100) / 100,
        is_archived: false,
        items: clonedItems,
        created_at: now,
        updated_at: now,
    };
    store.db.orders.unshift(newOrder);
    store.db.productionJobs.unshift({
        id: `pj-${uuid().slice(0, 8)}`,
        order_id: newOrderId,
        pipeline_stage: 'ORDER',
        files_unlocked: true, // Reorder from previously approved artwork
        priority: 'normal',
        production_notes: `One-click reorder from ${sourceOrder.order_number} (recalculated at current pricing).`,
        created_at: now,
        updated_at: now,
    });
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'order',
        entity_id: newOrderId,
        action: 'ONE_CLICK_REORDER',
        new_value: { source_order: sourceOrder.order_number, new_order: newOrderNumber, total: newOrder.total },
    });
    void sendNotificationEmail({
        to: req.user.email,
        userId: req.user.id,
        event: 'ORDER_CONFIRMED',
        subject: `Reorder ${newOrderNumber} Confirmed`,
        body: `Your one-click reorder from ${sourceOrder.order_number} has been placed at current pricing (Total INR ${newOrder.total.toFixed(2)}).`,
        link: '/dashboard',
    });
    res.status(201).json({ order: newOrder });
});
export default router;
