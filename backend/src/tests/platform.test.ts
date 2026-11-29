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
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Phase 2 & 4: Pricing Engine & Variable-Data Text Fitting', () => {
  it('calculates dimension pricing and applies exact volume discount thresholds', () => {
    const product = SEED_PRODUCTS[0];
    const rule = SEED_PRICING_RULES[0];
    const opts = SEED_OPTIONS.filter((o) => o.product_id === product.id && o.is_default);

    const qty49 = calculatePrice({
      product,
      pricingRule: rule,
      selectedOptions: opts,
      width_mm: 80,
      height_mm: 80,
      quantity: 49,
    });
    assert.equal(qty49.discount_pct, 0);

    const qty50 = calculatePrice({
      product,
      pricingRule: rule,
      selectedOptions: opts,
      width_mm: 80,
      height_mm: 80,
      quantity: 50,
    });
    assert.equal(qty50.discount_pct, 8);

    const qty100 = calculatePrice({
      product,
      pricingRule: rule,
      selectedOptions: opts,
      width_mm: 80,
      height_mm: 80,
      quantity: 100,
    });
    assert.equal(qty100.discount_pct, 15);
    assert.equal(qty100.currency, 'INR');
    assert.equal(
      Math.round((qty100.subtotal - qty100.discount_amount + qty100.tax_amount) * 100) / 100,
      qty100.total
    );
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

  it('shrinks font size and tightens tracking for long variable text', () => {
    const shortFit = fitTextToBox('101', 200, 12, 72, 2);
    const longFit = fitTextToBox('EXTREMELY LONG MARATHON PARTICIPANT NAME', 140, 10, 48, 2);
    assert.ok(longFit.fontSize < shortFit.fontSize);
    assert.ok(longFit.fontSize >= 10);
  });
});

describe('Phase 3–15: End-to-End Customer, Designer, Proof Gate, CSV, Admin & Security', () => {
  let customerToken = '';
  let otherCustomerToken = '';
  let adminToken = '';
  let createdOrderId = '';
  let createdProofId = '';
  let savedDesignId = '';

  it('logs in customer & admin and registers a second customer for isolation tests', async () => {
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

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `isolation_${Date.now()}@digitalheroes.co.in`,
        password: 'Password123!',
        full_name: 'Isolation Tester',
      }),
    });
    assert.equal(regRes.status, 201);
    otherCustomerToken = ((await regRes.json()) as { token: string }).token;
  });

  it('saves, updates, and validates designs in the Design Studio API', async () => {
    const invalidRes = await fetch(`${baseUrl}/designs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        product_id: 'prod-tyvek-bibs',
        name: 'Out of Bounds',
        width_mm: 210,
        height_mm: 148,
        background_color: '#FFFFFF',
        canvas_json: { objects: [] },
        is_valid: false,
        validation_errors: ['Element extends outside safe zone'],
      }),
    });
    assert.equal(invalidRes.status, 422);

    const createRes = await fetch(`${baseUrl}/designs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        product_id: 'prod-tyvek-bibs',
        name: 'Marathon Bib v1',
        width_mm: 210,
        height_mm: 148,
        background_color: '#FFFFFF',
        canvas_json: { width: 672, height: 474, objects: [{ type: 'i-text', text: 'HERO 101', left: 336, top: 237, originX: 'center', originY: 'center' }] },
        is_valid: true,
        validation_errors: [],
      }),
    });
    assert.equal(createRes.status, 201);
    savedDesignId = ((await createRes.json()) as { design: { id: string } }).design.id;

    const updateRes = await fetch(`${baseUrl}/designs/${savedDesignId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        product_id: 'prod-tyvek-bibs',
        name: 'Marathon Bib Updated',
        width_mm: 210,
        height_mm: 148,
        background_color: '#F5F4F0',
        canvas_json: { width: 672, height: 474, objects: [] },
        is_valid: true,
        validation_errors: [],
      }),
    });
    assert.equal(updateRes.status, 200);
  });

  it('runs complete order, proof revision v1->v2, approval gate, PDF invoice, reorder, and security checks', async () => {
    const checkoutRes = await fetch(`${baseUrl}/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        payment_intent_id: 'pi_test_unit_1001',
        shipping_address: {
          full_name: 'Test Runner',
          line1: '10 Track Rd',
          city: 'Mumbai',
          postcode: '400001',
          country: 'India',
        },
        items: [
          {
            product_id: 'prod-tyvek-bibs',
            design_id: savedDesignId,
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

    // Security: Other customer cannot view order or approve proof
    const stealOrder = await fetch(`${baseUrl}/orders/${createdOrderId}`, {
      headers: { Authorization: `Bearer ${otherCustomerToken}` },
    });
    assert.equal(stealOrder.status, 403);

    const stealProof = await fetch(`${baseUrl}/proofs/${createdProofId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherCustomerToken}` },
      body: JSON.stringify({}),
    });
    assert.equal(stealProof.status, 403);

    // Proof Gate: Admin cannot advance to PRODUCTION before approval
    const blockedRes = await fetch(`${baseUrl}/admin/orders/${createdOrderId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ stage: 'PRODUCTION' }),
    });
    assert.equal(blockedRes.status, 422);

    // Customer requests revision on v1, Admin creates v2, Customer approves v2
    const revRes = await fetch(`${baseUrl}/proofs/${createdProofId}/revision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({ reason: 'Move sponsor logo 5mm right' }),
    });
    assert.equal(revRes.status, 201);

    const v2Res = await fetch(`${baseUrl}/proofs/${createdProofId}/version`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ notes: 'v2 adjusted margin' }),
    });
    assert.equal(v2Res.status, 201);

    const previewRes = await fetch(`${baseUrl}/proofs/${createdProofId}/preview/v2`);
    assert.equal(previewRes.status, 200);
    assert.ok((await previewRes.text()).includes('V2'));

    const approveRes = await fetch(`${baseUrl}/proofs/${createdProofId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({ notes: 'v2 looks great' }),
    });
    assert.equal(approveRes.status, 200);

    // Verify PDF invoice downloads cleanly
    const pdfRes = await fetch(`${baseUrl}/orders/${createdOrderId}/invoice.pdf`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');

    // Verify one-click reorder recalculates and creates new order
    const reorderRes = await fetch(`${baseUrl}/orders/${createdOrderId}/reorder`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(reorderRes.status, 201);
  });

  it('validates CSV duplicates and generates ZIP for valid rows', async () => {
    const csvContent = 'number,name,category\n101,John,Senior\n101,Duplicate,Senior\n102,David,Junior\n';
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
      job: { total_rows: number; processed_rows: number; failed_rows: number; zip_storage_path: string };
    };
    assert.equal(body.job.total_rows, 3);
    assert.equal(body.job.processed_rows, 2);
    assert.equal(body.job.failed_rows, 1);
    assert.ok(fs.existsSync(body.job.zip_storage_path));
  });

  it('validates admin pricing rule edits, archive, and RBAC blocking', async () => {
    const customerBlocked = await fetch(`${baseUrl}/admin/reports`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(customerBlocked.status, 403);

    const invalidRule = await fetch(`${baseUrl}/admin/pricing-rules/rule-labels`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ base_setup_fee: -10 }),
    });
    assert.equal(invalidRule.status, 400);

    const archiveRes = await fetch(`${baseUrl}/admin/orders/${createdOrderId}/archive`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ archived: true }),
    });
    assert.equal(archiveRes.status, 200);
  });
});
