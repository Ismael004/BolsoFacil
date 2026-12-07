import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CATEGORIES, colorHexToCss, cssToColorHex } from './seed.js';

function initialDatabaseState() {
  return {
    jwtSecret: crypto.randomBytes(32).toString('hex'),
    nextId: 1,
    users: [],
    categories: [],
    transactions: [],
    deletedTransactions: [],
    cofrinhos: [],
    families: [],
    familyInvites: [],
    familyBills: [],
    familyCharges: [],
    feedPosts: [],
    notifications: [],
    mailSettings: {},
  };
}

function guessMimeFromExt(fileName) {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function createStore({ dataDir, uploadsDir }) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  const supabaseUrl = String(process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const supabaseKey = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || ''
  ).trim();
  const supabaseBucket = String(process.env.SUPABASE_BUCKET || 'bolsofacil-receipts').trim();
  const isSupabaseEnabled = Boolean(supabaseUrl && supabaseKey);

  const dbPath = path.join(dataDir, 'bolsofacil-db.json');
  let state = initialDatabaseState();

  if (fs.existsSync(dbPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      state = { ...initialDatabaseState(), ...raw };
    } catch {
      state = initialDatabaseState();
    }
  } else {
    writeLocalDiskSnapshot();
  }

  function writeLocalDiskSnapshot() {
    try {
      const tmpPath = `${dbPath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmpPath, dbPath);
    } catch {
      // ignore transient local disk errors in ephemeral environments
    }
  }

  function supabaseHeaders(extra = {}) {
    return {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      ...extra,
    };
  }

  // Coalesced background persistence queue for Supabase Postgres
  let dirtyCloud = false;
  let syncingCloud = false;
  let activeSyncPromise = null;
  let lastCloudError = null;

  async function pushStateSnapshotToSupabase(snapshotObj) {
    const res = await fetch(`${supabaseUrl}/rest/v1/bolsofacil_state?on_conflict=id`, {
      method: 'POST',
      headers: supabaseHeaders({
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        id: 'main',
        payload: snapshotObj,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Supabase state sync HTTP ${res.status}: ${errText}`);
    }
  }

  function scheduleCloudSync() {
    if (!isSupabaseEnabled) return;
    dirtyCloud = true;
    if (syncingCloud) return;

    syncingCloud = true;
    activeSyncPromise = (async () => {
      try {
        while (dirtyCloud) {
          dirtyCloud = false;
          const snapshot = JSON.parse(JSON.stringify(state));
          await pushStateSnapshotToSupabase(snapshot);
          lastCloudError = null;
        }
      } catch (err) {
        lastCloudError = err?.message || String(err);
        console.error('[BolsoFácil Supabase] Erro ao sincronizar estado:', lastCloudError);
      } finally {
        syncingCloud = false;
      }
    })();
  }

  async function flush() {
    if (activeSyncPromise) {
      await activeSyncPromise;
    }
  }

  async function ensureSupabaseBucket() {
    if (!isSupabaseEnabled) return;
    try {
      await fetch(`${supabaseUrl}/storage/v1/bucket`, {
        method: 'POST',
        headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: supabaseBucket,
          name: supabaseBucket,
          public: true,
        }),
      });
    } catch {
      // ignore if already exists or network transient
    }
  }

  async function init() {
    if (!isSupabaseEnabled) {
      return { mode: 'LOCAL_DISK' };
    }

    await ensureSupabaseBucket();

    try {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/bolsofacil_state?id=eq.main&select=payload`,
        {
          method: 'GET',
          headers: supabaseHeaders({ Accept: 'application/json' }),
        }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error(
          '\n[BolsoFácil Supabase] Aviso: tabela public.bolsofacil_state ainda não encontrada ou sem acesso.\n' +
            'Execute o arquivo web/supabase-setup.sql no SQL Editor do Supabase.\n' +
            `Detalhe: HTTP ${res.status} ${text}\n`
        );
        return { mode: 'SUPABASE_PENDING_TABLE', error: text };
      }

      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0 && rows[0]?.payload) {
        state = { ...initialDatabaseState(), ...rows[0].payload };
        writeLocalDiskSnapshot();
        console.log('[BolsoFácil Supabase] Banco carregado da nuvem com sucesso!');
      } else {
        await pushStateSnapshotToSupabase(state);
        console.log('[BolsoFácil Supabase] Estado inicial salvo no Supabase com sucesso!');
      }
      return { mode: 'SUPABASE' };
    } catch (err) {
      lastCloudError = err?.message || String(err);
      console.error('[BolsoFácil Supabase] Falha ao inicializar conexão:', lastCloudError);
      return { mode: 'LOCAL_FALLBACK', error: lastCloudError };
    }
  }

  function persist() {
    writeLocalDiskSnapshot();
    scheduleCloudSync();
  }

  function nextId() {
    const id = state.nextId++;
    return id;
  }

  function seedCategoriesForUser(userId) {
    const existing = state.categories.filter((c) => c.userId === userId);
    if (existing.length > 0) return existing;
    const now = Date.now();
    const created = DEFAULT_CATEGORIES.map((tpl) => ({
      id: nextId(),
      userId,
      name: tpl.name,
      type: tpl.type,
      iconKey: tpl.iconKey,
      colorHex: tpl.colorHex,
      cssColor: tpl.cssColor || colorHexToCss(tpl.colorHex),
      isEssential: Boolean(tpl.isEssential),
      isDefault: true,
      createdAt: now,
    }));
    state.categories.push(...created);
    persist();
    return created;
  }

  async function uploadBufferToSupabaseStorage(fileName, buffer, contentType) {
    if (!isSupabaseEnabled) return;
    try {
      const res = await fetch(
        `${supabaseUrl}/storage/v1/object/${encodeURIComponent(supabaseBucket)}/${encodeURIComponent(fileName)}`,
        {
          method: 'POST',
          headers: supabaseHeaders({
            'Content-Type': contentType,
            'x-upsert': 'true',
          }),
          body: buffer,
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        console.error(`[BolsoFácil Supabase Storage] Erro upload ${fileName}: ${res.status} ${txt}`);
      }
    } catch (err) {
      console.error(`[BolsoFácil Supabase Storage] Falha upload ${fileName}:`, err?.message || err);
    }
  }

  function saveImageBase64(dataUrlOrBase64, prefix = 'img') {
    if (!dataUrlOrBase64 || typeof dataUrlOrBase64 !== 'string') return null;
    let mime = 'image/jpeg';
    let b64 = dataUrlOrBase64.trim();
    const match = /^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/s.exec(b64);
    if (match) {
      mime = match[1].toLowerCase();
      b64 = match[2];
    }
    const buffer = Buffer.from(b64, 'base64');
    if (buffer.length === 0) return null;
    if (buffer.length > 12 * 1024 * 1024) {
      throw new Error('O arquivo excede o limite máximo de 12 MB.');
    }
    const isPdfMagic = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    const ext =
      mime === 'application/pdf' || isPdfMagic
        ? 'pdf'
        : mime.includes('png')
          ? 'png'
          : mime.includes('webp')
            ? 'webp'
            : 'jpg';
    const finalMime = ext === 'pdf' ? 'application/pdf' : guessMimeFromExt(`x.${ext}`);
    const fileName = `${prefix}_${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, fileName), buffer);

    if (isSupabaseEnabled) {
      uploadBufferToSupabaseStorage(fileName, buffer, finalMime);
    }
    return fileName;
  }

  function deleteImageFile(fileName) {
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      return;
    }
    const full = path.join(uploadsDir, fileName);
    if (fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // ignore unlink errors
      }
    }
    if (isSupabaseEnabled) {
      fetch(
        `${supabaseUrl}/storage/v1/object/${encodeURIComponent(supabaseBucket)}/${encodeURIComponent(fileName)}`,
        {
          method: 'DELETE',
          headers: supabaseHeaders(),
        }
      ).catch(() => {});
    }
  }

  function getImageFilePath(fileName) {
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      return null;
    }
    const full = path.join(uploadsDir, fileName);
    return fs.existsSync(full) ? full : null;
  }

  async function ensureImageFilePath(fileName) {
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      return null;
    }
    const full = path.join(uploadsDir, fileName);
    if (fs.existsSync(full)) return full;
    if (!isSupabaseEnabled) return null;

    try {
      const res = await fetch(
        `${supabaseUrl}/storage/v1/object/${encodeURIComponent(supabaseBucket)}/${encodeURIComponent(fileName)}`,
        {
          method: 'GET',
          headers: supabaseHeaders(),
        }
      );
      if (!res.ok) return null;
      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length === 0) return null;
      fs.writeFileSync(full, buf);
      return full;
    } catch {
      return null;
    }
  }

  function addNotification({ userId, type, title, message, linkTab = 'dashboard' }) {
    const item = {
      id: nextId(),
      userId,
      type,
      title,
      message,
      linkTab,
      read: false,
      createdAt: Date.now(),
    };
    state.notifications.unshift(item);
    if (state.notifications.length > 500) {
      state.notifications.length = 500;
    }
    return item;
  }

  function sanitizeUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      bio: user.bio || '',
      accountType: user.accountType || 'PERSONAL',
      avatarColor: user.avatarColor || '#11C76F',
      monthlyBudgetCents: user.monthlyBudgetCents || 0,
      hideValues: Boolean(user.hideValues),
      themeMode: user.themeMode || 'LIGHT',
      createdAt: user.createdAt,
    };
  }

  function normalizeCategoryInput(raw, userId, existing = null) {
    const name = String(raw.name || '').trim();
    if (!name) throw new Error('Informe um nome para a categoria.');
    const type = raw.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const cssColor = raw.cssColor
      ? String(raw.cssColor).toUpperCase()
      : raw.colorHex
        ? colorHexToCss(raw.colorHex)
        : '#11C76F';
    const colorHex = raw.colorHex ? Number(raw.colorHex) >>> 0 : cssToColorHex(cssColor);
    return {
      id: existing ? existing.id : nextId(),
      userId,
      name,
      type,
      iconKey: String(raw.iconKey || existing?.iconKey || 'CATEGORY'),
      colorHex,
      cssColor,
      isEssential: type === 'EXPENSE' ? Boolean(raw.isEssential) : false,
      isDefault: existing ? Boolean(existing.isDefault) : false,
      createdAt: existing ? existing.createdAt : Date.now(),
    };
  }

  return {
    get state() {
      return state;
    },
    get jwtSecret() {
      return state.jwtSecret;
    },
    get storageMode() {
      return isSupabaseEnabled ? 'SUPABASE' : 'LOCAL_DISK';
    },
    get lastCloudError() {
      return lastCloudError;
    },
    uploadsDir,
    init,
    flush,
    persist,
    nextId,
    seedCategoriesForUser,
    saveImageBase64,
    deleteImageFile,
    getImageFilePath,
    ensureImageFilePath,
    addNotification,
    sanitizeUser,
    normalizeCategoryInput,
  };
}
