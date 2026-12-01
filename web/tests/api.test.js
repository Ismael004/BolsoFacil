import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApiServer } from '../server/apiApp.js';
import { createStore } from '../server/store.js';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const TINY_PDF_DATA_URL =
  'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');

async function startTestServer() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bolsofacil-test-'));
  const store = createStore({
    dataDir: path.join(tempRoot, 'data'),
    uploadsDir: path.join(tempRoot, 'uploads'),
  });
  const server = createApiServer({ store, distDir: null });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(route, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  }

  return {
    baseUrl,
    req,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tempRoot, { recursive: true, force: true });
    },
  };
}

test('Auth: register, login by @username, password recovery & reset', async () => {
  const ctx = await startTestServer();
  try {
    const reg = await ctx.req('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Ismael Silva',
        username: 'ismael004',
        email: 'ismael@email.com',
        password: 'senha123',
        accountType: 'PERSONAL',
      },
    });
    assert.equal(reg.status, 200);
    assert.ok(reg.json.token);
    assert.equal(reg.json.user.username, 'ismael004');

    const loginByHandle = await ctx.req('/api/auth/login', {
      method: 'POST',
      body: { identifier: '@ismael004', password: 'senha123' },
    });
    assert.equal(loginByHandle.status, 200);
    assert.ok(loginByHandle.json.token);

    const rec = await ctx.req('/api/auth/recover', {
      method: 'POST',
      body: { email: 'ismael@email.com' },
    });
    assert.equal(rec.status, 200);
    assert.ok(rec.json.recoveryCodePreview);

    const reset = await ctx.req('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: 'ismael@email.com',
        code: rec.json.recoveryCodePreview,
        newPassword: 'novaSenha456',
      },
    });
    assert.equal(reset.status, 200);

    const loginNewPass = await ctx.req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'ismael@email.com', password: 'novaSenha456' },
    });
    assert.equal(loginNewPass.status, 200);
  } finally {
    await ctx.close();
  }
});

test('Finance, Receipts, Cofrinhos & Bidirectional Android Sync', async () => {
  const ctx = await startTestServer();
  try {
    const { json: auth } = await ctx.req('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Ana',
        username: 'ana_ufc',
        email: 'ana@ufc.br',
        password: '123456',
      },
    });
    const token = auth.token;

    // 12 default categories seeded automatically
    const catsRes = await ctx.req('/api/categories', { token });
    assert.equal(catsRes.json.categories.length, 12);
    const foodCat = catsRes.json.categories.find((c) => c.name === 'Alimentação');
    assert.equal(foodCat.isEssential, true);

    // Web creates an expense with PDF receipt document
    const txWeb = await ctx.req('/api/transactions', {
      method: 'POST',
      token,
      body: {
        title: 'Mercado Semanal',
        amountCents: 18590,
        type: 'EXPENSE',
        categoryId: foodCat.id,
        paymentMethod: 'PIX',
        receiptDataUrl: TINY_PDF_DATA_URL,
      },
    });
    assert.equal(txWeb.status, 200);
    assert.ok(txWeb.json.transaction.receiptUrl.endsWith('.pdf'));
    assert.equal(txWeb.json.transaction.isPdfReceipt, true);

    // Cofrinhos create + deposit
    const cof = await ctx.req('/api/cofrinhos', {
      method: 'POST',
      token,
      body: { name: 'Reserva Emergência', targetCents: 100000, initialCents: 20000 },
    });
    assert.equal(cof.status, 200);
    const cofMove = await ctx.req(`/api/cofrinhos/${cof.json.cofrinho.id}/movement`, {
      method: 'POST',
      token,
      body: { type: 'DEPOSIT', amountCents: 15000 },
    });
    assert.equal(cofMove.json.cofrinho.savedCents, 35000);

    // Android app syncs an offline transaction + custom category and pulls web transaction
    const syncRes = await ctx.req('/api/sync', {
      method: 'POST',
      token,
      body: {
        monthlyBudgetCents: 250000,
        categories: [
          {
            name: 'Farmácia & Bem-estar',
            type: 'EXPENSE',
            iconKey: 'LOCAL_HOSPITAL',
            colorHex: 0xff11c76f,
            isEssential: true,
          },
        ],
        transactions: [
          {
            clientUid: 'android-uid-001',
            title: 'Medicamento',
            amountCents: 3550,
            type: 'EXPENSE',
            categoryName: 'Farmácia & Bem-estar',
            dateEpochDay: 20788,
            paymentMethod: 'PIX',
            notes: 'Sincronizado do Android',
          },
        ],
        deletedClientUids: [],
        includeReceiptBase64: true,
      },
    });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.json.monthlyBudgetCents, 250000);
    assert.equal(syncRes.json.transactions.length, 2);
    assert.ok(syncRes.json.transactions.some((t) => t.title === 'Mercado Semanal' && t.receiptBase64));
    assert.ok(syncRes.json.transactions.some((t) => t.clientUid === 'android-uid-001'));
  } finally {
    await ctx.close();
  }
});

test('Family & Shared Groups: invite code, basic bill split, and Author confirmation', async () => {
  const ctx = await startTestServer();
  try {
    const author = (
      await ctx.req('/api/auth/register', {
        method: 'POST',
        body: { name: 'Lucas Autor', username: 'lucas', email: 'lucas@email.br', password: '123456' },
      })
    ).json;
    const roommate = (
      await ctx.req('/api/auth/register', {
        method: 'POST',
        body: { name: 'Pedro Integrante', username: 'pedro', email: 'pedro@email.br', password: '123456' },
      })
    ).json;

    // Author creates Family/Group
    const famRes = await ctx.req('/api/families', {
      method: 'POST',
      token: author.token,
      body: { name: 'Família & Casa', groupType: 'FAMILY', closingDay: 10 },
    });
    assert.equal(famRes.status, 200);
    const familyId = famRes.json.family.id;
    const inviteCode = famRes.json.family.inviteCode;

    // Roommate joins with invite code
    const joinRes = await ctx.req('/api/families/join', {
      method: 'POST',
      token: roommate.token,
      body: { inviteCode },
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.json.family.members.length, 2);

    // Author defines Basic Bill (Energia R$ 200,00 -> R$ 100,00 each)
    const billRes = await ctx.req(`/api/families/${familyId}/bills`, {
      method: 'POST',
      token: author.token,
      body: {
        title: 'Conta de Energia',
        totalAmountCents: 20000,
        dueDate: '10/12/2026',
        splitMode: 'EQUAL',
      },
    });
    assert.equal(billRes.status, 200);
    const bill = billRes.json.family.bills[0];
    assert.equal(bill.shares.length, 2);
    assert.equal(bill.shares[0].amountCents, 10000);
    assert.equal(bill.shares[1].amountCents, 10000);

    // Roommate marks share paid (status becomes WAITING_AUTHOR & records personal expense)
    const payRes = await ctx.req(
      `/api/families/${familyId}/bills/${bill.id}/shares/${roommate.user.id}/pay`,
      {
        method: 'POST',
        token: roommate.token,
        body: {
          paymentMethod: 'PIX',
          memberNote: 'Comprovante enviado',
          receiptDataUrl: TINY_PNG_DATA_URL,
          recordPersonalExpense: true,
        },
      }
    );
    assert.equal(payRes.status, 200);
    const pedroShare = payRes.json.family.bills[0].shares.find(
      (s) => s.userId === roommate.user.id
    );
    assert.equal(pedroShare.status, 'WAITING_AUTHOR');

    // Non-author roommate CANNOT confirm payment
    const forbiddenConfirm = await ctx.req(
      `/api/families/${familyId}/bills/${bill.id}/shares/${roommate.user.id}/confirm`,
      {
        method: 'POST',
        token: roommate.token,
        body: { action: 'CONFIRM' },
      }
    );
    assert.equal(forbiddenConfirm.status, 403);

    // Author confirms roommate's payment!
    const okConfirm = await ctx.req(
      `/api/families/${familyId}/bills/${bill.id}/shares/${roommate.user.id}/confirm`,
      {
        method: 'POST',
        token: author.token,
        body: { action: 'CONFIRM' },
      }
    );
    assert.equal(okConfirm.status, 200);
    const confirmedShare = okConfirm.json.family.bills[0].shares.find(
      (s) => s.userId === roommate.user.id
    );
    assert.equal(confirmedShare.status, 'CONFIRMED');
  } finally {
    await ctx.close();
  }
});

test('Instagram-style Feed: privacy hides amountCents when showAmount is false, supports likes & comments', async () => {
  const ctx = await startTestServer();
  try {
    const u1 = (
      await ctx.req('/api/auth/register', {
        method: 'POST',
        body: { name: 'Mariana', username: 'mari', email: 'mari@uni.br', password: '123456' },
      })
    ).json;
    const u2 = (
      await ctx.req('/api/auth/register', {
        method: 'POST',
        body: { name: 'João', username: 'joao', email: 'joao@uni.br', password: '123456' },
      })
    ).json;

    // Post WITHOUT showing amount (default privacy behavior)
    const privatePostRes = await ctx.req('/api/feed', {
      method: 'POST',
      token: u1.token,
      body: {
        title: 'Notebook novo para o semestre!',
        caption: 'Muito feliz com essa conquista',
        categoryName: 'Educação',
        isEssential: true,
        showAmount: false,
        amountCents: 389900,
      },
    });
    assert.equal(privatePostRes.status, 200);
    assert.equal(privatePostRes.json.post.showAmount, false);
    assert.equal(privatePostRes.json.post.amountCents, null);

    // Second user fetches feed -> amountCents MUST be null
    const feedForU2 = await ctx.req('/api/feed', { token: u2.token });
    assert.equal(feedForU2.json.posts[0].amountCents, null);

    // Like & Comment
    const postId = privatePostRes.json.post.id;
    const liked = await ctx.req(`/api/feed/${postId}/like`, {
      method: 'POST',
      token: u2.token,
    });
    assert.equal(liked.json.post.likeCount, 1);

    const commented = await ctx.req(`/api/feed/${postId}/comments`, {
      method: 'POST',
      token: u2.token,
      body: { text: 'Parabéns pela conquista!' },
    });
    assert.equal(commented.json.post.comments.length, 1);
    assert.equal(commented.json.post.comments[0].text, 'Parabéns pela conquista!');
  } finally {
    await ctx.close();
  }
});
