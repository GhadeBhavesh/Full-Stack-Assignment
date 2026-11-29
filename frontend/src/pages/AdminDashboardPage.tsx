import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import {
  Activity,
  Archive,
  BarChart3,
  CheckCircle2,
  Download,
  FilePlus2,
  Lock,
  Search,
  Settings,
  Unlock,
  Users,
} from 'lucide-react';
import { api, getAuthToken } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { Order, PipelineStage, PricingRule, ProductCategory, UserProfile, UserRole } from '../types';

const STAGES: PipelineStage[] = ['QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED'];

export function AdminDashboardPage() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<'reports' | 'pipeline' | 'pricing' | 'users' | 'archive'>('pipeline');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [divisionFilter, setDivisionFilter] = useState('ALL');
  const [proofFilter, setProofFilter] = useState('ALL');
  const [userSearch, setUserSearch] = useState('');
  const [ruleDrafts, setRuleDrafts] = useState<
    Record<string, { base_setup_fee: number; base_rate_per_sqcm: number; min_unit_price: number; tax_rate: number }>
  >({});
  const [toast, setToast] = useState('');

  const isAdmin = user?.role_name === 'admin' || user?.role_name === 'production_staff';

  const { data: catData } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => api.get<{ categories: ProductCategory[] }>('/categories'),
    enabled: Boolean(isAdmin),
  });

  const { data: reportsData, refetch: refetchReports } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: () =>
      api.get<{
        summary: {
          total_orders: number;
          total_revenue: number;
          pending_orders: number;
          completed_orders: number;
          unlocked_production_jobs: number;
        };
        status_breakdown: Record<string, number>;
        monthly_stats: { month: string; orders: number; revenue: number }[];
        category_performance: {
          category_id: string;
          category_name: string;
          division_code: string;
          order_count: number;
          units_produced: number;
          revenue: number;
        }[];
      }>('/admin/reports'),
    enabled: Boolean(isAdmin),
  });

  const { data: ordersData, refetch: refetchOrders } = useQuery({
    queryKey: ['admin-orders', search, stageFilter, divisionFilter, proofFilter, tab === 'archive'],
    queryFn: () =>
      api.get<{ orders: Order[] }>(
        `/admin/orders?search=${encodeURIComponent(search)}&status=${stageFilter}&division=${encodeURIComponent(
          divisionFilter
        )}&proof_status=${proofFilter}&archived=${tab === 'archive' ? 'true' : 'false'}`
      ),
    enabled: Boolean(isAdmin),
  });

  const { data: rulesData, refetch: refetchRules } = useQuery({
    queryKey: ['admin-pricing-rules'],
    queryFn: () => api.get<{ pricing_rules: PricingRule[] }>('/admin/pricing-rules'),
    enabled: Boolean(isAdmin && tab === 'pricing'),
  });

  const { data: usersData, refetch: refetchUsers } = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () => api.get<{ users: UserProfile[] }>(`/admin/users?search=${encodeURIComponent(userSearch)}`),
    enabled: Boolean(isAdmin && tab === 'users'),
  });

  if (loading) return <div className="py-20 text-center font-mono text-sm">Loading console...</div>;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-red-600">Access Denied</h1>
        <p className="mt-2 text-sm text-[#5C626B]">
          Administrator or production staff permissions are required to view the internal console.
        </p>
      </div>
    );
  }

  const advanceStage = async (orderId: string, stage: PipelineStage) => {
    setToast('');
    try {
      await api.patch(`/admin/orders/${orderId}/stage`, { stage });
      setToast(`Order moved to ${stage}.`);
      void refetchOrders();
      void refetchReports();
    } catch (err) {
      setToast((err as Error).message);
    }
  };

  const toggleArchive = async (orderId: string, archived: boolean) => {
    await api.patch(`/admin/orders/${orderId}/archive`, { archived });
    setToast(archived ? 'Order moved to archive.' : 'Order restored from archive.');
    void refetchOrders();
  };

  const createProofVersion = async (proofId: string) => {
    await api.post(`/proofs/${proofId}/version`, { notes: 'Updated pre-press proof uploaded.' });
    setToast('New proof version published to customer.');
    void refetchOrders();
  };

  const generateFiles = async (orderId: string) => {
    try {
      await api.post(`/admin/orders/${orderId}/generate-files`);
      setToast('300 DPI PDF & PNG production files generated.');
      void refetchOrders();
    } catch (err) {
      setToast((err as Error).message);
    }
  };

  const downloadProductionFile = async (fileId: string, fileName: string) => {
    const res = await fetch(`${api.baseUrl}/admin/production-files/${fileId}/download`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const savePricingRule = async (rule: PricingRule) => {
    const draft = ruleDrafts[rule.id] || {
      base_setup_fee: rule.base_setup_fee,
      base_rate_per_sqcm: rule.base_rate_per_sqcm,
      min_unit_price: rule.min_unit_price,
      tax_rate: rule.tax_rate,
    };
    try {
      await api.put(`/admin/pricing-rules/${rule.id}`, draft);
      void refetchRules();
      setToast(`Updated pricing rule: ${rule.rule_name}`);
    } catch (err) {
      setToast((err as Error).message);
    }
  };

  const updateUser = async (userId: string, patch: { is_active?: boolean; role_name?: UserRole }) => {
    await api.patch(`/admin/users/${userId}`, patch);
    void refetchUsers();
    setToast('User permissions updated.');
  };

  const summary = reportsData?.summary;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#181A1D]/15 pb-6 lg:flex-row lg:items-end">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#1E3A2F]">
            Internal Production Console
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#181A1D]">
            Admin & Production Pipeline
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'pipeline', label: 'Pipeline & Orders', icon: Activity },
            { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
            { id: 'pricing', label: 'Pricing Rules', icon: Settings },
            { id: 'users', label: 'Users', icon: Users },
            { id: 'archive', label: 'Archive', icon: Archive },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-[#1E3A2F] text-white'
                  : 'border border-[#181A1D]/15 bg-white text-[#181A1D] hover:border-[#181A1D]'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="mt-4 flex items-center gap-2 border border-[#181A1D] bg-white px-4 py-2.5 font-mono text-xs">
          <CheckCircle2 className="h-4 w-4 text-[#D95D24]" />
          {toast}
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && reportsData && (
        <div className="mt-8 space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-[#181A1D]/15 bg-white p-5">
              <div className="font-mono text-xs uppercase text-[#5C626B]">Total Revenue</div>
              <div className="mt-2 font-mono text-3xl font-bold text-[#181A1D]">
                ₹{summary?.total_revenue.toFixed(2)}
              </div>
            </div>
            <div className="border border-[#181A1D]/15 bg-white p-5">
              <div className="font-mono text-xs uppercase text-[#5C626B]">Total Orders</div>
              <div className="mt-2 font-mono text-3xl font-bold text-[#181A1D]">
                {summary?.total_orders}
              </div>
            </div>
            <div className="border border-[#181A1D]/15 bg-white p-5">
              <div className="font-mono text-xs uppercase text-[#5C626B]">Pending Jobs</div>
              <div className="mt-2 font-mono text-3xl font-bold text-[#D95D24]">
                {summary?.pending_orders}
              </div>
            </div>
            <div className="border border-[#181A1D]/15 bg-white p-5">
              <div className="font-mono text-xs uppercase text-[#5C626B]">Completed</div>
              <div className="mt-2 font-mono text-3xl font-bold text-[#1E3A2F]">
                {summary?.completed_orders}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="border border-[#181A1D]/15 bg-white p-6">
              <h2 className="font-display text-lg font-bold">Division Throughput & Revenue</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#181A1D]/15 bg-[#F5F4F0]">
                      <th className="p-3">Division</th>
                      <th className="p-3">Orders</th>
                      <th className="p-3">Units</th>
                      <th className="p-3 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportsData.category_performance.map((c) => (
                      <tr key={c.category_id} className="border-b border-[#181A1D]/10">
                        <td className="p-3 font-semibold">{c.category_name}</td>
                        <td className="p-3">{c.order_count}</td>
                        <td className="p-3">{c.units_produced}</td>
                        <td className="p-3 text-right">₹{c.revenue.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-[#181A1D]/15 bg-white p-6">
              <h2 className="font-display text-lg font-bold">Monthly Order Statistics</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#181A1D]/15 bg-[#F5F4F0]">
                      <th className="p-3">Month</th>
                      <th className="p-3">Orders</th>
                      <th className="p-3 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportsData.monthly_stats || []).map((m) => (
                      <tr key={m.month} className="border-b border-[#181A1D]/10">
                        <td className="p-3 font-semibold">{m.month}</td>
                        <td className="p-3">{m.orders}</td>
                        <td className="p-3 text-right">₹{m.revenue.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PIPELINE & ARCHIVE TABS */}
      {(tab === 'pipeline' || tab === 'archive') && (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order #, customer, product..."
                className="w-full border border-[#181A1D]/20 bg-white py-2 pl-9 pr-3 text-sm outline-none"
              />
            </div>

            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="border border-[#181A1D]/20 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="ALL">All Divisions</option>
              {(catData?.categories || []).map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={proofFilter}
              onChange={(e) => setProofFilter(e.target.value)}
              className="border border-[#181A1D]/20 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="ALL">All Proof States</option>
              <option value="pending">Pending</option>
              <option value="sent">Sent</option>
              <option value="revision_requested">Revision Requested</option>
              <option value="approved">Approved</option>
            </select>

            <div className="flex flex-wrap gap-1.5">
              {['ALL', ...STAGES].map((st) => (
                <button
                  key={st}
                  onClick={() => setStageFilter(st)}
                  className={`px-3 py-1.5 font-mono text-xs ${
                    stageFilter === st
                      ? 'bg-[#181A1D] text-white'
                      : 'border border-[#181A1D]/15 bg-white text-[#5C626B]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {(ordersData?.orders || []).map((order) => {
              const unlocked = order.production_job?.files_unlocked;
              return (
                <div key={order.id} className="border border-[#181A1D]/15 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#181A1D]/10 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-base font-bold">{order.order_number}</span>
                        <span
                          className={`flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            unlocked
                              ? 'bg-[#1E3A2F]/15 text-[#1E3A2F]'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {unlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                          {unlocked ? 'PRODUCTION READY' : 'AWAITING PROOF APPROVAL'}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-xs text-[#5C626B]">
                        {order.customer_name} ({order.customer_email}) · ₹{order.total.toFixed(2)} ·{' '}
                        {new Date(order.created_at).toLocaleDateString()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={order.status}
                        onChange={(e) => void advanceStage(order.id, e.target.value as PipelineStage)}
                        className="border border-[#181A1D] bg-[#F5F4F0] px-3 py-1.5 font-mono text-xs font-semibold"
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>

                      {order.proof && (
                        <button
                          onClick={() => void createProofVersion(order.proof!.id)}
                          className="flex items-center gap-1 border border-[#181A1D]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#F5F4F0]"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" />
                          New Proof v{order.proof.current_version + 1}
                        </button>
                      )}

                      {unlocked && (
                        <button
                          onClick={() => void generateFiles(order.id)}
                          className="bg-[#D95D24] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#BF4E1B]"
                        >
                          Generate 300 DPI Files
                        </button>
                      )}

                      {tab === 'pipeline' && order.status === 'COMPLETED' && (
                        <button
                          onClick={() => void toggleArchive(order.id, true)}
                          className="border border-[#181A1D]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#F5F4F0]"
                        >
                          Archive
                        </button>
                      )}
                      {tab === 'archive' && (
                        <button
                          onClick={() => void toggleArchive(order.id, false)}
                          className="border border-[#181A1D]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#F5F4F0]"
                        >
                          Restore
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Item Configuration, Proof Revisions & Approval Logs */}
                  <div className="mt-3 space-y-1.5 font-mono text-xs text-[#5C626B]">
                    {(order.items || []).map((item) => (
                      <div key={item.id}>
                        • {item.quantity}× {item.product_name} ({item.configuration.width_mm}×
                        {item.configuration.height_mm}mm · {item.configuration.material || 'Standard'} ·{' '}
                        {item.configuration.finish || 'Standard'})
                      </div>
                    ))}
                    {order.proof?.revisions?.map((rev) => (
                      <div key={rev.id} className="text-amber-800">
                        Revision Comment: “{rev.reason}” ({rev.status})
                      </div>
                    ))}
                    {order.proof?.approvals?.map((app) => (
                      <div key={app.id} className="text-[#1E3A2F]">
                        Approved by {app.approved_by_email} at {new Date(app.approved_at).toLocaleString()}
                      </div>
                    ))}
                  </div>

                  {/* Production Files */}
                  {order.production_files && order.production_files.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {order.production_files.map((f) => (
                        <button
                          key={f.id}
                          onClick={() => void downloadProductionFile(f.id, f.file_name)}
                          className="flex items-center gap-1.5 border border-[#1E3A2F]/30 bg-[#1E3A2F]/5 px-3 py-1.5 font-mono text-xs text-[#1E3A2F] hover:bg-[#1E3A2F] hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {f.file_format} · {f.file_name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PRICING RULES TAB */}
      {tab === 'pricing' && (
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {(rulesData?.pricing_rules || []).map((rule) => {
            const draft = ruleDrafts[rule.id] || {
              base_setup_fee: rule.base_setup_fee,
              base_rate_per_sqcm: rule.base_rate_per_sqcm,
              min_unit_price: rule.min_unit_price,
              tax_rate: rule.tax_rate,
            };
            return (
              <div key={rule.id} className="border border-[#181A1D]/15 bg-white p-5">
                <h3 className="font-display text-base font-bold">{rule.rule_name}</h3>
                <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs sm:grid-cols-4">
                  <label>
                    <span className="text-[#5C626B]">Setup (₹)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={draft.base_setup_fee}
                      onChange={(e) =>
                        setRuleDrafts((p) => ({
                          ...p,
                          [rule.id]: { ...draft, base_setup_fee: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full border border-[#181A1D]/20 px-2 py-1"
                    />
                  </label>
                  <label>
                    <span className="text-[#5C626B]">Rate/cm²</span>
                    <input
                      type="number"
                      step="0.001"
                      value={draft.base_rate_per_sqcm}
                      onChange={(e) =>
                        setRuleDrafts((p) => ({
                          ...p,
                          [rule.id]: { ...draft, base_rate_per_sqcm: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full border border-[#181A1D]/20 px-2 py-1"
                    />
                  </label>
                  <label>
                    <span className="text-[#5C626B]">Min Unit (₹)</span>
                    <input
                      type="number"
                      step="0.05"
                      value={draft.min_unit_price}
                      onChange={(e) =>
                        setRuleDrafts((p) => ({
                          ...p,
                          [rule.id]: { ...draft, min_unit_price: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full border border-[#181A1D]/20 px-2 py-1"
                    />
                  </label>
                  <label>
                    <span className="text-[#5C626B]">Tax Rate</span>
                    <input
                      type="number"
                      step="0.01"
                      value={draft.tax_rate}
                      onChange={(e) =>
                        setRuleDrafts((p) => ({
                          ...p,
                          [rule.id]: { ...draft, tax_rate: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full border border-[#181A1D]/20 px-2 py-1"
                    />
                  </label>
                </div>
                <button
                  onClick={() => void savePricingRule(rule)}
                  className="mt-3 bg-[#181A1D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#D95D24]"
                >
                  Save Pricing Rule
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <div className="mt-8 space-y-4 border border-[#181A1D]/15 bg-white p-6">
          <div className="relative max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C626B]" />
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="w-full border border-[#181A1D]/20 py-2 pl-9 pr-3 text-sm outline-none"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-[#181A1D]/15 bg-[#F5F4F0]">
                  <th className="p-3">Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Orders</th>
                  <th className="p-3">Spent</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {(usersData?.users || []).map((u) => (
                  <tr key={u.id} className="border-b border-[#181A1D]/10">
                    <td className="p-3 font-semibold">{u.full_name}</td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3">{u.order_count ?? 0}</td>
                    <td className="p-3">₹{(u.total_spent ?? 0).toFixed(2)}</td>
                    <td className="p-3">
                      <select
                        value={u.role_name}
                        onChange={(e) =>
                          void updateUser(u.id, { role_name: e.target.value as UserRole })
                        }
                        className="border border-[#181A1D]/20 px-2 py-1"
                      >
                        <option value="customer">customer</option>
                        <option value="production_staff">production_staff</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => void updateUser(u.id, { is_active: !(u.is_active ?? true) })}
                        className={`px-2.5 py-1 font-semibold ${
                          u.is_active !== false
                            ? 'bg-[#1E3A2F]/15 text-[#1E3A2F]'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.is_active !== false ? 'ACTIVE' : 'DISABLED'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
