import {
  generateRecoveryCode,
  hashPassword,
  signToken,
  verifyPassword,
} from './auth.js';
import { HttpError } from './httpHelpers.js';

const AVATAR_PALETTE = [
  '#11C76F',
  '#0F766E',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F97316',
];

function normalizeUsername(raw, fallbackName = '') {
  let clean = String(raw || fallbackName)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]/g, '');
  if (clean.length < 3) {
    clean = `user${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return clean.slice(0, 24);
}

export function handleAuthRoutes({ method, pathname, body, user, store }) {
  const { state } = store;

  // POST /api/auth/register
  if (method === 'POST' && pathname === '/api/auth/register') {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const validAccountTypes = ['PERSONAL', 'FAMILY', 'SHARED'];
    const accountType = validAccountTypes.includes(body.accountType)
      ? body.accountType
      : 'PERSONAL';

    if (name.length < 2) throw new HttpError(400, 'Informe seu nome completo.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, 'Informe um e-mail válido.');
    }
    if (password.length < 6) {
      throw new HttpError(400, 'A senha deve ter pelo menos 6 caracteres.');
    }
    if (state.users.some((u) => u.email === email)) {
      throw new HttpError(409, 'Já existe uma conta cadastrada com este e-mail.');
    }

    let username = normalizeUsername(body.username, name);
    if (state.users.some((u) => u.username === username)) {
      if (body.username) {
        throw new HttpError(409, `O usuário @${username} já está em uso.`);
      }
      username = `${username}${Math.floor(10 + Math.random() * 89)}`;
    }

    const avatarColor = body.avatarColor || AVATAR_PALETTE[state.users.length % AVATAR_PALETTE.length];
    const newUser = {
      id: store.nextId(),
      name,
      username,
      email,
      passwordHash: hashPassword(password),
      bio: String(body.bio || '').trim(),
      accountType,
      avatarColor,
      monthlyBudgetCents: Number(body.monthlyBudgetCents || 0),
      hideValues: false,
      themeMode: 'LIGHT',
      recoveryCode: null,
      recoveryExpiresAt: 0,
      createdAt: Date.now(),
    };

    state.users.push(newUser);
    store.seedCategoriesForUser(newUser.id);
    store.addNotification({
      userId: newUser.id,
      type: 'WELCOME',
      title: 'Bem-vindo ao BolsoFácil!',
      message: 'Sua conta está pronta. Sincronize com o app Android, crie sua Família ou Grupo e publique no Feed.',
      linkTab: 'dashboard',
    });
    store.persist();

    const token = signToken({ sub: newUser.id, email: newUser.email }, store.jwtSecret);
    return { token, user: store.sanitizeUser(newUser) };
  }

  // POST /api/auth/login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const identifier = String(body.identifier || body.email || '').trim().toLowerCase().replace(/^@/, '');
    const password = String(body.password || '');
    if (!identifier || !password) {
      throw new HttpError(400, 'Informe seu e-mail/@usuário e senha.');
    }

    const found = state.users.find(
      (u) => u.email === identifier || u.username === identifier
    );
    if (!found || !verifyPassword(password, found.passwordHash)) {
      throw new HttpError(401, 'Credenciais inválidas. Verifique seu login e senha.');
    }

    store.seedCategoriesForUser(found.id);
    const token = signToken({ sub: found.id, email: found.email }, store.jwtSecret);
    return { token, user: store.sanitizeUser(found) };
  }

  // POST /api/auth/recover
  if (method === 'POST' && pathname === '/api/auth/recover') {
    const email = String(body.email || '').trim().toLowerCase();
    const found = state.users.find((u) => u.email === email);
    if (!found) {
      throw new HttpError(404, 'Nenhuma conta encontrada com este e-mail.');
    }
    const code = generateRecoveryCode();
    found.recoveryCode = code;
    found.recoveryExpiresAt = Date.now() + 15 * 60 * 1000;
    store.persist();
    return {
      message: 'Código de recuperação gerado com validade de 15 minutos.',
      recoveryCodePreview: code,
    };
  }

  // POST /api/auth/reset-password
  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();
    const newPassword = String(body.newPassword || '');
    if (newPassword.length < 6) {
      throw new HttpError(400, 'A nova senha deve ter pelo menos 6 caracteres.');
    }
    const found = state.users.find((u) => u.email === email);
    if (
      !found ||
      !found.recoveryCode ||
      found.recoveryCode !== code ||
      Date.now() > found.recoveryExpiresAt
    ) {
      throw new HttpError(400, 'Código de recuperação inválido ou expirado.');
    }
    found.passwordHash = hashPassword(newPassword);
    found.recoveryCode = null;
    found.recoveryExpiresAt = 0;
    store.persist();
    return { message: 'Senha redefinida com sucesso! Você já pode entrar.' };
  }

  if (!user) return undefined;

  // GET /api/auth/me
  if (method === 'GET' && pathname === '/api/auth/me') {
    return { user: store.sanitizeUser(user) };
  }

  // PUT /api/auth/profile
  if (method === 'PUT' && pathname === '/api/auth/profile') {
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2) throw new HttpError(400, 'O nome deve ter ao menos 2 caracteres.');
      user.name = name;
    }
    if (body.username !== undefined) {
      const username = normalizeUsername(body.username, user.name);
      const conflict = state.users.find((u) => u.id !== user.id && u.username === username);
      if (conflict) throw new HttpError(409, `O usuário @${username} já está em uso.`);
      user.username = username;
    }
    if (body.bio !== undefined) user.bio = String(body.bio).trim().slice(0, 160);
    if (body.avatarColor !== undefined) user.avatarColor = String(body.avatarColor);
    if (body.accountType !== undefined && ['PERSONAL', 'FAMILY', 'SHARED'].includes(body.accountType)) {
      user.accountType = body.accountType;
    }
    if (body.monthlyBudgetCents !== undefined) {
      user.monthlyBudgetCents = Math.max(0, Math.round(Number(body.monthlyBudgetCents) || 0));
    }
    if (body.hideValues !== undefined) user.hideValues = Boolean(body.hideValues);
    if (body.themeMode !== undefined && ['LIGHT', 'DARK'].includes(body.themeMode)) {
      user.themeMode = body.themeMode;
    }
    store.persist();
    return { user: store.sanitizeUser(user) };
  }

  // PUT /api/auth/password
  if (method === 'PUT' && pathname === '/api/auth/password') {
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw new HttpError(401, 'A senha atual está incorreta.');
    }
    if (newPassword.length < 6) {
      throw new HttpError(400, 'A nova senha deve ter pelo menos 6 caracteres.');
    }
    user.passwordHash = hashPassword(newPassword);
    store.persist();
    return { message: 'Senha atualizada com sucesso.' };
  }

  return undefined;
}
