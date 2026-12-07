import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { verifyToken } from './auth.js';
import { handleAuthRoutes } from './authRoutes.js';
import { handleSystemAndBackupRoutes } from './backupRoutes.js';
import { handleFamilyRoutes } from './familyRoutes.js';
import { handleFeedRoutes } from './feedRoutes.js';
import { handleFinanceRoutes } from './financeRoutes.js';
import { extractBearerToken, HttpError, readJsonBody, sendJson } from './httpHelpers.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
};

export function createApiServer({ store, distDir }) {
  return http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();

      if (method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        });
        res.end();
        return;
      }

      const urlObj = new URL(req.url || '/', 'http://localhost');
      const pathname = urlObj.pathname;
      const searchParams = urlObj.searchParams;

      // Healthcheck & public app metadata (used by Web, Render & Android Sync test)
      if (method === 'GET' && pathname === '/api/health') {
        const apkDownloadUrl =
          String(process.env.APK_DOWNLOAD_URL || '').trim() ||
          'https://github.com/Ismael004/BolsoFacil/releases/latest';
        sendJson(res, 200, {
          ok: true,
          service: 'BolsoFácil Sync & Web API',
          version: '2.0.0',
          storageMode: store.storageMode || 'LOCAL_DISK',
          apkDownloadUrl,
          timestamp: Date.now(),
        });
        return;
      }

      // Serve uploaded receipt / feed images (restoring from Supabase Storage if needed)
      if (method === 'GET' && pathname.startsWith('/uploads/')) {
        const fileName = decodeURIComponent(pathname.slice('/uploads/'.length));
        const imgPath = store.ensureImageFilePath
          ? await store.ensureImageFilePath(fileName)
          : store.getImageFilePath(fileName);
        if (!imgPath) {
          sendJson(res, 404, { error: 'Arquivo não encontrado.' });
          return;
        }
        const ext = path.extname(imgPath).toLowerCase();
        const headers = {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*',
        };
        if (ext === '.pdf') {
          headers['Content-Disposition'] = `inline; filename="${path.basename(imgPath)}"`;
        }
        res.writeHead(200, headers);
        fs.createReadStream(imgPath).pipe(res);
        return;
      }

      // API Routes
      if (pathname.startsWith('/api/')) {
        const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await readJsonBody(req) : {};

        const token = extractBearerToken(req);
        let user = null;
        if (token) {
          const payload = verifyToken(token, store.jwtSecret);
          if (payload?.sub) {
            user = store.state.users.find((u) => u.id === Number(payload.sub)) || null;
          }
        }

        // Public + authenticated auth routes
        const authResult = handleAuthRoutes({ method, pathname, body, user, store });
        if (authResult !== undefined) {
          sendJson(res, 200, authResult);
          return;
        }

        // Require authentication for all remaining /api/* endpoints
        if (!user) {
          sendJson(res, 401, { error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
          return;
        }

        // Notifications routes
        if (method === 'GET' && pathname === '/api/notifications') {
          const items = store.state.notifications.filter((n) => n.userId === user.id);
          const unreadCount = items.filter((n) => !n.read).length;
          sendJson(res, 200, { notifications: items.slice(0, 40), unreadCount });
          return;
        }
        if (method === 'POST' && pathname === '/api/notifications/read-all') {
          for (const n of store.state.notifications) {
            if (n.userId === user.id) n.read = true;
          }
          store.persist();
          sendJson(res, 200, { ok: true });
          return;
        }

        const financeResult = await handleFinanceRoutes({
          method,
          pathname,
          searchParams,
          body,
          user,
          store,
          res,
        });
        if (financeResult === '__RAW_SENT__') return;
        if (financeResult !== undefined) {
          sendJson(res, 200, financeResult);
          return;
        }

        const familyResult = await handleFamilyRoutes({
          method,
          pathname,
          searchParams,
          body,
          user,
          store,
        });
        if (familyResult !== undefined) {
          sendJson(res, 200, familyResult);
          return;
        }

        const systemResult = await handleSystemAndBackupRoutes({
          method,
          pathname,
          searchParams,
          body,
          user,
          store,
        });
        if (systemResult !== undefined) {
          sendJson(res, 200, systemResult);
          return;
        }

        const feedResult = handleFeedRoutes({
          method,
          pathname,
          searchParams,
          body,
          user,
          store,
        });
        if (feedResult !== undefined) {
          sendJson(res, 200, feedResult);
          return;
        }

        sendJson(res, 404, { error: `Rota de API não encontrada: ${method} ${pathname}` });
        return;
      }

      // Static SPA serving from dist/
      if (distDir && fs.existsSync(distDir)) {
        const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const candidate = path.resolve(distDir, safeRel);
        if (candidate.startsWith(path.resolve(distDir)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          const ext = path.extname(candidate).toLowerCase();
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          fs.createReadStream(candidate).pipe(res);
          return;
        }
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          fs.createReadStream(indexHtml).pipe(res);
          return;
        }
      }

      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('BolsoFácil API ativa. Execute "npm run build" em web/ para servir o painel Web.');
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message = err?.message || 'Erro interno no servidor.';
      sendJson(res, status, { error: message });
    }
  });
}
