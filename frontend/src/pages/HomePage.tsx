import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Layers,
  Printer,
  Ruler,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { Product, ProductCategory } from '../types';

const TESTIMONIALS = [
  {
    quote:
      'We merged 1,400 marathon runner bibs from a single CSV in under a minute. Every bib arrived die-cut, pin-holed, and numbered without a single typo.',
    author: 'Hannah Mercer',
    role: 'Race Director, Pennine Trail Series',
  },
  {
    quote:
      'The instant dimension calculator and locked safe-zone designer saved our studio hours of pre-press back-and-forth on custom MTB enduro boards.',
    author: 'Liam O’Connor',
    role: 'Founder, RidgeLine Gravity',
  },
  {
    quote:
      'Versioned proofs and one-click reorder mean our warehouse labels are always consistent. It feels like having an in-house print engineer.',
    author: 'Priya Nair',
    role: 'Operations Lead, Botanica Labs',
  },
];

export function HomePage() {
  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: ProductCategory[] }>('/categories'),
  });

  const { data: prodData } = useQuery({
    queryKey: ['featured-products'],
    queryFn: () => api.get<{ products: Product[] }>('/products?featured=true'),
  });

  const categories = catData?.categories || [];
  const featuredProducts = prodData?.products || [];

  return (
    <div className="bg-[#F5F4F0]">
      {/* Hero Section */}
      <section className="border-b border-[#181A1D]/10 bg-[#181A1D] text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-12 md:py-24 lg:px-8">
          <div className="flex flex-col justify-center md:col-span-7">
            <div className="inline-flex w-fit items-center gap-2 border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs uppercase tracking-widest text-[#D95D24]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D95D24]" />
              Six Print Divisions · One Owned Platform
            </div>
            <h1 className="mt-6 font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Precision web-to-print, engineered for{' '}
              <span className="text-[#D95D24]">real production.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
              Configure exact dimensions, design inside locked print zones, merge variable CSV data,
              and approve versioned proofs—backed by automated 300 DPI print-file generation.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/catalogue"
                className="inline-flex items-center gap-2 bg-[#D95D24] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#BF4E1B]"
              >
                Explore Six Divisions
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/designer"
                className="inline-flex items-center gap-2 border border-white/25 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Open Design Studio
              </Link>
              <Link
                to="/csv-merge"
                className="inline-flex items-center gap-2 border border-white/15 px-5 py-3.5 font-mono text-xs uppercase tracking-wider text-white/80 transition hover:border-white/40 hover:text-white"
              >
                CSV Variable Merge
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/10 pt-8">
              <div>
                <div className="font-mono text-2xl font-bold text-white">06</div>
                <div className="mt-1 text-xs text-white/55">Specialized Print Divisions</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-white">300 DPI</div>
                <div className="mt-1 text-xs text-white/55">Bleed-Ready PDF & PNG</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-white">v1 → vN</div>
                <div className="mt-1 text-xs text-white/55">Gated Proof Versioning</div>
              </div>
            </div>
          </div>

          <div className="relative md:col-span-5">
            <div className="relative overflow-hidden border border-white/15 bg-[#26292E] p-3">
              <img
                src="https://images.unsplash.com/photo-1562577309-4932fdd64cd1?auto=format&fit=crop&w=900&q=80"
                alt="Industrial print studio press and precision output"
                className="h-72 w-full object-cover sm:h-96"
              />
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 font-mono text-xs text-white/70">
                <span>PRE-PRESS ENGINE · ACTIVE</span>
                <span className="text-[#D95D24]">BLEED 3MM · SAFE 5MM</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Six Product Divisions */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
              § 01 · Product Divisions
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">
              Six divisions under one roof.
            </h2>
          </div>
          <Link
            to="/catalogue"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#181A1D] hover:text-[#D95D24]"
          >
            View full catalogue <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/catalogue?category=${cat.slug}`}
              className="group flex flex-col justify-between border border-[#181A1D]/15 bg-white p-6 transition hover:border-[#181A1D]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#D95D24]">
                    {cat.division_code}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#5C626B] transition-transform group-hover:translate-x-1 group-hover:text-[#181A1D]" />
                </div>
                <h3 className="mt-3 font-display text-xl font-bold text-[#181A1D]">{cat.name}</h3>
                <p className="mt-1.5 text-sm text-[#5C626B]">{cat.tagline}</p>
              </div>
              <div className="mt-5 overflow-hidden border border-[#181A1D]/10">
                <img
                  src={cat.image_url}
                  alt={cat.name}
                  className="h-36 w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Parameter-Driven Products */}
      <section className="border-y border-[#181A1D]/10 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#1E3A2F]">
                § 02 · Parameter-Driven Range
              </span>
              <h2 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">
                Configure any size. Instant pricing.
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#5C626B]">
              No rigid SKU bloat—every product adapts dynamically to your exact millimeter
              dimensions, material spec, and volume tier.
            </p>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.map((product) => (
              <div
                key={product.id}
                className="flex flex-col justify-between border border-[#181A1D]/15 bg-[#F5F4F0] transition hover:border-[#181A1D]"
              >
                <div>
                  <div className="relative h-48 overflow-hidden border-b border-[#181A1D]/10 bg-white">
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-3 top-3 bg-[#181A1D] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white">
                      {product.category_name}
                    </span>
                    {product.supports_csv_merge && (
                      <span className="absolute right-3 top-3 bg-[#1E3A2F] px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-white">
                        CSV Merge
                      </span>
                    )}
                  </div>
                  <div className="p-5">
                    <h3 className="font-display text-lg font-bold text-[#181A1D]">{product.name}</h3>
                    <p className="mt-1.5 text-sm text-[#5C626B]">{product.short_description}</p>
                    <div className="mt-4 flex items-center gap-4 font-mono text-xs text-[#5C626B]">
                      <span>
                        {product.min_width_mm}–{product.max_width_mm}mm W
                      </span>
                      <span>·</span>
                      <span>{product.min_dpi} DPI</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#181A1D]/10 bg-white px-5 py-3.5">
                  <div>
                    <span className="text-xs text-[#5C626B]">From </span>
                    <span className="font-mono text-base font-bold text-[#181A1D]">
                      £{(product.starting_unit_price ?? 0.45).toFixed(2)}
                    </span>
                    <span className="text-xs text-[#5C626B]"> /unit</span>
                  </div>
                  <Link
                    to={`/products/${product.slug}`}
                    className="bg-[#181A1D] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#D95D24]"
                  >
                    Configure
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
          § 03 · Production Workflow
        </span>
        <h2 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">
          From browser canvas to press floor.
        </h2>

        <div className="mt-8 grid gap-6 md:grid-cols-4">
          {[
            {
              icon: Ruler,
              step: '01',
              title: 'Configure & Price',
              desc: 'Set exact mm dimensions, material, and quantity for live volume-discounted pricing.',
            },
            {
              icon: Layers,
              step: '02',
              title: 'Design or Upload',
              desc: 'Build inside locked safe/bleed zones in our Fabric.js studio or upload PDF/SVG/PNG.',
            },
            {
              icon: FileCheck2,
              step: '03',
              title: 'Approve Proof v1+',
              desc: 'Review versioned pre-press proofs, request revisions, or approve to unlock print files.',
            },
            {
              icon: Printer,
              step: '04',
              title: '300 DPI Output',
              desc: 'Server-side PDF/PNG generation & CSV variable-data merge ready for press.',
            },
          ].map((item) => (
            <div key={item.step} className="border border-[#181A1D]/15 bg-white p-6">
              <div className="flex items-center justify-between">
                <item.icon className="h-6 w-6 text-[#D95D24]" />
                <span className="font-mono text-xs font-bold text-[#5C626B]">{item.step}</span>
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-[#181A1D]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5C626B]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="border-t border-[#181A1D]/10 bg-[#EAE8E1] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="font-mono text-xs uppercase tracking-widest text-[#1E3A2F]">
            § 04 · Verified Print Buyers
          </span>
          <h2 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">
            Trusted by event directors & studios.
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <div key={t.author} className="flex flex-col justify-between border border-[#181A1D]/15 bg-white p-6">
                <p className="text-sm leading-relaxed text-[#181A1D]/85">“{t.quote}”</p>
                <div className="mt-6 border-t border-[#181A1D]/10 pt-4">
                  <div className="font-display text-sm font-bold text-[#181A1D]">{t.author}</div>
                  <div className="text-xs text-[#5C626B]">{t.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="bg-[#1E3A2F] py-14 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">
              Ready to run your next print job?
            </h2>
            <p className="mt-2 text-sm text-white/75">
              Start configuring a custom size or launch a batch CSV variable-data merge now.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/catalogue"
              className="bg-[#D95D24] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#BF4E1B]"
            >
              Start Configuring
            </Link>
            <Link
              to="/csv-merge"
              className="border border-white/30 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Try CSV Merge
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
