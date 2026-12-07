import crypto from 'node:crypto';
import fs from 'node:fs';
import { HttpError } from './httpHelpers.js';
import { resolveMailSettings, sendChargeEmail } from './mailer.js';

function guessMime(fileName) {
  const l = String(fileName || '').toLowerCase();
  if (l.endsWith('.pdf')) return 'application/pdf';
  if (l.endsWith('.png')) return 'image/png';
  if (l.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function handleSystemAndBackupRoutes({
  method,
  pathname,
  searchParams,
  body,
  user,
  store,
}) {
  if (!user) return undefined;
  const { state } = store;

  // GET /api/settings/email — check if automatic email charging is configured
  if (method === 'GET' && pathname === '/api/settings/email') {
    const cfg = resolveMailSettings(state);
    return {
      isConfigured: cfg.isConfigured,
      mode: cfg.mode,
      googleScriptUrl: cfg.googleScriptUrl,
      googleScriptSecret: cfg.googleScriptSecret,
      smtpHost: cfg.smtpHost,
      smtpPort: cfg.smtpPort,
      smtpUser: cfg.smtpUser,
      hasSmtpPass: Boolean(cfg.smtpPass),
      hasResendKey: Boolean(cfg.resendApiKey),
      resendFrom: cfg.resendFrom,
    };
  }

  // PUT /api/settings/email — save Google Apps Script URL, Gmail SMTP, or Resend API key
  if (method === 'PUT' && pathname === '/api/settings/email') {
    const prev = state.mailSettings || {};
    state.mailSettings = {
      googleScriptUrl:
        body.googleScriptUrl !== undefined
          ? String(body.googleScriptUrl || '').trim()
          : prev.googleScriptUrl || '',
      googleScriptSecret:
        body.googleScriptSecret !== undefined
          ? String(body.googleScriptSecret || 'bolsofacil-mail').trim()
          : prev.googleScriptSecret || 'bolsofacil-mail',
      smtpHost: String(body.smtpHost ?? prev.smtpHost ?? 'smtp.gmail.com').trim(),
      smtpPort: Number(body.smtpPort ?? prev.smtpPort ?? 465),
      smtpUser: String(body.smtpUser ?? prev.smtpUser ?? '').trim(),
      smtpPass:
        body.smtpPass !== undefined
          ? String(body.smtpPass || '').replace(/\s+/g, '').trim()
          : prev.smtpPass || '',
      resendApiKey:
        body.resendApiKey !== undefined
          ? String(body.resendApiKey || '').trim()
          : prev.resendApiKey || '',
      resendFrom: String(
        body.resendFrom ?? prev.resendFrom ?? 'BolsoFácil <onboarding@resend.dev>'
      ).trim(),
    };
    store.persist();
    const cfg = resolveMailSettings(state);
    return {
      message: cfg.isConfigured
        ? 'Conta de e-mail oficial de cobranças ativada!'
        : 'Configurações de e-mail limpas (usando abertura rápida no Gmail/App).',
      isConfigured: cfg.isConfigured,
      mode: cfg.mode,
      googleScriptUrl: cfg.googleScriptUrl,
      smtpUser: cfg.smtpUser,
    };
  }

  // POST /api/settings/email/test — send a test charge email to logged-in user
  if (method === 'POST' && pathname === '/api/settings/email/test') {
    const cfg = resolveMailSettings(state);
    if (!cfg.isConfigured) {
      throw new HttpError(
        400,
        'Configure seu Gmail + Senha de App (16 letras) ou chave Resend antes de testar o envio direto.'
      );
    }
    await sendChargeEmail({
      storeState: state,
      toEmail: user.email,
      toName: user.name,
      fromName: user.name,
      familyName: 'Teste BolsoFácil',
      chargeTitle: 'Confirmação de E-mail Automático',
      amountCents: 4500,
      message: 'Seu envio automático de lembretes e cobranças por e-mail está funcionando perfeitamente!',
      pixKey: user.email,
      appUrl: body.appUrl || '',
    });
    return { message: `E-mail de teste enviado com sucesso para ${user.email}!` };
  }

  // GET /api/backup/export — Export complete personal + family vault JSON (forward-compatible)
  if (method === 'GET' && pathname === '/api/backup/export') {
    const includeReceipts = searchParams.get('includeReceipts') !== '0';

    const myCategories = state.categories.filter((c) => c.userId === user.id);
    const myTransactions = state.transactions.filter((t) => t.userId === user.id);
    const myCofrinhos = state.cofrinhos.filter((c) => c.userId === user.id);

    const myFamilies = state.families.filter((f) =>
      f.members.some((m) => m.userId === user.id)
    );
    const myFamilyIds = new Set(myFamilies.map((f) => f.id));

    const relatedUserIds = new Set([user.id]);
    for (const fam of myFamilies) {
      for (const m of fam.members) relatedUserIds.add(m.userId);
    }

    const memberDirectory = state.users
      .filter((u) => relatedUserIds.has(u.id))
      .map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        email: u.email,
        avatarColor: u.avatarColor || '#11C76F',
        accountType: u.accountType || 'PERSONAL',
      }));

    const familyBills = state.familyBills.filter((b) => myFamilyIds.has(b.familyId));
    const familyCharges = (state.familyCharges || []).filter((c) => myFamilyIds.has(c.familyId));
    const feedPosts = state.feedPosts.filter(
      (p) => p.userId === user.id || (p.familyId && myFamilyIds.has(p.familyId))
    );

    const receiptFiles = {};
    if (includeReceipts) {
      const fileNames = new Set();
      myTransactions.forEach((t) => t.receiptFileName && fileNames.add(t.receiptFileName));
      familyBills.forEach((b) =>
        (b.shares || []).forEach((s) => {
          if (s.receiptFileName) fileNames.add(s.receiptFileName);
          (s.payments || []).forEach((p) => p.receiptFileName && fileNames.add(p.receiptFileName));
        })
      );
      feedPosts.forEach((p) => p.imageFileName && fileNames.add(p.imageFileName));

      for (const fn of fileNames) {
        const localPath = store.ensureImageFilePath
          ? await store.ensureImageFilePath(fn)
          : store.getImageFilePath(fn);
        if (localPath && fs.existsSync(localPath)) {
          try {
            const buf = fs.readFileSync(localPath);
            if (buf.length <= 5 * 1024 * 1024) {
              receiptFiles[fn] = `data:${guessMime(fn)};base64,${buf.toString('base64')}`;
            }
          } catch {
            // skip unreadable receipt
          }
        }
      }
    }

    return {
      backupFormat: 'BOLSOFACIL_VAULT_V2',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      owner: {
        name: user.name,
        username: user.username,
        email: user.email,
        monthlyBudgetCents: user.monthlyBudgetCents || 0,
        bio: user.bio || '',
        avatarColor: user.avatarColor || '#11C76F',
      },
      personal: {
        categories: myCategories,
        transactions: myTransactions,
        cofrinhos: myCofrinhos,
      },
      familyVault: {
        memberDirectory,
        families: myFamilies,
        familyBills,
        familyCharges,
        feedPosts,
      },
      receiptFiles,
    };
  }

  // POST /api/backup/import — Import / Merge backup into current or future site versions without losing updates!
  if (method === 'POST' && pathname === '/api/backup/import') {
    const vault = body.backup;
    if (!vault || typeof vault !== 'object') {
      throw new HttpError(400, 'Arquivo de backup inválido.');
    }
    const mode = body.mode === 'REPLACE_PERSONAL_AND_FAMILIES' ? 'REPLACE' : 'MERGE';

    // 1. Restore embedded receipt/image files if present
    const fileRemap = new Map();
    if (vault.receiptFiles && typeof vault.receiptFiles === 'object') {
      for (const [oldName, dataUrl] of Object.entries(vault.receiptFiles)) {
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
          try {
            const existing = store.getImageFilePath(oldName);
            if (existing) {
              fileRemap.set(oldName, oldName);
            } else {
              const savedName = store.saveImageBase64(dataUrl, 'restored');
              if (savedName) fileRemap.set(oldName, savedName);
            }
          } catch {
            // ignore malformed attachment
          }
        }
      }
    }
    const resolveRestoredFile = (fn) => (fn ? fileRemap.get(fn) || fn : null);

    // 2. Map member user IDs from backup to live users (by email or username; create placeholder account if member hasn't registered yet on new server!)
    const userIdMap = new Map();
    const dir = Array.isArray(vault.familyVault?.memberDirectory)
      ? vault.familyVault.memberDirectory
      : [];

    for (const oldU of dir) {
      const normEmail = String(oldU.email || '').trim().toLowerCase();
      const normUser = String(oldU.username || '').trim().toLowerCase();
      let matched =
        (normEmail && state.users.find((u) => u.email.toLowerCase() === normEmail)) ||
        (normUser && state.users.find((u) => u.username.toLowerCase() === normUser));

      if (!matched && normEmail === user.email.toLowerCase()) {
        matched = user;
      }

      if (!matched && normEmail) {
        // Create lightweight member account so family shares & balances remain 100% intact!
        matched = {
          id: store.nextId(),
          name: String(oldU.name || 'Integrante'),
          username:
            normUser && !state.users.some((u) => u.username.toLowerCase() === normUser)
              ? normUser
              : `${normUser || 'membro'}_${Math.floor(100 + Math.random() * 899)}`,
          email: normEmail,
          passwordHash: user.passwordHash,
          bio: '',
          accountType: oldU.accountType || 'FAMILY',
          avatarColor: oldU.avatarColor || '#0F766E',
          monthlyBudgetCents: 0,
          hideValues: false,
          themeMode: 'LIGHT',
          createdAt: Date.now(),
        };
        state.users.push(matched);
        store.seedCategoriesForUser(matched.id);
      }

      if (matched) {
        userIdMap.set(Number(oldU.id), matched.id);
      }
    }

    // Also map backup owner id if present in personal transactions
    const sampleOldOwnerId =
      vault.personal?.transactions?.[0]?.userId ||
      vault.personal?.categories?.[0]?.userId;
    if (sampleOldOwnerId && !userIdMap.has(Number(sampleOldOwnerId))) {
      userIdMap.set(Number(sampleOldOwnerId), user.id);
    }

    if (vault.owner?.monthlyBudgetCents && (!user.monthlyBudgetCents || mode === 'REPLACE')) {
      user.monthlyBudgetCents = Number(vault.owner.monthlyBudgetCents) || 0;
    }

    if (mode === 'REPLACE') {
      state.transactions = state.transactions.filter((t) => t.userId !== user.id);
      state.cofrinhos = state.cofrinhos.filter((c) => c.userId !== user.id);
    }

    // 3. Categories merge/remap
    store.seedCategoriesForUser(user.id);
    const catIdMap = new Map();
    const incomingCats = Array.isArray(vault.personal?.categories) ? vault.personal.categories : [];
    for (const oldCat of incomingCats) {
      const type = oldCat.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
      const normName = String(oldCat.name || '').trim().toLowerCase();
      let targetCat = state.categories.find(
        (c) => c.userId === user.id && c.type === type && c.name.trim().toLowerCase() === normName
      );
      if (!targetCat && normName) {
        targetCat = store.normalizeCategoryInput(oldCat, user.id);
        state.categories.push(targetCat);
      }
      if (targetCat) {
        catIdMap.set(Number(oldCat.id), targetCat.id);
      }
    }

    const fallbackExpenseCat =
      state.categories.find((c) => c.userId === user.id && c.type === 'EXPENSE') ||
      state.categories.find((c) => c.userId === user.id);
    const fallbackIncomeCat =
      state.categories.find((c) => c.userId === user.id && c.type === 'INCOME') ||
      fallbackExpenseCat;

    // 4. Personal transactions merge
    let importedTxCount = 0;
    const incomingTxs = Array.isArray(vault.personal?.transactions)
      ? vault.personal.transactions
      : [];
    for (const oldTx of incomingTxs) {
      const uid = String(oldTx.clientUid || '').trim() || crypto.randomUUID();
      const alreadyExists = state.transactions.some(
        (t) =>
          t.userId === user.id &&
          (t.clientUid === uid ||
            (t.title === oldTx.title &&
              t.amountCents === oldTx.amountCents &&
              t.dateEpochDay === oldTx.dateEpochDay))
      );
      if (alreadyExists) continue;

      const type = oldTx.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
      const mappedCatId =
        catIdMap.get(Number(oldTx.categoryId)) ||
        (type === 'INCOME' ? fallbackIncomeCat?.id : fallbackExpenseCat?.id);

      state.transactions.push({
        id: store.nextId(),
        clientUid: uid,
        userId: user.id,
        title: String(oldTx.title || 'Lançamento'),
        amountCents: Math.max(1, Math.round(Number(oldTx.amountCents) || 0)),
        type,
        categoryId: mappedCatId,
        dateEpochDay: Number(oldTx.dateEpochDay) || Math.floor(Date.now() / 86_400_000),
        paymentMethod: String(oldTx.paymentMethod || 'PIX'),
        notes: String(oldTx.notes || ''),
        receiptFileName: resolveRestoredFile(oldTx.receiptFileName),
        createdAt: Number(oldTx.createdAt) || Date.now(),
        updatedAt: Date.now(),
      });
      importedTxCount++;
    }

    // 5. Cofrinhos merge
    let importedCofCount = 0;
    const incomingCofs = Array.isArray(vault.personal?.cofrinhos) ? vault.personal.cofrinhos : [];
    for (const oldCof of incomingCofs) {
      const exists = state.cofrinhos.some(
        (c) =>
          c.userId === user.id &&
          c.name.trim().toLowerCase() === String(oldCof.name || '').trim().toLowerCase()
      );
      if (exists) continue;
      state.cofrinhos.push({
        id: store.nextId(),
        userId: user.id,
        name: String(oldCof.name || 'Cofrinho'),
        targetCents: Math.max(100, Number(oldCof.targetCents) || 10000),
        savedCents: Math.max(0, Number(oldCof.savedCents) || 0),
        color: String(oldCof.color || '#11C76F'),
        iconKey: String(oldCof.iconKey || 'SAVINGS'),
        createdAt: Number(oldCof.createdAt) || Date.now(),
        movements: Array.isArray(oldCof.movements) ? oldCof.movements : [],
      });
      importedCofCount++;
    }

    // 6. Families & Family Bills forward-compatible merge
    let importedFamiliesCount = 0;
    let importedBillsCount = 0;
    const famIdMap = new Map();
    const incomingFams = Array.isArray(vault.familyVault?.families)
      ? vault.familyVault.families
      : [];

    for (const oldFam of incomingFams) {
      let targetFam = state.families.find(
        (f) =>
          (oldFam.inviteCode && f.inviteCode === oldFam.inviteCode) ||
          (f.name.trim().toLowerCase() === String(oldFam.name || '').trim().toLowerCase() &&
            f.members.some((m) => m.userId === user.id))
      );

      const mappedMembers = (oldFam.members || [])
        .map((m) => ({
          userId: userIdMap.get(Number(m.userId)) || (m.role === 'AUTHOR' ? user.id : null),
          role: m.role || 'MEMBER',
          joinedAt: Number(m.joinedAt) || Date.now(),
        }))
        .filter((m) => m.userId !== null);

      if (!mappedMembers.some((m) => m.userId === user.id)) {
        mappedMembers.push({ userId: user.id, role: 'MEMBER', joinedAt: Date.now() });
      }

      if (!targetFam) {
        const mappedOwnerId = userIdMap.get(Number(oldFam.ownerId)) || user.id;
        targetFam = {
          id: store.nextId(),
          name: String(oldFam.name || 'Família'),
          description: String(oldFam.description || ''),
          groupType: oldFam.groupType || 'FAMILY',
          pixKey: String(oldFam.pixKey || ''),
          inviteCode:
            oldFam.inviteCode && !state.families.some((f) => f.inviteCode === oldFam.inviteCode)
              ? oldFam.inviteCode
              : `BF-${crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5)}`,
          ownerId: mappedOwnerId,
          createdAt: Number(oldFam.createdAt) || Date.now(),
          members: mappedMembers,
        };
        state.families.push(targetFam);
        importedFamiliesCount++;
      } else {
        if (!targetFam.pixKey && oldFam.pixKey) targetFam.pixKey = oldFam.pixKey;
        for (const mm of mappedMembers) {
          if (!targetFam.members.some((em) => em.userId === mm.userId)) {
            targetFam.members.push(mm);
          }
        }
      }
      famIdMap.set(Number(oldFam.id), targetFam.id);
    }

    const incomingBills = Array.isArray(vault.familyVault?.familyBills)
      ? vault.familyVault.familyBills
      : [];
    for (const oldBill of incomingBills) {
      const targetFamilyId = famIdMap.get(Number(oldBill.familyId));
      if (!targetFamilyId) continue;

      const duplicate = state.familyBills.some(
        (b) =>
          b.familyId === targetFamilyId &&
          b.title === oldBill.title &&
          b.totalAmountCents === oldBill.totalAmountCents &&
          b.competenceMonth === oldBill.competenceMonth
      );
      if (duplicate) continue;

      const mappedShares = (oldBill.shares || [])
        .map((s) => {
          const mappedUid = userIdMap.get(Number(s.userId));
          if (!mappedUid) return null;
          const amountCents = Math.max(0, Number(s.amountCents) || 0);
          const instTotal = Math.max(1, Number(s.installmentsTotal) || 1);
          const paidCents =
            s.paidAmountCents !== undefined
              ? Number(s.paidAmountCents)
              : s.status === 'CONFIRMED'
                ? amountCents
                : 0;
          return {
            ...s,
            userId: mappedUid,
            amountCents,
            installmentsTotal: instTotal,
            paidAmountCents: paidCents,
            paidInstallments:
              s.paidInstallments !== undefined
                ? Number(s.paidInstallments)
                : paidCents >= amountCents
                  ? instTotal
                  : 0,
            receiptFileName: resolveRestoredFile(s.receiptFileName),
            confirmedByUserId: s.confirmedByUserId
              ? userIdMap.get(Number(s.confirmedByUserId)) || user.id
              : null,
            payments: Array.isArray(s.payments)
              ? s.payments.map((p) => ({
                  ...p,
                  receiptFileName: resolveRestoredFile(p.receiptFileName),
                }))
              : [],
          };
        })
        .filter(Boolean);

      if (mappedShares.length === 0) continue;

      state.familyBills.push({
        ...oldBill,
        id: store.nextId(),
        familyId: targetFamilyId,
        createdByUserId: userIdMap.get(Number(oldBill.createdByUserId)) || user.id,
        paidByUserId:
          userIdMap.get(Number(oldBill.paidByUserId || oldBill.createdByUserId)) || user.id,
        expenseKind: oldBill.expenseKind || 'MONTHLY_ESSENTIAL',
        dueDate: '',
        shares: mappedShares,
      });
      importedBillsCount++;
    }

    store.persist();
    return {
      message: `Backup restaurado com sucesso! ${importedTxCount} lançamento(s), ${importedCofCount} cofrinho(s), ${importedFamiliesCount} família(s) e ${importedBillsCount} conta(s) do grupo integrados.`,
      stats: {
        importedTxCount,
        importedCofCount,
        importedFamiliesCount,
        importedBillsCount,
      },
    };
  }

  return undefined;
}
