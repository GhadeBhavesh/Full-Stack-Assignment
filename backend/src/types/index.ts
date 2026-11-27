export type UserRole = 'customer' | 'admin' | 'production_staff';

export type PipelineStage =
  | 'QUOTE'
  | 'ORDER'
  | 'ARTWORK'
  | 'PROOF'
  | 'PRODUCTION'
  | 'COMPLETED'
  | 'CANCELLED';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  company_name?: string;
  phone?: string;
  role_name: UserRole;
  password_hash?: string; // Only used in local-dev fallback mode
  shipping_address?: Record<string, string>;
  billing_address?: Record<string, string>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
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
  is_active: boolean;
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
  is_active: boolean;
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
  sort_order: number;
}

export interface VolumeTier {
  min_qty: number;
  discount_pct: number;
}

export interface PricingRule {
  id: string;
  product_id?: string | null;
  category_id?: string | null;
  rule_name: string;
  base_setup_fee: number;
  base_rate_per_sqcm: number;
  min_unit_price: number;
  tax_rate: number;
  volume_tiers: VolumeTier[];
  is_active: boolean;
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
  is_active: boolean;
}

export interface Design {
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
  updated_at: string;
}

export interface ArtworkFile {
  id: string;
  customer_id: string;
  design_id?: string | null;
  file_name: string;
  file_type: string;
  file_size_bytes: number;
  storage_path: string;
  public_url: string;
  width_px?: number;
  height_px?: number;
  is_validated: boolean;
  created_at: string;
}

export interface ProductConfiguration {
  width_mm: number;
  height_mm: number;
  orientation: 'portrait' | 'landscape' | 'square';
  material?: string;
  finish?: string;
  shape?: string;
  mounting?: string;
  selected_option_ids: string[];
  custom_notes?: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_category: string;
  design_id?: string | null;
  artwork_file_id?: string | null;
  configuration: ProductConfiguration;
  design_snapshot?: Record<string, unknown> | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  customer_email?: string;
  customer_name?: string;
  status: PipelineStage;
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  proof_status: 'pending' | 'sent' | 'revision_requested' | 'approved';
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_amount: number;
  total: number;
  currency: string;
  shipping_address: Record<string, string>;
  customer_notes?: string;
  xero_invoice_payload?: Record<string, unknown>;
  is_archived: boolean;
  items?: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface ProofVersion {
  id: string;
  proof_id: string;
  version_number: number;
  version_label: string;
  preview_url: string;
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface ProofApproval {
  id: string;
  proof_id: string;
  proof_version_id: string;
  approved_by: string;
  approved_by_email: string;
  approval_notes?: string;
  approved_at: string;
}

export interface RevisionRequest {
  id: string;
  proof_id: string;
  proof_version_id: string;
  requested_by: string;
  reason: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export interface Proof {
  id: string;
  order_id: string;
  order_item_id?: string | null;
  current_version: number;
  status: 'pending' | 'revision_requested' | 'approved';
  versions: ProofVersion[];
  approvals: ProofApproval[];
  revisions: RevisionRequest[];
  created_at: string;
  updated_at: string;
}

export interface ProductionJob {
  id: string;
  order_id: string;
  pipeline_stage: PipelineStage;
  files_unlocked: boolean;
  assigned_to?: string | null;
  priority: 'low' | 'normal' | 'high' | 'rush';
  production_notes?: string;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductionFile {
  id: string;
  order_id: string;
  order_item_id?: string | null;
  file_format: 'PDF' | 'PNG' | 'ZIP';
  file_name: string;
  storage_path: string;
  resolution_dpi: number;
  bleed_included: boolean;
  is_production_ready: boolean;
  generated_at: string;
}

export interface CsvMergeJob {
  id: string;
  customer_id: string;
  order_id?: string | null;
  product_id: string;
  design_id?: string | null;
  source_csv_name: string;
  column_mapping: Record<string, string>;
  total_rows: number;
  processed_rows: number;
  failed_rows: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  zip_storage_path?: string;
  results?: CsvMergeResult[];
  created_at: string;
  completed_at?: string;
}

export interface CsvMergeResult {
  id: string;
  job_id: string;
  row_index: number;
  row_data: Record<string, string>;
  status: 'success' | 'failed';
  output_pdf_path?: string;
  output_png_path?: string;
  error_message?: string;
}

export interface AuditLog {
  id: string;
  actor_id?: string;
  actor_email?: string;
  entity_type: string;
  entity_id: string;
  action: string;
  old_value?: unknown;
  new_value?: unknown;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'order' | 'proof' | 'production';
  is_read: boolean;
  link?: string;
  created_at: string;
}
