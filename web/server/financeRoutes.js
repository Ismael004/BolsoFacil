import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  currentYearMonth,
  epochDayToBrDate,
  epochDayToIsoDate,
  formatCentsBr,
  isoDateToEpochDay,
  lastNYearMonths,
  monthBoundsEpochDays,
  todayEpochDay,
} from './dateCurrency.js';
import { HttpError } from './httpHelpers.js';

const VALID_METHODS = ['PIX', 'DEBIT', 'CREDIT', 'CASH', 'BOLETO', 'TRANSFER'];

function enrichTransaction(tx, categoriesMap) {
  const cat = categoriesMap.get(tx.categoryId) || {
    id: tx.categoryId,
    name: 'Outros',
    type: tx.type,
    iconKey: 'CATEGORY',
    colorHex: 0xff64748b,
    cssColor: '#64748B',
    isEssential: false,
  };
  return {
    ...tx,
    isoDate: epochDayToIsoDate(tx.dateEpochDay),
    brDate: epochDayToBrDate(tx.dateEpochDay),
    receiptUrl: tx.receiptFileName ? `/uploads/${tx.receiptFileName}` : null,
    isPdfReceipt: Boolean(tx.receiptFileName && tx.receiptFileName.toLowerCase().endsWith('.pdf')),
    category: cat,
  };
}

export function computeSummaryAndBreakdowns(enrichedItems) {
  let totalIncomeCents = 0;
  let totalExpenseCents = 0;
  let essentialExpenseCents = 0;
  let nonEssentialExpenseCents = 0;
  let receiptCount = 0;
  const byCategory = new Map();

  for (const item of enrichedItems) {
    if (item.receiptFileName) receiptCount++;
    if (item.type === 'INCOME') {
      totalIncomeCents += item.amountCents;
    } else {
      totalExpenseCents += item.amountCents;
      if (item.category.isEssential) {
        essentialExpenseCents += item.amountCents;
      } else {
        nonEssentialExpenseCents += item.amountCents;
      }
      const prev = byCategory.get(item.category.id) || {
        categoryId: item.category.id,
        categoryName: item.category.name,
        iconKey: item.category.iconKey,
        colorHex: item.category.colorHex,
        cssColor: item.category.cssColor,
        isEssential: item.category.isEssential,
        totalCents: 0,
        transactionCount: 0,
      };
      prev.totalCents += item.amountCents;
      prev.transactionCount += 1;
      byCategory.set(item.category.id, prev);
    }
  }

  const breakdowns = Array.from(byCategory.values())
    .map((b) => ({
      ...b,
      percentage: totalExpenseCents > 0 ? (b.totalCents / totalExpenseCents) * 100 : 0,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  return {
    summary: {
      totalIncomeCents,
      totalExpenseCents,
      balanceCents: totalIncomeCents - totalExpenseCents,
      essentialExpenseCents,
      nonEssentialExpenseCents,
      essentialRatio: totalExpenseCents > 0 ? essentialExpenseCents / totalExpenseCents : 0,
      transactionCount: enrichedItems.length,
      receiptCount,
    },
    breakdowns,
  };
}

export async function handleFinanceRoutes({ method, pathname, searchParams, body, user, store, res }) {
  if (!user) return undefined;
  const { state } = store;
  store.seedCategoriesForUser(user.id);

  const userCategories = () => state.categories.filter((c) => c.userId === user.id);
  const categoriesMap = () => new Map(userCategories().map((c) => [c.id, c]));
  const userTransactions = () =>
    state.transactions
      .filter((t) => t.userId === user.id)
      .sort((a, b) => b.dateEpochDay - a.dateEpochDay || b.createdAt - a.createdAt);

  // GET /api/dashboard
  if (method === 'GET' && pathname === '/api/dashboard') {
    const monthParam = searchParams.get('month') || currentYearMonth();
    const { start, end, yearMonth } = monthBoundsEpochDays(monthParam);
    const catMap = categoriesMap();
    const allTx = userTransactions().map((t) => enrichTransaction(t, catMap));
    const monthTx = allTx.filter((t) => t.dateEpochDay >= start && t.dateEpochDay <= end);
    const { summary, breakdowns } = computeSummaryAndBreakdowns(monthTx);

    const monthlyComparisons = lastNYearMonths(yearMonth, 6).map((m) => {
      const b = monthBoundsEpochDays(m.yearMonth);
      let incomeCents = 0;
      let expenseCents = 0;
      for (const t of allTx) {
        if (t.dateEpochDay >= b.start && t.dateEpochDay <= b.end) {
          if (t.type === 'INCOME') incomeCents += t.amountCents;
          else expenseCents += t.amountCents;
        }
      }
      return { ...m, incomeCents, expenseCents };
    });

    const cofrinhos = state.cofrinhos.filter((c) => c.userId === user.id);
    const totalSavedCofrinhosCents = cofrinhos.reduce((acc, c) => acc + c.savedCents, 0);

    // Pending family bills where user is a member
    const myFamilyIds = new Set(
      state.families
        .filter((f) => f.members.some((m) => m.userId === user.id))
        .map((f) => f.id)
    );
    const pendingShares = [];
    let waitingAuthorConfirmations = 0;

    for (const bill of state.familyBills) {
      if (!myFamilyIds.has(bill.familyId)) continue;
      const fam = state.families.find((f) => f.id === bill.familyId);
      if (!fam) continue;
      if (fam.ownerId === user.id || bill.paidByUserId === user.id) {
        waitingAuthorConfirmations += bill.shares.filter(
          (s) => s.status === 'WAITING_AUTHOR' || (Number(s.pendingAmountCents) || 0) > 0
        ).length;
      }
      const myShare = bill.shares.find((s) => s.userId === user.id);
      if (myShare && myShare.status !== 'CONFIRMED') {
        const paidSoFar = Number(myShare.paidAmountCents) || 0;
        const openCents = Math.max(0, myShare.amountCents - paidSoFar);
        if (openCents > 0) {
          pendingShares.push({
            billId: bill.id,
            familyId: fam.id,
            familyName: fam.name,
            title: bill.title,
            dueDate: bill.dueDate || '',
            amountCents: openCents,
            status: myShare.status,
          });
        }
      }
    }

    return {
      yearMonth,
      summary,
      breakdowns,
      monthlyComparisons,
      recentTransactions: monthTx.slice(0, 6),
      budgetCents: user.monthlyBudgetCents || 0,
      budgetProgress:
        user.monthlyBudgetCents > 0 ? summary.totalExpenseCents / user.monthlyBudgetCents : 0,
      cofrinhosSummary: {
        count: cofrinhos.length,
        totalSavedCents: totalSavedCofrinhosCents,
      },
      familyAlerts: {
        pendingMyShares: pendingShares.slice(0, 5),
        waitingAuthorConfirmations,
      },
    };
  }

  // Categories CRUD
  if (method === 'GET' && pathname === '/api/categories') {
    return { categories: userCategories() };
  }

  if (method === 'POST' && pathname === '/api/categories') {
    const created = store.normalizeCategoryInput(body, user.id);
    state.categories.push(created);
    store.persist();
    return { category: created };
  }

  const catMatch = /^\/api\/categories\/(\d+)$/.exec(pathname);
  if (catMatch) {
    const catId = Number(catMatch[1]);
    const idx = state.categories.findIndex((c) => c.id === catId && c.userId === user.id);
    if (idx === -1) throw new HttpError(404, 'Categoria não encontrada.');
    const existing = state.categories[idx];

    if (method === 'PUT') {
      const updated = store.normalizeCategoryInput(
        { ...existing, ...body, type: existing.type },
        user.id,
        existing
      );
      state.categories[idx] = updated;
      store.persist();
      return { category: updated };
    }

    if (method === 'DELETE') {
      const sameTypeCount = userCategories().filter((c) => c.type === existing.type).length;
      if (sameTypeCount <= 1) {
        throw new HttpError(400, 'Mantenha pelo menos uma categoria para este tipo de lançamento.');
      }
      const linked = state.transactions.filter(
        (t) => t.userId === user.id && t.categoryId === catId
      ).length;
      if (linked > 0) {
        throw new HttpError(
          400,
          `Não é possível excluir: existem ${linked} lançamento(s) usando "${existing.name}".`
        );
      }
      state.categories.splice(idx, 1);
      store.persist();
      return { deletedId: catId };
    }
  }

  // CSV Export
  if (method === 'GET' && pathname === '/api/transactions/export.csv') {
    const month = searchParams.get('month');
    const catMap = categoriesMap();
    let items = userTransactions().map((t) => enrichTransaction(t, catMap));
    if (month) {
      const { start, end } = monthBoundsEpochDays(month);
      items = items.filter((t) => t.dateEpochDay >= start && t.dateEpochDay <= end);
    }

    const lines = [
      '\uFEFFData;Tipo;Descrição;Categoria;Essencial;Pagamento;Valor (R$);Observações;Comprovante',
    ];
    const esc = (v) => {
      const s = String(v ?? '');
      return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    for (const item of items) {
      const essential =
        item.type !== 'EXPENSE' ? '-' : item.category.isEssential ? 'Sim' : 'Não';
      lines.push(
        [
          item.brDate,
          item.type === 'INCOME' ? 'Receita' : 'Despesa',
          item.title,
          item.category.name,
          essential,
          item.paymentMethod,
          formatCentsBr(item.amountCents),
          item.notes || '',
          item.receiptFileName ? 'Sim' : 'Não',
        ]
          .map(esc)
          .join(';')
      );
    }

    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="BolsoFacil_${month || 'Completo'}.csv"`,
      'Access-Control-Allow-Origin': '*',
    });
    res.end(lines.join('\r\n'));
    return '__RAW_SENT__';
  }

  // Transactions GET & POST
  if (method === 'GET' && pathname === '/api/transactions') {
    const allPeriods = searchParams.get('allPeriods') === 'true';
    const monthParam = searchParams.get('month') || currentYearMonth();
    const typeFilter = searchParams.get('type');
    const onlyEssential = searchParams.get('onlyEssential') === 'true';
    const onlyWithReceipt = searchParams.get('onlyWithReceipt') === 'true';
    const categoryId = searchParams.get('categoryId') ? Number(searchParams.get('categoryId')) : null;
    const search = (searchParams.get('search') || '').trim().toLowerCase();

    const catMap = categoriesMap();
    let list = userTransactions().map((t) => enrichTransaction(t, catMap));

    if (!allPeriods) {
      const { start, end } = monthBoundsEpochDays(monthParam);
      list = list.filter((t) => t.dateEpochDay >= start && t.dateEpochDay <= end);
    }
    if (typeFilter === 'EXPENSE' || typeFilter === 'INCOME') {
      list = list.filter((t) => t.type === typeFilter);
    }
    if (onlyEssential) {
      list = list.filter((t) => t.type === 'EXPENSE' && t.category.isEssential);
    }
    if (onlyWithReceipt) {
      list = list.filter((t) => Boolean(t.receiptFileName));
    }
    if (categoryId) {
      list = list.filter((t) => t.categoryId === categoryId);
    }
    if (search) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(search) ||
          (t.notes || '').toLowerCase().includes(search) ||
          t.category.name.toLowerCase().includes(search)
      );
    }

    return { transactions: list };
  }

  if (method === 'POST' && pathname === '/api/transactions') {
    const title = String(body.title || '').trim();
    const amountCents = Math.round(Number(body.amountCents) || 0);
    const type = body.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    if (!title) throw new HttpError(400, 'Descreva o que foi gasto ou recebido.');
    if (amountCents <= 0) throw new HttpError(400, 'Informe um valor maior que zero.');

    const cats = userCategories();
    const category =
      cats.find((c) => c.id === Number(body.categoryId)) ||
      cats.find((c) => c.type === type) ||
      cats[0];
    if (!category) throw new HttpError(400, 'Selecione uma categoria válida.');

    const dateEpochDay =
      body.dateEpochDay !== undefined
        ? Number(body.dateEpochDay)
        : body.isoDate
          ? isoDateToEpochDay(body.isoDate)
          : todayEpochDay();

    const paymentMethod = VALID_METHODS.includes(body.paymentMethod) ? body.paymentMethod : 'PIX';
    let receiptFileName = null;
    if (body.receiptDataUrl) {
      receiptFileName = store.saveImageBase64(body.receiptDataUrl, 'receipt');
    }

    const now = Date.now();
    const tx = {
      id: store.nextId(),
      clientUid: body.clientUid ? String(body.clientUid) : crypto.randomUUID(),
      userId: user.id,
      title,
      amountCents,
      type,
      categoryId: category.id,
      dateEpochDay,
      paymentMethod,
      notes: String(body.notes || '').trim(),
      receiptFileName,
      createdAt: now,
      updatedAt: now,
    };

    state.transactions.push(tx);
    store.persist();
    return { transaction: enrichTransaction(tx, categoriesMap()) };
  }

  const txMatch = /^\/api\/transactions\/(\d+)$/.exec(pathname);
  if (txMatch) {
    const txId = Number(txMatch[1]);
    const idx = state.transactions.findIndex((t) => t.id === txId && t.userId === user.id);
    if (idx === -1) throw new HttpError(404, 'Lançamento não encontrado.');
    const existing = state.transactions[idx];

    if (method === 'PUT') {
      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      const amountCents =
        body.amountCents !== undefined ? Math.round(Number(body.amountCents)) : existing.amountCents;
      const type =
        body.type === 'INCOME' || body.type === 'EXPENSE' ? body.type : existing.type;
      if (!title) throw new HttpError(400, 'Descreva o lançamento.');
      if (amountCents <= 0) throw new HttpError(400, 'O valor deve ser maior que zero.');

      const cats = userCategories();
      const category =
        cats.find((c) => c.id === Number(body.categoryId ?? existing.categoryId)) ||
        cats.find((c) => c.type === type) ||
        cats[0];

      const dateEpochDay =
        body.dateEpochDay !== undefined
          ? Number(body.dateEpochDay)
          : body.isoDate
            ? isoDateToEpochDay(body.isoDate)
            : existing.dateEpochDay;

      let receiptFileName = existing.receiptFileName;
      if (body.removeReceipt) {
        store.deleteImageFile(existing.receiptFileName);
        receiptFileName = null;
      } else if (body.receiptDataUrl) {
        store.deleteImageFile(existing.receiptFileName);
        receiptFileName = store.saveImageBase64(body.receiptDataUrl, 'receipt');
      }

      const updated = {
        ...existing,
        title,
        amountCents,
        type,
        categoryId: category.id,
        dateEpochDay,
        paymentMethod: VALID_METHODS.includes(body.paymentMethod)
          ? body.paymentMethod
          : existing.paymentMethod,
        notes: body.notes !== undefined ? String(body.notes).trim() : existing.notes,
        receiptFileName,
        updatedAt: Date.now(),
      };
      state.transactions[idx] = updated;
      store.persist();
      return { transaction: enrichTransaction(updated, categoriesMap()) };
    }

    if (method === 'DELETE') {
      store.deleteImageFile(existing.receiptFileName);
      state.deletedTransactions.push({
        userId: user.id,
        clientUid: existing.clientUid,
        deletedAt: Date.now(),
      });
      state.transactions.splice(idx, 1);
      store.persist();
      return { deletedId: txId, clientUid: existing.clientUid };
    }
  }

  // Cofrinhos (PicPay-style savings pockets)
  if (method === 'GET' && pathname === '/api/cofrinhos') {
    const list = state.cofrinhos
      .filter((c) => c.userId === user.id)
      .sort((a, b) => b.createdAt - a.createdAt);
    return { cofrinhos: list };
  }

  if (method === 'POST' && pathname === '/api/cofrinhos') {
    const name = String(body.name || '').trim();
    const targetCents = Math.max(100, Math.round(Number(body.targetCents) || 0));
    const initialCents = Math.max(0, Math.round(Number(body.initialCents) || 0));
    if (!name) throw new HttpError(400, 'Dê um nome para o seu Cofrinho.');

    const cofrinho = {
      id: store.nextId(),
      userId: user.id,
      name,
      targetCents,
      savedCents: initialCents,
      color: String(body.color || '#11C76F'),
      iconKey: String(body.iconKey || 'SAVINGS'),
      createdAt: Date.now(),
      movements:
        initialCents > 0
          ? [
              {
                id: store.nextId(),
                type: 'DEPOSIT',
                amountCents: initialCents,
                note: 'Depósito inicial',
                createdAt: Date.now(),
              },
            ]
          : [],
    };
    state.cofrinhos.push(cofrinho);
    store.persist();
    return { cofrinho };
  }

  const cofrinhoMoveMatch = /^\/api\/cofrinhos\/(\d+)\/movement$/.exec(pathname);
  if (method === 'POST' && cofrinhoMoveMatch) {
    const id = Number(cofrinhoMoveMatch[1]);
    const cofrinho = state.cofrinhos.find((c) => c.id === id && c.userId === user.id);
    if (!cofrinho) throw new HttpError(404, 'Cofrinho não encontrado.');

    const type = body.type === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT';
    const amountCents = Math.round(Number(body.amountCents) || 0);
    if (amountCents <= 0) throw new HttpError(400, 'Informe um valor válido.');
    if (type === 'WITHDRAW' && amountCents > cofrinho.savedCents) {
      throw new HttpError(400, 'Saldo insuficiente no cofrinho para resgate.');
    }

    cofrinho.savedCents += type === 'DEPOSIT' ? amountCents : -amountCents;
    cofrinho.movements.unshift({
      id: store.nextId(),
      type,
      amountCents,
      note: String(body.note || (type === 'DEPOSIT' ? 'Valor guardado' : 'Resgate')).trim(),
      createdAt: Date.now(),
    });
    store.persist();
    return { cofrinho };
  }

  const cofrinhoDeleteMatch = /^\/api\/cofrinhos\/(\d+)$/.exec(pathname);
  if (method === 'DELETE' && cofrinhoDeleteMatch) {
    const id = Number(cofrinhoDeleteMatch[1]);
    const idx = state.cofrinhos.findIndex((c) => c.id === id && c.userId === user.id);
    if (idx === -1) throw new HttpError(404, 'Cofrinho não encontrado.');
    state.cofrinhos.splice(idx, 1);
    store.persist();
    return { deletedId: id };
  }

  // POST /api/sync — Bidirectional Android App <-> Web Sync
  if (method === 'POST' && pathname === '/api/sync') {
    const incomingCategories = Array.isArray(body.categories) ? body.categories : [];
    const incomingTransactions = Array.isArray(body.transactions) ? body.transactions : [];
    const deletedClientUids = Array.isArray(body.deletedClientUids) ? body.deletedClientUids : [];

    // 1. Update budget if client sent non-negative value & requested
    if (typeof body.monthlyBudgetCents === 'number' && body.monthlyBudgetCents > 0) {
      user.monthlyBudgetCents = Math.round(body.monthlyBudgetCents);
    }

    // 2. Merge categories by case-insensitive (name + type)
    for (const rawCat of incomingCategories) {
      if (!rawCat?.name) continue;
      const type = rawCat.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
      const normName = String(rawCat.name).trim().toLowerCase();
      const existing = state.categories.find(
        (c) => c.userId === user.id && c.type === type && c.name.trim().toLowerCase() === normName
      );
      if (!existing) {
        state.categories.push(store.normalizeCategoryInput(rawCat, user.id));
      } else if (!existing.isDefault) {
        existing.iconKey = rawCat.iconKey || existing.iconKey;
        existing.isEssential = type === 'EXPENSE' ? Boolean(rawCat.isEssential) : false;
      }
    }

    // 3. Apply deletions from client
    for (const uid of deletedClientUids) {
      const idx = state.transactions.findIndex(
        (t) => t.userId === user.id && t.clientUid === uid
      );
      if (idx !== -1) {
        store.deleteImageFile(state.transactions[idx].receiptFileName);
        state.transactions.splice(idx, 1);
      }
      if (!state.deletedTransactions.some((d) => d.userId === user.id && d.clientUid === uid)) {
        state.deletedTransactions.push({ userId: user.id, clientUid: uid, deletedAt: Date.now() });
      }
    }

    const serverDeletedSet = new Set(
      state.deletedTransactions.filter((d) => d.userId === user.id).map((d) => d.clientUid)
    );

    // 4. Upsert transactions by clientUid
    const cats = userCategories();
    for (const rawTx of incomingTransactions) {
      const clientUid = String(rawTx.clientUid || '').trim();
      if (!clientUid || serverDeletedSet.has(clientUid)) continue;
      const title = String(rawTx.title || '').trim();
      const amountCents = Math.round(Number(rawTx.amountCents) || 0);
      if (!title || amountCents <= 0) continue;

      const type = rawTx.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
      const catNameNorm = String(rawTx.categoryName || '').trim().toLowerCase();
      const matchedCat =
        cats.find((c) => c.type === type && c.name.trim().toLowerCase() === catNameNorm) ||
        cats.find((c) => c.type === type) ||
        cats[0];

      const existing = state.transactions.find(
        (t) => t.userId === user.id && t.clientUid === clientUid
      );

      let receiptFileName = existing?.receiptFileName || null;
      if (rawTx.receiptBase64 && !receiptFileName) {
        try {
          receiptFileName = store.saveImageBase64(rawTx.receiptBase64, 'receipt');
        } catch {
          // ignore malformed image during sync
        }
      }

      if (!existing) {
        state.transactions.push({
          id: store.nextId(),
          clientUid,
          userId: user.id,
          title,
          amountCents,
          type,
          categoryId: matchedCat.id,
          dateEpochDay: Number(rawTx.dateEpochDay || todayEpochDay()),
          paymentMethod: VALID_METHODS.includes(rawTx.paymentMethod) ? rawTx.paymentMethod : 'PIX',
          notes: String(rawTx.notes || '').trim(),
          receiptFileName,
          createdAt: Number(rawTx.createdAtMillis || Date.now()),
          updatedAt: Date.now(),
        });
      } else {
        existing.title = title;
        existing.amountCents = amountCents;
        existing.type = type;
        existing.categoryId = matchedCat.id;
        existing.dateEpochDay = Number(rawTx.dateEpochDay || existing.dateEpochDay);
        existing.paymentMethod = VALID_METHODS.includes(rawTx.paymentMethod)
          ? rawTx.paymentMethod
          : existing.paymentMethod;
        existing.notes = String(rawTx.notes ?? existing.notes).trim();
        existing.receiptFileName = receiptFileName;
        existing.updatedAt = Date.now();
      }
    }

    store.persist();

    const finalCatMap = categoriesMap();
    const includeReceiptBase64 = Boolean(body.includeReceiptBase64);
    const syncedTransactions = await Promise.all(
      userTransactions().map(async (tx) => {
        const enriched = enrichTransaction(tx, finalCatMap);
        let receiptBase64 = null;
        if (includeReceiptBase64 && tx.receiptFileName) {
          const imgPath = store.ensureImageFilePath
            ? await store.ensureImageFilePath(tx.receiptFileName)
            : path.join(store.uploadsDir, tx.receiptFileName);
          if (imgPath && fs.existsSync(imgPath)) {
            try {
              receiptBase64 = fs.readFileSync(imgPath).toString('base64');
            } catch {
              receiptBase64 = null;
            }
          }
        }
        return {
          ...enriched,
          categoryName: enriched.category.name,
          receiptBase64,
        };
      })
    );

    return {
      syncedAt: Date.now(),
      monthlyBudgetCents: user.monthlyBudgetCents || 0,
      categories: userCategories(),
      transactions: syncedTransactions,
      deletedClientUids: Array.from(serverDeletedSet),
    };
  }

  return undefined;
}
