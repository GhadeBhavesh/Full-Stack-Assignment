import fs from 'fs';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import {
  ArtworkFile,
  AuditLog,
  CsvMergeJob,
  Design,
  Notification,
  Order,
  PricingRule,
  Product,
  ProductCategory,
  ProductOption,
  ProductTemplate,
  ProductionFile,
  ProductionJob,
  Profile,
  Proof,
} from '../types/index.js';
import {
  SEED_AUDIT_LOGS,
  SEED_CATEGORIES,
  SEED_OPTIONS,
  SEED_ORDERS,
  SEED_PRICING_RULES,
  SEED_PRODUCTION_JOBS,
  SEED_PRODUCTS,
  SEED_PROFILES,
  SEED_PROOFS,
  SEED_TEMPLATES,
} from './seedData.js';

export interface LocalDatabaseState {
  profiles: Profile[];
  categories: ProductCategory[];
  products: Product[];
  options: ProductOption[];
  pricingRules: PricingRule[];
  templates: ProductTemplate[];
  designs: Design[];
  artworkFiles: ArtworkFile[];
  orders: Order[];
  proofs: Proof[];
  productionJobs: ProductionJob[];
  productionFiles: ProductionFile[];
  csvMergeJobs: CsvMergeJob[];
  notifications: Notification[];
  auditLogs: AuditLog[];
}

const DB_FILE = path.join(env.printStorageDir, 'local-db.json');

class DataStore {
  public supabase: SupabaseClient | null = null;
  private state: LocalDatabaseState;

  constructor() {
    if (env.isSupabaseConfigured) {
      this.supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    fs.mkdirSync(env.printStorageDir, { recursive: true });
    this.state = this.loadLocalState();
  }

  private loadLocalState(): LocalDatabaseState {
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        return JSON.parse(raw) as LocalDatabaseState;
      } catch {
        // Re-seed on corrupt JSON
      }
    }
    const initial: LocalDatabaseState = {
      profiles: [...SEED_PROFILES],
      categories: [...SEED_CATEGORIES],
      products: [...SEED_PRODUCTS],
      options: [...SEED_OPTIONS],
      pricingRules: [...SEED_PRICING_RULES],
      templates: [...SEED_TEMPLATES],
      designs: [],
      artworkFiles: [],
      orders: [...SEED_ORDERS],
      proofs: [...SEED_PROOFS],
      productionJobs: [...SEED_PRODUCTION_JOBS],
      productionFiles: [],
      csvMergeJobs: [],
      notifications: [],
      auditLogs: [...SEED_AUDIT_LOGS],
    };
    this.saveLocalState(initial);
    return initial;
  }

  private saveLocalState(next?: LocalDatabaseState): void {
    const data = next ?? this.state;
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  }

  public get db(): LocalDatabaseState {
    return this.state;
  }

  public commit(): void {
    this.saveLocalState();
  }

  public logAudit(entry: Omit<AuditLog, 'id' | 'created_at'>): AuditLog {
    const log: AuditLog = {
      ...entry,
      id: `al-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(log);
    this.commit();
    return log;
  }

  public notify(entry: Omit<Notification, 'id' | 'created_at' | 'is_read'>): Notification {
    const notif: Notification = {
      ...entry,
      id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    this.state.notifications.unshift(notif);
    this.commit();
    return notif;
  }
}

export const store = new DataStore();
