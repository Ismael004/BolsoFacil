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
  };
}

export function createStore({ dataDir, uploadsDir }) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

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
    persist();
  }

  function persist() {
    const tmpPath = `${dbPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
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
    const fileName = `${prefix}_${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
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
  }

  function getImageFilePath(fileName) {
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      return null;
    }
    const full = path.join(uploadsDir, fileName);
    return fs.existsSync(full) ? full : null;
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
    uploadsDir,
    persist,
    nextId,
    seedCategoriesForUser,
    saveImageBase64,
    deleteImageFile,
    getImageFilePath,
    addNotification,
    sanitizeUser,
    normalizeCategoryInput,
  };
}
