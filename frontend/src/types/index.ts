export type UserRole = 'customer' | 'admin' | 'production_staff';
export type PipelineStage = 'QUOTE' | 'ORDER' | 'ARTWORK' | 'PROOF' | 'PRODUCTION' | 'COMPLETED' | 'CANCELLED';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  company_name?: string;
  phone?: string;
  role_name: UserRole;
  is_active?: boolean;
  order_count?: number;
  total_spent?: number;
  shipping_address?: Record<string, string>;
  billing_address?: Record<string, string>;
}

export interface ProductCategory {
  id: string;
  slug: string;
  name: string;
  division_code: string;
  tagline: string;
  description: string;
  image_url: string;
  sort_order: number;
}

export interface VolumeTier {
  min_qty: number;
  discount_pct: number;
}

export interface PricingRule {
  id: string;
  rule_name: string;
  base_setup_fee: number;
  base_rate_per_sqcm: number;
  min_unit_price: number;
  tax_rate: number;
  volume_tiers: VolumeTier[];
}

export interface Product {
  id: string;
  category_id: string;
  category_slug?: string;
  category_name?: string;
  slug: string;
  name: string;
  sku_prefix: string;
  short_description: string;
  description: string;
  image_url: string;
  min_width_mm: number;
  max_width_mm: number;
  min_height_mm: number;
  max_height_mm: number;
  default_width_mm: number;
  default_height_mm: number;
  bleed_mm: number;
  safe_margin_mm: number;
  min_dpi: number;
  min_quantity: number;
  max_quantity: number;
  supports_csv_merge: boolean;
  supports_designer: boolean;
  supports_upload: boolean;
  is_featured: boolean;
  starting_unit_price?: number;
  pricing_rule?: PricingRule;
}

export interface ProductOption {
  id: string;
  product_id: string;
  option_group: 'material' | 'finish' | 'orientation' | 'shape' | 'mounting' | 'ink_color' | 'custom';
  option_name: string;
  option_value: string;
  price_modifier_type: 'multiplier' | 'flat_per_unit' | 'flat_setup';
  price_modifier_value: number;
  is_default: boolean;
}

export interface PlaceholderRule {
  key: string;
  label: string;
  x_mm: number;
  y_mm: number;
  width_mm: number;
  height_mm: number;
  min_font_size: number;
  max_font_size: number;
  tracking: number;
  default_text: string;
  font_family: string;
  color: string;
  align: 'left' | 'center' | 'right';
}

export interface ProductTemplate {
  id: string;
  product_id: string;
  name: string;
  description: string;
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  safe_margin_mm: number;
  template_data: Record<string, unknown>;
  placeholders: PlaceholderRule[];
}

export interface PriceQuote {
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
  next_tier?: { min_qty: number; discount_pct: number };
}

export interface ProductConfiguration {
  width_mm: number;
  height_mm: number;
  orientation: 'portrait' | 'landscape' | 'square';
  material?: string;
  finish?: string;
  mounting?: string;
  selected_option_ids: string[];
  custom_notes?: string;
}

export interface CartItem {
  id: string;
  product: Product;
  configuration: ProductConfiguration;
  quantity: number;
  quote: PriceQuote;
  design_id?: string | null;
  design_name?: string;
  design_preview_url?: string;
  artwork_file_id?: string | null;
  artwork_file_name?: string;
}

export interface SavedDesign {
  id: string;
  customer_id: string;
  product_id: string;
  template_id?: string | null;
  name: string;
  width_mm: number;
  height_mm: number;
  background_color: string;
  canvas_json: Record<string, unknown>;
  preview_data_url?: string;
  is_valid: boolean;
  validation_errors: string[];
  created_at: string;
}

export interface ProofVersion {
  id: string;
  proof_id: string;
  version_number: number;
  version_label: string;
  preview_url: string;
  notes?: string;
  created_at: string;
}

export interface Proof {
  id: string;
  order_id: string;
  order_number?: string;
  customer_email?: string;
  current_version: number;
  status: 'pending' | 'revision_requested' | 'approved';
  versions: ProofVersion[];
  approvals: { id: string; approved_by_email: string; approved_at: string; approval_notes?: string }[];
  revisions: { id: string; reason: string; status: string; created_at: string }[];
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  customer_email?: string;
  customer_name?: string;
  status: PipelineStage;
  payment_status: string;
  proof_status: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
  currency: string;
  shipping_address: Record<string, string>;
  xero_invoice_payload?: Record<string, unknown>;
  items?: {
    id: string;
    product_id: string;
    product_name: string;
    product_category: string;
    configuration: ProductConfiguration;
    quantity: number;
    unit_price: number;
    total: number;
  }[];
  production_job?: {
    id: string;
    pipeline_stage: PipelineStage;
    files_unlocked: boolean;
    priority: string;
    production_notes?: string;
  };
  proof?: Proof;
  production_files?: {
    id: string;
    file_format: string;
    file_name: string;
    resolution_dpi: number;
    bleed_included: boolean;
    generated_at: string;
  }[];
  created_at: string;
  updated_at: string;
}
