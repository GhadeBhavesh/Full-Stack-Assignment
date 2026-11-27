import { PricingRule, Product, ProductOption } from '../types/index.js';

export interface PriceCalculationInput {
  product: Product;
  pricingRule: PricingRule;
  selectedOptions: ProductOption[];
  width_mm: number;
  height_mm: number;
  quantity: number;
}

export interface PriceCalculationResult {
  valid: boolean;
  errors: string[];
  area_sqcm: number;
  base_unit_price: number;
  unit_price: number;
  setup_fee: number;
  subtotal: number;
  discount_pct: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  currency: string;
  next_tier?: {
    min_qty: number;
    discount_pct: number;
  };
}

/**
 * Modular, parameter-driven pricing engine.
 * Computes live per-unit pricing from product dimensions, DB pricing rules,
 * selected option modifiers, and volume discount tiers.
 */
export function calculatePrice(input: PriceCalculationInput): PriceCalculationResult {
  const { product, pricingRule, selectedOptions, width_mm, height_mm, quantity } = input;
  const errors: string[] = [];

  // Validate dimensions
  if (width_mm < product.min_width_mm || width_mm > product.max_width_mm) {
    errors.push(`Width must be between ${product.min_width_mm}mm and ${product.max_width_mm}mm.`);
  }
  if (height_mm < product.min_height_mm || height_mm > product.max_height_mm) {
    errors.push(`Height must be between ${product.min_height_mm}mm and ${product.max_height_mm}mm.`);
  }
  if (!Number.isInteger(quantity) || quantity < product.min_quantity || quantity > product.max_quantity) {
    errors.push(`Quantity must be an integer between ${product.min_quantity} and ${product.max_quantity}.`);
  }

  const area_sqcm = (width_mm * height_mm) / 100;
  let unitPrice = Math.max(pricingRule.min_unit_price, area_sqcm * pricingRule.base_rate_per_sqcm);
  let setupFee = pricingRule.base_setup_fee;

  // Apply option modifiers
  let multiplier = 1.0;
  let flatPerUnit = 0;
  for (const opt of selectedOptions) {
    if (opt.price_modifier_type === 'multiplier') {
      multiplier *= opt.price_modifier_value;
    } else if (opt.price_modifier_type === 'flat_per_unit') {
      flatPerUnit += opt.price_modifier_value;
    } else if (opt.price_modifier_type === 'flat_setup') {
      setupFee += opt.price_modifier_value;
    }
  }

  const base_unit_price = round2(unitPrice * multiplier + flatPerUnit);

  // Volume discount calculation
  const sortedTiers = [...(pricingRule.volume_tiers || [])].sort((a, b) => a.min_qty - b.min_qty);
  let discount_pct = 0;
  let next_tier: { min_qty: number; discount_pct: number } | undefined;

  for (const tier of sortedTiers) {
    if (quantity >= tier.min_qty) {
      discount_pct = tier.discount_pct;
    } else if (!next_tier) {
      next_tier = tier;
    }
  }

  const rawSubtotal = round2(base_unit_price * quantity + setupFee);
  const discount_amount = round2((base_unit_price * quantity) * (discount_pct / 100));
  const discountedSubtotal = round2(rawSubtotal - discount_amount);
  const effectiveUnitPrice = quantity > 0 ? round4(discountedSubtotal / quantity) : base_unit_price;
  const tax_amount = round2(discountedSubtotal * pricingRule.tax_rate);
  const total = round2(discountedSubtotal + tax_amount);

  return {
    valid: errors.length === 0,
    errors,
    area_sqcm: round2(area_sqcm),
    base_unit_price,
    unit_price: effectiveUnitPrice,
    setup_fee: round2(setupFee),
    subtotal: rawSubtotal,
    discount_pct,
    discount_amount,
    tax_rate: pricingRule.tax_rate,
    tax_amount,
    total,
    currency: 'GBP',
    next_tier,
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}
