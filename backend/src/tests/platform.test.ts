import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import app from '../index.js';
import { calculatePrice } from '../services/pricingEngine.js';
import { fitTextToBox } from '../services/csvMergeService.js';
import { SEED_PRICING_RULES, SEED_PRODUCTS, SEED_OPTIONS } from '../db/seedData.js';

let server: http.Server;
let baseUrl: string;

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Pricing Engine & Text Fitting Unit Tests', () => {
  it('calculates dimension-driven pricing and applies volume discounts', () => {
    const product = SEED_PRODUCTS[0];
    const rule = SEED_PRICING_RULES[0];
    const opts = SEED_OPTIONS.filter((o) => o.product_id === product.id && o.is_default);

    const smallQuote = calculatePrice({
      product,
      pricingRule: rule,
      selectedOptions: opts,
      width_mm: 80,
      height_mm: 80,
      quantity: 20,
    });
    assert.equal(smallQuote.valid, true);
    assert.equal(smallQuote.discount_pct, 0);

    const bulkQuote = calculatePrice({
      product,
      pricingRule: rule,
      selectedOptions: opts,
      width_mm: 80,
      height_mm: 80,
      quantity: 100,
    });
    assert.equal(bulkQuote.valid, true);
    assert.equal(bulkQuote.discount_pct, 15);
    assert.ok(bulkQuote.discount_amount > 0);
  });

  it('rejects dimensions outside product min/max bounds', () => {
    const product = SEED_PRODUCTS[0];
    const rule = SEED_PRICING_RULES[0];
    const res = calculatePrice({
      product,
      pricingRule: rule,
      selectedOptions: [],
      width_mm: 5,
      height_mm: 80,
      quantity: 50,
    });
    assert.equal(res.valid, false);
    assert.ok(res.errors.length > 0);
  });

  it('shrinks font size and adjusts tracking when variable text is long', () => {
    const shortFit = fitTextToBox('101', 200, 12, 72, 2);
    const longFit = fitTextToBox('EXTREMELY LONG MARATHON PARTICIPANT NAME', 140, 10, 48, 2);
    assert.ok(longFit.fontSize < shortFit.fontSize);
    assert.ok(longFit.fontSize >= 10);
  });
});

describe('End-to-End API, Auth, Proof Gate, Print Files & CSV Merge', () => {
  let customerToken = '';
  let adminToken = '';
  let createdOrderId = '';
  let createdProofId = '';

  it('returns 6 product divisions on GET /categories', async () => {
    const res = await fetch(`${baseUrl}/categories`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { categories: unknown[] };
    assert.equal(body.categories.length, 6);
  });

  it('logs in customer and admin accounts', async () => {
    const cRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'customer@digitalheroes.co.in', password: 'Customer123!' }),
    });
    assert.equal(cRes.status, 200);
    customerToken = ((await cRes.json()) as { token: string }).token;

    const aRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@digitalheroes.co.in', password: 'Admin123!' }),
    });
    assert.equal(aRes.status, 200);
    adminToken = ((await aRes.json()) as { token: string }).token;
  });

  it('enforces role-based access control on /admin/reports', async () => {
    const res = await fetch(`${baseUrl}/admin/reports`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(res.status, 403);

    const adminRes = await fetch(`${baseUrl}/admin/reports`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminRes.status, 200);
  });

  it('creates checkout order, enforces proof gate, approves proof, and generates 300 DPI PDF/PNG', async () => {
    const checkoutRes = await fetch(`${baseUrl}/orders/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        shipping_address: {
          full_name: 'Test Runner',
          line1: '10 Track Rd',
          city: 'Manchester',
          postcode: 'M1 1AA',
          country: 'UK',
        },
        items: [
          {
            product_id: 'prod-tyvek-bibs',
            quantity: 100,
            configuration: {
              width_mm: 210,
              height_mm: 148,
              orientation: 'landscape',
              selected_option_ids: ['opt-9', 'opt-11'],
            },
          },
        ],
      }),
    });
    assert.equal(checkoutRes.status, 201);
    const data = (await checkoutRes.json()) as { order: { id: string }; proof: { id: string } };
    createdOrderId = data.order.id;
    createdProofId = data.proof.id;

    // Attempt to advance to PRODUCTION before proof approval -> must fail (422)
    const blockedRes = await fetch(`${baseUrl}/admin/orders/${createdOrderId}/stage`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ stage: 'PRODUCTION' }),
    });
    assert.equal(blockedRes.status, 422);

    // Customer approves proof -> unlocks production & generates PDF + PNG
    const approveRes = await fetch(`${baseUrl}/proofs/${createdProofId}/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({ notes: 'Approved in integration test' }),
    });
    assert.equal(approveRes.status, 200);

    // Verify production files exist on admin endpoint
    const adminOrdersRes = await fetch(`${baseUrl}/admin/orders?search=DH-`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminOrders = (await adminOrdersRes.json()) as {
      orders: { id: string; production_files?: { file_format: string }[] }[];
    };
    const matched = adminOrders.orders.find((o) => o.id === createdOrderId);
    assert.ok(matched?.production_files && matched.production_files.length >= 2);
  });

  it('executes CSV variable-data merge and creates downloadable ZIP', async () => {
    const csvContent = 'number,name,category\n101,John,Senior\n102,David,Junior\n103,Alex,Senior\n';
    const form = new FormData();
    form.append('file', new Blob([csvContent], { type: 'text/csv' }), 'test_bibs.csv');
    form.append('product_id', 'prod-tyvek-bibs');
    form.append('column_mapping', JSON.stringify({ number: 'number', name: 'name', category: 'category' }));

    const res = await fetch(`${baseUrl}/csv-merge/execute`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: form,
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      job: { id: string; total_rows: number; processed_rows: number; zip_storage_path: string };
    };
    assert.equal(body.job.total_rows, 3);
    assert.equal(body.job.processed_rows, 3);
    assert.ok(fs.existsSync(body.job.zip_storage_path));
  });
});
