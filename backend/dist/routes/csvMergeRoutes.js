import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { v4 as uuid } from 'uuid';
import { store } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { processCsvMergeJob } from '../services/csvMergeService.js';
const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ext = file.originalname.toLowerCase().endsWith('.csv');
        if (ext || file.mimetype === 'text/csv' || file.mimetype === 'application/vnd.ms-excel' || file.mimetype === 'text/plain') {
            cb(null, true);
        }
        else {
            cb(new Error('Unsupported file type. Only .csv files are allowed.'));
        }
    },
});
router.post('/preview', requireAuth, upload.single('file'), (req, res) => {
    if (!req.file) {
        res.status(400).json({ error: 'CSV file is required' });
        return;
    }
    try {
        const records = parse(req.file.buffer, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
        });
        if (records.length === 0) {
            res.status(400).json({ error: 'CSV file is empty' });
            return;
        }
        const columns = Object.keys(records[0]);
        res.json({
            fileName: req.file.originalname,
            totalRows: records.length,
            columns,
            sampleRows: records.slice(0, 5),
        });
    }
    catch (err) {
        res.status(400).json({ error: `Failed to parse CSV: ${err.message}` });
    }
});
router.post('/execute', requireAuth, upload.single('file'), async (req, res) => {
    if (!req.file) {
        res.status(400).json({ error: 'CSV file is required' });
        return;
    }
    const { product_id, template_id, column_mapping, order_id } = req.body;
    const product = store.db.products.find((p) => p.id === product_id) || store.db.products.find((p) => p.supports_csv_merge);
    if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
    }
    const template = store.db.templates.find((t) => t.id === template_id) ||
        store.db.templates.find((t) => t.product_id === product.id) ||
        store.db.templates[0];
    let mapping = {};
    if (column_mapping) {
        try {
            mapping = JSON.parse(column_mapping);
        }
        catch {
            res.status(400).json({ error: 'Invalid column_mapping JSON' });
            return;
        }
    }
    const linkedOrder = order_id ? store.db.orders.find((o) => o.id === order_id) : undefined;
    try {
        const jobId = `csv-${uuid().slice(0, 8)}`;
        const job = await processCsvMergeJob({
            jobId,
            customerId: req.user.id,
            orderNumber: linkedOrder?.order_number,
            product,
            template,
            csvBuffer: req.file.buffer,
            sourceCsvName: req.file.originalname,
            columnMapping: mapping,
        });
        if (linkedOrder)
            job.order_id = linkedOrder.id;
        store.db.csvMergeJobs.unshift(job);
        store.commit();
        res.status(201).json({
            job: {
                ...job,
                zip_download_url: `/api/csv-merge/${job.id}/download`,
            },
        });
    }
    catch (err) {
        res.status(400).json({ error: err.message });
    }
});
router.get('/', requireAuth, (req, res) => {
    const isAdmin = req.user.role_name === 'admin';
    const jobs = store.db.csvMergeJobs
        .filter((j) => isAdmin || j.customer_id === req.user.id)
        .map((j) => ({
        ...j,
        zip_download_url: `/api/csv-merge/${j.id}/download`,
    }));
    res.json({ jobs });
});
router.get('/:jobId/download', requireAuth, (req, res) => {
    const job = store.db.csvMergeJobs.find((j) => j.id === req.params.jobId);
    if (!job) {
        res.status(404).json({ error: 'CSV merge job not found' });
        return;
    }
    if (job.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    if (!job.zip_storage_path || !fs.existsSync(job.zip_storage_path)) {
        res.status(404).json({ error: 'ZIP archive not found' });
        return;
    }
    res.download(job.zip_storage_path, `${job.id}_merged_artwork.zip`);
});
export default router;
