import { useEffect, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCircle2,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Redo2,
  Save,
  ShoppingBag,
  Square,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { PriceQuote, Product, SavedDesign } from '../types';

const PX_PER_MM = 3.2;

export function DesignerPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();

  const initialProductId = searchParams.get('productId') || 'prod-tyvek-bibs';
  const [selectedProductId, setSelectedProductId] = useState(initialProductId);

  const { data: prodListData } = useQuery({
    queryKey: ['all-products-designer'],
    queryFn: () => api.get<{ products: Product[] }>('/products'),
  });

  const { data: savedDesignsData, refetch: refetchDesigns } = useQuery({
    queryKey: ['saved-designs', user?.id],
    queryFn: () => api.get<{ designs: SavedDesign[] }>('/designs'),
    enabled: Boolean(user),
  });

  const products = prodListData?.products || [];
  const product = products.find((p) => p.id === selectedProductId) || products[0];

  const [designName, setDesignName] = useState('Custom Print Layout');
  const [widthMm, setWidthMm] = useState(Number(searchParams.get('w')) || 210);
  const [heightMm, setHeightMm] = useState(Number(searchParams.get('h')) || 148);
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [zoom, setZoom] = useState(1);

  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);

  const [selectedObj, setSelectedObj] = useState<fabric.FabricObject | null>(null);
  const [layers, setLayers] = useState<{ id: string; label: string; type: string }[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Undo/Redo JSON snapshots
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const isRestoringRef = useRef(false);

  // Selected text controls
  const [fontFamily, setFontFamily] = useState('Space Grotesk');
  const [fontSize, setFontSize] = useState(28);
  const [textColor, setTextColor] = useState('#181A1D');
  const [isBold, setIsBold] = useState(false);

  useEffect(() => {
    if (product && !searchParams.get('w')) {
      setWidthMm(product.default_width_mm);
      setHeightMm(product.default_height_mm);
    }
  }, [product?.id]);

  const canvasW = Math.round(widthMm * PX_PER_MM);
  const canvasH = Math.round(heightMm * PX_PER_MM);
  const bleedPx = Math.round((product?.bleed_mm ?? 3) * PX_PER_MM);
  const safePx = Math.round((product?.safe_margin_mm ?? 5) * PX_PER_MM);

  const pushHistory = (canvas: fabric.Canvas) => {
    if (isRestoringRef.current) return;
    const json = JSON.stringify(canvas.toJSON());
    const next = historyRef.current.slice(0, historyIdxRef.current + 1);
    next.push(json);
    historyRef.current = next.slice(-30);
    historyIdxRef.current = historyRef.current.length - 1;
  };

  const syncLayersAndValidate = (canvas: fabric.Canvas) => {
    const objs = canvas.getObjects();
    const nextLayers = objs.map((o, idx) => ({
      id: `${idx}`,
      type: o.type || 'object',
      label:
        (o as fabric.IText).text?.slice(0, 18) ||
        `${o.type?.toUpperCase() || 'Layer'} #${idx + 1}`,
    }));
    setLayers(nextLayers);

    // Print-area boundary validation: ensure all objects stay within printable safe/trim bounds
    const errs: string[] = [];
    objs.forEach((o, idx) => {
      const rect = o.getBoundingRect();
      if (
        rect.left < safePx - 2 ||
        rect.top < safePx - 2 ||
        rect.left + rect.width > canvasW - safePx + 2 ||
        rect.top + rect.height > canvasH - safePx + 2
      ) {
        errs.push(`Element "${nextLayers[idx].label}" extends outside the printable safe zone.`);
      }
    });
    setValidationErrors(errs);
  };

  // Initialize Fabric.js canvas
  useEffect(() => {
    if (!canvasElRef.current) return;

    const canvas = new fabric.Canvas(canvasElRef.current, {
      width: canvasW,
      height: canvasH,
      backgroundColor: bgColor,
      preserveObjectStacking: true,
    });
    fabricRef.current = canvas;

    // Seed initial centered sample text inside the printable safe zone
    const title = new fabric.IText('DIGITAL HEROES', {
      left: canvasW / 2,
      top: canvasH / 2,
      originX: 'center',
      originY: 'center',
      textAlign: 'center',
      fontFamily: 'Space Grotesk',
      fontSize: Math.min(32, Math.max(16, Math.round(canvasW * 0.06))),
      fontWeight: 'bold',
      fill: '#181A1D',
    });
    canvas.add(title);
    canvas.setActiveObject(title);
    pushHistory(canvas);
    syncLayersAndValidate(canvas);

    const onSelect = () => {
      const active = canvas.getActiveObject() || null;
      setSelectedObj(active);
      if (active && (active.type === 'i-text' || active.type === 'textbox')) {
        const t = active as fabric.IText;
        setFontFamily(t.fontFamily || 'Space Grotesk');
        setFontSize(t.fontSize || 28);
        setTextColor(String(t.fill || '#181A1D'));
        setIsBold(t.fontWeight === 'bold');
      }
    };

    const onModified = () => {
      pushHistory(canvas);
      syncLayersAndValidate(canvas);
    };

    canvas.on('selection:created', onSelect);
    canvas.on('selection:updated', onSelect);
    canvas.on('selection:cleared', () => setSelectedObj(null));
    canvas.on('object:modified', onModified);
    canvas.on('object:added', () => syncLayersAndValidate(canvas));
    canvas.on('object:removed', () => syncLayersAndValidate(canvas));

    return () => {
      canvas.dispose();
      fabricRef.current = null;
    };
  }, [canvasW, canvasH]);

  useEffect(() => {
    if (fabricRef.current) {
      fabricRef.current.backgroundColor = bgColor;
      fabricRef.current.renderAll();
    }
  }, [bgColor]);

  const addText = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const text = new fabric.IText('Edit Text', {
      left: canvasW / 2,
      top: canvasH / 2,
      originX: 'center',
      originY: 'center',
      textAlign: 'center',
      fontFamily,
      fontSize: 28,
      fill: '#181A1D',
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    pushHistory(canvas);
  };

  const addRect = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const rect = new fabric.Rect({
      left: canvasW / 2,
      top: canvasH / 2,
      originX: 'center',
      originY: 'center',
      width: 110,
      height: 60,
      fill: '#D95D24',
    });
    canvas.add(rect);
    canvas.setActiveObject(rect);
    pushHistory(canvas);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const canvas = fabricRef.current;
    if (!file || !canvas) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const img = await fabric.FabricImage.fromURL(dataUrl);
      const maxW = (canvasW - safePx * 2) * 0.6;
      if (img.width && img.width > maxW) {
        img.scaleToWidth(maxW);
      }
      img.set({
        left: canvasW / 2,
        top: canvasH / 2,
        originX: 'center',
        originY: 'center',
      });
      canvas.add(img);
      canvas.setActiveObject(img);
      pushHistory(canvas);
    };
    reader.readAsDataURL(file);
  };

  const updateSelectedText = (patch: Partial<fabric.IText>) => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj || (obj.type !== 'i-text' && obj.type !== 'textbox')) return;
    obj.set(patch);
    canvas.renderAll();
    pushHistory(canvas);
    syncLayersAndValidate(canvas);
  };

  const deleteSelected = () => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    canvas.remove(obj);
    canvas.discardActiveObject();
    canvas.renderAll();
    pushHistory(canvas);
  };

  const duplicateSelected = async () => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    const cloned = await obj.clone();
    cloned.set({ left: (obj.left || 0) + 15, top: (obj.top || 0) + 15 });
    canvas.add(cloned);
    canvas.setActiveObject(cloned);
    pushHistory(canvas);
  };

  const undo = async () => {
    const canvas = fabricRef.current;
    if (!canvas || historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    isRestoringRef.current = true;
    await canvas.loadFromJSON(JSON.parse(historyRef.current[historyIdxRef.current]));
    canvas.renderAll();
    isRestoringRef.current = false;
    syncLayersAndValidate(canvas);
  };

  const redo = async () => {
    const canvas = fabricRef.current;
    if (!canvas || historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    isRestoringRef.current = true;
    await canvas.loadFromJSON(JSON.parse(historyRef.current[historyIdxRef.current]));
    canvas.renderAll();
    isRestoringRef.current = false;
    syncLayersAndValidate(canvas);
  };

  const exportPreviewPng = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL({ format: 'png', multiplier: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${designName.replace(/\s+/g, '_')}_preview.png`;
    a.click();
  };

  const saveDesign = async (): Promise<SavedDesign | null> => {
    const canvas = fabricRef.current;
    if (!canvas || !product) return null;
    if (!user) {
      setStatusMsg('Please sign in to save designs to your account.');
      return null;
    }
    if (validationErrors.length > 0) {
      setStatusMsg('Cannot save: fix elements outside the printable safe zone first.');
      return null;
    }

    setSaving(true);
    setStatusMsg('');
    try {
      const preview_data_url = canvas.toDataURL({ format: 'png', multiplier: 1 });
      const res = await api.post<{ design: SavedDesign }>('/designs', {
        product_id: product.id,
        name: designName,
        width_mm: widthMm,
        height_mm: heightMm,
        background_color: bgColor,
        canvas_json: {
          ...canvas.toJSON(),
          width: canvasW,
          height: canvasH,
        },
        preview_data_url,
        is_valid: true,
        validation_errors: [],
      });
      setStatusMsg('Design saved to your account!');
      void refetchDesigns();
      return res.design;
    } catch (err) {
      setStatusMsg((err as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const loadSavedDesign = async (d: SavedDesign) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setDesignName(d.name);
    setBgColor(d.background_color);
    isRestoringRef.current = true;
    await canvas.loadFromJSON(d.canvas_json);
    canvas.renderAll();
    isRestoringRef.current = false;
    syncLayersAndValidate(canvas);
    setStatusMsg(`Loaded "${d.name}"`);
  };

  const addDesignedJobToCart = async () => {
    if (!product || validationErrors.length > 0) return;
    const saved = await saveDesign();
    const quote = await api.post<PriceQuote>('/pricing/calculate', {
      product_id: product.id,
      width_mm: widthMm,
      height_mm: heightMm,
      quantity: Math.max(product.min_quantity, 50),
      selected_option_ids: [],
    });

    addItem({
      product,
      quantity: Math.max(product.min_quantity, 50),
      quote,
      design_id: saved?.id || null,
      design_name: designName,
      design_preview_url: fabricRef.current?.toDataURL({ format: 'png', multiplier: 0.5 }),
      configuration: {
        width_mm: widthMm,
        height_mm: heightMm,
        orientation: widthMm >= heightMm ? 'landscape' : 'portrait',
        selected_option_ids: [],
      },
    });
    navigate('/cart');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Toolbar */}
      <div className="flex flex-col justify-between gap-4 border border-[#181A1D]/15 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="border border-[#181A1D]/20 bg-[#F5F4F0] px-3 py-2 text-sm font-medium outline-none"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.default_width_mm}×{p.default_height_mm}mm)
              </option>
            ))}
          </select>
          <input
            type="text"
            value={designName}
            onChange={(e) => setDesignName(e.target.value)}
            className="border border-[#181A1D]/20 px-3 py-2 text-sm outline-none focus:border-[#D95D24]"
            placeholder="Design Name"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={undo} className="border border-[#181A1D]/20 p-2 hover:bg-[#F5F4F0]" title="Undo">
            <Undo2 className="h-4 w-4" />
          </button>
          <button onClick={redo} className="border border-[#181A1D]/20 p-2 hover:bg-[#F5F4F0]" title="Redo">
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(1))))}
            className="border border-[#181A1D]/20 p-2 hover:bg-[#F5F4F0]"
            title="Zoom Out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono text-xs">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(1))))}
            className="border border-[#181A1D]/20 p-2 hover:bg-[#F5F4F0]"
            title="Zoom In"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            onClick={exportPreviewPng}
            className="flex items-center gap-1.5 border border-[#181A1D]/20 px-3 py-2 text-xs font-semibold hover:bg-[#F5F4F0]"
          >
            <Download className="h-3.5 w-3.5" />
            Export PNG
          </button>
          <button
            onClick={() => void saveDesign()}
            disabled={saving || validationErrors.length > 0}
            className="flex items-center gap-1.5 bg-[#181A1D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#26292E] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Design'}
          </button>
          <button
            onClick={() => void addDesignedJobToCart()}
            disabled={validationErrors.length > 0}
            className="flex items-center gap-1.5 bg-[#D95D24] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BF4E1B] disabled:opacity-50"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Approve & Add to Cart
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="mt-3 border border-[#181A1D]/20 bg-white px-4 py-2.5 text-sm text-[#181A1D]">
          {statusMsg}
        </div>
      )}

      {validationErrors.length > 0 ? (
        <div className="mt-3 flex items-start gap-2.5 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Print-Area Violation:</strong> {validationErrors[0]} Move or resize the element
            inside the green safe zone to unlock saving and checkout.
          </div>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2 border border-[#1E3A2F]/30 bg-[#1E3A2F]/5 px-4 py-2 text-xs font-mono text-[#1E3A2F]">
          <CheckCircle2 className="h-4 w-4" />
          PRINT-AREA CHECK PASSED · {widthMm}×{heightMm}mm · {product?.bleed_mm ?? 3}mm BLEED · {product?.safe_margin_mm ?? 5}mm SAFE ZONE
        </div>
      )}

      {/* Main Editor Grid */}
      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-4 border border-[#181A1D]/15 bg-white p-4 lg:col-span-3">
          <div>
            <h3 className="font-mono text-xs font-semibold uppercase text-[#5C626B]">Add Elements</h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={addText}
                className="flex items-center justify-center gap-1.5 border border-[#181A1D]/20 py-2 text-xs font-semibold hover:bg-[#F5F4F0]"
              >
                <Type className="h-3.5 w-3.5" /> Text
              </button>
              <button
                onClick={addRect}
                className="flex items-center justify-center gap-1.5 border border-[#181A1D]/20 py-2 text-xs font-semibold hover:bg-[#F5F4F0]"
              >
                <Square className="h-3.5 w-3.5" /> Shape
              </button>
              <label className="col-span-2 flex cursor-pointer items-center justify-center gap-1.5 border border-[#181A1D]/20 py-2 text-xs font-semibold hover:bg-[#F5F4F0]">
                <ImagePlus className="h-3.5 w-3.5" /> Upload Image / Logo
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div>
            <h3 className="font-mono text-xs font-semibold uppercase text-[#5C626B]">Background</h3>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="h-8 w-10 cursor-pointer border border-[#181A1D]/20"
              />
              <span className="font-mono text-xs">{bgColor}</span>
            </div>
          </div>

          {selectedObj && (
            <div className="space-y-3 border-t border-[#181A1D]/10 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-semibold uppercase text-[#5C626B]">
                  Selected Element
                </h3>
                <div className="flex gap-1">
                  <button
                    onClick={() => void duplicateSelected()}
                    className="border border-[#181A1D]/20 p-1.5 hover:bg-[#F5F4F0]"
                    title="Duplicate"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={deleteSelected}
                    className="border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(selectedObj.type === 'i-text' || selectedObj.type === 'textbox') && (
                <div className="space-y-2.5">
                  <select
                    value={fontFamily}
                    onChange={(e) => {
                      setFontFamily(e.target.value);
                      updateSelectedText({ fontFamily: e.target.value });
                    }}
                    className="w-full border border-[#181A1D]/20 px-2 py-1.5 text-xs"
                  >
                    <option value="Space Grotesk">Space Grotesk</option>
                    <option value="Inter">Inter</option>
                    <option value="JetBrains Mono">JetBrains Mono</option>
                    <option value="Arial">Arial</option>
                  </select>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={8}
                      max={120}
                      value={fontSize}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setFontSize(v);
                        updateSelectedText({ fontSize: v });
                      }}
                      className="w-20 border border-[#181A1D]/20 px-2 py-1 text-xs font-mono"
                    />
                    <button
                      onClick={() => {
                        const next = !isBold;
                        setIsBold(next);
                        updateSelectedText({ fontWeight: next ? 'bold' : 'normal' });
                      }}
                      className={`border p-1.5 ${isBold ? 'bg-[#181A1D] text-white' : 'border-[#181A1D]/20'}`}
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => {
                        setTextColor(e.target.value);
                        updateSelectedText({ fill: e.target.value });
                      }}
                      className="h-7 w-8 cursor-pointer border border-[#181A1D]/20"
                    />
                  </div>

                  <div className="flex gap-1">
                    <button
                      onClick={() => updateSelectedText({ textAlign: 'left' })}
                      className="border border-[#181A1D]/20 p-1.5 hover:bg-[#F5F4F0]"
                    >
                      <AlignLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => updateSelectedText({ textAlign: 'center' })}
                      className="border border-[#181A1D]/20 p-1.5 hover:bg-[#F5F4F0]"
                    >
                      <AlignCenter className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => updateSelectedText({ textAlign: 'right' })}
                      className="border border-[#181A1D]/20 p-1.5 hover:bg-[#F5F4F0]"
                    >
                      <AlignRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Layers */}
          <div className="border-t border-[#181A1D]/10 pt-4">
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-[#5C626B]">
              <Layers className="h-3.5 w-3.5" /> Layers ({layers.length})
            </div>
            <div className="mt-2 space-y-1">
              {layers.map((l, idx) => (
                <button
                  key={l.id}
                  onClick={() => {
                    const obj = fabricRef.current?.getObjects()[idx];
                    if (obj) {
                      fabricRef.current?.setActiveObject(obj);
                      fabricRef.current?.renderAll();
                    }
                  }}
                  className="block w-full truncate border border-[#181A1D]/10 px-2.5 py-1.5 text-left font-mono text-[11px] hover:bg-[#F5F4F0]"
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Saved Designs */}
          {savedDesignsData?.designs && savedDesignsData.designs.length > 0 && (
            <div className="border-t border-[#181A1D]/10 pt-4">
              <h3 className="font-mono text-xs font-semibold uppercase text-[#5C626B]">
                Load Saved Design
              </h3>
              <div className="mt-2 space-y-1.5">
                {savedDesignsData.designs.slice(0, 5).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => void loadSavedDesign(d)}
                    className="block w-full truncate border border-[#181A1D]/15 bg-[#F5F4F0] px-2.5 py-1.5 text-left text-xs hover:border-[#181A1D]"
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Center Canvas Workspace */}
        <div className="flex flex-col items-center justify-center overflow-auto border border-[#181A1D]/15 bg-[#EAE8E1] p-6 lg:col-span-9">
          <div
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            className="relative bg-white shadow-lg transition-transform"
          >
            {/* Bleed indicator border */}
            <div
              style={{
                inset: `-${bleedPx}px`,
              }}
              className="pointer-events-none absolute border border-dashed border-[#D95D24]/70"
            />
            <canvas ref={canvasElRef} />
            {/* Safe margin guide */}
            <div
              style={{
                left: `${safePx}px`,
                top: `${safePx}px`,
                right: `${safePx}px`,
                bottom: `${safePx}px`,
              }}
              className="pointer-events-none absolute border border-dashed border-emerald-600/60"
            />
          </div>

          <div className="mt-6 flex flex-wrap gap-6 font-mono text-[11px] text-[#5C626B]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 border border-dashed border-[#D95D24]" />
              Bleed ({product?.bleed_mm ?? 3}mm)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 border border-[#181A1D]" />
              Trim ({widthMm}×{heightMm}mm)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 border border-dashed border-emerald-600" />
              Safe Printable Zone
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
