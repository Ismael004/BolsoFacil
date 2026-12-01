import crypto from 'node:crypto';
import { generateInviteCode } from './auth.js';
import { currentYearMonth, todayEpochDay } from './dateCurrency.js';
import { HttpError } from './httpHelpers.js';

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

function splitEqualCents(totalCents, count) {
  if (count <= 0) return [];
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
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
    bills = bills.filter((b) => b.competenceMonth === competenceMonth);
  }
  bills.sort((a, b) => b.createdAt - a.createdAt);

  const enrichedBills = bills.map((bill) => {
    const shares = bill.shares.map((s) => ({
      ...s,
      receiptUrl: s.receiptFileName ? `/uploads/${s.receiptFileName}` : null,
      isPdfReceipt: Boolean(s.receiptFileName && s.receiptFileName.toLowerCase().endsWith('.pdf')),
      user: enrichUserBrief(usersById.get(s.userId)),
      confirmedBy: s.confirmedByUserId ? enrichUserBrief(usersById.get(s.confirmedByUserId)) : null,
    }));
    const confirmedCents = shares
      .filter((s) => s.status === 'CONFIRMED')
      .reduce((acc, s) => acc + s.amountCents, 0);
    const waitingCents = shares
      .filter((s) => s.status === 'WAITING_AUTHOR')
      .reduce((acc, s) => acc + s.amountCents, 0);
    const pendingCents = shares
      .filter((s) => s.status === 'PENDING')
      .reduce((acc, s) => acc + s.amountCents, 0);
    const allConfirmed = shares.length > 0 && shares.every((s) => s.status === 'CONFIRMED');

    return {
      ...bill,
      createdBy: enrichUserBrief(usersById.get(bill.createdByUserId)),
      shares,
      confirmedCents,
      waitingCents,
      pendingCents,
      allConfirmed,
    };
  });

  const totalMonthCents = enrichedBills.reduce((acc, b) => acc + b.totalAmountCents, 0);
  const confirmedMonthCents = enrichedBills.reduce((acc, b) => acc + b.confirmedCents, 0);
  const waitingMonthCents = enrichedBills.reduce((acc, b) => acc + b.waitingCents, 0);
  const pendingMonthCents = enrichedBills.reduce((acc, b) => acc + b.pendingCents, 0);

  return {
    id: family.id,
    name: family.name,
    description: family.description,
    groupType: family.groupType || 'FAMILY',
    closingDay: family.closingDay || 10,
    inviteCode: family.inviteCode,
    ownerId: family.ownerId,
    isCurrentUserAuthor: family.ownerId === currentUserId,
    createdAt: family.createdAt,
    members,
    bills: enrichedBills,
    stats: {
      totalMonthCents,
      confirmedMonthCents,
      waitingMonthCents,
      pendingMonthCents,
      billCount: enrichedBills.length,
    },
  };
}

export function handleFamilyRoutes({ method, pathname, searchParams, body, user, store }) {
  if (!user) return undefined;
  const { state } = store;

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

  // POST /api/families (Create Family or Shared Group)
  if (method === 'POST' && pathname === '/api/families') {
    const name = String(body.name || '').trim();
    if (name.length < 2) {
      throw new HttpError(400, 'Informe o nome da Família ou Grupo.');
    }
    const groupType = ['FAMILY', 'HOUSEHOLD', 'COUPLE', 'GROUP'].includes(body.groupType)
      ? body.groupType
      : 'FAMILY';
    const closingDay = Math.min(28, Math.max(1, Number(body.closingDay) || 10));

    let inviteCode = generateInviteCode();
    while (state.families.some((f) => f.inviteCode === inviteCode)) {
      inviteCode = generateInviteCode();
    }

    const family = {
      id: store.nextId(),
      name,
      description: String(body.description || '').trim(),
      groupType,
      closingDay,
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

  // DELETE /api/families/:id (Author deletes entire family/group)
  if (method === 'DELETE' && subPath === '') {
    if (!isAuthor) {
      throw new HttpError(403, 'Apenas o autor que criou a família/grupo pode apagá-la.');
    }
    // Remove bills & unshared bill receipt files
    const billsToRemove = state.familyBills.filter((b) => b.familyId === family.id);
    for (const bill of billsToRemove) {
      for (const share of bill.shares) {
        if (
          share.receiptFileName &&
          !state.transactions.some((t) => t.receiptFileName === share.receiptFileName)
        ) {
          store.deleteImageFile(share.receiptFileName);
        }
      }
    }
    state.familyBills = state.familyBills.filter((b) => b.familyId !== family.id);
    state.familyInvites = state.familyInvites.filter((i) => i.familyId !== family.id);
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
      message: `${user.name} convidou você para dividir as contas em "${family.name}".`,
      linkTab: 'family',
    });
    store.persist();
    return { message: `Convite enviado para ${target.name} (@${target.username})!` };
  }

  // POST /api/families/:id/bills (Define Basic Household / University Bill)
  if (method === 'POST' && subPath === 'bills') {
    const title = String(body.title || '').trim();
    const totalAmountCents = Math.round(Number(body.totalAmountCents) || 0);
    if (!title) throw new HttpError(400, 'Informe o nome da conta básica (ex: Energia, Aluguel).');
    if (totalAmountCents <= 0) throw new HttpError(400, 'Informe o valor total da conta.');

    const competenceMonth = String(body.competenceMonth || currentYearMonth());
    const dueDate = String(body.dueDate || `10/${competenceMonth.slice(5, 7)}/${competenceMonth.slice(0, 4)}`);
    const splitMode = ['EQUAL', 'CUSTOM', 'SINGLE'].includes(body.splitMode)
      ? body.splitMode
      : 'EQUAL';

    const memberIds = family.members.map((m) => m.userId);
    let shares = [];

    if (splitMode === 'SINGLE') {
      const targetUserId = memberIds.includes(Number(body.responsibleUserId))
        ? Number(body.responsibleUserId)
        : user.id;
      shares = [
        {
          userId: targetUserId,
          amountCents: totalAmountCents,
          status: 'PENDING',
          paidAt: null,
          paymentMethod: null,
          receiptFileName: null,
          memberNote: '',
          confirmedByUserId: null,
          confirmedAt: null,
          authorNote: '',
        },
      ];
    } else if (splitMode === 'CUSTOM' && Array.isArray(body.customShares) && body.customShares.length > 0) {
      shares = body.customShares
        .filter((cs) => memberIds.includes(Number(cs.userId)) && Number(cs.amountCents) > 0)
        .map((cs) => ({
          userId: Number(cs.userId),
          amountCents: Math.round(Number(cs.amountCents)),
          status: 'PENDING',
          paidAt: null,
          paymentMethod: null,
          receiptFileName: null,
          memberNote: '',
          confirmedByUserId: null,
          confirmedAt: null,
          authorNote: '',
        }));
      if (shares.length === 0) {
        throw new HttpError(400, 'Defina pelo menos uma cota válida para os moradores.');
      }
    } else {
      const selectedIds = Array.isArray(body.participantIds) && body.participantIds.length > 0
        ? body.participantIds.map(Number).filter((id) => memberIds.includes(id))
        : memberIds;
      const participants = selectedIds.length > 0 ? selectedIds : memberIds;
      const amounts = splitEqualCents(totalAmountCents, participants.length);
      shares = participants.map((uid, idx) => ({
        userId: uid,
        amountCents: amounts[idx],
        status: 'PENDING',
        paidAt: null,
        paymentMethod: null,
        receiptFileName: null,
        memberNote: '',
        confirmedByUserId: null,
        confirmedAt: null,
        authorNote: '',
      }));
    }

    const computedTotal = shares.reduce((acc, s) => acc + s.amountCents, 0);

    const bill = {
      id: store.nextId(),
      familyId: family.id,
      createdByUserId: user.id,
      title,
      categoryName: String(body.categoryName || 'Contas Básicas'),
      categoryIcon: String(body.categoryIcon || 'BOLT'),
      categoryColor: String(body.categoryColor || '#EAB308'),
      totalAmountCents: computedTotal,
      dueDate,
      competenceMonth,
      splitMode,
      isRecurring: Boolean(body.isRecurring),
      notes: String(body.notes || '').trim(),
      createdAt: Date.now(),
      shares,
    };

    state.familyBills.push(bill);

    // Notify other participants
    for (const s of shares) {
      if (s.userId !== user.id) {
        store.addNotification({
          userId: s.userId,
          type: 'NEW_BILL',
          title: `Nova conta básica em "${family.name}"`,
          message: `${title} — vencimento ${dueDate}.`,
          linkTab: 'family',
        });
      }
    }

    store.persist();
    return { family: enrichFamily(family, state, user.id, competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/shares/:memberId/pay (Member marks share paid)
  const payShareMatch = /^bills\/(\d+)\/shares\/(\d+)\/pay$/.exec(subPath);
  if (method === 'POST' && payShareMatch) {
    const billId = Number(payShareMatch[1]);
    const memberId = Number(payShareMatch[2]);
    if (memberId !== user.id && !isAuthor) {
      throw new HttpError(403, 'Você só pode informar o pagamento da sua própria cota.');
    }

    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Conta básica não encontrada.');
    const share = bill.shares.find((s) => s.userId === memberId);
    if (!share) throw new HttpError(404, 'Cota deste membro não encontrada.');

    if (body.receiptDataUrl) {
      store.deleteImageFile(share.receiptFileName);
      share.receiptFileName = store.saveImageBase64(body.receiptDataUrl, 'bill');
    }

    share.paidAt = Date.now();
    share.paymentMethod = String(body.paymentMethod || 'PIX');
    share.memberNote = String(body.memberNote || '').trim();

    if (isAuthor) {
      // Author paying or marking paid immediately confirms it
      share.status = 'CONFIRMED';
      share.confirmedByUserId = user.id;
      share.confirmedAt = Date.now();
    } else {
      share.status = 'WAITING_AUTHOR';
      store.addNotification({
        userId: family.ownerId,
        type: 'BILL_WAITING_CONFIRM',
        title: `Confirmação pendente em "${family.name}"`,
        message: `${user.name} informou o pagamento de "${bill.title}". Confirme se foi pago!`,
        linkTab: 'family',
      });
    }

    // Optional convenience: record in personal expenses automatically
    if (body.recordPersonalExpense && memberId === user.id) {
      const myCats = store.seedCategoriesForUser(user.id);
      const matchedCat =
        myCats.find((c) => c.name.toLowerCase() === bill.categoryName.toLowerCase()) ||
        myCats.find((c) => c.name === 'Contas Básicas') ||
        myCats.find((c) => c.type === 'EXPENSE');

      state.transactions.push({
        id: store.nextId(),
        clientUid: crypto.randomUUID(),
        userId: user.id,
        title: `${bill.title} (${family.name})`,
        amountCents: share.amountCents,
        type: 'EXPENSE',
        categoryId: matchedCat.id,
        dateEpochDay: todayEpochDay(),
        paymentMethod: share.paymentMethod || 'PIX',
        notes: 'Cota de conta básica compartilhada',
        receiptFileName: share.receiptFileName,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }

    store.persist();
    return { family: enrichFamily(family, state, user.id, bill.competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/shares/:memberId/confirm (Author confirms or requests review)
  const confirmShareMatch = /^bills\/(\d+)\/shares\/(\d+)\/confirm$/.exec(subPath);
  if (method === 'POST' && confirmShareMatch) {
    if (!isAuthor) {
      throw new HttpError(403, 'Apenas o autor da família pode confirmar pagamentos das contas básicas.');
    }
    const billId = Number(confirmShareMatch[1]);
    const memberId = Number(confirmShareMatch[2]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Conta básica não encontrada.');
    const share = bill.shares.find((s) => s.userId === memberId);
    if (!share) throw new HttpError(404, 'Cota não encontrada.');

    const action = body.action === 'REJECT' ? 'REJECT' : 'CONFIRM';
    share.authorNote = String(body.authorNote || '').trim();

    if (action === 'CONFIRM') {
      share.status = 'CONFIRMED';
      share.paidAt = share.paidAt || Date.now();
      share.confirmedByUserId = user.id;
      share.confirmedAt = Date.now();
      if (memberId !== user.id) {
        store.addNotification({
          userId: memberId,
          type: 'BILL_CONFIRMED',
          title: 'Pagamento confirmado pelo autor!',
          message: `${user.name} confirmou seu pagamento da conta "${bill.title}".`,
          linkTab: 'family',
        });
      }
    } else {
      share.status = 'PENDING';
      share.confirmedByUserId = null;
      share.confirmedAt = null;
      if (memberId !== user.id) {
        store.addNotification({
          userId: memberId,
          type: 'BILL_REJECTED',
          title: 'Revisão solicitada na conta básica',
          message: `${user.name} pediu verificação em "${bill.title}"${share.authorNote ? `: ${share.authorNote}` : '.'}`,
          linkTab: 'family',
        });
      }
    }

    store.persist();
    return { family: enrichFamily(family, state, user.id, bill.competenceMonth) };
  }

  // POST /api/families/:id/bills/:billId/confirm-all (Author confirms entire bill paid at once)
  const confirmAllMatch = /^bills\/(\d+)\/confirm-all$/.exec(subPath);
  if (method === 'POST' && confirmAllMatch) {
    if (!isAuthor) {
      throw new HttpError(403, 'Apenas o autor da família pode confirmar contas básicas.');
    }
    const billId = Number(confirmAllMatch[1]);
    const bill = state.familyBills.find((b) => b.id === billId && b.familyId === family.id);
    if (!bill) throw new HttpError(404, 'Conta básica não encontrada.');

    const now = Date.now();
    for (const s of bill.shares) {
      s.status = 'CONFIRMED';
      s.paidAt = s.paidAt || now;
      s.confirmedByUserId = user.id;
      s.confirmedAt = now;
    }
    store.persist();
    return { family: enrichFamily(family, state, user.id, bill.competenceMonth) };
  }

  // DELETE /api/families/:id/bills/:billId
  const deleteBillMatch = /^bills\/(\d+)$/.exec(subPath);
  if (method === 'DELETE' && deleteBillMatch) {
    if (!isAuthor) {
      throw new HttpError(403, 'Apenas o autor da família pode excluir contas básicas.');
    }
    const billId = Number(deleteBillMatch[1]);
    const idx = state.familyBills.findIndex((b) => b.id === billId && b.familyId === family.id);
    if (idx === -1) throw new HttpError(404, 'Conta básica não encontrada.');
    const removed = state.familyBills[idx];
    state.familyBills.splice(idx, 1);
    store.persist();
    return { family: enrichFamily(family, state, user.id, removed.competenceMonth) };
  }

  return undefined;
}
