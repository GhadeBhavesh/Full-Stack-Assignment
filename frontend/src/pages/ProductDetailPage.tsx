import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Palette,
  ShoppingBag,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { PriceQuote, PricingRule, Product, ProductOption } from '../types';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();

  const { data, isLoading, error } = useQuery({
    queryKey: ['product', slug],
    queryFn: () =>
      api.get<{
        product: Product;
        options: ProductOption[];
        pricingRule: PricingRule;
      }>(`/products/${slug}`),
  });

  const product = data?.product;
  const options = data?.options || [];
  const pricingRule = data?.pricingRule;

  const [widthMm, setWidthMm] = useState(100);
  const [heightMm, setHeightMm] = useState(100);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'square'>('landscape');
  const [quantity, setQuantity] = useState(50);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [customNotes, setCustomNotes] = useState('');

  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedArtwork, setUploadedArtwork] = useState<{ id: string; file_name: string } | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [addedBanner, setAddedBanner] = useState(false);

  // Initialize defaults when product loads
  useEffect(() => {
    if (!product) return;
    setWidthMm(product.default_width_mm);
    setHeightMm(product.default_height_mm);
    setQuantity(Math.max(product.min_quantity, 50));
    const defaults = options.filter((o) => o.is_default).map((o) => o.id);
    setSelectedOptionIds(defaults);
  }, [product?.id]);

  // Live instant price calculation via backend pricing engine
  useEffect(() => {
    if (!product) return;
    const timer = setTimeout(async () => {
      try {
        const res = await api.post<PriceQuote>('/pricing/calculate', {
          product_id: product.id,
          width_mm: Number(widthMm) || 0,
          height_mm: Number(heightMm) || 0,
          quantity: Number(quantity) || 0,
          selected_option_ids: selectedOptionIds,
        });
        setQuote(res);
      } catch {
        // Ignore transient invalid input
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [product?.id, widthMm, heightMm, quantity, selectedOptionIds]);

  if (isLoading) {
    return <div className="py-20 text-center font-mono text-sm">Loading product configurator...</div>;
  }
  if (error || !product) {
    return <div className="py-20 text-center text-red-600">Product not found.</div>;
  }

  // Group options by option_group
  const groupedOptions = options.reduce<Record<string, ProductOption[]>>((acc, opt) => {
    acc[opt.option_group] = acc[opt.option_group] || [];
    acc[opt.option_group].push(opt);
    return acc;
  }, {});

  const selectOptionInGroup = (group: string, optionId: string) => {
    const groupIds = new Set((groupedOptions[group] || []).map((o) => o.id));
    setSelectedOptionIds((prev) => [...prev.filter((id) => !groupIds.has(id)), optionId]);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    if (!user) {
      setUploadError('Please sign in first to upload artwork files.');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setUploadError('File exceeds 25MB limit.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    setUploading(true);
    try {
      const res = await api.post<{ artwork: { id: string; file_name: string } }>('/artwork/upload', formData);
      setUploadedArtwork(res.artwork);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleAddToCart = () => {
    if (!quote || !quote.valid) return;
    const matOpt = options.find((o) => selectedOptionIds.includes(o.id) && o.option_group === 'material');
    const finOpt = options.find((o) => selectedOptionIds.includes(o.id) && o.option_group === 'finish');

    addItem({
      product,
      quantity,
      quote,
      artwork_file_id: uploadedArtwork?.id || null,
      artwork_file_name: uploadedArtwork?.file_name,
      configuration: {
        width_mm: widthMm,
        height_mm: heightMm,
        orientation,
        material: matOpt?.option_name,
        finish: finOpt?.option_name,
        selected_option_ids: selectedOptionIds,
        custom_notes: customNotes,
      },
    });
    setAddedBanner(true);
    setTimeout(() => setAddedBanner(false), 4000);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center gap-2 font-mono text-xs text-[#5C626B]">
        <Link to="/catalogue" className="hover:text-[#181A1D]">Catalogue</Link>
        <span>/</span>
        <span>{product.category_name}</span>
        <span>/</span>
        <span className="text-[#181A1D]">{product.name}</span>
      </div>

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Left: Product Visual & Print Specs */}
        <div className="space-y-6 lg:col-span-5">
          <div className="overflow-hidden border border-[#181A1D]/15 bg-white">
            <img src={product.image_url} alt={product.name} className="h-80 w-full object-cover" />
            <div className="grid grid-cols-3 divide-x divide-[#181A1D]/10 border-t border-[#181A1D]/10 bg-[#F5F4F0] p-3 text-center font-mono text-xs">
              <div>
                <div className="text-[#5C626B]">BLEED</div>
                <div className="font-bold">{product.bleed_mm}mm</div>
              </div>
              <div>
                <div className="text-[#5C626B]">SAFE ZONE</div>
                <div className="font-bold">{product.safe_margin_mm}mm</div>
              </div>
              <div>
                <div className="text-[#5C626B]">OUTPUT</div>
                <div className="font-bold">{product.min_dpi} DPI</div>
              </div>
            </div>
          </div>

          <div className="border border-[#181A1D]/15 bg-white p-5">
            <h3 className="font-mono text-xs font-semibold uppercase tracking-widest text-[#5C626B]">
              Volume Discount Tiers
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(pricingRule?.volume_tiers || []).map((tier) => (
                <button
                  key={tier.min_qty}
                  type="button"
                  onClick={() => setQuantity(tier.min_qty)}
                  className={`border p-2.5 text-left transition ${
                    quantity >= tier.min_qty
                      ? 'border-[#D95D24] bg-[#D95D24]/5'
                      : 'border-[#181A1D]/15 hover:border-[#181A1D]'
                  }`}
                >
                  <div className="font-mono text-xs font-bold text-[#181A1D]">{tier.min_qty}+ units</div>
                  <div className="font-mono text-xs text-[#D95D24]">Save {tier.discount_pct}%</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Parameter-Driven Configurator + Live Pricing */}
        <div className="space-y-6 lg:col-span-7">
          <div>
            <span className="font-mono text-xs font-semibold text-[#D95D24]">{product.sku_prefix}</span>
            <h1 className="mt-1 font-display text-3xl font-bold text-[#181A1D]">{product.name}</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C626B]">{product.description}</p>
          </div>

          <div className="space-y-5 border border-[#181A1D]/15 bg-white p-6">
            {/* Dimensions & Orientation */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block font-mono text-xs uppercase text-[#5C626B]">
                  Width (mm)
                </label>
                <input
                  type="number"
                  min={product.min_width_mm}
                  max={product.max_width_mm}
                  value={widthMm}
                  onChange={(e) => setWidthMm(Number(e.target.value))}
                  className="mt-1.5 w-full border border-[#181A1D]/20 px-3 py-2 font-mono text-sm outline-none focus:border-[#D95D24]"
                />
                <span className="mt-1 block font-mono text-[10px] text-[#5C626B]">
                  {product.min_width_mm}–{product.max_width_mm}mm
                </span>
              </div>
              <div>
                <label className="block font-mono text-xs uppercase text-[#5C626B]">
                  Height (mm)
                </label>
                <input
                  type="number"
                  min={product.min_height_mm}
                  max={product.max_height_mm}
                  value={heightMm}
                  onChange={(e) => setHeightMm(Number(e.target.value))}
                  className="mt-1.5 w-full border border-[#181A1D]/20 px-3 py-2 font-mono text-sm outline-none focus:border-[#D95D24]"
                />
                <span className="mt-1 block font-mono text-[10px] text-[#5C626B]">
                  {product.min_height_mm}–{product.max_height_mm}mm
                </span>
              </div>
              <div>
                <label className="block font-mono text-xs uppercase text-[#5C626B]">
                  Orientation
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as typeof orientation)}
                  className="mt-1.5 w-full border border-[#181A1D]/20 bg-white px-3 py-2 text-sm outline-none focus:border-[#D95D24]"
                >
                  <option value="landscape">Landscape</option>
                  <option value="portrait">Portrait</option>
                  <option value="square">Square</option>
                </select>
              </div>
            </div>

            {/* Dynamic Option Groups */}
            {Object.entries(groupedOptions).map(([group, opts]) => (
              <div key={group}>
                <label className="block font-mono text-xs uppercase text-[#5C626B]">
                  {group.replace('_', ' ')}
                </label>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {opts.map((opt) => {
                    const active = selectedOptionIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => selectOptionInGroup(group, opt.id)}
                        className={`border px-3.5 py-2.5 text-left text-sm transition ${
                          active
                            ? 'border-[#181A1D] bg-[#181A1D] text-white'
                            : 'border-[#181A1D]/20 bg-[#F5F4F0] text-[#181A1D] hover:border-[#181A1D]'
                        }`}
                      >
                        <div className="font-medium">{opt.option_name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Quantity */}
            <div>
              <label className="block font-mono text-xs uppercase text-[#5C626B]">
                Quantity (Min {product.min_quantity})
              </label>
              <input
                type="number"
                min={product.min_quantity}
                max={product.max_quantity}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                className="mt-1.5 w-full border border-[#181A1D]/20 px-3 py-2 font-mono text-base font-bold outline-none focus:border-[#D95D24]"
              />
            </div>

            {/* Artwork Upload OR Design Studio */}
            <div className="border-t border-[#181A1D]/10 pt-4">
              <label className="block font-mono text-xs uppercase text-[#5C626B]">
                Artwork & Design
              </label>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/designer?productId=${product.id}&w=${widthMm}&h=${heightMm}`)
                  }
                  className="flex items-center justify-center gap-2 border border-[#181A1D] bg-[#181A1D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#26292E]"
                >
                  <Palette className="h-4 w-4 text-[#D95D24]" />
                  Open in Design Studio
                </button>

                <label className="flex cursor-pointer items-center justify-center gap-2 border border-[#181A1D]/25 bg-[#F5F4F0] px-4 py-3 text-sm font-semibold text-[#181A1D] transition hover:border-[#181A1D]">
                  <Upload className="h-4 w-4" />
                  {uploading ? 'Uploading...' : 'Upload PDF / SVG / PNG'}
                  <input
                    type="file"
                    accept=".pdf,.svg,.png,.jpg,.jpeg"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {uploadedArtwork && (
                <div className="mt-2 flex items-center gap-2 font-mono text-xs text-[#1E3A2F]">
                  <CheckCircle2 className="h-4 w-4" />
                  Attached: {uploadedArtwork.file_name}
                </div>
              )}
              {uploadError && (
                <div className="mt-2 flex items-center gap-2 text-xs text-red-600">
                  <AlertCircle className="h-4 w-4" />
                  {uploadError}
                </div>
              )}
            </div>

            {/* Live Pricing Summary */}
            {quote && (
              <div className="border border-[#181A1D] bg-[#F5F4F0] p-5">
                {!quote.valid ? (
                  <div className="text-sm text-red-600">{quote.errors.join(' ')}</div>
                ) : (
                  <>
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-xs uppercase text-[#5C626B]">
                        Instant Quote ({quote.area_sqcm} cm²)
                      </span>
                      <div className="text-right">
                        <span className="font-mono text-2xl font-bold text-[#181A1D]">
                          £{quote.total.toFixed(2)}
                        </span>
                        <span className="ml-1.5 text-xs text-[#5C626B]">inc. VAT</span>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1 border-t border-[#181A1D]/10 pt-3 font-mono text-xs text-[#5C626B]">
                      <div className="flex justify-between">
                        <span>Effective Unit Price</span>
                        <span>£{quote.unit_price.toFixed(2)} / unit</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Subtotal (inc. £{quote.setup_fee.toFixed(2)} setup)</span>
                        <span>£{quote.subtotal.toFixed(2)}</span>
                      </div>
                      {quote.discount_amount > 0 && (
                        <div className="flex justify-between text-[#1E3A2F] font-semibold">
                          <span>Volume Discount ({quote.discount_pct}%)</span>
                          <span>-£{quote.discount_amount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>VAT (20%)</span>
                        <span>£{quote.tax_amount.toFixed(2)}</span>
                      </div>
                    </div>

                    {quote.next_tier && (
                      <div className="mt-3 bg-white px-3 py-2 font-mono text-[11px] text-[#D95D24]">
                        Tip: Order {quote.next_tier.min_qty}+ units to unlock {quote.next_tier.discount_pct}% volume discount.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={!quote?.valid}
              onClick={handleAddToCart}
              className="flex w-full items-center justify-center gap-2 bg-[#D95D24] py-3.5 text-sm font-semibold text-white transition hover:bg-[#BF4E1B] disabled:opacity-50"
            >
              <ShoppingBag className="h-4 w-4" />
              Add Configured Job to Cart
            </button>

            {addedBanner && (
              <div className="flex items-center justify-between border border-[#1E3A2F] bg-[#1E3A2F]/10 px-4 py-3 text-sm text-[#1E3A2F]">
                <span>Added to cart!</span>
                <Link to="/cart" className="font-semibold underline">
                  View Cart & Checkout →
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
