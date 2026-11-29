import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Play, ShoppingBag, Upload } from 'lucide-react';
import { api, getAuthToken } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { PriceQuote, Product, ProductTemplate } from '../types';

const SAMPLE_CSV = `number,name,category
101,John,Senior
102,David,Junior
103,Alex,Senior
104,Sarah,Elite
105,Extremely Long Competitor Name Test,Masters`;

interface PreviewData {
  fileName: string;
  totalRows: number;
  columns: string[];
  sampleRows: Record<string, string>[];
}

interface MergeJobResult {
  job: {
    id: string;
    total_rows: number;
    processed_rows: number;
    failed_rows: number;
    zip_download_url: string;
    results: {
      row_index: number;
      row_data: Record<string, string>;
      status: 'success' | 'failed';
      error_message?: string;
    }[];
  };
}

export function CsvMergePage() {
  const { user } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();

  const { data: prodData } = useQuery({
    queryKey: ['csv-products'],
    queryFn: () => api.get<{ products: Product[] }>('/products'),
  });

  const csvProducts = (prodData?.products || []).filter((p) => p.supports_csv_merge);
  const [selectedProductId, setSelectedProductId] = useState('prod-tyvek-bibs');

  const { data: tplData } = useQuery({
    queryKey: ['csv-templates', selectedProductId],
    queryFn: () => api.get<{ templates: ProductTemplate[] }>(`/templates?product_id=${selectedProductId}`),
  });

  const templates = tplData?.templates || [];
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({
    number: 'number',
    name: 'name',
    category: 'category',
  });
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [jobResult, setJobResult] = useState<MergeJobResult['job'] | null>(null);
  const [error, setError] = useState('');

  const handleFileSelected = async (file: File) => {
    setError('');
    setJobResult(null);
    setCsvFile(file);

    if (!user) {
      setError('Please sign in first to run server-side CSV variable-data merge.');
      return;
    }

    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await api.post<PreviewData>('/csv-merge/preview', fd);
      setPreview(res);
      setMapping({
        number: res.columns[0] || 'number',
        name: res.columns[1] || 'name',
        category: res.columns[2] || 'category',
      });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const loadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' });
    const file = new File([blob], 'sample_race_bibs.csv', { type: 'text/csv' });
    void handleFileSelected(file);
  };

  const runMerge = async () => {
    if (!csvFile) return;
    setRunning(true);
    setProgressPct(25);
    setError('');
    const timer = setInterval(() => {
      setProgressPct((p) => (p < 85 ? p + 12 : p));
    }, 250);

    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      fd.append('product_id', selectedProductId);
      if (selectedTemplateId) fd.append('template_id', selectedTemplateId);
      fd.append('column_mapping', JSON.stringify(mapping));
      const res = await api.post<MergeJobResult>('/csv-merge/execute', fd);
      setProgressPct(100);
      setJobResult(res.job);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      clearInterval(timer);
      setRunning(false);
    }
  };

  const downloadZip = async () => {
    if (!jobResult) return;
    const res = await fetch(`${api.baseUrl}/csv-merge/${jobResult.id}/download`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${jobResult.id}_merged_artwork.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addMergedBatchToCart = async () => {
    const product = csvProducts.find((p) => p.id === selectedProductId);
    if (!product || !jobResult) return;
    const qty = Math.max(product.min_quantity, jobResult.processed_rows);
    const quote = await api.post<PriceQuote>('/pricing/calculate', {
      product_id: product.id,
      width_mm: product.default_width_mm,
      height_mm: product.default_height_mm,
      quantity: qty,
      selected_option_ids: [],
    });

    addItem({
      product,
      quantity: qty,
      quote,
      design_name: `CSV Merge Batch (${jobResult.processed_rows} rows · ${jobResult.id})`,
      configuration: {
        width_mm: product.default_width_mm,
        height_mm: product.default_height_mm,
        orientation: 'landscape',
        selected_option_ids: [],
        custom_notes: `CSV Merge Job ID: ${jobResult.id}`,
      },
    });
    navigate('/cart');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <span className="font-mono text-xs uppercase tracking-widest text-[#D95D24]">
        Server-Side Variable-Data Engine
      </span>
      <h1 className="mt-2 font-display text-3xl font-bold text-[#181A1D]">
        CSV Variable-Data Merge & Batch Output
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-[#5C626B]">
        Upload participant or asset CSV data, map columns to placeholders with automatic
        shrink-to-fit text rules, and generate one 300 DPI PDF & PNG per row in a ZIP archive.
      </p>

      {error && (
        <div className="mt-6 flex items-center gap-2 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-12">
        <div className="space-y-5 border border-[#181A1D]/15 bg-white p-6 md:col-span-5">
          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">
              1. Target Print Product
            </label>
            <select
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setSelectedTemplateId('');
              }}
              className="mt-2 w-full border border-[#181A1D]/20 bg-[#F5F4F0] px-3 py-2.5 text-sm outline-none"
            >
              {csvProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {templates.length > 0 && (
            <div>
              <label className="block font-mono text-xs uppercase text-[#5C626B]">
                Design Template
              </label>
              <select
                value={selectedTemplateId || templates[0]?.id || ''}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="mt-2 w-full border border-[#181A1D]/20 bg-[#F5F4F0] px-3 py-2.5 text-sm outline-none"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.width_mm}×{t.height_mm}mm)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-mono text-xs uppercase text-[#5C626B]">
              2. Upload CSV Data
            </label>
            <div className="mt-2 flex flex-col gap-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 border border-dashed border-[#181A1D]/30 bg-[#F5F4F0] py-6 text-sm font-medium hover:border-[#D95D24]">
                <Upload className="h-4 w-4 text-[#D95D24]" />
                {csvFile ? csvFile.name : 'Choose .CSV File'}
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileSelected(f);
                  }}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={loadSampleCsv}
                className="text-left font-mono text-xs text-[#D95D24] hover:underline"
              >
                Load sample race CSV (5 rows: number, name, category)
              </button>
            </div>
          </div>

          {preview && (
            <div className="space-y-3 border-t border-[#181A1D]/10 pt-4">
              <label className="block font-mono text-xs uppercase text-[#5C626B]">
                3. Placeholder Column Mapping
              </label>
              {(['number', 'name', 'category'] as const).map((ph) => (
                <div key={ph} className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-semibold uppercase">{`{{${ph}}}`}</span>
                  <select
                    value={mapping[ph] || ''}
                    onChange={(e) => setMapping({ ...mapping, [ph]: e.target.value })}
                    className="w-44 border border-[#181A1D]/20 px-2.5 py-1.5 text-xs"
                  >
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              ))}

              {running && (
                <div className="pt-2">
                  <div className="h-2 w-full bg-[#EAE8E1]">
                    <div
                      className="h-2 bg-[#D95D24] transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#5C626B]">
                    Server-side processing... {progressPct}%
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => void runMerge()}
                disabled={running}
                className="mt-4 flex w-full items-center justify-center gap-2 bg-[#D95D24] py-3 text-sm font-semibold text-white hover:bg-[#BF4E1B] disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {running ? 'Generating 300 DPI PDFs & PNGs...' : `Generate ${preview.totalRows} Print Files`}
              </button>
            </div>
          )}
        </div>

        {/* Right: Preview & Results */}
        <div className="space-y-6 border border-[#181A1D]/15 bg-white p-6 md:col-span-7">
          {!preview && !jobResult && (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center text-[#5C626B]">
              <FileSpreadsheet className="h-10 w-10 text-[#181A1D]/30" />
              <p className="mt-3 text-sm">
                Upload a CSV or load the sample dataset to preview rows and run batch generation.
              </p>
            </div>
          )}

          {preview && !jobResult && (
            <div>
              <h3 className="font-display text-lg font-bold">
                CSV Preview ({preview.totalRows} rows detected)
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#181A1D]/15 bg-[#F5F4F0]">
                      {preview.columns.map((col) => (
                        <th key={col} className="p-2.5 font-semibold">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.sampleRows.map((row, idx) => (
                      <tr key={idx} className="border-b border-[#181A1D]/10">
                        {preview.columns.map((col) => (
                          <td key={col} className="p-2.5">{row[col]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {jobResult && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#181A1D]/10 pb-4">
                <div>
                  <div className="flex items-center gap-2 font-display text-xl font-bold text-[#1E3A2F]">
                    <CheckCircle2 className="h-5 w-5" />
                    Batch Merge Complete
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#5C626B]">
                    Total: {jobResult.total_rows} · Succeeded: {jobResult.processed_rows} · Failed: {jobResult.failed_rows}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => void downloadZip()}
                    className="flex items-center gap-2 bg-[#181A1D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#D95D24]"
                  >
                    <Download className="h-4 w-4" />
                    Download ZIP ({jobResult.processed_rows * 2} files)
                  </button>
                  <button
                    onClick={() => void addMergedBatchToCart()}
                    className="flex items-center gap-2 bg-[#1E3A2F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#162C23]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Order {jobResult.processed_rows} Units
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#181A1D]/15 bg-[#F5F4F0]">
                      <th className="p-2">Row</th>
                      <th className="p-2">Data</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobResult.results.map((r) => (
                      <tr key={r.row_index} className="border-b border-[#181A1D]/10">
                        <td className="p-2">#{r.row_index}</td>
                        <td className="p-2">{JSON.stringify(r.row_data)}</td>
                        <td className="p-2">
                          {r.status === 'success' ? (
                            <span className="text-[#1E3A2F]">PDF + PNG Ready</span>
                          ) : (
                            <span className="text-red-600">{r.error_message}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
