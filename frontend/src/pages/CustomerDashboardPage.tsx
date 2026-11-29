import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Package,
  Palette,
  RefreshCw,
  ShoppingBag,
  User,
} from 'lucide-react';
import { api, getAuthToken } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { Order, PriceQuote, Product, Proof, SavedDesign } from '../types';

export function CustomerDashboardPage() {
  const { user, loading, refreshProfile } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'orders' | 'proofs' | 'designs' | 'profile'>('orders');
  const [revisionNote, setRevisionNote] = useState<Record<string, string>>({});
  const [selectedProofVer, setSelectedProofVer] = useState<Record<string, number>>({});
  const [imgFallback, setImgFallback] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState('');

  const { data: ordersData, refetch: refetchOrders } = useQuery({
    queryKey: ['my-orders', user?.id],
    queryFn: () => api.get<{ orders: Order[] }>('/orders'),
    enabled: Boolean(user),
  });

  const { data: proofsData, refetch: refetchProofs } = useQuery({
    queryKey: ['my-proofs', user?.id],
    queryFn: () => api.get<{ proofs: Proof[] }>('/proofs'),
    enabled: Boolean(user),
  });

  const { data: designsData, refetch: refetchDesigns } = useQuery({
    queryKey: ['my-designs', user?.id],
    queryFn: () => api.get<{ designs: SavedDesign[] }>('/designs'),
    enabled: Boolean(user),
  });

  const { data: prodData } = useQuery({
    queryKey: ['all-products-dash'],
    queryFn: () => api.get<{ products: Product[] }>('/products'),
    enabled: Boolean(user),
  });

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [shipLine1, setShipLine1] = useState('');
  const [shipCity, setShipCity] = useState('');
  const [shipPostcode, setShipPostcode] = useState('');
  const [shipCountry, setShipCountry] = useState('India');
  const [billLine1, setBillLine1] = useState('');
  const [billCity, setBillCity] = useState('');
  const [billPostcode, setBillPostcode] = useState('');
  const [billCountry, setBillCountry] = useState('India');

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name || '');
    setCompanyName(user.company_name || '');
    setPhone(user.phone || '');
    setShipLine1(user.shipping_address?.line1 || '');
    setShipCity(user.shipping_address?.city || '');
    setShipPostcode(user.shipping_address?.postcode || '');
    setShipCountry(user.shipping_address?.country || 'India');
    setBillLine1(user.billing_address?.line1 || '');
    setBillCity(user.billing_address?.city || '');
    setBillPostcode(user.billing_address?.postcode || '');
    setBillCountry(user.billing_address?.country || 'India');
  }, [user]);

  if (loading) return <div className="py-20 text-center font-mono text-sm">Loading account...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const orders = ordersData?.orders || [];
  const proofs = proofsData?.proofs || [];
  const designs = designsData?.designs || [];
  const products = prodData?.products || [];

  const handleReorder = async (orderId: string) => {
    try {
      const res = await api.post<{ order: Order }>(`/orders/${orderId}/reorder`);
      setActionMsg(
        `Reordered as ${res.order.order_number} at current pricing (₹${res.order.total.toFixed(2)})!`
      );
      void refetchOrders();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  };

  const handleApproveProof = async (proofId: string) => {
    try {
      await api.post(`/proofs/${proofId}/approve`, { notes: 'Approved via Customer Portal' });
      setActionMsg('Proof approved! Your order has moved to PRODUCTION.');
      void refetchProofs();
      void refetchOrders();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  };

  const handleRequestRevision = async (proofId: string) => {
    const reason = revisionNote[proofId];
    if (!reason || reason.trim().length < 3) return;
    try {
      await api.post(`/proofs/${proofId}/revision`, { reason });
      setActionMsg('Revision request submitted to our pre-press team.');
      setRevisionNote((prev) => ({ ...prev, [proofId]: '' }));
      void refetchProofs();
      void refetchOrders();
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  };

  const downloadInvoice = async (order: Order) => {
    const res = await fetch(`${api.baseUrl}/orders/${order.id}/invoice.pdf`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    if (!res.ok) {
      setActionMsg('Failed to download invoice PDF.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${order.order_number}_invoice.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reuseDesign = async (d: SavedDesign) => {
    const product = products.find((p) => p.id === d.product_id);
    if (!product) return;
    const qty = Math.max(product.min_quantity, 50);
    const quote = await api.post<PriceQuote>('/pricing/calculate', {
      product_id: product.id,
      width_mm: d.width_mm,
      height_mm: d.height_mm,
      quantity: qty,
      selected_option_ids: [],
    });

    addItem({
      product,
      quantity: qty,
      quote,
      design_id: d.id,
      design_name: d.name,
      design_preview_url: d.preview_data_url,
      configuration: {
        width_mm: d.width_mm,
        height_mm: d.height_mm,
        orientation: d.width_mm >= d.height_mm ? 'landscape' : 'portrait',
        selected_option_ids: [],
      },
    });
    navigate('/cart');
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put('/auth/me', {
      full_name: fullName,
      company_name: companyName,
      phone,
      shipping_address: {
        line1: shipLine1,
        city: shipCity,
        postcode: shipPostcode,
        country: shipCountry,
      },
      billing_address: {
        line1: billLine1,
        city: billCity,
        postcode: billPostcode,
        country: billCountry,
      },
    });
    await refreshProfile();
    setActionMsg('Profile, shipping, and billing details updated.');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#181A1D]/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
            Customer Portal
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#181A1D]">
            Welcome back, {user.full_name}
          </h1>
          <p className="mt-1 font-mono text-xs text-[#5C626B]">
            {user.email} {user.company_name ? `· ${user.company_name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
            { id: 'proofs', label: `Proofs (${proofs.length})`, icon: FileCheck2 },
            { id: 'designs', label: `Saved Designs (${designs.length})`, icon: Palette },
            { id: 'profile', label: 'Profile', icon: User },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-[#181A1D] text-white'
                  : 'border border-[#181A1D]/15 bg-white text-[#181A1D] hover:border-[#181A1D]'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {actionMsg && (
        <div className="mt-4 flex items-center gap-2 border border-[#1E3A2F] bg-[#1E3A2F]/10 px-4 py-3 text-sm text-[#1E3A2F]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {actionMsg}
        </div>
      )}

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="mt-8 space-y-4">
          {orders.length === 0 ? (
            <div className="border border-[#181A1D]/15 bg-white p-10 text-center text-sm text-[#5C626B]">
              No orders yet.{' '}
              <Link to="/catalogue" className="text-[#D95D24] underline">
                Start your first print job
              </Link>
              .
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="border border-[#181A1D]/15 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#181A1D]/10 pb-4">
                  <div>
                    <div className="font-mono text-base font-bold text-[#181A1D]">
                      {order.order_number}
                    </div>
                    <div className="font-mono text-xs text-[#5C626B]">
                      {new Date(order.created_at).toLocaleDateString()} · Payment:{' '}
                      {order.payment_status.toUpperCase()} · Proof: {order.proof_status.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="bg-[#181A1D] px-3 py-1 font-mono text-xs font-semibold text-white">
                      {order.status}
                    </span>
                    <span className="font-mono text-lg font-bold">₹{order.total.toFixed(2)}</span>
                    <button
                      onClick={() => void downloadInvoice(order)}
                      className="flex items-center gap-1.5 border border-[#181A1D]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#F5F4F0]"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF Invoice
                    </button>
                    <button
                      onClick={() => void handleReorder(order.id)}
                      className="flex items-center gap-1.5 bg-[#D95D24] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#BF4E1B]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> One-Click Reorder
                    </button>
                  </div>
                </div>
                <div className="mt-4 space-y-2 text-sm">
                  {(order.items || []).map((item) => (
                    <div key={item.id} className="flex flex-wrap justify-between gap-2 text-[#5C626B]">
                      <span>
                        {item.quantity}× {item.product_name} ({item.configuration.width_mm}×
                        {item.configuration.height_mm}mm · {item.configuration.material || 'Standard'} ·{' '}
                        {item.configuration.finish || 'Standard'})
                      </span>
                      <span className="font-mono">₹{item.total.toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex flex-wrap gap-4 border-t border-[#181A1D]/10 pt-2 font-mono text-xs text-[#5C626B]">
                    <span>Subtotal: ₹{order.subtotal.toFixed(2)}</span>
                    {order.discount_amount > 0 && (
                      <span className="text-[#1E3A2F]">Discount: -₹{order.discount_amount.toFixed(2)}</span>
                    )}
                    <span>Tax: ₹{order.tax_amount.toFixed(2)}</span>
                    <span className="font-semibold text-[#181A1D]">Total: ₹{order.total.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* PROOFS TAB */}
      {tab === 'proofs' && (
        <div className="mt-8 space-y-6">
          {proofs.length === 0 ? (
            <div className="border border-[#181A1D]/15 bg-white p-10 text-center text-sm text-[#5C626B]">
              No proofs awaiting review yet.
            </div>
          ) : (
            proofs.map((proof) => {
              const chosenNum = selectedProofVer[proof.id] ?? proof.current_version;
              const activeVer =
                proof.versions.find((v) => v.version_number === chosenNum) ||
                proof.versions[proof.versions.length - 1];
              const resolvedImgUrl = activeVer ? api.resolveUrl(activeVer.preview_url) : '';
              const fallbackKey = `${proof.id}-${activeVer?.version_label}`;

              return (
                <div
                  key={proof.id}
                  className="grid gap-6 border border-[#181A1D]/15 bg-white p-6 md:grid-cols-12"
                >
                  <div className="space-y-3 md:col-span-6">
                    {activeVer && !imgFallback[fallbackKey] ? (
                      <img
                        src={resolvedImgUrl}
                        alt={`Proof ${activeVer.version_label}`}
                        onError={() =>
                          setImgFallback((prev) => ({ ...prev, [fallbackKey]: true }))
                        }
                        className="w-full border border-[#181A1D]/15 bg-[#F5F4F0]"
                      />
                    ) : (
                      <div className="flex h-64 flex-col items-center justify-center border border-dashed border-[#181A1D]/25 bg-[#F5F4F0] p-6 text-center">
                        <FileCheck2 className="h-8 w-8 text-[#5C626B]" />
                        <p className="mt-2 font-mono text-xs text-[#5C626B]">
                          Proof preview {activeVer?.version_label || 'v1'} for {proof.order_number}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {proof.versions.map((v) => (
                          <button
                            key={v.id}
                            onClick={() =>
                              setSelectedProofVer((prev) => ({
                                ...prev,
                                [proof.id]: v.version_number,
                              }))
                            }
                            className={`px-2.5 py-1 font-mono text-xs ${
                              activeVer?.id === v.id
                                ? 'bg-[#181A1D] text-white'
                                : 'border border-[#181A1D]/20 bg-[#F5F4F0] text-[#181A1D]'
                            }`}
                          >
                            {v.version_label}
                          </button>
                        ))}
                      </div>
                      {activeVer && (
                        <a
                          href={`${resolvedImgUrl}?download=1`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 border border-[#181A1D]/20 px-3 py-1 font-mono text-xs hover:bg-[#F5F4F0]"
                        >
                          <Download className="h-3 w-3" /> Download Proof
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between space-y-4 md:col-span-6">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-[#181A1D]">
                          {proof.order_number} · Version {activeVer?.version_label}
                        </span>
                        <span
                          className={`px-2.5 py-1 font-mono text-xs font-semibold uppercase ${
                            proof.status === 'approved'
                              ? 'bg-[#1E3A2F] text-white'
                              : proof.status === 'revision_requested'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-[#D95D24]/15 text-[#D95D24]'
                          }`}
                        >
                          {proof.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[#5C626B]">{activeVer?.notes}</p>

                      {proof.revisions.length > 0 && (
                        <div className="mt-3 space-y-1 border-t border-[#181A1D]/10 pt-3">
                          <div className="font-mono text-[11px] font-semibold uppercase text-[#5C626B]">
                            Revision Comments
                          </div>
                          {proof.revisions.map((r) => (
                            <div key={r.id} className="font-mono text-xs text-amber-800">
                              • {r.reason} ({r.status})
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 space-y-1 border-t border-[#181A1D]/10 pt-3 font-mono text-xs text-[#5C626B]">
                        {proof.approvals.map((a) => (
                          <div key={a.id} className="text-[#1E3A2F]">
                            Approved by {a.approved_by_email} on{' '}
                            {new Date(a.approved_at).toLocaleString()}
                          </div>
                        ))}
                      </div>
                    </div>

                    {proof.status !== 'approved' && (
                      <div className="space-y-3 border-t border-[#181A1D]/10 pt-4">
                        <button
                          onClick={() => void handleApproveProof(proof.id)}
                          className="w-full bg-[#1E3A2F] py-3 text-sm font-semibold text-white hover:bg-[#162C23]"
                        >
                          Approve Proof {activeVer?.version_label} for Production
                        </button>
                        <div className="flex gap-2">
                          <input
                            value={revisionNote[proof.id] || ''}
                            onChange={(e) =>
                              setRevisionNote((prev) => ({
                                ...prev,
                                [proof.id]: e.target.value,
                              }))
                            }
                            placeholder="Request changes (e.g. adjust margin or text)..."
                            className="flex-1 border border-[#181A1D]/20 px-3 py-2 text-xs outline-none"
                          />
                          <button
                            onClick={() => void handleRequestRevision(proof.id)}
                            className="border border-[#181A1D] px-4 py-2 text-xs font-semibold hover:bg-[#F5F4F0]"
                          >
                            Request Revision
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SAVED DESIGNS TAB */}
      {tab === 'designs' && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {designs.length === 0 ? (
            <div className="col-span-full border border-[#181A1D]/15 bg-white p-10 text-center text-sm text-[#5C626B]">
              No saved designs yet. Open the{' '}
              <Link to="/designer" className="text-[#D95D24] underline">
                Design Studio
              </Link>{' '}
              to create one.
            </div>
          ) : (
            designs.map((d) => (
              <div key={d.id} className="border border-[#181A1D]/15 bg-white p-4">
                {d.preview_data_url && (
                  <img
                    src={d.preview_data_url}
                    alt={d.name}
                    className="h-40 w-full border border-[#181A1D]/10 bg-[#F5F4F0] object-contain"
                  />
                )}
                <h3 className="mt-3 font-display text-base font-bold">{d.name}</h3>
                <p className="font-mono text-xs text-[#5C626B]">
                  {d.width_mm}×{d.height_mm}mm
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    to={`/designer?designId=${d.id}&productId=${d.product_id}`}
                    className="flex-1 bg-[#181A1D] py-2 text-center text-xs font-semibold text-white"
                  >
                    Edit Design
                  </Link>
                  <button
                    onClick={() => void reuseDesign(d)}
                    className="flex items-center gap-1 bg-[#D95D24] px-3 py-2 text-xs font-semibold text-white"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" /> Reuse
                  </button>
                  <button
                    onClick={async () => {
                      await api.delete(`/designs/${d.id}`);
                      void refetchDesigns();
                    }}
                    className="border border-red-200 px-3 py-2 text-xs text-red-600"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* PROFILE TAB */}
      {tab === 'profile' && (
        <form
          onSubmit={saveProfile}
          className="mt-8 max-w-3xl space-y-6 border border-[#181A1D]/15 bg-white p-6"
        >
          <h2 className="font-display text-lg font-bold">Account, Shipping & Billing Details</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block font-mono text-xs uppercase text-[#5C626B]">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-xs uppercase text-[#5C626B]">Company Name</label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1 w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-xs uppercase text-[#5C626B]">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-6 border-t border-[#181A1D]/10 pt-4 sm:grid-cols-2">
            <div className="space-y-3">
              <h3 className="font-mono text-xs font-semibold uppercase text-[#5C626B]">
                Shipping Address
              </h3>
              <input
                value={shipLine1}
                onChange={(e) => setShipLine1(e.target.value)}
                placeholder="Street Address"
                className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={shipCity}
                  onChange={(e) => setShipCity(e.target.value)}
                  placeholder="City"
                  className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
                />
                <input
                  value={shipPostcode}
                  onChange={(e) => setShipPostcode(e.target.value)}
                  placeholder="Postal Code"
                  className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
                />
              </div>
              <input
                value={shipCountry}
                onChange={(e) => setShipCountry(e.target.value)}
                placeholder="Country"
                className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-3">
              <h3 className="font-mono text-xs font-semibold uppercase text-[#5C626B]">
                Billing Address
              </h3>
              <input
                value={billLine1}
                onChange={(e) => setBillLine1(e.target.value)}
                placeholder="Billing Street Address"
                className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={billCity}
                  onChange={(e) => setBillCity(e.target.value)}
                  placeholder="City"
                  className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
                />
                <input
                  value={billPostcode}
                  onChange={(e) => setBillPostcode(e.target.value)}
                  placeholder="Postal Code"
                  className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
                />
              </div>
              <input
                value={billCountry}
                onChange={(e) => setBillCountry(e.target.value)}
                placeholder="Country"
                className="w-full border border-[#181A1D]/20 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button type="submit" className="bg-[#181A1D] px-6 py-2.5 text-sm font-semibold text-white">
            Save Profile & Addresses
          </button>
        </form>
      )}
    </div>
  );
}
