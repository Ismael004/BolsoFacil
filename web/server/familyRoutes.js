import crypto from 'node:crypto';
import { generateInviteCode } from './auth.js';
import { currentYearMonth, formatCentsBr, todayEpochDay } from './dateCurrency.js';
import { HttpError } from './httpHelpers.js';
import { resolveMailSettings, sendChargeEmail } from './mailer.js';

const VALID_EXPENSE_KINDS = [
  'MONTHLY_ESSENTIAL',
  'MONTHLY_VARIABLE',
  'FOOD_SPLIT',
  'LONG_TERM',
];

function enrichUserBrief(u) {
  if (!u) return { id: 0, name: 'Usuário', username: 'usuario', avatarColor: '#64748B' };
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    avatarColor: u.avatarColor || '#11C76F',
  };
}

export function splitEqualCents(totalCents, count) {
  if (count <= 0) return [];
  const safeTotal = Math.max(0, Math.round(Number(totalCents) || 0));
  const base = Math.floor(safeTotal / count);
  const remainder = safeTotal - base * count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}

export function splitWeightedCents(totalCents, weights) {
  if (!Array.isArray(weights) || weights.length === 0) return [];
  const safeTotal = Math.max(0, Math.round(Number(totalCents) || 0));
  const cleanWeights = weights.map((w) => Math.max(0, Number(w) || 0));
  const weightSum = cleanWeights.reduce((acc, w) => acc + w, 0);
  if (weightSum <= 0) {
    return splitEqualCents(safeTotal, weights.length);
  }

  const raw = cleanWeights.map((w) => (safeTotal * w) / weightSum);
  const floored = raw.map((val) => Math.floor(val));
  let remainder = safeTotal - floored.reduce((acc, v) => acc + v, 0);

  const order = raw
    .map((val, idx) => ({ idx, frac: val - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }
  return floored;
}

function hydrateShareRuntime(rawShare) {
  const amountCents = Math.max(0, Math.round(Number(rawShare.amountCents) || 0));
  const installmentsTotal = Math.min(48, Math.max(1, Math.round(Number(rawShare.installmentsTotal) || 1)));

  let paidAmountCents = rawShare.paidAmountCents;
  let paidInstallments = rawShare.paidInstallments;
  let pendingAmountCents = rawShare.pendingAmountCents;
  let pendingInstallmentsCount = rawShare.pendingInstallmentsCount;

  if (paidAmountCents === undefined) {
    if (rawShare.status === 'CONFIRMED') {
      paidAmountCents = amountCents;
      paidInstallments = installmentsTotal;
    } else {
      paidAmountCents = 0;
      paidInstallments = 0;
    }
  }
  if (pendingAmountCents === undefined) {
    if (rawShare.status === 'WAITING_AUTHOR') {
      pendingAmountCents = Math.max(0, amountCents - paidAmountCents);
      pendingInstallmentsCount = Math.max(1, installmentsTotal - (paidInstallments || 0));
    } else {
      pendingAmountCents = 0;
      pendingInstallmentsCount = 0;
    }
  }

  paidAmountCents = Math.min(amountCents, Math.max(0, Math.round(Number(paidAmountCents) || 0)));
  pendingAmountCents = Math.min(
    Math.max(0, amountCents - paidAmountCents),
    Math.max(0, Math.round(Number(pendingAmountCents) || 0))
  );
  paidInstallments = Math.min(
    installmentsTotal,
    Math.max(0, Math.round(Number(paidInstallments) || 0))
  );
  pendingInstallmentsCount = Math.min(
    Math.max(0, installmentsTotal - paidInstallments),
    Math.max(0, Math.round(Number(pendingInstallmentsCount) || 0))
  );

  if (paidAmountCents >= amountCents && amountCents > 0) {
    paidInstallments = installmentsTotal;
    pendingAmountCents = 0;
    pendingInstallmentsCount = 0;
  }

  const remainingCents = Math.max(0, amountCents - paidAmountCents - pendingAmountCents);
  const remainingInstallments = Math.max(
    0,
    installmentsTotal - paidInstallments - pendingInstallmentsCount
  );

  const installmentValueCents =
    installmentsTotal > 0 ? Math.ceil(amountCents / installmentsTotal) : amountCents;
  const nextInstallmentCents =
    remainingCents <= 0
      ? 0
      : remainingInstallments <= 1
        ? remainingCents
        : Math.ceil(remainingCents / remainingInstallments);

  let status = 'PENDING';
  if (amountCents > 0 && paidAmountCents >= amountCents) {
    status = 'CONFIRMED';
  } else if (pendingAmountCents > 0) {
    status = 'WAITING_AUTHOR';
  } else if (paidAmountCents > 0) {
    status = 'PARTIAL';
  }

  const payments = Array.isArray(rawShare.payments) ? rawShare.payments : [];

  return {
    ...rawShare,
    amountCents,
    portions: Math.max(1, Number(rawShare.portions) || 1),
    installmentsTotal,
    paidInstallments,
    paidAmountCents,
    pendingInstallmentsCount,
    pendingAmountCents,
    remainingCents,
    remainingInstallments,
    installmentValueCents,
    nextInstallmentCents,
    status,
    payments,
  };
}

function syncShareMutableFields(share) {
  const hydrated = hydrateShareRuntime(share);
  share.amountCents = hydrated.amountCents;
  share.portions = hydrated.portions;
  share.installmentsTotal = hydrated.installmentsTotal;
  share.paidInstallments = hydrated.paidInstallments;
  share.paidAmountCents = hydrated.paidAmountCents;
  share.pendingInstallmentsCount = hydrated.pendingInstallmentsCount;
  share.pendingAmountCents = hydrated.pendingAmountCents;
  share.status = hydrated.status;
  if (!Array.isArray(share.payments)) {
    share.payments = [];
  }
  return hydrated;
}

function enrichFamily(family, state, currentUserId, competenceMonth = null) {
  const usersById = new Map(state.users.map((u) => [u.id, u]));
  const members = family.members.map((m) => ({
    ...m,
    isOwner: m.userId === family.ownerId,
    user: enrichUserBrief(usersById.get(m.userId)),
  }));

  let bills = state.familyBills.filter((b) => b.familyId === family.id);
  if (competenceMonth) {
    bills = bills.filter((b) => {
      const kind = b.expenseKind || 'MONTHLY_ESSENTIAL';
      // Compras longas atravessam os meses até serem quitadas (e continuam visíveis no histórico do grupo)
      if (kind === 'LONG_TERM') return true;
      return b.competenceMonth === competenceMonth;
    });
  }
  bills.sort((a, b) => b.createdAt - a.createdAt);

  const enrichedBills = bills.map((bill) => {
    const expenseKind = VALID_EXPENSE_KINDS.includes(bill.expenseKind)
      ? bill.expenseKind
      : 'MONTHLY_ESSENTIAL';

    const shares = bill.shares.map((rawS) => {
      const s = hydrateShareRuntime(rawS);
      const enrichedPayments = s.payments.map((p) => ({
        ...p,
        receiptUrl: p.receiptFileName ? `/uploads/${p.receiptFileName}` : null,
        isPdfReceipt: Boolean(p.receiptFileName && p.receiptFileName.toLowerCase().endsWith('.pdf')),
      }));
      return {
        ...s,
        payments: enrichedPayments,
        receiptUrl: s.receiptFileName ? `/uploads/${s.receiptFileName}` : null,
        isPdfReceipt: Boolean(s.receiptFileName && s.receiptFileName.toLowerCase().endsWith('.pdf')),
        user: enrichUserBrief(usersById.get(s.userId)),
        confirmedBy: s.confirmedByUserId ? enrichUserBrief(usersById.get(s.confirmedByUserId)) : null,
      };
    });

    const confirmedCents = shares.reduce((acc, s) => acc + s.paidAmountCents, 0);
    const waitingCents = shares.reduce((acc, s) => acc + s.pendingAmountCents, 0);
    const pendingCents = shares.reduce((acc, s) => acc + s.remainingCents, 0);
    const paidSharesCount = shares.filter((s) => s.status === 'CONFIRMED').length;
    const allConfirmed = shares.length > 0 && shares.every((s) => s.status === 'CONFIRMED');

    return {
      ...bill,
      expenseKind,
      isEssential:
        bill.isEssential !== undefined
          ? Boolean(bill.isEssential)
          : expenseKind === 'MONTHLY_ESSENTIAL',
      dueDate: bill.dueDate || '',
      deliveryFeeCents: Number(bill.deliveryFeeCents) || 0,
      suggestedInstallments: Math.max(1, Number(bill.suggestedInstallments) || 1),
      paidByUserId: bill.paidByUserId || bill.createdByUserId,
      paidBy: enrichUserBrief(usersById.get(bill.paidByUserId || bill.createdByUserId)),
      createdBy: enrichUserBrief(usersById.get(bill.createdByUserId)),
      canCurrentUserManage:
        family.ownerId === currentUserId ||
        bill.createdByUserId === currentUserId ||
        bill.paidByUserId === currentUserId,
      shares,
      confirmedCents,
      waitingCents,
      pendingCents,
      paidSharesCount,
      allConfirmed,
    };
  });

  const totalMonthCents = enrichedBills.reduce((acc, b) => acc + b.totalAmountCents, 0);
  const confirmedMonthCents = enrichedBills.reduce((acc, b) => acc + b.confirmedCents, 0);
  const waitingMonthCents = enrichedBills.reduce((acc, b) => acc + b.waitingCents, 0);
  const pendingMonthCents = enrichedBills.reduce((acc, b) => acc + b.pendingCents, 0);

  // Per-member balance summary for quick status & 1-click charging
  const memberBalances = members.map((mem) => {
    let assignedCents = 0;
    let paidCents = 0;
    let waitingCents = 0;
    let openCents = 0;
    let immediateChargeCents = 0;
    const openItems = [];

    for (const bill of enrichedBills) {
      const sh = bill.shares.find((s) => s.userId === mem.userId);
      if (!sh) continue;
      assignedCents += sh.amountCents;
      paidCents += sh.paidAmountCents;
      waitingCents += sh.pendingAmountCents;
      openCents += sh.remainingCents;

      if (sh.remainingCents > 0) {
        const dueNow =
          bill.expenseKind === 'LONG_TERM' && sh.installmentsTotal > 1
            ? sh.nextInstallmentCents
            : sh.remainingCents;
        immediateChargeCents += dueNow;
        openItems.push({
          billId: bill.id,
          title: bill.title,
          expenseKind: bill.expenseKind,
          remainingCents: sh.remainingCents,
          nextInstallmentCents: dueNow,
          installmentsTotal: sh.installmentsTotal,
          paidInstallments: sh.paidInstallments,
          lastChargedAt: sh.lastChargedAt || null,
        });
      }
    }

    return {
      userId: mem.userId,
      isOwner: mem.isOwner,
      user: mem.user,
      assignedCents,
      paidCents,
      waitingCents,
      openCents,
      immediateChargeCents,
      openItems,
    };
  });

  const allCharges = Array.isArray(state.familyCharges) ? state.familyCharges : [];
  const familyCharges = allCharges
    .filter((c) => c.familyId === family.id && c.status === 'OPEN')
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20)
    .map((c) => ({
      ...c,
      fromUser: enrichUserBrief(usersById.get(c.fromUserId)),
      toUser: enrichUserBrief(usersById.get(c.toUserId)),
    }));

  const myIncomingCharges = familyCharges.filter((c) => c.toUserId === currentUserId);

  // =========================================================================
  // PAIRWISE DEBT MATRIX ("Quem deve quanto para quem no total") & TOTALS
  // Computed across ALL bills of this family so no past/installment debt hides!
  // =========================================================================
  const allFamilyBills = state.familyBills
    .filter((b) => b.familyId === family.id)
    .sort((a, b) => b.createdAt - a.createdAt);

  let allTimeTotalPurchasesCents = 0;
  let allTimeConfirmedCents = 0;
  let allTimeWaitingCents = 0;
  let allTimePendingCents = 0;
  let waitingSharesCount = 0;

  const frontedByMemberMap = new Map();
  const consumedByMemberMap = new Map();
  const paidByMemberMap = new Map();
  const ownUnmarkedByMemberMap = new Map();

  // Key: `${debtorId}->${creditorId}`
  const pairMap = new Map();

  for (const rawBill of allFamilyBills) {
    const receiverId = Number(rawBill.paidByUserId || rawBill.createdByUserId || family.ownerId);
    const kind = VALID_EXPENSE_KINDS.includes(rawBill.expenseKind)
      ? rawBill.expenseKind
      : 'MONTHLY_ESSENTIAL';

    allTimeTotalPurchasesCents += Number(rawBill.totalAmountCents) || 0;
    frontedByMemberMap.set(
      receiverId,
      (frontedByMemberMap.get(receiverId) || 0) + (Number(rawBill.totalAmountCents) || 0)
    );

    for (const rawS of rawBill.shares || []) {
      const s = hydrateShareRuntime(rawS);
      allTimeConfirmedCents += s.paidAmountCents;
      allTimeWaitingCents += s.pendingAmountCents;
      allTimePendingCents += s.remainingCents;
      if (s.pendingAmountCents > 0) waitingSharesCount++;

      consumedByMemberMap.set(s.userId, (consumedByMemberMap.get(s.userId) || 0) + s.amountCents);
      paidByMemberMap.set(s.userId, (paidByMemberMap.get(s.userId) || 0) + s.paidAmountCents);

      if (s.userId === receiverId) {
        if (s.remainingCents > 0) {
          ownUnmarkedByMemberMap.set(
            s.userId,
            (ownUnmarkedByMemberMap.get(s.userId) || 0) + s.remainingCents
          );
        }
        continue;
      }

      if (s.remainingCents <= 0 && s.pendingAmountCents <= 0) continue;

      const pairKey = `${s.userId}->${receiverId}`;
      let entry = pairMap.get(pairKey);
      if (!entry) {
        entry = {
          debtorUserId: s.userId,
          creditorUserId: receiverId,
          debtor: enrichUserBrief(usersById.get(s.userId)),
          creditor: enrichUserBrief(usersById.get(receiverId)),
          totalOwedCents: 0,
          immediateOwedCents: 0,
          waitingConfirmCents: 0,
          originalPurchasesTotalCents: 0,
          items: [],
        };
        pairMap.set(pairKey, entry);
      }

      const dueNow =
        kind === 'LONG_TERM' && s.installmentsTotal > 1
          ? s.nextInstallmentCents
          : s.remainingCents;

      entry.totalOwedCents += s.remainingCents;
      entry.immediateOwedCents += dueNow;
      entry.waitingConfirmCents += s.pendingAmountCents;
      entry.originalPurchasesTotalCents += Number(rawBill.totalAmountCents) || 0;
      entry.items.push({
        billId: rawBill.id,
        title: rawBill.title,
        expenseKind: kind,
        competenceMonth: rawBill.competenceMonth || '',
        purchaseTotalCents: Number(rawBill.totalAmountCents) || 0,
        shareTotalCents: s.amountCents,
        paidAmountCents: s.paidAmountCents,
        remainingCents: s.remainingCents,
        nextInstallmentCents: dueNow,
        installmentsTotal: s.installmentsTotal,
        paidInstallments: s.paidInstallments,
        pendingAmountCents: s.pendingAmountCents,
      });
    }
  }

  // Enrich reverse cross-debts so UI can show both gross debts AND net offset tip!
  for (const entry of pairMap.values()) {
    const rev = pairMap.get(`${entry.creditorUserId}->${entry.debtorUserId}`);
    entry.reverseOwedCents = rev ? rev.totalOwedCents : 0;
    entry.netAfterOffsetCents = Math.max(0, entry.totalOwedCents - entry.reverseOwedCents);
  }

  const allPairsList = Array.from(pairMap.values());
  const openPairsCount = allPairsList.filter((p) => p.totalOwedCents > 0).length;

  const perMemberLedgers = members.map((mem) => {
    const uid = mem.userId;
    const owesTo = allPairsList
      .filter((p) => p.debtorUserId === uid && (p.totalOwedCents > 0 || p.waitingConfirmCents > 0))
      .sort((a, b) => b.totalOwedCents - a.totalOwedCents);

    const receivesFrom = allPairsList
      .filter((p) => p.creditorUserId === uid && (p.totalOwedCents > 0 || p.waitingConfirmCents > 0))
      .sort((a, b) => b.totalOwedCents - a.totalOwedCents)
      .map((p) => ({
        debtorUserId: p.debtorUserId,
        debtor: p.debtor,
        totalOwedCents: p.totalOwedCents,
        immediateOwedCents: p.immediateOwedCents,
        waitingConfirmCents: p.waitingConfirmCents,
        itemsCount: p.items.length,
      }));

    const totalOwingCents = owesTo.reduce((acc, o) => acc + o.totalOwedCents, 0);
    const totalImmediateOwingCents = owesTo.reduce((acc, o) => acc + o.immediateOwedCents, 0);
    const totalWaitingConfirmCents = owesTo.reduce((acc, o) => acc + o.waitingConfirmCents, 0);
    const totalToReceiveCents = receivesFrom.reduce((acc, r) => acc + r.totalOwedCents, 0);
    const totalWaitingToConfirmForMe = receivesFrom.reduce(
      (acc, r) => acc + r.waitingConfirmCents,
      0
    );

    return {
      userId: uid,
      isOwner: mem.isOwner,
      user: mem.user,
      totalFrontedPurchasesCents: frontedByMemberMap.get(uid) || 0,
      totalConsumedCents: consumedByMemberMap.get(uid) || 0,
      totalAlreadyPaidCents: paidByMemberMap.get(uid) || 0,
      ownUnmarkedShareCents: ownUnmarkedByMemberMap.get(uid) || 0,
      totalOwingCents,
      totalImmediateOwingCents,
      totalWaitingConfirmCents,
      totalToReceiveCents,
      totalWaitingToConfirmForMe,
      owesTo,
      receivesFrom,
    };
  });

  return {
    id: family.id,
    name: family.name,
    description: family.description || '',
    groupType: family.groupType || 'FAMILY',
    pixKey: family.pixKey || '',
    inviteCode: family.inviteCode,
    ownerId: family.ownerId,
    isCurrentUserAuthor: family.ownerId === currentUserId,
    createdAt: family.createdAt,
    members,
    memberBalances,
    debtOverview: {
      allTimeTotalPurchasesCents,
      allTimeConfirmedCents,
      allTimeWaitingCents,
      allTimePendingCents,
      monthTotalPurchasesCents: totalMonthCents,
      totalBillsCount: allFamilyBills.length,
      openPairsCount,
      waitingSharesCount,
      perMemberLedgers,
    },
    bills: enrichedBills,
    charges: familyCharges,
    myIncomingCharges,
    stats: {
      totalMonthCents,
      confirmedMonthCents,
      waitingMonthCents,
      pendingMonthCents,
      billCount: enrichedBills.length,
    },
  };
}

export async function handleFamilyRoutes({ method, pathname, searchParams, body, user, store }) {
  if (!user) return undefined;
  const { state } = store;
  if (!Array.isArray(state.familyCharges)) {
    state.familyCharges = [];
  }

  // GET /api/families
  if (method === 'GET' && pathname === '/api/families') {
    const month = searchParams.get('month') || currentYearMonth();
    const myFamilies = state.families
      .filter((f) => f.members.some((m) => m.userId === user.id))
      .map((f) => enrichFamily(f, state, user.id, month));

    const usersById = new Map(state.users.map((u) => [u.id, u]));
    const pendingInvites = state.familyInvites
      .filter((inv) => inv.invitedUserId === user.id && inv.status === 'PENDING')
      .map((inv) => {
        const fam = state.families.find((f) => f.id === inv.familyId);
        return {
          ...inv,
          familyName: fam?.name || 'Família',
          groupType: fam?.groupType || 'FAMILY',
          invitedBy: enrichUserBrief(usersById.get(inv.invitedByUserId)),
        };
      });

    return { families: myFamilies, pendingInvites };
  }

  // POST /api/families (Create permanent Family or Shared Group - no expiration/closing day required)
  if (method === 'POST' && pathname === '/api/families') {
    const name = String(body.name || '').trim();
    if (name.length < 2) {
      throw new HttpError(400, 'Informe o nome da Família ou Grupo.');
    }
    const groupType = ['FAMILY', 'HOUSEHOLD', 'COUPLE', 'GROUP'].includes(body.groupType)
      ? body.groupType
      : 'FAMILY';

    let inviteCode = generateInviteCode();
    while (state.families.some((f) => f.inviteCode === inviteCode)) {
      inviteCode = generateInviteCode();
    }

    const family = {
      id: store.nextId(),
      name,
      description: String(body.description || '').trim(),
      groupType,
      pixKey: String(body.pixKey || '').trim(),
      inviteCode,
      ownerId: user.id,
      createdAt: Date.now(),
      members: [
        {
          userId: user.id,
          role: 'AUTHOR',
          joinedAt: Date.now(),
        },
      ],
    };

    state.families.push(family);
    store.persist();
    return { family: enrichFamily(family, state, user.id, currentYearMonth()) };
  }

  // POST /api/families/join (Join via Invite Code)
  if (method === 'POST' && pathname === '/api/families/join') {
    const code = String(body.inviteCode || '')
      .trim()
      .toUpperCase();
    if (!code) throw new HttpError(400, 'Informe o código de convite (ex: BF-XXXXX).');

    const family = state.families.find((f) => f.inviteCode.toUpperCase() === code);
    if (!family) throw new HttpError(404, 'Código de convite não encontrado.');

    if (family.members.some((m) => m.userId === user.id)) {
      return {
        family: enrichFamily(family, state, user.id, currentYearMonth()),
        alreadyMember: true,
      };
    }

    family.members.push({
      userId: user.id,
      role: 'MEMBER',
      joinedAt: Date.now(),
    });

    store.addNotification({
      userId: family.ownerId,
      type: 'FAMILY_JOIN',
      title: 'Novo integrante na família!',
      message: `${user.name} (@${user.username}) entrou em "${family.name}".`,
      linkTab: 'family',
    });
    store.persist();
    return { family: enrichFamily(family, state, user.id, currentYearMonth()) };
  }

  // POST /api/families/invites/:id/respond
  const respondMatch = /^\/api\/families\/invites\/(\d+)\/respond$/.exec(pathname);
  if (method === 'POST' && respondMatch) {
    const inviteId = Number(respondMatch[1]);
    const invite = state.familyInvites.find(
      (i) => i.id === inviteId && i.invitedUserId === user.id && i.status === 'PENDING'
    );
    if (!invite) throw new HttpError(404, 'Convite não encontrado ou já respondido.');

    const accept = Boolean(body.accept);
    invite.status = accept ? 'ACCEPTED' : 'DECLINED';
    const family = state.families.find((f) => f.id === invite.familyId);
    if (accept && family && !family.members.some((m) => m.userId === user.id)) {
      family.members.push({
        userId: user.id,
        role: 'MEMBER',
        joinedAt: Date.now(),
      });
      store.addNotification({
        userId: family.ownerId,
        type: 'FAMILY_JOIN',
        title: 'Convite aceito!',
        message: `${user.name} aceitou entrar em "${family.name}".`,
        linkTab: 'family',
      });
    }
    store.persist();
    return { status: invite.status };
  }

  // Routes scoped to /api/families/:familyId
  const famIdMatch = /^\/api\/families\/(\d+)(?:\/(.*))?$/.exec(pathname);
  if (!famIdMatch) return undefined;

  const familyId = Number(famIdMatch[1]);
  const subPath = famIdMatch[2] || '';
  const family = state.families.find((f) => f.id === familyId);
  if (!family) throw new HttpError(404, 'Família ou grupo não encontrado.');
  const isMember = family.members.some((m) => m.userId === user.id);
  if (!isMember) throw new HttpError(403, 'Você não faz parte desta família ou grupo.');
  const isAuthor = family.ownerId === user.id;

  // GET /api/families/:id
  if (method === 'GET' && subPath === '') {
    const month = searchParams.get('month') || currentYearMonth();
    return { family: enrichFamily(family, state, user.id, month) };
  }

  // PUT /api/families/:id/settings (Update PIX key, description, name)
  if (method === 'PUT' && subPath === 'settings') {
    if (body.pixKey !== undefined) {
      family.pixKey = String(body.pixKey || '').trim();
    }
    if (isAuthor) {
      if (body.name && String(body.name).trim().length >= 2) {
        family.name = String(body.name).trim();
      }
      if (body.description !== undefined) {
        family.description = String(body.description || '').trim();
      }
    }
    store.persist();
    return { family: enrichFamily(family, state, user.id, currentYearMonth()) };
  }

  // DELETE /api/families/:id (Author deletes entire family/group)
  if (method === 'DELETE' && subPath === '') {
    if (!isAuthor) {
      throw new HttpError(403, 'Apenas o autor que criou a família/grupo pode apagá-la.');
    }
    const billsToRemove = state.familyBills.filter((b) => b.familyId === family.id);
    for (const bill of billsToRemove) {
      for (const share of bill.shares) {
        if (
          share.receiptFileName &&
          !state.transactions.some((t) => t.receiptFileName === share.receiptFileName)
        ) {
          store.deleteImageFile(share.receiptFileName);
        }
        if (Array.isArray(share.payments)) {
          for (const p of share.payments) {
            if (
              p.receiptFileName &&
              !state.transactions.some((t) => t.receiptFileName === p.receiptFileName)
            ) {
              store.deleteImageFile(p.receiptFileName);
            }
          }
        }
      }
    }
    state.familyBills = state.familyBills.filter((b) => b.familyId !== family.id);
    state.familyInvites = state.familyInvites.filter((i) => i.familyId !== family.id);
    state.familyCharges = state.familyCharges.filter((c) => c.familyId !== family.id);
    state.feedPosts = state.feedPosts.filter((p) => p.familyId !== family.id);
    const famIdx = state.families.findIndex((f) => f.id === family.id);
    if (famIdx !== -1) state.families.splice(famIdx, 1);

    store.persist();
    return { deletedId: family.id };
  }

  // POST /api/families/:id/leave (Non-author member leaves group)
  if (method === 'POST' && subPath === 'leave') {
    if (isAuthor) {
      throw new HttpError(400, 'Como autor, use a opção "Apagar família" para encerrar o grupo.');
    }
    family.members = family.members.filter((m) => m.userId !== user.id);
    store.persist();
    return { leftId: family.id };
  }

  // POST /api/families/:id/invite (Author invites user by @username or email)
  if (method === 'POST' && subPath === 'invite') {
    if (!isAuthor) {
      throw new HttpError(403, 'Apenas o autor da família pode enviar convites diretos.');
    }
    const identifier = String(body.identifier || '')
      .trim()
      .toLowerCase()
      .replace(/^@/, '');
    if (!identifier) throw new HttpError(400, 'Informe o @usuário ou e-mail do convidado.');

    const target = state.users.find(
      (u) => u.email === identifier || u.username === identifier
    );
    if (!target) {
      throw new HttpError(
        404,
        `Usuário "${identifier}" ainda não tem conta. Compartilhe o código ${family.inviteCode} com ele!`
      );
    }
    if (family.members.some((m) => m.userId === target.id)) {
      throw new HttpError(409, `${target.name} já faz parte de "${family.name}".`);
    }
    const existingPending = state.familyInvites.find(
      (i) => i.familyId === family.id && i.invitedUserId === target.id && i.status === 'PENDING'
    );
    if (existingPending) {
      return { message: `Convite já enviado para @${target.username}.` };
    }

    const inv = {
      id: store.nextId(),
      familyId: family.id,
      invitedUserId: target.id,
      invitedByUserId: user.id,
      status: 'PENDING',
      createdAt: Date.now(),
    };
    state.familyInvites.push(inv);
    store.addNotification({
      userId: target.id,
      type: 'FAMILY_INVITE',
      title: `Convite para "${family.name}"`,
      message: `${user.name} convidou você para dividir gastos em "${family.name}".`,
      linkTab: 'family',
    });
    store.persist();
    return { message: `Convite enviado para ${target.name} (@${target.username})!` };
  }

  // POST /api/families/:id/bills
  // Supports:
  // 1) MONTHLY_ESSENTIAL (Gastos mensais obrigatórios / essenciais)
  // 2) MONTHLY_VARIABLE  (Gastos mensais variáveis)
  // 3) FOOD_SPLIT        (Comida à noite / Pizza / Lanche dividido só entre quem comeu, com cotas ou itens + entrega)
  // 4) LONG_TERM         (Compra longa ex: Micro-ondas R$ 600, excluir membros, parcelamento individual livre)
  if (method === 'POST' && subPath === 'bills') {
    const title = String(body.title || '').trim();
    if (!title) throw new HttpError(400, 'Informe a descrição do gasto compartilhado.');

    const expenseKind = VALID_EXPENSE_KINDS.includes(body.expenseKind)
      ? body.expenseKind
      : 'MONTHLY_ESSENTIAL';

    const competenceMonth = String(body.competenceMonth || currentYearMonth());
    const dueDate = String(body.dueDate || '').trim();
    const splitMode = ['EQUAL', 'PORTIONS', 'CUSTOM', 'SINGLE'].includes(body.splitMode)
      ? body.splitMode
      : 'EQUAL';

    const suggestedInstallments =
      expenseKind === 'LONG_TERM'
        ? Math.min(48, Math.max(1, Math.round(Number(body.suggestedInstallments) || 1)))
        : 1;

    const memberInstallmentsMap =
      body.memberInstallments && typeof body.memberInstallments === 'object'
        ? body.memberInstallments
        : {};

    const memberIds = family.members.map((m) => m.userId);
    const paidByUserId = memberIds.includes(Number(body.paidByUserId))
      ? Number(body.paidByUserId)
      : user.id;
    const markPayerSharePaid = Boolean(body.markPayerSharePaid);
    const deliveryFeeCents = Math.max(0, Math.round(Number(body.deliveryFeeCents) || 0));

    let rawTotalAmountCents = Math.round(Number(body.totalAmountCents) || 0);
    let shares = [];

    function buildInitialShare(uid, amountCents, portions = 1) {
      const customInst = Number(memberInstallmentsMap[uid] || memberInstallmentsMap[String(uid)]);
      const installmentsTotal =
        expenseKind === 'LONG_TERM'
          ? Math.min(48, Math.max(1, Math.round(customInst || suggestedInstallments)))
          : 1;

      const autoPaid = markPayerSharePaid && uid === paidByUserId;
      const now = Date.now();
      return syncShareMutableFields({
        userId: uid,
        amountCents,
        portions,
        installmentsTotal,
        paidInstallments: autoPaid ? installmentsTotal : 0,
        paidAmountCents: autoPaid ? amountCents : 0,
        pendingInstallmentsCount: 0,
        pendingAmountCents: 0,
        status: autoPaid ? 'CONFIRMED' : 'PENDING',
        paidAt: autoPaid ? now : null,
        paymentMethod: autoPaid ? 'PIX' : null,
        receiptFileName: null,
        memberNote: autoPaid ? 'Pagou o pedido integral na compra' : '',
        confirmedByUserId: autoPaid ? user.id : null,
        confirmedAt: autoPaid ? now : null,
        authorNote: '',
        lastChargedAt: null,
        payments: autoPaid
          ? [
              {
                id: store.nextId(),
                installmentsCount: installmentsTotal,
                amountCents,
                paymentMethod: 'PIX',
                receiptFileName: null,
                note: 'Cota quitada ao realizar a compra',
                status: 'CONFIRMED',
                paidAt: now,
                confirmedAt: now,
              },
            ]
          : [],
      });
    }

    if (splitMode === 'SINGLE') {
      if (rawTotalAmountCents <= 0) throw new HttpError(400, 'Informe o valor total.');
      const targetUserId = memberIds.includes(Number(body.responsibleUserId))
        ? Number(body.responsibleUserId)
        : user.id;
      shares = [buildInitialShare(targetUserId, rawTotalAmountCents, 1)];
    } else if (splitMode === 'CUSTOM' && Array.isArray(body.customShares) && body.customShares.length > 0) {
      const validCustom = body.customShares
        .filter((cs) => memberIds.includes(Number(cs.userId)) && Number(cs.amountCents) > 0)
        .map((cs) => ({
          userId: Number(cs.userId),
          baseCents: Math.round(Number(cs.amountCents)),
        }));
      if (validCustom.length === 0) {
        throw new HttpError(400, 'Defina pelo menos um participante com valor maior que zero.');
      }
      const extraFeeShares =
        deliveryFeeCents > 0
          ? splitWeightedCents(
              deliveryFeeCents,
              validCustom.map((c) => c.baseCents)
            )
          : validCustom.map(() => 0);

      shares = validCustom.map((cs, idx) =>
        buildInitialShare(cs.userId, cs.baseCents + extraFeeShares[idx], 1)
      );
    } else {
      if (rawTotalAmountCents <= 0) {
        throw new HttpError(400, 'Informe o valor total para dividir.');
      }
      const hasExplicitParticipants = Array.isArray(body.participantIds);
      const selectedIds = hasExplicitParticipants
        ? body.participantIds.map(Number).filter((id) => memberIds.includes(id))
        : memberIds;

      if (hasExplicitParticipants && selectedIds.length === 0) {
        throw new HttpError(400, 'Selecione pelo menos 1 integrante para participar da divisão.');
      }
      const participants = selectedIds.length > 0 ? selectedIds : memberIds;

      if (splitMode === 'PORTIONS' && body.portionsMap && typeof body.portionsMap === 'object') {
        const weights = participants.map((uid) =>
          Math.max(1, Math.round(Number(body.portionsMap[uid] ?? body.portionsMap[String(uid)] ?? 1)))
        );
        const amounts = splitWeightedCents(rawTotalAmountCents, weights);
        shares = participants.map((uid, idx) =>
          buildInitialShare(uid, amounts[idx], weights[idx])
        );
      } else {
        const amounts = splitEqualCents(rawTotalAmountCents, participants.length);
        shares = participants.map((uid, idx) => buildInitialShare(uid, amounts[idx], 1));
      }
    }

    const computedTotal = shares.reduce((acc, s) => acc + s.amountCents, 0);

    const defaultCategoryByKind = {
      MONTHLY_ESSENTIAL: { name: 'Gasto Mensal Obrigatório', icon: 'BOLT', color: '#0284C7', essential: true },
      MONTHLY_VARIABLE: { name: 'Gasto Mensal Variável', icon: 'SHOPPING_CART', color: '#8B5CF6', essential: false },
      FOOD_SPLIT: { name: 'Comida & Noite', icon: 'RESTAURANT', color: '#F97316', essential: false },
      LONG_TERM: { name: 'Compra Longa / Bem', icon: 'HOME', color: '#11C76F', essential: true },
    }[expenseKind];

    const bill = {
      id: store.nextId(),
      familyId: family.id,
      createdByUserId: user.id,
      paidByUserId,
      expenseKind,
      isEssential:
        body.isEssential !== undefined
          ? Boolean(body.isEssential)
          : defaultCategoryByKind.essential,
      title,
      categoryName: String(body.categoryName || defaultCategoryByKind.name),
      categoryIcon: String(body.categoryIcon || defaultCategoryByKind.icon),
      categoryColor: String(body.categoryColor || defaultCategoryByKind.color),
      totalAmountCents: computedTotal,
      deliveryFeeCents,
      suggestedInstallments,
      dueDate,
      competenceMonth,
      splitMode,
      isRecurring: Boolean(body.isRecurring),
      notes: String(body.notes || '').trim(),
      createdAt: Date.now(),
      shares,
    };

    state.familyBills.push(bill);

    const kindLabel =
      expenseKind === 'FOOD_SPLIT'
        ? 'Divisão de comida/lanche'
        : expenseKind === 'LONG_TERM'
          ? 'Nova compra compartilhada'
          : expenseKind === 'MONTHLY_VARIABLE'
            ? 'Novo gasto variável'
            : 'Novo gasto mensal obrigatório';

    for (const s of shares) {
      if (s.userId !== user.id && s.status !== 'CONFIRMED') {
        store.addNotification({
          userId: s.userId,
          type: 'NEW_BILL',
          title: `${kindLabel} em "${family.name}"`,
          message: `${title} — sua parte ficou em ${formatCentsBr(s.amountCents)}${
            s.installmentsTotal > 1 ? ` (${s.installmentsTotal}x)` : ''
          }.`,
          linkTab: 'family',
        });
      }
    }

    store.persist();
    return { family: enrichFamily(family, state, user.id, competenceMonth) };
  }

  // PUT /api/families/:id/bills/:billId/shares/:memberId/installments
  // Member (or Author/Creator) chooses how many installments they want for their share!
  const installmentsMatch = /^bills\/(\d+)\/shares\/(\d+)\/installments$/.exec(subPath);
  if (method === 'PUT' && installmentsMatch) {
    const billId = Number(installmentsMatch[1]);
    const memberId = Number(installmentsMatch[2]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Gasto não encontrado.');

    const canEdit =
      memberId === user.id || isAuthor || bill.createdByUserId === user.id || bill.paidByUserId === user.id;
    if (!canEdit) {
      throw new HttpError(403, 'Você só pode alterar o parcelamento da sua própria cota.');
    }

    const share = bill.shares.find((s) => s.userId === memberId);
    if (!share) throw new HttpError(404, 'Participante não encontrado neste gasto.');

    const hydrated = hydrateShareRuntime(share);
    const requested = Math.min(48, Math.max(1, Math.round(Number(body.installmentsTotal) || 1)));
    const minAllowed =
      hydrated.remainingCents > 0
        ? hydrated.paidInstallments + hydrated.pendingInstallmentsCount + 1
        : Math.max(1, hydrated.paidInstallments);

    share.installmentsTotal = Math.max(minAllowed, requested);
    syncShareMutableFields(share);

    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || bill.competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/shares/:memberId/exclude
  // Exclude a member from a purchase/food split and redistribute among remaining participants
  const excludeShareMatch = /^bills\/(\d+)\/shares\/(\d+)\/exclude$/.exec(subPath);
  if (method === 'POST' && excludeShareMatch) {
    const billId = Number(excludeShareMatch[1]);
    const memberId = Number(excludeShareMatch[2]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Compra ou conta não encontrada.');

    if (!isAuthor && bill.createdByUserId !== user.id && bill.paidByUserId !== user.id) {
      throw new HttpError(403, 'Apenas o autor ou quem lançou a compra pode remover participantes.');
    }
    if (bill.shares.length <= 1) {
      throw new HttpError(400, 'A compra precisa ter pelo menos 1 integrante participante.');
    }

    const targetIdx = bill.shares.findIndex((s) => s.userId === memberId);
    if (targetIdx === -1) {
      throw new HttpError(404, 'Integrante já não faz parte desta compra.');
    }

    bill.shares.splice(targetIdx, 1);

    const recalculate = body.recalculate !== false;
    if (recalculate) {
      const weights = bill.shares.map((s) => Math.max(1, Number(s.portions) || 1));
      const newAmounts = splitWeightedCents(bill.totalAmountCents, weights);
      bill.shares.forEach((s, idx) => {
        s.amountCents = Math.max(s.paidAmountCents || 0, newAmounts[idx]);
        syncShareMutableFields(s);
      });
      bill.totalAmountCents = bill.shares.reduce((acc, s) => acc + s.amountCents, 0);
    } else {
      bill.totalAmountCents = bill.shares.reduce((acc, s) => acc + s.amountCents, 0);
    }

    // Cancel any open charges for the excluded member on this bill
    state.familyCharges.forEach((c) => {
      if (c.familyId === family.id && c.billId === bill.id && c.toUserId === memberId) {
        c.status = 'SETTLED';
      }
    });

    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || bill.competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/shares/:memberId/pay
  // Supports full payment OR paying N installments (e.g. 1/4 of a Long-Term Purchase)
  const payShareMatch = /^bills\/(\d+)\/shares\/(\d+)\/pay$/.exec(subPath);
  if (method === 'POST' && payShareMatch) {
    const billId = Number(payShareMatch[1]);
    const memberId = Number(payShareMatch[2]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Gasto compartilhado não encontrado.');

    const canManageBill = isAuthor || bill.paidByUserId === user.id || bill.createdByUserId === user.id;
    if (memberId !== user.id && !canManageBill) {
      throw new HttpError(403, 'Você só pode informar o pagamento da sua própria cota.');
    }

    const share = bill.shares.find((s) => s.userId === memberId);
    if (!share) throw new HttpError(404, 'Cota deste integrante não encontrada.');

    const hydrated = hydrateShareRuntime(share);
    if (hydrated.remainingCents <= 0 && !canManageBill) {
      throw new HttpError(400, 'Esta cota já está totalmente paga ou aguardando confirmação.');
    }

    const settleFull = Boolean(body.settleFull);
    let installmentsCount = Math.max(1, Math.round(Number(body.installmentsCount) || 1));
    if (settleFull || hydrated.installmentsTotal <= 1) {
      installmentsCount = Math.max(1, hydrated.remainingInstallments || 1);
    } else {
      installmentsCount = Math.min(Math.max(1, hydrated.remainingInstallments), installmentsCount);
    }

    let payAmountCents = Number(body.payAmountCents)
      ? Math.round(Number(body.payAmountCents))
      : settleFull || installmentsCount >= hydrated.remainingInstallments
        ? hydrated.remainingCents
        : Math.min(hydrated.remainingCents, hydrated.nextInstallmentCents * installmentsCount);

    if (payAmountCents <= 0) {
      payAmountCents = hydrated.remainingCents;
    }
    payAmountCents = Math.min(Math.max(1, hydrated.remainingCents || hydrated.amountCents), payAmountCents);

    let savedReceipt = null;
    if (body.receiptDataUrl) {
      savedReceipt = store.saveImageBase64(body.receiptDataUrl, 'bill');
      share.receiptFileName = savedReceipt;
    }

    const now = Date.now();
    const paymentMethod = String(body.paymentMethod || 'PIX');
    const memberNote = String(body.memberNote || '').trim();
    const autoConfirm = isAuthor || bill.paidByUserId === user.id;

    share.paidAt = now;
    share.paymentMethod = paymentMethod;
    if (memberNote) share.memberNote = memberNote;
    if (!Array.isArray(share.payments)) share.payments = [];

    if (autoConfirm) {
      share.paidAmountCents = Math.min(hydrated.amountCents, hydrated.paidAmountCents + payAmountCents);
      share.paidInstallments =
        share.paidAmountCents >= hydrated.amountCents
          ? hydrated.installmentsTotal
          : Math.min(hydrated.installmentsTotal, hydrated.paidInstallments + installmentsCount);
      share.confirmedByUserId = user.id;
      share.confirmedAt = now;
      share.payments.push({
        id: store.nextId(),
        installmentsCount,
        amountCents: payAmountCents,
        paymentMethod,
        receiptFileName: savedReceipt,
        note: memberNote,
        status: 'CONFIRMED',
        paidAt: now,
        confirmedAt: now,
      });
    } else {
      share.pendingAmountCents = Math.min(
        hydrated.amountCents - hydrated.paidAmountCents,
        hydrated.pendingAmountCents + payAmountCents
      );
      share.pendingInstallmentsCount = Math.min(
        hydrated.installmentsTotal - hydrated.paidInstallments,
        hydrated.pendingInstallmentsCount + installmentsCount
      );
      share.payments.push({
        id: store.nextId(),
        installmentsCount,
        amountCents: payAmountCents,
        paymentMethod,
        receiptFileName: savedReceipt,
        note: memberNote,
        status: 'WAITING_AUTHOR',
        paidAt: now,
        confirmedAt: null,
      });

      const notifyUserId = family.ownerId;
      store.addNotification({
        userId: notifyUserId,
        type: 'BILL_WAITING_CONFIRM',
        title: `Pagamento enviado em "${family.name}"`,
        message: `${user.name} informou pagamento de ${formatCentsBr(payAmountCents)} em "${bill.title}". Confirme!`,
        linkTab: 'family',
      });
    }

    const updatedShare = syncShareMutableFields(share);

    // Resolve open charges if settled or paid
    if (updatedShare.remainingCents <= 0 || autoConfirm) {
      state.familyCharges.forEach((c) => {
        if (
          c.familyId === family.id &&
          c.toUserId === memberId &&
          c.status === 'OPEN' &&
          (!c.billId || c.billId === bill.id)
        ) {
          c.status = 'SETTLED';
        }
      });
    }

    // Optional convenience: record in personal expenses automatically
    if (body.recordPersonalExpense && memberId === user.id) {
      const myCats = store.seedCategoriesForUser(user.id);
      const matchedCat =
        myCats.find((c) => c.name.toLowerCase() === bill.categoryName.toLowerCase()) ||
        (bill.expenseKind === 'FOOD_SPLIT'
          ? myCats.find((c) => c.name === 'Alimentação')
          : myCats.find((c) => c.name === 'Contas Básicas')) ||
        myCats.find((c) => c.type === 'EXPENSE');

      const instSuffix =
        updatedShare.installmentsTotal > 1
          ? ` — Parcela (${installmentsCount}x)`
          : '';

      state.transactions.push({
        id: store.nextId(),
        clientUid: crypto.randomUUID(),
        userId: user.id,
        title: `${bill.title}${instSuffix} (${family.name})`,
        amountCents: payAmountCents,
        type: 'EXPENSE',
        categoryId: matchedCat.id,
        dateEpochDay: todayEpochDay(),
        paymentMethod,
        notes: 'Gasto compartilhado na família',
        receiptFileName: savedReceipt || share.receiptFileName,
        createdAt: now,
        updatedAt: now,
      });
    }

    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || bill.competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/shares/:memberId/confirm (Author or payer confirms/reviews)
  const confirmShareMatch = /^bills\/(\d+)\/shares\/(\d+)\/confirm$/.exec(subPath);
  if (method === 'POST' && confirmShareMatch) {
    const billId = Number(confirmShareMatch[1]);
    const memberId = Number(confirmShareMatch[2]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Gasto compartilhado não encontrado.');

    if (!isAuthor && bill.paidByUserId !== user.id) {
      throw new HttpError(403, 'Apenas o autor da família ou recebedor pode confirmar pagamentos.');
    }

    const share = bill.shares.find((s) => s.userId === memberId);
    if (!share) throw new HttpError(404, 'Cota não encontrada.');

    const hydrated = hydrateShareRuntime(share);
    const action = body.action === 'REJECT' ? 'REJECT' : 'CONFIRM';
    share.authorNote = String(body.authorNote || '').trim();
    const now = Date.now();

    if (action === 'CONFIRM') {
      const amountToConfirm =
        hydrated.pendingAmountCents > 0 ? hydrated.pendingAmountCents : hydrated.remainingCents;
      const instToConfirm =
        hydrated.pendingInstallmentsCount > 0 ? hydrated.pendingInstallmentsCount : 1;

      share.paidAmountCents = Math.min(hydrated.amountCents, hydrated.paidAmountCents + amountToConfirm);
      share.paidInstallments =
        share.paidAmountCents >= hydrated.amountCents
          ? hydrated.installmentsTotal
          : Math.min(hydrated.installmentsTotal, hydrated.paidInstallments + instToConfirm);
      share.pendingAmountCents = 0;
      share.pendingInstallmentsCount = 0;
      share.paidAt = share.paidAt || now;
      share.confirmedByUserId = user.id;
      share.confirmedAt = now;

      if (Array.isArray(share.payments)) {
        share.payments.forEach((p) => {
          if (p.status === 'WAITING_AUTHOR') {
            p.status = 'CONFIRMED';
            p.confirmedAt = now;
          }
        });
      }

      syncShareMutableFields(share);

      state.familyCharges.forEach((c) => {
        if (
          c.familyId === family.id &&
          c.toUserId === memberId &&
          c.status === 'OPEN' &&
          (!c.billId || c.billId === bill.id)
        ) {
          c.status = 'SETTLED';
        }
      });

      if (memberId !== user.id) {
        store.addNotification({
          userId: memberId,
          type: 'BILL_CONFIRMED',
          title: 'Pagamento confirmado!',
          message: `${user.name} confirmou seu pagamento em "${bill.title}".`,
          linkTab: 'family',
        });
      }
    } else {
      share.pendingAmountCents = 0;
      share.pendingInstallmentsCount = 0;
      if (Array.isArray(share.payments)) {
        share.payments = share.payments.filter((p) => p.status !== 'WAITING_AUTHOR');
      }
      syncShareMutableFields(share);

      if (memberId !== user.id) {
        store.addNotification({
          userId: memberId,
          type: 'BILL_REJECTED',
          title: 'Revisão solicitada no pagamento',
          message: `${user.name} pediu verificação em "${bill.title}"${share.authorNote ? `: ${share.authorNote}` : '.'}`,
          linkTab: 'family',
        });
      }
    }

    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || bill.competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/confirm-all (Author confirms entire bill settled at once)
  const confirmAllMatch = /^bills\/(\d+)\/confirm-all$/.exec(subPath);
  if (method === 'POST' && confirmAllMatch) {
    const billId = Number(confirmAllMatch[1]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Gasto não encontrado.');
    if (!isAuthor && bill.paidByUserId !== user.id) {
      throw new HttpError(403, 'Apenas o autor da família pode quitar todos de uma vez.');
    }

    const now = Date.now();
    for (const s of bill.shares) {
      const h = hydrateShareRuntime(s);
      s.paidAmountCents = h.amountCents;
      s.paidInstallments = h.installmentsTotal;
      s.pendingAmountCents = 0;
      s.pendingInstallmentsCount = 0;
      s.status = 'CONFIRMED';
      s.paidAt = s.paidAt || now;
      s.confirmedByUserId = user.id;
      s.confirmedAt = now;
    }
    state.familyCharges.forEach((c) => {
      if (c.familyId === family.id && c.billId === bill.id) {
        c.status = 'SETTLED';
      }
    });
    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || bill.competenceMonth) };
  }

  // DELETE /api/families/:id/bills/:billId
  const deleteBillMatch = /^bills\/(\d+)$/.exec(subPath);
  if (method === 'DELETE' && deleteBillMatch) {
    const billId = Number(deleteBillMatch[1]);
    const idx = state.familyBills.findIndex((b) => b.id === billId && b.familyId === family.id);
    if (idx === -1) throw new HttpError(404, 'Gasto não encontrado.');
    const removed = state.familyBills[idx];
    if (!isAuthor && removed.createdByUserId !== user.id) {
      throw new HttpError(403, 'Apenas o autor ou quem criou este gasto pode excluí-lo.');
    }
    state.familyBills.splice(idx, 1);
    state.familyCharges = state.familyCharges.filter((c) => c.billId !== billId);
    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || removed.competenceMonth) };
  }

  // POST /api/families/:id/charges (Send Charge / Payment Reminder to 1 or multiple members)
  if (method === 'POST' && subPath === 'charges') {
    const rawTargets = Array.isArray(body.targetUserIds)
      ? body.targetUserIds
      : body.targetUserId
        ? [body.targetUserId]
        : [];
    const memberIds = new Set(family.members.map((m) => m.userId));
    const targetIds = rawTargets
      .map(Number)
      .filter((uid) => memberIds.has(uid) && uid !== user.id);

    if (targetIds.length === 0) {
      throw new HttpError(400, 'Selecione pelo menos um integrante para enviar a cobrança.');
    }

    const billId = body.billId ? Number(body.billId) : null;
    const linkedBill = billId
      ? state.familyBills.find((b) => b.id === billId && b.familyId === family.id)
      : null;

    const pixKey = String(body.pixKey ?? family.pixKey ?? '').trim();
    if (body.savePixKey && pixKey) {
      family.pixKey = pixKey;
    }

    const tone = ['FRIENDLY', 'CASUAL', 'DIRECT'].includes(body.tone) ? body.tone : 'FRIENDLY';
    const customMsg = String(body.message || '').trim();
    const shouldSendEmail = Boolean(body.sendEmail);
    const appUrl = String(body.appUrl || '').trim();
    const mailCfg = resolveMailSettings(state);
    const now = Date.now();
    let sentCount = 0;
    let emailSentCount = 0;
    const emailErrors = [];

    const enrichedSnapshot = enrichFamily(
      family,
      state,
      user.id,
      searchParams.get('month') || currentYearMonth()
    );

    for (const targetUid of targetIds) {
      let amountCents = Math.round(Number(body.amountCents) || 0);
      let chargeTitle = linkedBill ? linkedBill.title : `Pendências em ${family.name}`;

      if (linkedBill) {
        const sh = linkedBill.shares.find((s) => s.userId === targetUid);
        if (sh) {
          const h = hydrateShareRuntime(sh);
          if (!amountCents) {
            amountCents =
              linkedBill.expenseKind === 'LONG_TERM' && h.installmentsTotal > 1
                ? h.nextInstallmentCents
                : h.remainingCents;
          }
          sh.lastChargedAt = now;
        }
      } else {
        const mb = enrichedSnapshot.memberBalances.find((m) => m.userId === targetUid);
        if (mb) {
          if (!amountCents) amountCents = mb.immediateChargeCents || mb.openCents;
          if (mb.openItems.length === 1) {
            chargeTitle = mb.openItems[0].title;
          } else if (mb.openItems.length > 1) {
            chargeTitle = `${mb.openItems.length} itens em aberto`;
          }
        }
        // Mark lastChargedAt on open shares of this member
        state.familyBills
          .filter((b) => b.familyId === family.id)
          .forEach((b) => {
            const sh = b.shares.find((s) => s.userId === targetUid);
            if (sh && hydrateShareRuntime(sh).remainingCents > 0) {
              sh.lastChargedAt = now;
            }
          });
      }

      if (amountCents <= 0) continue;

      const finalMessage =
        customMsg ||
        (tone === 'CASUAL'
          ? `Bora fechar a conta de "${chargeTitle}"? Sua parte é ${formatCentsBr(amountCents)}.`
          : tone === 'DIRECT'
            ? `Lembrete de pagamento referente a "${chargeTitle}": ${formatCentsBr(amountCents)}.`
            : `Oi! Passando pra lembrar com carinho da sua parte em "${chargeTitle}" (${formatCentsBr(amountCents)}).`);

      // Replace previous open identical charge to avoid clutter
      state.familyCharges.forEach((c) => {
        if (
          c.familyId === family.id &&
          c.toUserId === targetUid &&
          c.billId === (linkedBill ? linkedBill.id : null) &&
          c.status === 'OPEN'
        ) {
          c.status = 'SETTLED';
        }
      });

      state.familyCharges.unshift({
        id: store.nextId(),
        familyId: family.id,
        billId: linkedBill ? linkedBill.id : null,
        fromUserId: user.id,
        toUserId: targetUid,
        amountCents,
        title: chargeTitle,
        message: finalMessage,
        pixKey,
        tone,
        status: 'OPEN',
        createdAt: now,
      });

      store.addNotification({
        userId: targetUid,
        type: 'FAMILY_CHARGE',
        title: `Lembrete em "${family.name}": ${formatCentsBr(amountCents)}`,
        message: `${user.name}: ${finalMessage}${pixKey ? ` • Chave PIX: ${pixKey}` : ''}`,
        linkTab: 'family',
      });
      sentCount++;

      if (shouldSendEmail && mailCfg.isConfigured) {
        const targetUserObj = state.users.find((u) => u.id === targetUid);
        if (targetUserObj?.email) {
          try {
            const mailRes = await sendChargeEmail({
              storeState: state,
              toEmail: targetUserObj.email,
              toName: targetUserObj.name,
              fromName: user.name,
              familyName: family.name,
              chargeTitle,
              amountCents,
              message: finalMessage,
              pixKey,
              appUrl,
            });
            if (mailRes.sent) emailSentCount++;
          } catch (mailErr) {
            emailErrors.push(mailErr.message);
          }
        }
      }
    }

    if (sentCount === 0) {
      throw new HttpError(400, 'Nenhum valor pendente encontrado para cobrar.');
    }

    store.persist();
    return {
      sentCount,
      emailSentCount,
      emailConfigured: mailCfg.isConfigured,
      emailErrors,
      family: enrichFamily(family, state, user.id, searchParams.get('month') || currentYearMonth()),
    };
  }

  // POST /api/families/:id/charges/:chargeId/dismiss
  const dismissChargeMatch = /^charges\/(\d+)\/dismiss$/.exec(subPath);
  if (method === 'POST' && dismissChargeMatch) {
    const chargeId = Number(dismissChargeMatch[1]);
    const charge = state.familyCharges.find(
      (c) => c.id === chargeId && c.familyId === family.id
    );
    if (!charge) throw new HttpError(404, 'Cobrança não encontrada.');
    if (charge.toUserId !== user.id && charge.fromUserId !== user.id && !isAuthor) {
      throw new HttpError(403, 'Sem permissão para arquivar esta cobrança.');
    }
    charge.status = 'SETTLED';
    store.persist();
    return { family: enrichFamily(family, state, user.id, searchParams.get('month') || currentYearMonth()) };
  }

  // POST /api/families/:id/settle — Bulk "Marcar tudo pago"
  // Supports scopes:
  // - 'PAIR': settle everything debtorUserId owes to creditorUserId
  // - 'DEBTOR_ALL': settle everything debtorUserId owes across the entire family (+ own unmarked shares)
  // - 'CONFIRM_ALL_WAITING': confirm all WAITING_AUTHOR shares that current user can confirm
  // - 'FAMILY_ALL': Author marks 100% of all family shares as paid/confirmed
  if (method === 'POST' && subPath === 'settle') {
    const scope = ['PAIR', 'DEBTOR_ALL', 'CONFIRM_ALL_WAITING', 'FAMILY_ALL'].includes(body.scope)
      ? body.scope
      : 'PAIR';
    const settleMode =
      body.settleMode === 'CURRENT_INSTALLMENT' ? 'CURRENT_INSTALLMENT' : 'ALL_REMAINING';
    const paymentMethod = String(body.paymentMethod || 'PIX');
    const note = String(body.note || '').trim();
    const recordPersonalExpense = Boolean(body.recordPersonalExpense);
    const now = Date.now();

    let savedReceipt = null;
    if (body.receiptDataUrl) {
      savedReceipt = store.saveImageBase64(body.receiptDataUrl, 'settle');
    }

    const familyBills = state.familyBills.filter((b) => b.familyId === family.id);
    let affectedSharesCount = 0;
    let totalSettledCents = 0;
    const notifiedCreditors = new Map(); // creditorId -> sumCents

    if (scope === 'FAMILY_ALL') {
      if (!isAuthor) {
        throw new HttpError(403, 'Apenas o autor do grupo pode quitar todas as contas da família de uma vez.');
      }
      for (const bill of familyBills) {
        for (const s of bill.shares) {
          const h = hydrateShareRuntime(s);
          const delta = h.amountCents - h.paidAmountCents;
          if (delta > 0 || h.pendingAmountCents > 0) {
            s.paidAmountCents = h.amountCents;
            s.paidInstallments = h.installmentsTotal;
            s.pendingAmountCents = 0;
            s.pendingInstallmentsCount = 0;
            s.paidAt = s.paidAt || now;
            s.paymentMethod = s.paymentMethod || paymentMethod;
            s.confirmedByUserId = user.id;
            s.confirmedAt = now;
            if (Array.isArray(s.payments)) {
              s.payments.forEach((p) => {
                if (p.status === 'WAITING_AUTHOR') {
                  p.status = 'CONFIRMED';
                  p.confirmedAt = now;
                }
              });
            }
            syncShareMutableFields(s);
            affectedSharesCount++;
            totalSettledCents += Math.max(delta, h.pendingAmountCents);
          }
        }
      }
      state.familyCharges.forEach((c) => {
        if (c.familyId === family.id && c.status === 'OPEN') {
          c.status = 'SETTLED';
        }
      });
    } else if (scope === 'CONFIRM_ALL_WAITING') {
      for (const bill of familyBills) {
        const receiverId = Number(bill.paidByUserId || bill.createdByUserId || family.ownerId);
        if (!isAuthor && receiverId !== user.id) continue;
        for (const s of bill.shares) {
          const h = hydrateShareRuntime(s);
          if (h.pendingAmountCents <= 0) continue;
          s.paidAmountCents = Math.min(h.amountCents, h.paidAmountCents + h.pendingAmountCents);
          s.paidInstallments =
            s.paidAmountCents >= h.amountCents
              ? h.installmentsTotal
              : Math.min(h.installmentsTotal, h.paidInstallments + Math.max(1, h.pendingInstallmentsCount));
          s.pendingAmountCents = 0;
          s.pendingInstallmentsCount = 0;
          s.confirmedByUserId = user.id;
          s.confirmedAt = now;
          if (Array.isArray(s.payments)) {
            s.payments.forEach((p) => {
              if (p.status === 'WAITING_AUTHOR') {
                p.status = 'CONFIRMED';
                p.confirmedAt = now;
              }
            });
          }
          syncShareMutableFields(s);
          affectedSharesCount++;
          totalSettledCents += h.pendingAmountCents;
        }
      }
    } else {
      // 'PAIR' or 'DEBTOR_ALL'
      const debtorUserId = Number(body.debtorUserId || user.id);
      const creditorUserId = scope === 'PAIR' ? Number(body.creditorUserId) : null;

      if (scope === 'PAIR' && !creditorUserId) {
        throw new HttpError(400, 'Informe quem vai receber a quitação.');
      }

      if (
        debtorUserId !== user.id &&
        !isAuthor &&
        !(scope === 'PAIR' && creditorUserId === user.id)
      ) {
        throw new HttpError(403, 'Sem permissão para marcar estas contas como pagas.');
      }

      for (const bill of familyBills) {
        const receiverId = Number(bill.paidByUserId || bill.createdByUserId || family.ownerId);
        if (scope === 'PAIR' && receiverId !== creditorUserId) continue;

        const share = bill.shares.find((s) => s.userId === debtorUserId);
        if (!share) continue;
        const h = hydrateShareRuntime(share);

        const autoConfirm = isAuthor || receiverId === user.id;

        // If receiver/author is confirming waiting + remaining together:
        if (autoConfirm && (h.remainingCents > 0 || h.pendingAmountCents > 0)) {
          const isMultiInst =
            settleMode === 'CURRENT_INSTALLMENT' &&
            bill.expenseKind === 'LONG_TERM' &&
            h.installmentsTotal > 1 &&
            h.remainingCents > 0;

          const payNowCents = isMultiInst
            ? h.pendingAmountCents + h.nextInstallmentCents
            : h.pendingAmountCents + h.remainingCents;
          const instDelta = isMultiInst
            ? Math.max(1, h.pendingInstallmentsCount + 1)
            : h.remainingInstallments + h.pendingInstallmentsCount;

          if (payNowCents <= 0) continue;

          share.paidAmountCents = Math.min(h.amountCents, h.paidAmountCents + payNowCents);
          share.paidInstallments =
            share.paidAmountCents >= h.amountCents
              ? h.installmentsTotal
              : Math.min(h.installmentsTotal, h.paidInstallments + Math.max(1, instDelta));
          share.pendingAmountCents = 0;
          share.pendingInstallmentsCount = 0;
          share.paidAt = now;
          share.paymentMethod = paymentMethod;
          if (note) share.memberNote = note;
          if (savedReceipt) share.receiptFileName = savedReceipt;
          share.confirmedByUserId = user.id;
          share.confirmedAt = now;
          if (!Array.isArray(share.payments)) share.payments = [];
          share.payments.push({
            id: store.nextId(),
            installmentsCount: Math.max(1, instDelta),
            amountCents: payNowCents,
            paymentMethod,
            receiptFileName: savedReceipt,
            note: note || 'Quitação em lote (Marcar tudo pago)',
            status: 'CONFIRMED',
            paidAt: now,
            confirmedAt: now,
          });
          syncShareMutableFields(share);
          affectedSharesCount++;
          totalSettledCents += payNowCents;
        } else if (!autoConfirm && h.remainingCents > 0) {
          // Debtor reporting bulk payment to creditor/author
          const isMultiInst =
            settleMode === 'CURRENT_INSTALLMENT' &&
            bill.expenseKind === 'LONG_TERM' &&
            h.installmentsTotal > 1;
          const payNowCents = isMultiInst ? h.nextInstallmentCents : h.remainingCents;
          const instDelta = isMultiInst ? 1 : Math.max(1, h.remainingInstallments);

          share.pendingAmountCents = Math.min(
            h.amountCents - h.paidAmountCents,
            h.pendingAmountCents + payNowCents
          );
          share.pendingInstallmentsCount = Math.min(
            h.installmentsTotal - h.paidInstallments,
            h.pendingInstallmentsCount + instDelta
          );
          share.paidAt = now;
          share.paymentMethod = paymentMethod;
          if (note) share.memberNote = note;
          if (savedReceipt) share.receiptFileName = savedReceipt;
          if (!Array.isArray(share.payments)) share.payments = [];
          share.payments.push({
            id: store.nextId(),
            installmentsCount: instDelta,
            amountCents: payNowCents,
            paymentMethod,
            receiptFileName: savedReceipt,
            note: note || 'Quitação total enviada',
            status: 'WAITING_AUTHOR',
            paidAt: now,
            confirmedAt: null,
          });
          syncShareMutableFields(share);
          affectedSharesCount++;
          totalSettledCents += payNowCents;
          notifiedCreditors.set(receiverId, (notifiedCreditors.get(receiverId) || 0) + payNowCents);
        }
      }

      // Auto-resolve open charges for settled debtor
      state.familyCharges.forEach((c) => {
        if (
          c.familyId === family.id &&
          c.toUserId === debtorUserId &&
          c.status === 'OPEN' &&
          (!creditorUserId || c.fromUserId === creditorUserId)
        ) {
          c.status = 'SETTLED';
        }
      });

      // Notify creditors / author if debtor submitted bulk payment
      for (const [credId, sumCents] of notifiedCreditors.entries()) {
        if (credId !== user.id) {
          store.addNotification({
            userId: credId,
            type: 'BILL_WAITING_CONFIRM',
            title: `Acerto total enviado em "${family.name}"`,
            message: `${user.name} marcou ${formatCentsBr(sumCents)} como pago! Confirme no painel de Acertos.`,
            linkTab: 'family',
          });
        }
      }
      if (family.ownerId !== user.id && !notifiedCreditors.has(family.ownerId) && notifiedCreditors.size > 0) {
        store.addNotification({
          userId: family.ownerId,
          type: 'BILL_WAITING_CONFIRM',
          title: `Quitação enviada em "${family.name}"`,
          message: `${user.name} informou quitação de ${formatCentsBr(totalSettledCents)}.`,
          linkTab: 'family',
        });
      }

      // Optional: record consolidated personal expense when debtor pays their own debts
      if (recordPersonalExpense && debtorUserId === user.id && totalSettledCents > 0) {
        const myCats = store.seedCategoriesForUser(user.id);
        const matchedCat =
          myCats.find((c) => c.name === 'Contas Básicas') ||
          myCats.find((c) => c.type === 'EXPENSE');
        const credUser = creditorUserId ? state.users.find((u) => u.id === creditorUserId) : null;
        state.transactions.push({
          id: store.nextId(),
          clientUid: crypto.randomUUID(),
          userId: user.id,
          title: credUser
            ? `Acerto total p/ ${credUser.name} (${family.name})`
            : `Quitação geral (${family.name})`,
          amountCents: totalSettledCents,
          type: 'EXPENSE',
          categoryId: matchedCat.id,
          dateEpochDay: todayEpochDay(),
          paymentMethod,
          notes: note || 'Quitação de contas compartilhadas na família',
          receiptFileName: savedReceipt,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (affectedSharesCount === 0) {
      throw new HttpError(400, 'Nenhuma pendência encontrada para quitar.');
    }

    store.persist();
    return {
      affectedSharesCount,
      totalSettledCents,
      family: enrichFamily(family, state, user.id, searchParams.get('month') || currentYearMonth()),
    };
  }

  return undefined;
}
