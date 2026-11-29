import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import archiver from 'archiver';
import { env } from '../config/env.js';
import { CsvMergeJob, CsvMergeResult, PlaceholderRule, Product, ProductTemplate } from '../types/index.js';
import { buildOrderOutputDir } from './printFileGenerator.js';

const MM_TO_PT = 2.83464567;
const MM_TO_PX = 11.8110236; // 300 DPI output

export interface CsvMergeInput {
  jobId: string;
  customerId: string;
  orderNumber?: string;
  product: Product;
  template: ProductTemplate;
  csvBuffer: Buffer;
  sourceCsvName: string;
  columnMapping: Record<string, string>; // placeholderKey -> csvColumnName
}

/**
 * Computes optimal font size (shrink-to-fit) and horizontal tracking
 * so variable-data text always fits inside its defined placeholder box.
 */
export function fitTextToBox(
  text: string,
  boxWidthPt: number,
  minFontSize: number,
  maxFontSize: number,
  baseTracking: number
): { fontSize: number; tracking: number } {
  let fontSize = maxFontSize;
  const approxCharWidthFactor = 0.58; // Average proportional glyph width

  while (fontSize > minFontSize) {
    const estimatedWidth = text.length * (fontSize * approxCharWidthFactor + baseTracking);
    if (estimatedWidth <= boxWidthPt) {
      return { fontSize, tracking: baseTracking };
    }
    fontSize -= 1;
  }

  // If still slightly wide at minFontSize, tighten tracking down to -0.5
  let tracking = baseTracking;
  while (tracking > -0.5) {
    const estimatedWidth = text.length * (minFontSize * approxCharWidthFactor + tracking);
    if (estimatedWidth <= boxWidthPt) {
      return { fontSize: minFontSize, tracking };
    }
    tracking -= 0.25;
  }

  return { fontSize: minFontSize, tracking };
}

export async function processCsvMergeJob(input: CsvMergeInput): Promise<CsvMergeJob> {
  const { jobId, customerId, orderNumber, product, template, csvBuffer, sourceCsvName, columnMapping } = input;
  const jobDir = orderNumber
    ? path.join(buildOrderOutputDir(orderNumber, product.sku_prefix || product.slug), 'csv_merge')
    : path.join(env.printStorageDir, 'csv-merge', jobId);
  fs.mkdirSync(jobDir, { recursive: true });

  let records: Record<string, string>[] = [];
  try {
    records = parse(csvBuffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];
  } catch (err) {
    throw new Error(`Invalid CSV format: ${(err as Error).message}`);
  }

  if (records.length === 0) {
    throw new Error('CSV file contains no data rows.');
  }

  const results: CsvMergeResult[] = [];
  const seenPrimaryValues = new Set<string>();
  let processedRows = 0;
  let failedRows = 0;

  const trimW = template.width_mm || product.default_width_mm;
  const trimH = template.height_mm || product.default_height_mm;
  const bleedMm = template.bleed_mm ?? product.bleed_mm ?? 3;
  const totalW = trimW + bleedMm * 2;
  const totalH = trimH + bleedMm * 2;
  const bg = (template.template_data?.background as string) || '#FFFFFF';
  const accent = (template.template_data?.accentBarColor as string) || '#D95D24';

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const rowNumber = i + 1;

    try {
      // Validate mapped columns exist and are non-empty for primary placeholder
      const primaryPlaceholder = template.placeholders[0];
      const primaryCol = primaryPlaceholder ? columnMapping[primaryPlaceholder.key] || primaryPlaceholder.key : '';
      const primaryVal = primaryCol ? row[primaryCol] : Object.values(row)[0];

      if (!primaryVal || String(primaryVal).trim() === '') {
        throw new Error(`Missing required value for "${primaryCol || 'primary field'}" on row ${rowNumber}`);
      }

      const normalizedKey = String(primaryVal).trim().toLowerCase();
      if (seenPrimaryValues.has(normalizedKey)) {
        throw new Error(`Duplicate record "${primaryVal}" detected on row ${rowNumber}`);
      }
      seenPrimaryValues.add(normalizedKey);

      const safeFileTag = String(primaryVal).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
      const pdfFile = `row_${String(rowNumber).padStart(4, '0')}_${safeFileTag}.pdf`;
      const pngFile = `row_${String(rowNumber).padStart(4, '0')}_${safeFileTag}.png`;
      const pdfPath = path.join(jobDir, pdfFile);
      const pngPath = path.join(jobDir, pngFile);

      await renderRowPdf(pdfPath, totalW, totalH, bleedMm, bg, accent, template.placeholders, columnMapping, row);
      await renderRowPng(pngPath, totalW, totalH, bleedMm, bg, accent, template.placeholders, columnMapping, row);

      processedRows++;
      results.push({
        id: `cmr-${jobId}-${rowNumber}`,
        job_id: jobId,
        row_index: rowNumber,
        row_data: row,
        status: 'success',
        output_pdf_path: pdfPath,
        output_png_path: pngPath,
      });
    } catch (err) {
      failedRows++;
      results.push({
        id: `cmr-${jobId}-${rowNumber}`,
        job_id: jobId,
        row_index: rowNumber,
        row_data: row,
        status: 'failed',
        error_message: (err as Error).message,
      });
    }
  }

  // Create ZIP archive of all generated PDFs & PNGs
  const zipPath = path.join(jobDir, `${jobId}_merged_artwork.zip`);
  await new Promise<void>((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    for (const r of results) {
      if (r.status === 'success') {
        if (r.output_pdf_path && fs.existsSync(r.output_pdf_path)) {
          archive.file(r.output_pdf_path, { name: `pdf/${path.basename(r.output_pdf_path)}` });
        }
        if (r.output_png_path && fs.existsSync(r.output_png_path)) {
          archive.file(r.output_png_path, { name: `png/${path.basename(r.output_png_path)}` });
        }
      }
    }

    archive.finalize();
  });

  return {
    id: jobId,
    customer_id: customerId,
    product_id: product.id,
    source_csv_name: sourceCsvName,
    column_mapping: columnMapping,
    total_rows: records.length,
    processed_rows: processedRows,
    failed_rows: failedRows,
    status: 'completed',
    zip_storage_path: zipPath,
    results,
    created_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
  };
}

async function renderRowPdf(
  pdfPath: string,
  totalW: number,
  totalH: number,
  bleedMm: number,
  bg: string,
  accent: string,
  placeholders: PlaceholderRule[],
  columnMapping: Record<string, string>,
  row: Record<string, string>
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({
      size: [totalW * MM_TO_PT, totalH * MM_TO_PT],
      margin: 0,
    });
    const stream = fs.createWriteStream(pdfPath);
    doc.pipe(stream);

    // Background + top accent header bar
    doc.rect(0, 0, totalW * MM_TO_PT, totalH * MM_TO_PT).fill(bg);
    doc.rect(0, 0, totalW * MM_TO_PT, (bleedMm + 16) * MM_TO_PT).fill(accent);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('DIGITAL HEROES · OFFICIAL EVENT SERIES', (bleedMm + 12) * MM_TO_PT, (bleedMm + 5) * MM_TO_PT);

    for (const ph of placeholders) {
      const colName = columnMapping[ph.key] || ph.key;
      const value = row[colName] ?? ph.default_text ?? '';
      const boxWPt = ph.width_mm * MM_TO_PT;
      const fitted = fitTextToBox(value, boxWPt, ph.min_font_size, ph.max_font_size, ph.tracking);

      doc
        .fillColor(ph.color || '#111315')
        .font(ph.font_family.includes('Bold') ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(fitted.fontSize)
        .text(value, (bleedMm + ph.x_mm) * MM_TO_PT, (bleedMm + ph.y_mm) * MM_TO_PT, {
          width: boxWPt,
          align: ph.align,
          characterSpacing: fitted.tracking,
        });
    }

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

async function renderRowPng(
  pngPath: string,
  totalW: number,
  totalH: number,
  bleedMm: number,
  bg: string,
  accent: string,
  placeholders: PlaceholderRule[],
  columnMapping: Record<string, string>,
  row: Record<string, string>
): Promise<void> {
  const pxW = Math.round(totalW * MM_TO_PX);
  const pxH = Math.round(totalH * MM_TO_PX);

  const texts = placeholders.map((ph) => {
    const colName = columnMapping[ph.key] || ph.key;
    const value = row[colName] ?? ph.default_text ?? '';
    const boxWPt = ph.width_mm * MM_TO_PT;
    const fitted = fitTextToBox(value, boxWPt, ph.min_font_size, ph.max_font_size, ph.tracking);
    const fontPx = fitted.fontSize * (MM_TO_PX / MM_TO_PT);
    const x =
      ph.align === 'center'
        ? (bleedMm + ph.x_mm + ph.width_mm / 2) * MM_TO_PX
        : ph.align === 'right'
        ? (bleedMm + ph.x_mm + ph.width_mm) * MM_TO_PX
        : (bleedMm + ph.x_mm) * MM_TO_PX;
    const anchor = ph.align === 'center' ? 'middle' : ph.align === 'right' ? 'end' : 'start';
    const y = (bleedMm + ph.y_mm) * MM_TO_PX + fontPx;

    return `<text x="${x}" y="${y}" text-anchor="${anchor}" letter-spacing="${fitted.tracking}" font-family="Arial, Helvetica, sans-serif" font-size="${fontPx}" font-weight="${
      ph.font_family.includes('Bold') ? 'bold' : 'normal'
    }" fill="${ph.color}">${escapeXml(value)}</text>`;
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" height="${pxH}">
    <rect width="100%" height="100%" fill="${bg}" />
    <rect width="100%" height="${(bleedMm + 16) * MM_TO_PX}" fill="${accent}" />
    <text x="${(bleedMm + 12) * MM_TO_PX}" y="${(bleedMm + 10) * MM_TO_PX}" font-family="Arial, Helvetica, sans-serif" font-size="${10 * (MM_TO_PX / MM_TO_PT)}" font-weight="bold" fill="#FFFFFF">DIGITAL HEROES · OFFICIAL EVENT SERIES</text>
    ${texts.join('\n')}
  </svg>`;

  await sharp(Buffer.from(svg)).png().toFile(pngPath);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
