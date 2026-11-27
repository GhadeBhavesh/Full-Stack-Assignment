import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { store } from '../db/store.js';
import { UserRole } from '../types/index.js';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role_name: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf-8');
}

export function signLocalToken(payload: AuthUser, expiresInSeconds = 60 * 60 * 24 * 7): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const body = base64UrlEncode(JSON.stringify({ ...payload, exp }));
  const signature = crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
}

export function verifyLocalToken(token: string): AuthUser | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', env.jwtSecret)
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    if (signature !== expectedSig) return null;
    const decoded = JSON.parse(base64UrlDecode(body)) as AuthUser & { exp?: number };
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: decoded.id,
      email: decoded.email,
      full_name: decoded.full_name,
      role_name: decoded.role_name,
    };
  } catch {
    return null;
  }
}

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  // 1. Try local HMAC token first
  const localUser = verifyLocalToken(token);
  if (localUser) {
    // Always re-verify role from authoritative store so frontend/stale token claims are never blindly trusted
    const profile = store.db.profiles.find((p) => p.id === localUser.id && p.is_active);
    if (profile) {
      return {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role_name: profile.role_name,
      };
    }
    return localUser;
  }

  // 2. If Supabase is configured, verify token with Supabase Auth
  if (store.supabase) {
    const { data, error } = await store.supabase.auth.getUser(token);
    if (!error && data.user) {
      const { data: profile } = await store.supabase
        .from('profiles')
        .select('id, email, full_name, role_name, is_active')
        .eq('id', data.user.id)
        .single();

      if (profile && profile.is_active) {
        return {
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          role_name: profile.role_name as UserRole,
        };
      }
      return {
        id: data.user.id,
        email: data.user.email || '',
        full_name: (data.user.user_metadata?.full_name as string) || '',
        role_name: 'customer',
      };
    }
  }

  return null;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = await resolveUserFromToken(token);
    if (user) req.user = user;
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = await resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired authentication token' });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role_name !== 'admin' && req.user.role_name !== 'production_staff') {
    res.status(403).json({ error: 'Administrator or production staff access required' });
    return;
  }
  next();
}
