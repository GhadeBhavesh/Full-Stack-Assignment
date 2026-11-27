import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { api } from '../services/api';
import { Product, ProductCategory } from '../types';

export function CataloguePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') || 'all';
  const [search, setSearch] = useState('');

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: ProductCategory[] }>('/categories'),
  });

  const { data: prodData, isLoading } = useQuery({
    queryKey: ['products', activeCategory, search],
    queryFn: () =>
      api.get<{ products: Product[] }>(
        `/products?category=${encodeURIComponent(activeCategory)}&search=${encodeURIComponent(search)}`
      ),
  });

  const categories = catData?.categories || [];
  const products = prodData?.products || [];

  const selectCategory = (slug: string) => {
    if (slug === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', slug);
    }
    setSearchParams(searchParams);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-[#181A1D]/15 pb-8">
        <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
          Product Catalogue · Six Divisions
        </span>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#181A1D] sm:text-4xl">
          Parameter-Driven Print Range
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#5C626B]">
          Select any division below and configure exact millimeter dimensions, materials, finishes,
          and volume tiers.
        </p>

        {/* Search & Division Filter */}
        <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, materials, or divisions..."
              className="w-full border border-[#181A1D]/20 bg-white py-2.5 pl-10 pr-4 text-sm text-[#181A1D] outline-none focus:border-[#D95D24]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="mr-1 h-4 w-4 text-[#5C626B]" />
            <button
              onClick={() => selectCategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold transition ${
                activeCategory === 'all'
                  ? 'bg-[#181A1D] text-white'
                  : 'border border-[#181A1D]/15 bg-white text-[#181A1D] hover:border-[#181A1D]'
              }`}
            >
              All Divisions
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => selectCategory(cat.slug)}
                className={`px-3 py-1.5 text-xs font-semibold transition ${
                  activeCategory === cat.slug
                    ? 'bg-[#D95D24] text-white'
                    : 'border border-[#181A1D]/15 bg-white text-[#181A1D] hover:border-[#181A1D]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {isLoading ? (
        <div className="py-20 text-center font-mono text-sm text-[#5C626B]">
          Loading print catalogue...
        </div>
      ) : products.length === 0 ? (
        <div className="my-12 border border-[#181A1D]/15 bg-white p-12 text-center">
          <p className="font-display text-lg font-bold text-[#181A1D]">No matching products found</p>
          <p className="mt-1 text-sm text-[#5C626B]">Try clearing your search or selecting another division.</p>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <div
              key={product.id}
              className="flex flex-col justify-between border border-[#181A1D]/15 bg-white transition hover:border-[#181A1D]"
            >
              <div>
                <div className="relative h-52 overflow-hidden border-b border-[#181A1D]/10">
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
                      CSV Variable Data
                    </span>
                  )}
                </div>
                <div className="p-5">
                  <div className="font-mono text-[11px] text-[#5C626B]">{product.sku_prefix}</div>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#181A1D]">{product.name}</h2>
                  <p className="mt-1.5 text-sm text-[#5C626B]">{product.short_description}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#181A1D]/10 pt-3 font-mono text-[11px] text-[#5C626B]">
                    <div>
                      Size: {product.min_width_mm}–{product.max_width_mm}mm
                    </div>
                    <div>Min Qty: {product.min_quantity}</div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-[#181A1D]/10 bg-[#F5F4F0] px-5 py-3.5">
                <div>
                  <span className="text-xs text-[#5C626B]">From </span>
                  <span className="font-mono text-base font-bold text-[#181A1D]">
                    £{(product.starting_unit_price ?? 0.5).toFixed(2)}
                  </span>
                </div>
                <Link
                  to={`/products/${product.slug}`}
                  className="bg-[#D95D24] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#BF4E1B]"
                >
                  Configure & Price
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
