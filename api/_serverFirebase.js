/**
 * MOZFÁCIL — Shared Server-Side Firebase Auth & Firestore REST Helpers
 *
 * Pure ESM without external `firebase-admin` dependency. Supports:
 * - Firebase ID token verification via Identity Toolkit (`accounts:lookup`)
 * - Admin OAuth2 access tokens via Service Account JSON / PEM env vars or GCP Metadata Server
 * - Firestore REST `GET`, `:commit` atomic batches/preconditions, and `:runQuery` filtered queries
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cachedFirebaseConfig = null;
let cachedAdminToken = null;

export function getFirebaseConfig() {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      cachedFirebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      return cachedFirebaseConfig;
    }
  } catch {
    // Fallback to environment variables
  }
  cachedFirebaseConfig = {
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '',
    apiKey: process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '',
    firestoreDatabaseId: process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)',
  };
  return cachedFirebaseConfig;
}

export function getProjectAndDb() {
  const cfg = getFirebaseConfig();
  const projectId = String(
    process.env.VITE_FIREBASE_PROJECT_ID ||
      process.env.FIREBASE_PROJECT_ID ||
      process.env.GCLOUD_PROJECT ||
      cfg.projectId ||
      ''
  ).trim();
  const databaseId = String(
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
      process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
      cfg.firestoreDatabaseId ||
      '(default)'
  ).trim();
  return { projectId, databaseId };
}

export function extractBearerToken(req) {
  const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || '').trim();
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) return '';
  return authHeader.slice(7).trim();
}

export async function lookupFirebaseTokenAccount(idToken) {
  const cfg = getFirebaseConfig();
  const apiKey = String(
    process.env.FIREBASE_API_KEY ||
      process.env.VITE_FIREBASE_API_KEY ||
      cfg.apiKey ||
      ''
  ).trim();
  if (!apiKey) {
    throw new Error('Firebase API key not configured.');
  }
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) {
    throw new Error('Token de autenticação inválido.');
  }
  const data = await resp.json();
  const user = Array.isArray(data?.users) ? data.users[0] : null;
  if (!user || !user.localId) {
    throw new Error('Utilizador não encontrado para este token.');
  }
  return {
    uid: String(user.localId),
    email: user.email ? String(user.email) : null,
    emailVerified: Boolean(user.emailVerified),
    phoneNumber: user.phoneNumber ? String(user.phoneNumber) : null,
  };
}

export async function verifyFirebaseIdToken(idToken) {
  const account = await lookupFirebaseTokenAccount(idToken);
  return {
    uid: account.uid,
    email: account.email,
    emailVerified: account.emailVerified,
  };
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function readServiceAccountCredentials() {
  const rawJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT ||
    '';

  if (rawJson.trim()) {
    try {
      const parsed = JSON.parse(rawJson.trim());
      if (parsed?.client_email && parsed?.private_key) {
        return {
          clientEmail: String(parsed.client_email),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch {
      // Invalid JSON in env
    }
  }

  const clientEmail = String(
    process.env.FIREBASE_CLIENT_EMAIL || process.env.GOOGLE_CLIENT_EMAIL || ''
  ).trim();
  const privateKey = String(
    process.env.FIREBASE_PRIVATE_KEY || process.env.GOOGLE_PRIVATE_KEY || ''
  )
    .replace(/\\n/g, '\n')
    .trim();

  if (clientEmail && privateKey) {
    return { clientEmail, privateKey };
  }

  return null;
}

export async function getAdminAccessToken() {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAdminToken && cachedAdminToken.expiresAtSec - 60 > nowSec) {
    return { ok: true, token: cachedAdminToken.token };
  }

  const creds = readServiceAccountCredentials();
  if (creds) {
    try {
      const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
      const payload = base64UrlEncode(
        JSON.stringify({
          iss: creds.clientEmail,
          scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform',
          aud: 'https://oauth2.googleapis.com/token',
          iat: nowSec,
          exp: nowSec + 3600,
        })
      );
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(`${header}.${payload}`);
      const signature = signer
        .sign(creds.privateKey, 'base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

      const resp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion: `${header}.${payload}.${signature}`,
        }).toString(),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.access_token) {
          cachedAdminToken = {
            token: String(json.access_token),
            expiresAtSec: nowSec + Number(json.expires_in || 3500),
          };
          return { ok: true, token: cachedAdminToken.token };
        }
      }
    } catch {
      // Fall through to metadata / credentials required
    }
  }

  // Try GCP Metadata server (Cloud Run / Compute / App Engine)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const resp = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      if (json?.access_token) {
        cachedAdminToken = {
          token: String(json.access_token),
          expiresAtSec: nowSec + Number(json.expires_in || 3000),
        };
        return { ok: true, token: cachedAdminToken.token };
      }
    }
  } catch {
    // Metadata server unavailable in local/dev/Vercel without GCP SA
  }

  return {
    ok: false,
    errorCode: 'SERVER_CREDENTIALS_REQUIRED',
    message:
      'Credenciais administrativas do servidor não configuradas (FIREBASE_SERVICE_ACCOUNT_JSON).',
  };
}

export function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreDoc(docJson) {
  if (!docJson || !docJson.fields) return null;
  const obj = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    obj[k] = decodeFirestoreValue(v);
  }
  return obj;
}

export function encodeFirestoreValue(val) {
  if (val === null) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map(encodeFirestoreValue),
      },
    };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

export function encodeFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

export function docResourceName(docPath) {
  const { projectId, databaseId } = getProjectAndDb();
  return `projects/${projectId}/databases/${databaseId}/documents/${String(docPath || '').replace(/^\/+/, '')}`;
}

export async function getRawFirestoreDoc(docPath, authToken) {
  const { projectId, databaseId } = getProjectAndDb();
  if (!projectId) return { exists: false, data: null, updateTime: null, name: '' };

  const cleanPath = String(docPath || '').replace(/^\/+/, '');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${cleanPath}`;

  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${authToken}`,
      Accept: 'application/json',
    },
  });
  if (resp.status === 404) {
    return { exists: false, data: null, updateTime: null, name: '' };
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err = new Error(`Firestore read failed (${resp.status}): ${errText}`);
    err.httpStatus = resp.status;
    throw err;
  }
  const json = await resp.json();
  return {
    exists: true,
    data: decodeFirestoreDoc(json),
    updateTime: json.updateTime || null,
    name: json.name || '',
  };
}

export async function runFirestoreQuery(structuredQuery, authToken) {
  const { projectId, databaseId } = getProjectAndDb();
  if (!projectId) return [];

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err = new Error(`Firestore query error HTTP ${resp.status}: ${errText}`);
    err.httpStatus = resp.status;
    throw err;
  }

  const rows = await resp.json();
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row?.document)
    .map((row) => ({
      data: decodeFirestoreDoc(row.document),
      updateTime: row.document.updateTime || null,
      name: row.document.name || '',
    }))
    .filter((item) => Boolean(item.data));
}

export async function commitFirestoreWrites(writes, authToken) {
  const { projectId, databaseId } = getProjectAndDb();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:commit`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    const err = new Error(`Firestore commit error HTTP ${resp.status}: ${errBody}`);
    err.httpStatus = resp.status;
    err.body = errBody;
    throw err;
  }
  return resp.json();
}

const ADMIN_ALLOWLIST_EMAIL = 'inuxforty@gmail.com';

export async function checkIsAdminUser(uid, email, authToken) {
  if (email && String(email).trim().toLowerCase() === ADMIN_ALLOWLIST_EMAIL) {
    return true;
  }
  if (!uid || !authToken) return false;
  try {
    const snap = await getRawFirestoreDoc(`users/${uid}`, authToken);
    return Boolean(snap.exists && snap.data?.role === 'admin');
  } catch {
    return false;
  }
}

export async function appendServerAuditLog(entry, authToken) {
  if (!authToken) return;
  try {
    const logId = `aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();
    await commitFirestoreWrites(
      [
        {
          currentDocument: { exists: false },
          update: {
            name: docResourceName(`audit_logs/${logId}`),
            fields: {
              id: { stringValue: logId },
              actorId: { stringValue: String(entry.actorId || 'system') },
              actorName: { stringValue: String(entry.actorName || 'MozFácil Backend') },
              operation: { stringValue: String(entry.operation || 'SYSTEM_OP') },
              targetCollection: { stringValue: String(entry.targetCollection || '') },
              targetRecordId: { stringValue: String(entry.targetRecordId || '') },
              details: { stringValue: String(entry.details || '').slice(0, 600) },
              createdAtIso: { stringValue: nowIso },
              createdAt: { timestampValue: nowIso },
            },
          },
        },
      ],
      authToken
    );
  } catch {
    // Non-blocking audit log write
  }
}
