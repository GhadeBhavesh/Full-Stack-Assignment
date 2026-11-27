import { Router } from 'express';
import { z } from 'zod';
import { store } from '../db/store.js';
import { calculatePrice } from '../services/pricingEngine.js';
const router = Router();
router.get('/categories', (_req, res) => {
    const categories = [...store.db.categories]
        .filter((c) => c.is_active)
        .sort((a, b) => a.sort_order - b.sort_order);
    res.json({ categories });
});
router.get('/products', (req, res) => {
    const { category, search, featured } = req.query;
    let products = store.db.products.filter((p) => p.is_active);
    if (category && category !== 'all') {
        products = products.filter((p) => p.category_slug === category || p.category_id === category);
    }
    if (featured === 'true') {
        products = products.filter((p) => p.is_featured);
    }
    if (search && search.trim()) {
        const q = search.toLowerCase().trim();
        products = products.filter((p) => p.name.toLowerCase().includes(q) ||
            p.short_description.toLowerCase().includes(q) ||
            (p.category_name || '').toLowerCase().includes(q));
    }
    // Attach default starting price per product
    const enriched = products.map((product) => {
        const rule = store.db.pricingRules.find((r) => r.product_id === product.id && r.is_active) ||
            store.db.pricingRules.find((r) => r.category_id === product.category_id && r.is_active) ||
            store.db.pricingRules[0];
        const defaultOptions = store.db.options.filter((o) => o.product_id === product.id && o.is_default);
        const quote = calculatePrice({
            product,
            pricingRule: rule,
            selectedOptions: defaultOptions,
            width_mm: product.default_width_mm,
            height_mm: product.default_height_mm,
            quantity: Math.max(product.min_quantity, 50),
        });
        return {
            ...product,
            starting_unit_price: quote.unit_price,
            pricing_rule: rule,
        };
    });
    res.json({ products: enriched });
});
router.get('/products/:slug', (req, res) => {
    const product = store.db.products.find((p) => (p.slug === req.params.slug || p.id === req.params.slug) && p.is_active);
    if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
    }
    const options = store.db.options
        .filter((o) => o.product_id === product.id)
        .sort((a, b) => a.sort_order - b.sort_order);
    const pricingRule = store.db.pricingRules.find((r) => r.product_id === product.id && r.is_active) ||
        store.db.pricingRules.find((r) => r.category_id === product.category_id && r.is_active) ||
        store.db.pricingRules[0];
    const templates = store.db.templates.filter((t) => t.product_id === product.id && t.is_active);
    res.json({
        product,
        options,
        pricingRule,
        templates,
    });
});
const pricingSchema = z.object({
    product_id: z.string().min(1),
    width_mm: z.number().positive(),
    height_mm: z.number().positive(),
    quantity: z.number().int().positive(),
    selected_option_ids: z.array(z.string()).default([]),
});
router.post('/pricing/calculate', (req, res) => {
    const parsed = pricingSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pricing parameters' });
        return;
    }
    const { product_id, width_mm, height_mm, quantity, selected_option_ids } = parsed.data;
    const product = store.db.products.find((p) => p.id === product_id);
    if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
    }
    const pricingRule = store.db.pricingRules.find((r) => r.product_id === product.id && r.is_active) ||
        store.db.pricingRules.find((r) => r.category_id === product.category_id && r.is_active) ||
        store.db.pricingRules[0];
    const selectedOptions = store.db.options.filter((o) => o.product_id === product.id && selected_option_ids.includes(o.id));
    const result = calculatePrice({
        product,
        pricingRule,
        selectedOptions,
        width_mm,
        height_mm,
        quantity,
    });
    res.json(result);
});
export default router;
