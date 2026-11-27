import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { store } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { calculatePrice } from '../services/pricingEngine.js';
import { createPaymentIntent } from '../services/stripeService.js';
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
router.post('/orders/checkout', requireAuth, (req, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout payload' });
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
        CurrencyCode: 'GBP',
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
        currency: 'GBP',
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
    const clonedItems = (sourceOrder.items || []).map((item) => ({
        ...item,
        id: `oi-${uuid().slice(0, 8)}`,
        order_id: newOrderId,
    }));
    const newOrder = {
        ...sourceOrder,
        id: newOrderId,
        order_number: newOrderNumber,
        status: 'ORDER',
        payment_status: 'paid',
        proof_status: 'approved',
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
        production_notes: `One-click reorder from ${sourceOrder.order_number}.`,
        created_at: now,
        updated_at: now,
    });
    store.logAudit({
        actor_id: req.user.id,
        actor_email: req.user.email,
        entity_type: 'order',
        entity_id: newOrderId,
        action: 'ONE_CLICK_REORDER',
        new_value: { source_order: sourceOrder.order_number, new_order: newOrderNumber },
    });
    res.status(201).json({ order: newOrder });
});
export default router;
