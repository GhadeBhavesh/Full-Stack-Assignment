import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { env } from '../config/env.js';
import { store } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
const router = Router();
const uploadDir = path.join(env.printStorageDir, 'artwork');
fs.mkdirSync(uploadDir, { recursive: true });
const ALLOWED_MIME_TYPES = new Set([
    'application/pdf',
    'image/svg+xml',
    'image/png',
    'image/jpeg',
    'image/jpg',
]);
const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, uploadDir),
        filename: (_req, file, cb) => {
            const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
            cb(null, `${Date.now()}-${uuid().slice(0, 8)}-${safeName}`);
        },
    }),
    limits: {
        fileSize: 25 * 1024 * 1024, // 25MB max
    },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error('Unsupported file type. Allowed formats: PDF, SVG, PNG, JPG.'));
        }
    },
});
const designSchema = z.object({
    product_id: z.string().min(1),
    template_id: z.string().nullable().optional(),
    name: z.string().min(1),
    width_mm: z.number().positive(),
    height_mm: z.number().positive(),
    background_color: z.string().default('#FFFFFF'),
    canvas_json: z.record(z.unknown()),
    preview_data_url: z.string().optional(),
    is_valid: z.boolean().default(true),
    validation_errors: z.array(z.string()).default([]),
});
router.get('/templates', (req, res) => {
    const { product_id } = req.query;
    let templates = store.db.templates.filter((t) => t.is_active);
    if (product_id) {
        templates = templates.filter((t) => t.product_id === product_id);
    }
    res.json({ templates });
});
router.get('/designs', requireAuth, (req, res) => {
    const designs = store.db.designs.filter((d) => d.customer_id === req.user.id);
    res.json({ designs });
});
router.get('/designs/:id', requireAuth, (req, res) => {
    const design = store.db.designs.find((d) => d.id === req.params.id);
    if (!design) {
        res.status(404).json({ error: 'Design not found' });
        return;
    }
    if (design.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    res.json({ design });
});
router.post('/designs', requireAuth, (req, res) => {
    const parsed = designSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid design payload' });
        return;
    }
    if (!parsed.data.is_valid) {
        res.status(422).json({
            error: 'Design contains elements outside the printable safe zone and cannot be saved as valid.',
            validation_errors: parsed.data.validation_errors,
        });
        return;
    }
    const now = new Date().toISOString();
    const design = {
        id: `dsn-${uuid()}`,
        customer_id: req.user.id,
        ...parsed.data,
        created_at: now,
        updated_at: now,
    };
    store.db.designs.unshift(design);
    store.commit();
    res.status(201).json({ design });
});
router.put('/designs/:id', requireAuth, (req, res) => {
    const design = store.db.designs.find((d) => d.id === req.params.id);
    if (!design) {
        res.status(404).json({ error: 'Design not found' });
        return;
    }
    if (design.customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    const parsed = designSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid design payload' });
        return;
    }
    if (!parsed.data.is_valid) {
        res.status(422).json({
            error: 'Design contains elements outside the printable safe zone and cannot be saved.',
            validation_errors: parsed.data.validation_errors,
        });
        return;
    }
    Object.assign(design, {
        ...parsed.data,
        updated_at: new Date().toISOString(),
    });
    store.commit();
    res.json({ design });
});
router.delete('/designs/:id', requireAuth, (req, res) => {
    const idx = store.db.designs.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
        res.status(404).json({ error: 'Design not found' });
        return;
    }
    if (store.db.designs[idx].customer_id !== req.user.id && req.user.role_name !== 'admin') {
        res.status(403).json({ error: 'Access denied' });
        return;
    }
    store.db.designs.splice(idx, 1);
    store.commit();
    res.json({ deleted: true });
});
router.post('/artwork/upload', requireAuth, upload.single('file'), async (req, res) => {
    if (!req.file) {
        res.status(400).json({ error: 'No artwork file uploaded' });
        return;
    }
    const fileRecord = {
        id: `art-${uuid()}`,
        customer_id: req.user.id,
        design_id: req.body?.design_id || null,
        file_name: req.file.originalname,
        file_type: req.file.mimetype,
        file_size_bytes: req.file.size,
        storage_path: req.file.path,
        public_url: `/api/artwork/${req.file.filename}`,
        is_validated: true,
        created_at: new Date().toISOString(),
    };
    // Optional: upload to Supabase Storage if configured
    if (store.supabase) {
        const fileBuf = fs.readFileSync(req.file.path);
        const supaPath = `artwork/${req.user.id}/${req.file.filename}`;
        const { error } = await store.supabase.storage
            .from(env.supabaseStorageBucket)
            .upload(supaPath, fileBuf, { contentType: req.file.mimetype, upsert: true });
        if (!error) {
            const { data: pub } = store.supabase.storage
                .from(env.supabaseStorageBucket)
                .getPublicUrl(supaPath);
            fileRecord.public_url = pub.publicUrl;
        }
    }
    store.db.artworkFiles.unshift(fileRecord);
    store.commit();
    res.status(201).json({ artwork: fileRecord });
});
router.get('/artwork/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(uploadDir, safeName);
    if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Artwork file not found' });
        return;
    }
    res.sendFile(fullPath);
});
export default router;
