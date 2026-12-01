import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  FileText,
  KeyRound,
  MessageCircle,
  Pizza,
  Plus,
  Receipt,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  apiFetch,
  currentYearMonth,
  fileToAttachmentDataUrl,
  formatCurrency,
  formatRelativeTime,
  formatYearMonthLabel,
  isPdfUrl,
  parseCurrencyInputToCents,
  PAYMENT_METHODS,
  shiftYearMonth,
} from '../utils/api.js';

const EXPENSE_KIND_META = {
  MONTHLY_ESSENTIAL: {
    key: 'MONTHLY_ESSENTIAL',
    label: 'Mensal Obrigatório',
    shortLabel: 'Obrigatório',
    badgeClass: 'badge-essential',
    subtitle: 'Contas fixas e essenciais da casa (luz, água, internet, aluguel, mercado do mês).',
  },
  MONTHLY_VARIABLE: {
    key: 'MONTHLY_VARIABLE',
    label: 'Mensal Variável',
    shortLabel: 'Variável',
    badgeClass: 'badge-warning',
    subtitle: 'Gastos variáveis do dia a dia da família (limpeza, manutenção, farmácia, extras).',
  },
  FOOD_SPLIT: {
    key: 'FOOD_SPLIT',
    label: 'Comida / Noite',
    shortLabel: 'Comida / Noite',
    badgeClass: 'badge-warning',
    subtitle: 'Pizza, lanche ou delivery dividido só entre quem comeu (igual, por cotas ou pedido + entrega).',
  },
  LONG_TERM: {
    key: 'LONG_TERM',
    label: 'Compra Longa / Parcelada',
    shortLabel: 'Compra Longa',
    badgeClass: 'badge-success',
    subtitle: 'Eletros e compras maiores (ex: micro-ondas): escolha quem entra e cada um parcela em quantas vezes quiser.',
  },
};

const PRESETS_BY_KIND = {
  MONTHLY_ESSENTIAL: [
    { title: 'Aluguel / Moradia', categoryName: 'Moradia' },
    { title: 'Conta de Energia (Luz)', categoryName: 'Contas Básicas' },
    { title: 'Água & Saneamento', categoryName: 'Contas Básicas' },
    { title: 'Internet Fibra Wi-Fi', categoryName: 'Contas Básicas' },
    { title: 'Gás de Cozinha', categoryName: 'Contas Básicas' },
    { title: 'Mercado Essencial do Mês', categoryName: 'Alimentação' },
    { title: 'Condomínio / Taxas', categoryName: 'Moradia' },
  ],
  MONTHLY_VARIABLE: [
    { title: 'Produtos de Limpeza', categoryName: 'Casa & Limpeza' },
    { title: 'Mercado Extra da Semana', categoryName: 'Alimentação' },
    { title: 'Manutenção / Reparo', categoryName: 'Moradia' },
    { title: 'Farmácia & Cuidados', categoryName: 'Saúde' },
    { title: 'Itens para Casa', categoryName: 'Compras' },
  ],
  FOOD_SPLIT: [
    { title: 'Pizza da Noite', categoryName: 'Alimentação' },
    { title: 'Hambúrguer / Lanche', categoryName: 'Alimentação' },
    { title: 'Sushi / Japonês', categoryName: 'Alimentação' },
    { title: 'Açaí & Sobremesa', categoryName: 'Alimentação' },
    { title: 'Delivery / iFood', categoryName: 'Alimentação' },
    { title: 'Churrasco / Jantar', categoryName: 'Alimentação' },
  ],
  LONG_TERM: [
    { title: 'Micro-ondas', categoryName: 'Eletro & Bens' },
    { title: 'Geladeira / Freezer', categoryName: 'Eletro & Bens' },
    { title: 'Airfryer / Cozinha', categoryName: 'Eletro & Bens' },
    { title: 'Smart TV', categoryName: 'Eletro & Bens' },
    { title: 'Sofá / Móveis', categoryName: 'Moradia' },
    { title: 'Máquina de Lavar', categoryName: 'Eletro & Bens' },
  ],
};

const INSTALLMENT_QUICK_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

function splitPreviewEqual(totalCents, count) {
  if (count <= 0 || totalCents <= 0) return [];
  const base = Math.floor(totalCents / count);
  const rem = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i < rem ? base + 1 : base));
}

function splitPreviewWeighted(totalCents, weights) {
  if (!weights.length || totalCents <= 0) return weights.map(() => 0);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return splitPreviewEqual(totalCents, weights.length);
  const raw = weights.map((w) => (totalCents * w) / sum);
  const fl = raw.map((v) => Math.floor(v));
  let rem = totalCents - fl.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, idx) => ({ idx, frac: v - fl[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && rem > 0; i++) {
    fl[order[i].idx] += 1;
    rem -= 1;
  }
  return fl;
}

function buildChargeText({ tone, memberName, title, amountCents, pixKey, familyName }) {
  const valueStr = formatCurrency(amountCents);
  const pixPart = pixKey ? `\nChave PIX: ${pixKey}` : '';
  if (tone === 'CASUAL') {
    return `E aí ${memberName}! Bora fechar a divisão de "${title}" lá no grupo ${familyName}? Sua parte ficou em ${valueStr}.${pixPart}`;
  }
  if (tone === 'DIRECT') {
    return `Olá ${memberName}, resumo em aberto em ${familyName} — ${title}: ${valueStr}.${pixPart}`;
  }
  return `Oi ${memberName}! Passando pra lembrar com carinho da sua parte em "${title}" (${valueStr}) no grupo ${familyName}.${pixPart}`;
}

export default function FamilyView({
  user,
  yearMonth,
  onChangeMonth,
  onViewReceipt,
  onPersonalDataChanged,
  showToast,
}) {
  const [families, setFamilies] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState('ALL');

  // Create Family state (sem dia de vencimento!)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [famName, setFamName] = useState('');
  const [famDesc, setFamDesc] = useState('');
  const [famType, setFamType] = useState('FAMILY');
  const [famPixKey, setFamPixKey] = useState('');

  // Join / Invite / PIX inline edit
  const [joinCode, setJoinCode] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [editingPix, setEditingPix] = useState(false);
  const [pixDraft, setPixDraft] = useState('');

  // Unified Create Expense / Split Modal
  const [showBillModal, setShowBillModal] = useState(false);
  const [expenseKind, setExpenseKind] = useState('MONTHLY_ESSENTIAL');
  const [billTitle, setBillTitle] = useState('');
  const [billCatName, setBillCatName] = useState('Contas Básicas');
  const [billAmount, setBillAmount] = useState('');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState('');
  const [splitMode, setSplitMode] = useState('EQUAL'); // EQUAL | PORTIONS | CUSTOM | SINGLE
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [portionsMap, setPortionsMap] = useState({});
  const [customSharesMap, setCustomSharesMap] = useState({});
  const [singleUserId, setSingleUserId] = useState('');
  const [paidByUserId, setPaidByUserId] = useState('');
  const [markPayerSharePaid, setMarkPayerSharePaid] = useState(false);
  const [suggestedInstallments, setSuggestedInstallments] = useState(4);
  const [memberInstallmentsMap, setMemberInstallmentsMap] = useState({});
  const [billNotes, setBillNotes] = useState('');

  // Custom installment inline editor per share
  const [customInstPromptShare, setCustomInstPromptShare] = useState(null); // { billId, userId, value }

  // Pay Share / Installment Modal
  const [payingShareInfo, setPayingShareInfo] = useState(null); // { bill, share }
  const [payMode, setPayMode] = useState('NEXT_INSTALLMENT'); // NEXT_INSTALLMENT | CUSTOM_INSTALLMENTS | FULL_REMAINING
  const [payInstallmentsCount, setPayInstallmentsCount] = useState(1);
  const [payMethod, setPayMethod] = useState('PIX');
  const [payNote, setPayNote] = useState('');
  const [payReceiptDataUrl, setPayReceiptDataUrl] = useState('');
  const [recordPersonal, setRecordPersonal] = useState(true);

  // Charge ("Cobrar") Modal
  const [chargeModal, setChargeModal] = useState(null);
  // { mode: 'SINGLE' | 'ALL', targetUserId, targetName, bill, amountCents, fullRemainingCents, nextInstallmentCents }
  const [chargeTone, setChargeTone] = useState('FRIENDLY');
  const [chargeAmountChoice, setChargeAmountChoice] = useState('INSTALLMENT'); // INSTALLMENT | FULL
  const [chargePixKey, setChargePixKey] = useState('');
  const [saveChargePixToFamily, setSaveChargePixToFamily] = useState(true);
  const [chargeCustomMsg, setChargeCustomMsg] = useState('');
  const [chargeMsgEditedManually, setChargeMsgEditedManually] = useState(false);

  const hide = Boolean(user?.hideValues);

  async function loadFamilies() {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/families?month=${yearMonth}`);
      const list = res.families || [];
      setFamilies(list);
      setPendingInvites(res.pendingInvites || []);
      if (list.length > 0 && !list.some((f) => f.id === selectedFamilyId)) {
        setSelectedFamilyId(list[0].id);
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFamilies();
  }, [yearMonth]);

  const activeFamily = families.find((f) => f.id === selectedFamilyId) || families[0] || null;

  function syncUpdatedFamilyInState(updatedFamily) {
    if (!updatedFamily) return;
    setFamilies((prev) => prev.map((f) => (f.id === updatedFamily.id ? updatedFamily : f)));
  }

  async function handleCreateFamily(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/families', {
        method: 'POST',
        body: {
          name: famName,
          description: famDesc,
          groupType: famType,
          pixKey: famPixKey,
        },
      });
      setFamName('');
      setFamDesc('');
      setFamPixKey('');
      setShowCreateModal(false);
      await loadFamilies();
      setSelectedFamilyId(res.family.id);
      showToast(`Família "${res.family.name}" criada para sempre! Convide os integrantes.`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleSavePixKey(e) {
    e.preventDefault();
    if (!activeFamily) return;
    try {
      const res = await apiFetch(`/api/families/${activeFamily.id}/settings`, {
        method: 'PUT',
        body: { pixKey: pixDraft.trim() },
      });
      syncUpdatedFamilyInState(res.family);
      setEditingPix(false);
      showToast('Chave PIX do grupo atualizada!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleJoinByCode(e) {
    e.preventDefault();
    if (!joinCode.trim()) return;
    try {
      const res = await apiFetch('/api/families/join', {
        method: 'POST',
        body: { inviteCode: joinCode.trim() },
      });
      setJoinCode('');
      await loadFamilies();
      setSelectedFamilyId(res.family.id);
      showToast(`Você entrou em "${res.family.name}"!`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleRespondInvite(inviteId, accept) {
    try {
      await apiFetch(`/api/families/invites/${inviteId}/respond`, {
        method: 'POST',
        body: { accept },
      });
      await loadFamilies();
      showToast(accept ? 'Convite aceito!' : 'Convite recusado.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleSendDirectInvite(e) {
    e.preventDefault();
    if (!activeFamily || !inviteInput.trim()) return;
    try {
      const res = await apiFetch(`/api/families/${activeFamily.id}/invite`, {
        method: 'POST',
        body: { identifier: inviteInput.trim() },
      });
      setInviteInput('');
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  }

  function openExpenseModal(kind = 'MONTHLY_ESSENTIAL') {
    if (!activeFamily) return;
    setExpenseKind(kind);
    setBillTitle('');
    setBillCatName(
      kind === 'FOOD_SPLIT'
        ? 'Alimentação'
        : kind === 'LONG_TERM'
          ? 'Eletro & Bens'
          : kind === 'MONTHLY_VARIABLE'
            ? 'Casa & Variáveis'
            : 'Contas Básicas'
    );
    setBillAmount('');
    setDeliveryFeeInput('');
    setSplitMode('EQUAL');
    const allIds = activeFamily.members.map((m) => m.userId);
    setSelectedMemberIds(allIds);

    const initPortions = {};
    const initCustom = {};
    const initInst = {};
    const defaultInst = kind === 'LONG_TERM' ? 4 : 1;
    activeFamily.members.forEach((mem) => {
      initPortions[mem.userId] = 1;
      initCustom[mem.userId] = '';
      initInst[mem.userId] = defaultInst;
    });
    setPortionsMap(initPortions);
    setCustomSharesMap(initCustom);
    setSuggestedInstallments(defaultInst);
    setMemberInstallmentsMap(initInst);

    setSingleUserId(String(user.id));
    setPaidByUserId(String(user.id));
    setMarkPayerSharePaid(kind === 'FOOD_SPLIT');
    setBillNotes('');
    setShowBillModal(true);
  }

  function switchModalKind(newKind) {
    setExpenseKind(newKind);
    setBillTitle('');
    setSplitMode('EQUAL');
    setMarkPayerSharePaid(newKind === 'FOOD_SPLIT');
    const defaultInst = newKind === 'LONG_TERM' ? 4 : 1;
    setSuggestedInstallments(defaultInst);
    if (activeFamily) {
      const nextInst = {};
      activeFamily.members.forEach((m) => {
        nextInst[m.userId] = defaultInst;
      });
      setMemberInstallmentsMap(nextInst);
    }
  }

  function toggleParticipant(uid) {
    setSelectedMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  // Live preview of how much each selected participant will pay
  const liveSplitPreview = useMemo(() => {
    if (!activeFamily) return { totalCents: 0, byUser: {} };
    const deliveryCents =
      expenseKind === 'FOOD_SPLIT' && splitMode === 'CUSTOM'
        ? parseCurrencyInputToCents(deliveryFeeInput) || 0
        : 0;

    if (splitMode === 'CUSTOM') {
      const entries = activeFamily.members
        .map((m) => ({
          userId: m.userId,
          base: parseCurrencyInputToCents(customSharesMap[m.userId] || '') || 0,
        }))
        .filter((e) => e.base > 0);
      const feeParts =
        deliveryCents > 0
          ? splitPreviewWeighted(
              deliveryCents,
              entries.map((e) => e.base)
            )
          : entries.map(() => 0);
      const byUser = {};
      let sum = 0;
      entries.forEach((e, idx) => {
        byUser[e.userId] = e.base + feeParts[idx];
        sum += byUser[e.userId];
      });
      return { totalCents: sum, byUser };
    }

    const totalCents = parseCurrencyInputToCents(billAmount) || 0;
    if (totalCents <= 0) return { totalCents: 0, byUser: {} };

    if (splitMode === 'SINGLE') {
      const uid = Number(singleUserId || user.id);
      return { totalCents, byUser: { [uid]: totalCents } };
    }

    const activeIds = selectedMemberIds.filter((id) =>
      activeFamily.members.some((m) => m.userId === id)
    );
    if (activeIds.length === 0) return { totalCents, byUser: {} };

    if (splitMode === 'PORTIONS') {
      const weights = activeIds.map((id) => Math.max(1, Number(portionsMap[id]) || 1));
      const parts = splitPreviewWeighted(totalCents, weights);
      const byUser = {};
      activeIds.forEach((id, idx) => {
        byUser[id] = parts[idx];
      });
      return { totalCents, byUser };
    }

    const parts = splitPreviewEqual(totalCents, activeIds.length);
    const byUser = {};
    activeIds.forEach((id, idx) => {
      byUser[id] = parts[idx];
    });
    return { totalCents, byUser };
  }, [
    activeFamily,
    expenseKind,
    splitMode,
    billAmount,
    deliveryFeeInput,
    selectedMemberIds,
    portionsMap,
    customSharesMap,
    singleUserId,
    user?.id,
  ]);

  async function handleCreateBill(e) {
    e.preventDefault();
    if (!activeFamily) return;

    let totalAmountCents = parseCurrencyInputToCents(billAmount) || 0;
    const deliveryFeeCents =
      expenseKind === 'FOOD_SPLIT' && splitMode === 'CUSTOM'
        ? parseCurrencyInputToCents(deliveryFeeInput) || 0
        : 0;
    let customShares = [];

    if (splitMode === 'CUSTOM') {
      customShares = Object.entries(customSharesMap)
        .map(([uid, txt]) => ({
          userId: Number(uid),
          amountCents: parseCurrencyInputToCents(txt) || 0,
        }))
        .filter((s) => s.amountCents > 0);
      totalAmountCents =
        customShares.reduce((acc, s) => acc + s.amountCents, 0) + deliveryFeeCents;
    } else if (splitMode !== 'SINGLE' && selectedMemberIds.length === 0) {
      showToast('Selecione pelo menos 1 integrante para participar da divisão.');
      return;
    }

    if (!totalAmountCents || totalAmountCents <= 0) {
      showToast('Informe um valor válido maior que zero.');
      return;
    }

    try {
      const res = await apiFetch(`/api/families/${activeFamily.id}/bills?month=${yearMonth}`, {
        method: 'POST',
        body: {
          title: billTitle,
          expenseKind,
          isEssential: expenseKind === 'MONTHLY_ESSENTIAL' || expenseKind === 'LONG_TERM',
          categoryName: billCatName,
          totalAmountCents,
          deliveryFeeCents,
          competenceMonth: yearMonth,
          splitMode,
          participantIds: selectedMemberIds,
          portionsMap,
          responsibleUserId: Number(singleUserId || user.id),
          paidByUserId: Number(paidByUserId || user.id),
          markPayerSharePaid,
          suggestedInstallments: expenseKind === 'LONG_TERM' ? suggestedInstallments : 1,
          memberInstallments: expenseKind === 'LONG_TERM' ? memberInstallmentsMap : undefined,
          customShares,
          notes: billNotes,
        },
      });
      setShowBillModal(false);
      syncUpdatedFamilyInState(res.family);
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast(
        expenseKind === 'FOOD_SPLIT'
          ? 'Divisão de comida/noite criada!'
          : expenseKind === 'LONG_TERM'
            ? 'Compra longa adicionada com parcelamento individual!'
            : 'Gasto compartilhado salvo na família!'
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleChangeMemberInstallments(billId, memberUserId, newTotal) {
    if (!activeFamily) return;
    const parsed = Math.min(48, Math.max(1, Math.round(Number(newTotal) || 1)));
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${billId}/shares/${memberUserId}/installments?month=${yearMonth}`,
        {
          method: 'PUT',
          body: { installmentsTotal: parsed },
        }
      );
      syncUpdatedFamilyInState(res.family);
      setCustomInstPromptShare(null);
      showToast(`Parcelamento ajustado para ${parsed}x!`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleExcludeMemberFromBill(bill, share) {
    if (!activeFamily) return;
    if (
      !window.confirm(
        `Remover ${share.user.name} de "${bill.title}" e recalcular o valor entre os demais participantes?`
      )
    ) {
      return;
    }
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${bill.id}/shares/${share.userId}/exclude?month=${yearMonth}`,
        {
          method: 'POST',
          body: { recalculate: true },
        }
      );
      syncUpdatedFamilyInState(res.family);
      showToast(`${share.user.name} foi removido(a) da compra e a divisão foi recalculada.`);
    } catch (err) {
      showToast(err.message);
    }
  }

  function openPayModal(bill, share) {
    setPayingShareInfo({ bill, share });
    setPayMode(share.installmentsTotal > 1 && share.remainingInstallments > 1 ? 'NEXT_INSTALLMENT' : 'FULL_REMAINING');
    setPayInstallmentsCount(1);
    setPayMethod('PIX');
    setPayNote('');
    setPayReceiptDataUrl('');
    setRecordPersonal(share.userId === user.id);
  }

  async function handlePayShareSubmit(e) {
    e.preventDefault();
    if (!payingShareInfo || !activeFamily) return;
    const { bill, share } = payingShareInfo;

    const settleFull = payMode === 'FULL_REMAINING' || share.installmentsTotal <= 1;
    const installmentsCount =
      payMode === 'NEXT_INSTALLMENT'
        ? 1
        : payMode === 'CUSTOM_INSTALLMENTS'
          ? Math.max(1, Number(payInstallmentsCount) || 1)
          : share.remainingInstallments || 1;

    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${bill.id}/shares/${share.userId}/pay?month=${yearMonth}`,
        {
          method: 'POST',
          body: {
            settleFull,
            installmentsCount,
            paymentMethod: payMethod,
            memberNote: payNote,
            receiptDataUrl: payReceiptDataUrl || undefined,
            recordPersonalExpense: recordPersonal,
          },
        }
      );
      setPayingShareInfo(null);
      setPayReceiptDataUrl('');
      setPayNote('');
      syncUpdatedFamilyInState(res.family);
      if (recordPersonal && onPersonalDataChanged) onPersonalDataChanged();
      showToast(
        activeFamily.isCurrentUserAuthor || bill.paidByUserId === user.id
          ? 'Pagamento registrado e confirmado!'
          : 'Pagamento enviado! Aguardando confirmação.'
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleAuthorConfirmShare(billId, memberUserId, action) {
    if (!activeFamily) return;
    const authorNote =
      action === 'REJECT'
        ? window.prompt('Motivo da revisão (opcional):', 'Favor anexar o comprovante Pix') || ''
        : '';
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${billId}/shares/${memberUserId}/confirm?month=${yearMonth}`,
        {
          method: 'POST',
          body: { action, authorNote },
        }
      );
      syncUpdatedFamilyInState(res.family);
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast(
        action === 'CONFIRM'
          ? 'Pagamento confirmado!'
          : 'Revisão solicitada ao integrante.'
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleConfirmEntireBill(billId) {
    if (!activeFamily) return;
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${billId}/confirm-all?month=${yearMonth}`,
        { method: 'POST' }
      );
      syncUpdatedFamilyInState(res.family);
      showToast('Todas as cotas foram marcadas como quitadas!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteBill(bill) {
    if (!activeFamily) return;
    if (!window.confirm(`Remover "${bill.title}" da família?`)) return;
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${bill.id}?month=${yearMonth}`,
        { method: 'DELETE' }
      );
      syncUpdatedFamilyInState(res.family);
      showToast('Item removido.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteFamily() {
    if (!activeFamily) return;
    if (
      !window.confirm(
        `Apagar permanentemente "${activeFamily.name}" e todos os gastos compartilhados vinculados?`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/families/${activeFamily.id}`, {
        method: 'DELETE',
      });
      setSelectedFamilyId(null);
      await loadFamilies();
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast('Família / grupo apagado com sucesso.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleLeaveFamily() {
    if (!activeFamily) return;
    if (!window.confirm(`Deseja sair de "${activeFamily.name}"?`)) return;
    try {
      await apiFetch(`/api/families/${activeFamily.id}/leave`, {
        method: 'POST',
      });
      setSelectedFamilyId(null);
      await loadFamilies();
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast(`Você saiu de "${activeFamily.name}".`);
    } catch (err) {
      showToast(err.message);
    }
  }

  // Open Charge ("Cobrar") Modal
  function openChargeModalForShare(bill, share) {
    if (!activeFamily) return;
    const pix = activeFamily.pixKey || '';
    const nextCents =
      bill.expenseKind === 'LONG_TERM' && share.installmentsTotal > 1
        ? share.nextInstallmentCents
        : share.remainingCents;
    const info = {
      mode: 'SINGLE',
      targetUserIds: [share.userId],
      targetName: share.user.name,
      bill,
      title:
        bill.expenseKind === 'LONG_TERM' && share.installmentsTotal > 1
          ? `${bill.title} (${share.paidInstallments + 1}ª de ${share.installmentsTotal} parcelas)`
          : bill.title,
      nextInstallmentCents: nextCents,
      fullRemainingCents: share.remainingCents,
    };
    setChargeModal(info);
    setChargeTone('FRIENDLY');
    setChargeAmountChoice('INSTALLMENT');
    setChargePixKey(pix);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      buildChargeText({
        tone: 'FRIENDLY',
        memberName: share.user.name,
        title: info.title,
        amountCents: nextCents,
        pixKey: pix,
        familyName: activeFamily.name,
      })
    );
  }

  function openChargeModalForMemberBalance(mb) {
    if (!activeFamily) return;
    const pix = activeFamily.pixKey || '';
    const summaryTitle =
      mb.openItems.length === 1
        ? mb.openItems[0].title
        : `${mb.openItems.length} itens (${mb.openItems.map((i) => i.title).slice(0, 3).join(', ')})`;
    const info = {
      mode: 'SINGLE',
      targetUserIds: [mb.userId],
      targetName: mb.user.name,
      bill: mb.openItems.length === 1 ? { id: mb.openItems[0].billId } : null,
      title: summaryTitle,
      nextInstallmentCents: mb.immediateChargeCents || mb.openCents,
      fullRemainingCents: mb.openCents,
    };
    setChargeModal(info);
    setChargeTone('FRIENDLY');
    setChargeAmountChoice('INSTALLMENT');
    setChargePixKey(pix);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      buildChargeText({
        tone: 'FRIENDLY',
        memberName: mb.user.name,
        title: summaryTitle,
        amountCents: info.nextInstallmentCents,
        pixKey: pix,
        familyName: activeFamily.name,
      })
    );
  }

  function openChargeAllPendingModal() {
    if (!activeFamily) return;
    const debtors = (activeFamily.memberBalances || []).filter(
      (m) => m.userId !== user.id && m.openCents > 0
    );
    if (debtors.length === 0) {
      showToast('Todos os outros integrantes estão em dia!');
      return;
    }
    const pix = activeFamily.pixKey || '';
    const totalImmediate = debtors.reduce((acc, d) => acc + (d.immediateChargeCents || d.openCents), 0);
    const totalFull = debtors.reduce((acc, d) => acc + d.openCents, 0);
    const info = {
      mode: 'ALL',
      targetUserIds: debtors.map((d) => d.userId),
      targetName: `${debtors.length} integrante(s) com pendências`,
      bill: null,
      title: `Gastos compartilhados em ${activeFamily.name}`,
      nextInstallmentCents: totalImmediate,
      fullRemainingCents: totalFull,
    };
    setChargeModal(info);
    setChargeTone('FRIENDLY');
    setChargeAmountChoice('INSTALLMENT');
    setChargePixKey(pix);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      `Oi pessoal! Passando pra lembrar das partes em aberto no grupo ${activeFamily.name}.${
        pix ? `\nChave PIX: ${pix}` : ''
      }`
    );
  }

  function updateChargeTemplate(nextTone, nextChoice, nextPix) {
    if (!chargeModal || !activeFamily || chargeMsgEditedManually) return;
    if (chargeModal.mode === 'ALL') {
      setChargeCustomMsg(
        nextTone === 'CASUAL'
          ? `Bora fechar as contas em aberto lá no grupo ${activeFamily.name}?${nextPix ? `\nChave PIX: ${nextPix}` : ''}`
          : nextTone === 'DIRECT'
            ? `Lembrete de acerto dos gastos em aberto no grupo ${activeFamily.name}.${nextPix ? `\nChave PIX: ${nextPix}` : ''}`
            : `Oi pessoal! Passando pra lembrar com carinho das contas em aberto em ${activeFamily.name}.${nextPix ? `\nChave PIX: ${nextPix}` : ''}`
      );
      return;
    }
    const amt =
      nextChoice === 'FULL' ? chargeModal.fullRemainingCents : chargeModal.nextInstallmentCents;
    setChargeCustomMsg(
      buildChargeText({
        tone: nextTone,
        memberName: chargeModal.targetName,
        title: chargeModal.title,
        amountCents: amt,
        pixKey: nextPix,
        familyName: activeFamily.name,
      })
    );
  }

  async function handleSendChargeInApp(e) {
    e.preventDefault();
    if (!chargeModal || !activeFamily) return;
    const chosenAmount =
      chargeModal.mode === 'ALL'
        ? 0
        : chargeAmountChoice === 'FULL'
          ? chargeModal.fullRemainingCents
          : chargeModal.nextInstallmentCents;
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/charges?month=${yearMonth}`,
        {
          method: 'POST',
          body: {
            targetUserIds: chargeModal.targetUserIds,
            billId: chargeModal.bill?.id || null,
            amountCents: chosenAmount,
            tone: chargeTone,
            message: chargeCustomMsg,
            pixKey: chargePixKey,
            savePixKey: saveChargePixToFamily,
          },
        }
      );
      syncUpdatedFamilyInState(res.family);
      setChargeModal(null);
      showToast(`Cobrança enviada no BolsoFácil para ${res.sentCount} integrante(s)!`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDismissCharge(chargeId) {
    if (!activeFamily) return;
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/charges/${chargeId}/dismiss?month=${yearMonth}`,
        { method: 'POST' }
      );
      syncUpdatedFamilyInState(res.family);
    } catch (err) {
      showToast(err.message);
    }
  }

  const filteredBills = useMemo(() => {
    if (!activeFamily) return [];
    if (kindFilter === 'ALL') return activeFamily.bills || [];
    return (activeFamily.bills || []).filter(
      (b) => (b.expenseKind || 'MONTHLY_ESSENTIAL') === kindFilter
    );
  }, [activeFamily, kindFilter]);

  const otherPendingMembersCount = useMemo(() => {
    if (!activeFamily?.memberBalances) return 0;
    return activeFamily.memberBalances.filter((m) => m.userId !== user.id && m.openCents > 0).length;
  }, [activeFamily, user?.id]);

  // Pay modal computed preview
  const payPreviewCents = useMemo(() => {
    if (!payingShareInfo) return 0;
    const { share } = payingShareInfo;
    if (payMode === 'FULL_REMAINING' || share.installmentsTotal <= 1) {
      return share.remainingCents;
    }
    const count =
      payMode === 'NEXT_INSTALLMENT'
        ? 1
        : Math.min(share.remainingInstallments || 1, Math.max(1, Number(payInstallmentsCount) || 1));
    if (count >= (share.remainingInstallments || 1)) return share.remainingCents;
    return Math.min(share.remainingCents, share.nextInstallmentCents * count);
  }, [payingShareInfo, payMode, payInstallmentsCount]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Família & Divisão Inteligente</h1>
          <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
            Gastos mensais obrigatórios e variáveis, comida da noite só entre quem comeu, compras longas parceladas e cobrança rápida.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={15} /> Criar Família / Grupo
          </button>
        </div>
      </div>

      {/* Pending Invites */}
      {pendingInvites.length > 0 && (
        <div className="card" style={{ borderLeft: '4px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 14.5 }}>Convites recebidos</div>
          {pendingInvites.map((inv) => (
            <div
              key={inv.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 13.5 }}>
                <strong>{inv.invitedBy.name}</strong> convidou você para{' '}
                <strong>{inv.familyName}</strong>
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleRespondInvite(inv.id, true)}
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleRespondInvite(inv.id, false)}
                >
                  Recusar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Join by Code Bar + Group Switcher */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div className="chips-row">
          {families.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`chip ${activeFamily?.id === f.id ? 'active' : ''}`}
              onClick={() => setSelectedFamilyId(f.id)}
            >
              <Users size={14} /> {f.name}
              {f.isCurrentUserAuthor && <Crown size={13} />}
            </button>
          ))}
          {families.length === 0 && !loading && (
            <span style={{ fontSize: 13.5, color: 'var(--muted)' }}>
              Você ainda não participa de nenhuma família ou grupo compartilhado.
            </span>
          )}
        </div>

        <form onSubmit={handleJoinByCode} style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            style={{ width: 175, padding: '8px 12px', textTransform: 'uppercase' }}
            placeholder="Código (ex: BF-9X2K1)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
          />
          <button type="submit" className="btn btn-soft btn-sm">
            Entrar com código
          </button>
        </form>
      </div>

      {/* Active Family Workspace */}
      {activeFamily && (
        <>
          {/* Incoming Charges / Payment Reminders Banner for Logged-in User */}
          {activeFamily.myIncomingCharges?.length > 0 && (
            <div
              className="card"
              style={{
                borderLeft: '4px solid var(--warning)',
                background: 'var(--surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14.5 }}>
                <BellRing size={17} color="var(--warning)" />
                <span>Lembrete de pagamento enviado para você</span>
              </div>
              {activeFamily.myIncomingCharges.map((chg) => {
                const targetBill = chg.billId
                  ? activeFamily.bills.find((b) => b.id === chg.billId)
                  : null;
                const myShare = targetBill?.shares.find((s) => s.userId === user.id);
                return (
                  <div
                    key={chg.id}
                    className="card-soft"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {chg.fromUser.name}: <span style={{ color: 'var(--primary)' }}>{formatCurrency(chg.amountCents, { hide })}</span>
                        {' '}• <span style={{ color: 'var(--muted)', fontWeight: 500 }}>{formatRelativeTime(chg.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
                        {chg.message}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {chg.pixKey && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            navigator.clipboard?.writeText(chg.pixKey);
                            showToast(`Chave PIX "${chg.pixKey}" copiada!`);
                          }}
                        >
                          <Copy size={13} /> Copiar PIX
                        </button>
                      )}
                      {targetBill && myShare && myShare.remainingCents > 0 && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openPayModal(targetBill, myShare)}
                        >
                          Informar Pagamento
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleDismissCharge(chg.id)}
                      >
                        Arquivar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Launch Action Strip (PicPay-inspired) */}
          <div
            className="card"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: 10,
            }}
          >
            <button
              type="button"
              className="card-soft"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                textAlign: 'left',
                borderColor: 'rgba(2, 132, 199, 0.32)',
              }}
              onClick={() => openExpenseModal('MONTHLY_ESSENTIAL')}
            >
              <div className="cat-circle" style={{ background: 'var(--essential-soft)', color: 'var(--essential)' }}>
                <Zap size={19} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>Mensal Obrigatório</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Luz, água, aluguel, fixos</div>
              </div>
            </button>

            <button
              type="button"
              className="card-soft"
              style={{ display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}
              onClick={() => openExpenseModal('MONTHLY_VARIABLE')}
            >
              <div className="cat-circle" style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8B5CF6' }}>
                <Sparkles size={19} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>Mensal Variável</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Limpeza, mercado extra</div>
              </div>
            </button>

            <button
              type="button"
              className="card-soft"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                textAlign: 'left',
                borderColor: 'rgba(249, 115, 22, 0.35)',
              }}
              onClick={() => openExpenseModal('FOOD_SPLIT')}
            >
              <div className="cat-circle" style={{ background: 'rgba(249, 115, 22, 0.14)', color: '#F97316' }}>
                <Pizza size={19} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>Comida à Noite</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Pizza, lanche (quem comeu)</div>
              </div>
            </button>

            <button
              type="button"
              className="card-soft"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                textAlign: 'left',
                borderColor: 'rgba(17, 199, 111, 0.38)',
              }}
              onClick={() => openExpenseModal('LONG_TERM')}
            >
              <div className="cat-circle" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                <ShoppingBag size={19} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>Compra Longa</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Micro-ondas, bens em Nx</div>
              </div>
            </button>

            <button
              type="button"
              className="card-soft"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                textAlign: 'left',
                borderColor: otherPendingMembersCount > 0 ? 'rgba(217, 119, 6, 0.42)' : 'var(--border)',
              }}
              onClick={openChargeAllPendingModal}
            >
              <div className="cat-circle" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
                <BellRing size={19} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>Cobrar na Família</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {otherPendingMembersCount > 0
                    ? `${otherPendingMembersCount} pendente(s) • PIX / Zap`
                    : 'Todos em dia ✓'}
                </div>
              </div>
            </button>
          </div>

          <div className="bento-grid">
            {/* Group Header & Summary */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ fontSize: 20, fontWeight: 800 }}>{activeFamily.name}</h2>
                    <span className="badge badge-success">
                      {activeFamily.groupType === 'HOUSEHOLD'
                        ? 'Casa Compartilhada'
                        : activeFamily.groupType === 'COUPLE'
                          ? 'Casal'
                          : activeFamily.groupType === 'GROUP'
                            ? 'Grupo / Amigos'
                            : 'Família'}
                    </span>
                    {activeFamily.isCurrentUserAuthor && (
                      <span className="badge badge-essential">
                        <Crown size={11} /> Você é o Autor
                      </span>
                    )}
                  </div>
                  {activeFamily.description && (
                    <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 4 }}>
                      {activeFamily.description}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeFamily.inviteCode);
                      showToast(`Código ${activeFamily.inviteCode} copiado!`);
                    }}
                  >
                    <Copy size={14} /> Convite: <strong>{activeFamily.inviteCode}</strong>
                  </button>

                  {activeFamily.isCurrentUserAuthor ? (
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={handleDeleteFamily}
                      title="Apagar família / grupo"
                    >
                      <Trash2 size={14} /> Apagar família
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={handleLeaveFamily}
                    >
                      Sair do grupo
                    </button>
                  )}
                </div>
              </div>

              {/* Month Selector for Monthly & Food routines (Long-Term Purchases stay visible across months!) */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div className="month-bar" style={{ flex: 1, minWidth: 210 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onChangeMonth(shiftYearMonth(yearMonth, -1))}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    style={{ fontWeight: 700, fontSize: 13.5 }}
                    onClick={() => onChangeMonth(currentYearMonth())}
                  >
                    Rotina de {formatYearMonthLabel(yearMonth)} + Compras Longas
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onChangeMonth(shiftYearMonth(yearMonth, 1))}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>

              {/* Stats Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 700 }}>Total Compartilhado</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.totalMonthCents, { hide })}
                  </div>
                </div>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--primary)', fontWeight: 700 }}>Já Pago / Confirmado</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.confirmedMonthCents, { hide })}
                  </div>
                </div>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--warning)', fontWeight: 700 }}>Aguardando Confirmação</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--warning)', marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.waitingMonthCents, { hide })}
                  </div>
                </div>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--danger)', fontWeight: 700 }}>Restante a Receber</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--danger)', marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.pendingMonthCents, { hide })}
                  </div>
                </div>
              </div>
            </div>

            {/* Members, Balances, Quick Charge & PIX Key Panel */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: 15.5, fontWeight: 800 }}>
                  Integrantes & Situação ({activeFamily.members.length})
                </h3>
                {otherPendingMembersCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={openChargeAllPendingModal}
                  >
                    <BellRing size={13} /> Cobrar todos
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(activeFamily.memberBalances || []).map((mb) => {
                  const isMe = mb.userId === user.id;
                  return (
                    <div
                      key={mb.userId}
                      className="card-soft"
                      style={{
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          className="avatar"
                          style={{
                            width: 34,
                            height: 34,
                            fontSize: 13,
                            background: mb.user.avatarColor,
                          }}
                        >
                          {mb.user.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>{mb.user.name} {isMe && '(Você)'}</span>
                            {mb.isOwner && (
                              <span className="badge badge-essential" style={{ padding: '2px 7px' }}>
                                <Crown size={10} /> Autor
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            {mb.openCents > 0 ? (
                              <>
                                Em aberto: <strong style={{ color: 'var(--danger)' }}>{formatCurrency(mb.openCents, { hide })}</strong>
                                {mb.paidCents > 0 && ` • Já pagou ${formatCurrency(mb.paidCents, { hide })}`}
                              </>
                            ) : mb.waitingCents > 0 ? (
                              <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
                                Aguardando confirmar {formatCurrency(mb.waitingCents, { hide })}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--primary)', fontWeight: 600 }}>
                                Tudo em dia ✓ {mb.paidCents > 0 ? `(${formatCurrency(mb.paidCents, { hide })} pagos)` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {!isMe && mb.openCents > 0 && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openChargeModalForMemberBalance(mb)}
                        >
                          <BellRing size={13} /> Cobrar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* PIX Key helper */}
              <div style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                {editingPix ? (
                  <form onSubmit={handleSavePixKey} style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      style={{ padding: '8px 11px', fontSize: 13 }}
                      placeholder="Chave PIX (CPF, celular, e-mail ou aleatória)"
                      value={pixDraft}
                      onChange={(e) => setPixDraft(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Salvar
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setEditingPix(false)}
                    >
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <KeyRound size={14} color="var(--primary)" />
                      {activeFamily.pixKey ? (
                        <span>
                          PIX do grupo: <strong style={{ color: 'var(--text)' }}>{activeFamily.pixKey}</strong>
                        </span>
                      ) : (
                        <span>Cadastre uma chave PIX para agilizar cobranças</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {activeFamily.pixKey && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeFamily.pixKey);
                            showToast('Chave PIX copiada!');
                          }}
                        >
                          <Copy size={12} /> Copiar
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => {
                          setPixDraft(activeFamily.pixKey || '');
                          setEditingPix(true);
                        }}
                      >
                        {activeFamily.pixKey ? 'Editar PIX' : 'Definir PIX'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {activeFamily.isCurrentUserAuthor && (
                <form
                  onSubmit={handleSendDirectInvite}
                  style={{
                    display: 'flex',
                    gap: 8,
                    paddingTop: 10,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <input
                    className="input"
                    placeholder="Convidar por @usuário ou e-mail"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                  />
                  <button type="submit" className="btn btn-soft btn-sm">
                    <UserPlus size={15} /> Convidar
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Filter Chips + Shared Expenses List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div className="chips-row">
                <button
                  type="button"
                  className={`chip ${kindFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setKindFilter('ALL')}
                >
                  Todos ({activeFamily.bills.length})
                </button>
                <button
                  type="button"
                  className={`chip ${kindFilter === 'MONTHLY_ESSENTIAL' ? 'active' : ''}`}
                  onClick={() => setKindFilter('MONTHLY_ESSENTIAL')}
                >
                  <Zap size={13} /> Mensais Obrigatórios
                </button>
                <button
                  type="button"
                  className={`chip ${kindFilter === 'MONTHLY_VARIABLE' ? 'active' : ''}`}
                  onClick={() => setKindFilter('MONTHLY_VARIABLE')}
                >
                  <Sparkles size={13} /> Mensais Variáveis
                </button>
                <button
                  type="button"
                  className={`chip ${kindFilter === 'FOOD_SPLIT' ? 'active' : ''}`}
                  onClick={() => setKindFilter('FOOD_SPLIT')}
                >
                  <Pizza size={13} /> Comida / Noite
                </button>
                <button
                  type="button"
                  className={`chip ${kindFilter === 'LONG_TERM' ? 'active' : ''}`}
                  onClick={() => setKindFilter('LONG_TERM')}
                >
                  <ShoppingBag size={13} /> Compras Longas
                </button>
              </div>
            </div>

            {filteredBills.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: 34, color: 'var(--muted)' }}>
                <p style={{ marginBottom: 14 }}>
                  Nenhum item nesta categoria ainda. Adicione contas mensais (obrigatórias ou variáveis), uma pizza da noite ou uma compra parcelada!
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openExpenseModal(kindFilter === 'ALL' ? 'MONTHLY_ESSENTIAL' : kindFilter)}
                  >
                    <Plus size={15} /> Novo gasto na família
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openExpenseModal('FOOD_SPLIT')}
                  >
                    <Pizza size={15} /> Dividir comida da noite
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openExpenseModal('LONG_TERM')}
                  >
                    <ShoppingBag size={15} /> Nova compra longa
                  </button>
                </div>
              </div>
            ) : (
              filteredBills.map((bill) => {
                const kindInfo =
                  EXPENSE_KIND_META[bill.expenseKind] || EXPENSE_KIND_META.MONTHLY_ESSENTIAL;
                const isLongTerm = bill.expenseKind === 'LONG_TERM';
                const isFood = bill.expenseKind === 'FOOD_SPLIT';
                const paidPct =
                  bill.totalAmountCents > 0
                    ? Math.min(100, Math.round((bill.confirmedCents / bill.totalAmountCents) * 100))
                    : 0;
                const canManageBill = Boolean(bill.canCurrentUserManage || activeFamily.isCurrentUserAuthor);

                return (
                  <div key={bill.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h4 style={{ fontSize: 16.5, fontWeight: 800 }}>{bill.title}</h4>
                          <span className={`badge ${kindInfo.badgeClass}`}>{kindInfo.label}</span>
                          <span className="badge" style={{ background: 'var(--surface-soft)', color: 'var(--muted)' }}>
                            {bill.shares.length} participante(s)
                          </span>
                          {bill.allConfirmed ? (
                            <span className="badge badge-success">
                              <CheckCircle2 size={12} /> 100% Quitado
                            </span>
                          ) : (
                            <span className="badge badge-warning">
                              {bill.paidSharesCount}/{bill.shares.length} quitaram
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          {bill.paidBy && (
                            <span>
                              Recebedor / Quem pagou: <strong>{bill.paidBy.name}</strong>
                            </span>
                          )}
                          {bill.deliveryFeeCents > 0 && (
                            <span>
                              • Inclui entrega: {formatCurrency(bill.deliveryFeeCents, { hide })}
                            </span>
                          )}
                          {bill.notes && <span>• {bill.notes}</span>}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Valor Total</div>
                          <div style={{ fontSize: 18, fontWeight: 800 }}>
                            {formatCurrency(bill.totalAmountCents, { hide })}
                          </div>
                        </div>

                        {canManageBill && !bill.allConfirmed && (
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            onClick={() => handleConfirmEntireBill(bill.id)}
                            title="Marcar todas as cotas como quitadas"
                          >
                            <Check size={14} /> Quitar tudo
                          </button>
                        )}

                        {canManageBill && (
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => handleDeleteBill(bill)}
                            title="Excluir gasto"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Visual Progress Bar (especially helpful for Long-Term Purchases & Group Tracking) */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                        <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
                          Já pago: <strong style={{ color: 'var(--primary)' }}>{formatCurrency(bill.confirmedCents, { hide })}</strong> de {formatCurrency(bill.totalAmountCents, { hide })} ({paidPct}%)
                        </span>
                        {bill.pendingCents > 0 && (
                          <span style={{ color: 'var(--muted)' }}>
                            Falta: <strong>{formatCurrency(bill.pendingCents, { hide })}</strong>
                          </span>
                        )}
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${paidPct}%`,
                            background: bill.allConfirmed ? 'var(--primary)' : 'linear-gradient(90deg, var(--primary), #0ea5e9)',
                          }}
                        />
                      </div>
                    </div>

                    {/* Per-Member Shares */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                      {bill.shares.map((share) => {
                        const isMe = share.userId === user.id;
                        const canEditInstallments =
                          isLongTerm &&
                          share.status !== 'CONFIRMED' &&
                          (isMe || canManageBill);
                        const canExcludeMember =
                          (isLongTerm || isFood || bill.shares.length > 1) &&
                          canManageBill &&
                          bill.shares.length > 1;
                        const isPromptingCustomInst =
                          customInstPromptShare?.billId === bill.id &&
                          customInstPromptShare?.userId === share.userId;

                        return (
                          <div
                            key={share.userId}
                            className="card-soft"
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 10,
                                flexWrap: 'wrap',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div
                                  className="avatar"
                                  style={{
                                    width: 34,
                                    height: 34,
                                    fontSize: 12.5,
                                    background: share.user.avatarColor,
                                  }}
                                >
                                  {share.user.name.slice(0, 1).toUpperCase()}
                                </div>
                                <div>
                                  <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span>{share.user.name} {isMe && '(Você)'}</span>
                                    {share.portions > 1 && (
                                      <span className="badge badge-warning">{share.portions}x cotas</span>
                                    )}
                                    {isLongTerm && (
                                      <span className="badge badge-essential">
                                        {share.installmentsTotal === 1
                                          ? 'À vista (1x)'
                                          : `${share.paidInstallments}/${share.installmentsTotal} parcelas`}
                                      </span>
                                    )}
                                    {share.lastChargedAt && share.remainingCents > 0 && (
                                      <span
                                        className="badge"
                                        style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                                      >
                                        Cobrado {formatRelativeTime(share.lastChargedAt)}
                                      </span>
                                    )}
                                  </div>

                                  <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}>
                                    <span>
                                      Parte total: <strong>{formatCurrency(share.amountCents, { hide })}</strong>
                                    </span>
                                    {isLongTerm && share.installmentsTotal > 1 && (
                                      <span>
                                        • {share.installmentsTotal}x de{' '}
                                        <strong>{formatCurrency(share.installmentValueCents, { hide })}</strong>
                                      </span>
                                    )}
                                    {share.paidAmountCents > 0 && share.status !== 'CONFIRMED' && (
                                      <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
                                        • Já pagou {formatCurrency(share.paidAmountCents, { hide })} (falta {formatCurrency(share.remainingCents, { hide })})
                                      </span>
                                    )}
                                    {share.paymentMethod && <span>• {share.paymentMethod}</span>}
                                    {share.memberNote && <span>• "{share.memberNote}"</span>}
                                    {share.authorNote && (
                                      <span style={{ color: 'var(--danger)' }}>
                                        • Revisão: {share.authorNote}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Actions on Share */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                                {share.receiptUrl && (
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() =>
                                      onViewReceipt({
                                        receiptUrl: share.receiptUrl,
                                        title: `${bill.title} — ${share.user.name}`,
                                        brDate: formatYearMonthLabel(bill.competenceMonth || yearMonth),
                                      })
                                    }
                                  >
                                    <Receipt size={13} /> Comprovante
                                  </button>
                                )}

                                {share.status === 'CONFIRMED' && (
                                  <span className="badge badge-success" style={{ padding: '6px 11px' }}>
                                    <CheckCircle2 size={13} /> Pago ✓
                                  </span>
                                )}

                                {share.status === 'WAITING_AUTHOR' && (
                                  <>
                                    <span className="badge badge-warning" style={{ padding: '6px 10px' }}>
                                      <Clock size={13} /> Aguardando ({formatCurrency(share.pendingAmountCents, { hide })})
                                    </span>
                                    {canManageBill && (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          onClick={() =>
                                            handleAuthorConfirmShare(bill.id, share.userId, 'CONFIRM')
                                          }
                                        >
                                          <Check size={14} /> Confirmar
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-danger-outline btn-sm"
                                          onClick={() =>
                                            handleAuthorConfirmShare(bill.id, share.userId, 'REJECT')
                                          }
                                        >
                                          <RotateCcw size={13} /> Revisar
                                        </button>
                                      </>
                                    )}
                                  </>
                                )}

                                {share.remainingCents > 0 && (
                                  <>
                                    {!isMe && (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() => openChargeModalForShare(bill, share)}
                                        title={`Cobrar ${share.user.name}`}
                                      >
                                        <BellRing size={13} /> Cobrar
                                      </button>
                                    )}

                                    {(isMe || canManageBill) ? (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => openPayModal(bill, share)}
                                      >
                                        {canManageBill && !isMe
                                          ? 'Marcar Pago'
                                          : isLongTerm && share.installmentsTotal > 1
                                            ? `Pagar parcela (${formatCurrency(share.nextInstallmentCents, { hide })})`
                                            : 'Informar Pagamento'}
                                      </button>
                                    ) : (
                                      <span className="badge badge-danger" style={{ padding: '6px 10px' }}>
                                        Em aberto
                                      </span>
                                    )}
                                  </>
                                )}

                                {canExcludeMember && (
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ width: 32, height: 32, color: 'var(--danger)' }}
                                    onClick={() => handleExcludeMemberFromBill(bill, share)}
                                    title={`Excluir ${share.user.name} desta compra e recalcular`}
                                  >
                                    <UserMinus size={15} />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Individual Installment Selector on Long-Term Purchases ("integrantes puder parcelar em quantas vezes quiser") */}
                            {canEditInstallments && (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                  paddingTop: 6,
                                  borderTop: '1px dashed var(--border)',
                                }}
                              >
                                <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>
                                  {isMe ? 'Parcelar minha parte em:' : `Parcelamento de ${share.user.name}:`}
                                </span>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                  {[1, 2, 3, 4, 6, 10, 12].map((n) => {
                                    const minReq =
                                      share.paidInstallments + share.pendingInstallmentsCount + (share.remainingCents > 0 ? 1 : 0);
                                    if (n < minReq) return null;
                                    return (
                                      <button
                                        key={n}
                                        type="button"
                                        className={`chip ${share.installmentsTotal === n ? 'active' : ''}`}
                                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                                        onClick={() =>
                                          handleChangeMemberInstallments(bill.id, share.userId, n)
                                        }
                                      >
                                        {n === 1 ? 'À vista' : `${n}x`}
                                      </button>
                                    );
                                  })}

                                  {isPromptingCustomInst ? (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleChangeMemberInstallments(
                                          bill.id,
                                          share.userId,
                                          customInstPromptShare.value
                                        );
                                      }}
                                      style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                                    >
                                      <input
                                        className="input"
                                        type="number"
                                        min={1}
                                        max={48}
                                        style={{ width: 64, padding: '3px 7px', fontSize: 12 }}
                                        value={customInstPromptShare.value}
                                        onChange={(e) =>
                                          setCustomInstPromptShare((prev) => ({
                                            ...prev,
                                            value: e.target.value,
                                          }))
                                        }
                                      />
                                      <button type="submit" className="btn btn-primary btn-sm" style={{ padding: '4px 8px' }}>
                                        OK
                                      </button>
                                    </form>
                                  ) : (
                                    <button
                                      type="button"
                                      className="chip"
                                      style={{ padding: '3px 9px', fontSize: 11.5 }}
                                      onClick={() =>
                                        setCustomInstPromptShare({
                                          billId: bill.id,
                                          userId: share.userId,
                                          value: String(share.installmentsTotal),
                                        })
                                      }
                                    >
                                      Outra (Nx)
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Modal: Create Permanent Family / Group (sem dia de vencimento!) */}
      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Criar Família ou Grupo</h3>
              <button type="button" className="icon-btn" onClick={() => setShowCreateModal(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateFamily} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label>Nome da família ou grupo</label>
                <input
                  className="input"
                  placeholder="Ex: Família Silva, Nossa Casa ou Grupo de Casa"
                  value={famName}
                  onChange={(e) => setFamName(e.target.value)}
                  required
                />
              </div>

              <div className="two-col-grid">
                <div className="field">
                  <label>Formato do grupo</label>
                  <select
                    className="select"
                    value={famType}
                    onChange={(e) => setFamType(e.target.value)}
                  >
                    <option value="FAMILY">Família / Residência</option>
                    <option value="HOUSEHOLD">Casa Compartilhada</option>
                    <option value="COUPLE">Casal</option>
                    <option value="GROUP">Grupo / Amigos</option>
                  </select>
                </div>

                <div className="field">
                  <label>Chave PIX padrão para receber (opcional)</label>
                  <input
                    className="input"
                    placeholder="CPF, celular, e-mail ou chave"
                    value={famPixKey}
                    onChange={(e) => setFamPixKey(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label>Descrição (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Contas da casa, pizzas de noite e compras em conjunto"
                  value={famDesc}
                  onChange={(e) => setFamDesc(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Criar família permanente e gerar convite
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Unified Add Shared Expense (Mensal Obrigatório, Mensal Variável, Comida/Noite, Compra Longa) */}
      {showBillModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setShowBillModal(false)}>
          <div
            className="modal-panel"
            style={{ maxWidth: 610, maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Novo Gasto Compartilhado</h3>
              <button type="button" className="icon-btn" onClick={() => setShowBillModal(false)}>
                <X size={20} />
              </button>
            </div>

            {/* 4 Mode Tabs */}
            <div className="chips-row" style={{ marginBottom: 10 }}>
              <button
                type="button"
                className={`chip ${expenseKind === 'MONTHLY_ESSENTIAL' ? 'active' : ''}`}
                onClick={() => switchModalKind('MONTHLY_ESSENTIAL')}
              >
                <Zap size={13} /> Mensal Obrigatório
              </button>
              <button
                type="button"
                className={`chip ${expenseKind === 'MONTHLY_VARIABLE' ? 'active' : ''}`}
                onClick={() => switchModalKind('MONTHLY_VARIABLE')}
              >
                <Sparkles size={13} /> Mensal Variável
              </button>
              <button
                type="button"
                className={`chip ${expenseKind === 'FOOD_SPLIT' ? 'active' : ''}`}
                onClick={() => switchModalKind('FOOD_SPLIT')}
              >
                <Pizza size={13} /> Comida / Noite
              </button>
              <button
                type="button"
                className={`chip ${expenseKind === 'LONG_TERM' ? 'active' : ''}`}
                onClick={() => switchModalKind('LONG_TERM')}
              >
                <ShoppingBag size={13} /> Compra Longa
              </button>
            </div>

            <div className="card-soft" style={{ marginBottom: 12, padding: '10px 12px', fontSize: 12.5, color: 'var(--muted)' }}>
              {EXPENSE_KIND_META[expenseKind].subtitle}
            </div>

            {/* Quick Presets */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                Sugestões rápidas:
              </div>
              <div className="chips-row">
                {(PRESETS_BY_KIND[expenseKind] || []).map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    className={`chip ${billTitle === p.title ? 'active' : ''}`}
                    onClick={() => {
                      setBillTitle(p.title);
                      setBillCatName(p.categoryName);
                    }}
                  >
                    {p.title}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateBill} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="two-col-grid">
                <div className="field">
                  <label>
                    {expenseKind === 'FOOD_SPLIT'
                      ? 'O que vocês pediram / comeram?'
                      : expenseKind === 'LONG_TERM'
                        ? 'Qual bem ou compra longa?'
                        : 'Descrição do gasto'}
                  </label>
                  <input
                    className="input"
                    placeholder={
                      expenseKind === 'FOOD_SPLIT'
                        ? 'Ex: Pizza Grande + Refrigerante'
                        : expenseKind === 'LONG_TERM'
                          ? 'Ex: Micro-ondas Inox'
                          : 'Ex: Energia, Internet, Limpeza'
                    }
                    value={billTitle}
                    onChange={(e) => setBillTitle(e.target.value)}
                    required
                  />
                </div>

                {splitMode !== 'CUSTOM' && (
                  <div className="field">
                    <label>Valor total (R$)</label>
                    <input
                      className="input"
                      placeholder={
                        expenseKind === 'LONG_TERM'
                          ? 'Ex: 600,00'
                          : expenseKind === 'FOOD_SPLIT'
                            ? 'Ex: 92,00'
                            : 'Ex: 240,00'
                      }
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              {/* Split Mode Selector */}
              <div className="field">
                <label>Como dividir?</label>
                <div className="chips-row">
                  <button
                    type="button"
                    className={`chip ${splitMode === 'EQUAL' ? 'active' : ''}`}
                    onClick={() => setSplitMode('EQUAL')}
                  >
                    Igual entre os selecionados
                  </button>
                  {expenseKind === 'FOOD_SPLIT' && (
                    <button
                      type="button"
                      className={`chip ${splitMode === 'PORTIONS' ? 'active' : ''}`}
                      onClick={() => setSplitMode('PORTIONS')}
                    >
                      Por cotas / pedaços (1x, 2x...)
                    </button>
                  )}
                  <button
                    type="button"
                    className={`chip ${splitMode === 'CUSTOM' ? 'active' : ''}`}
                    onClick={() => setSplitMode('CUSTOM')}
                  >
                    {expenseKind === 'FOOD_SPLIT' ? 'Valor do pedido de cada um' : 'Valor personalizado'}
                  </button>
                  {(expenseKind === 'MONTHLY_ESSENTIAL' || expenseKind === 'MONTHLY_VARIABLE') && (
                    <button
                      type="button"
                      className={`chip ${splitMode === 'SINGLE' ? 'active' : ''}`}
                      onClick={() => setSplitMode('SINGLE')}
                    >
                      Responsável único
                    </button>
                  )}
                </div>
              </div>

              {/* Participant Selection ("escolher quem comeu" / "excluir os membros da compra") */}
              {(splitMode === 'EQUAL' || splitMode === 'PORTIONS') && (
                <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                      {expenseKind === 'FOOD_SPLIT'
                        ? `Quem comeu hoje? (${selectedMemberIds.length} de ${activeFamily.members.length})`
                        : expenseKind === 'LONG_TERM'
                          ? `Quem participa da compra? (desmarque para excluir membros — ${selectedMemberIds.length} incluídos)`
                          : `Integrantes incluídos na divisão (${selectedMemberIds.length})`}
                    </span>
                    <button
                      type="button"
                      style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 700 }}
                      onClick={() =>
                        setSelectedMemberIds(
                          selectedMemberIds.length === activeFamily.members.length
                            ? [user.id]
                            : activeFamily.members.map((m) => m.userId)
                        )
                      }
                    >
                      {selectedMemberIds.length === activeFamily.members.length
                        ? 'Deixar só eu'
                        : 'Marcar todos'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {activeFamily.members.map((mem) => {
                      const included = selectedMemberIds.includes(mem.userId);
                      const previewCents = liveSplitPreview.byUser[mem.userId] || 0;
                      const memberInst = Math.max(
                        1,
                        Number(memberInstallmentsMap[mem.userId] || suggestedInstallments || 1)
                      );

                      return (
                        <div
                          key={mem.userId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 11,
                            border: included ? '1px solid var(--primary)' : '1px solid var(--border)',
                            background: included ? 'var(--surface)' : 'transparent',
                            opacity: included ? 1 : 0.58,
                            flexWrap: 'wrap',
                          }}
                        >
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 9,
                              cursor: 'pointer',
                              flex: 1,
                              minWidth: 150,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() => toggleParticipant(mem.userId)}
                            />
                            <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                              {mem.user.name} {mem.userId === user.id && '(Você)'}
                            </span>
                            {!included && (
                              <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>• Fora desta divisão</span>
                            )}
                          </label>

                          {included && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              {splitMode === 'PORTIONS' && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    style={{ padding: '2px 8px' }}
                                    onClick={() =>
                                      setPortionsMap((prev) => ({
                                        ...prev,
                                        [mem.userId]: Math.max(1, (prev[mem.userId] || 1) - 1),
                                      }))
                                    }
                                  >
                                    -
                                  </button>
                                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                                    {portionsMap[mem.userId] || 1}x
                                  </span>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    style={{ padding: '2px 8px' }}
                                    onClick={() =>
                                      setPortionsMap((prev) => ({
                                        ...prev,
                                        [mem.userId]: (prev[mem.userId] || 1) + 1,
                                      }))
                                    }
                                  >
                                    +
                                  </button>
                                </div>
                              )}

                              {expenseKind === 'LONG_TERM' && (
                                <select
                                  className="select"
                                  style={{ width: 92, padding: '4px 8px', fontSize: 12 }}
                                  value={memberInst}
                                  onChange={(e) =>
                                    setMemberInstallmentsMap((prev) => ({
                                      ...prev,
                                      [mem.userId]: Number(e.target.value),
                                    }))
                                  }
                                  title="Parcelas deste integrante"
                                >
                                  {INSTALLMENT_QUICK_OPTIONS.map((n) => (
                                    <option key={n} value={n}>
                                      {n === 1 ? '1x à vista' : `${n}x`}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--primary)' }}>
                                {formatCurrency(previewCents)}
                                {expenseKind === 'LONG_TERM' && memberInst > 1 && previewCents > 0 && (
                                  <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>
                                    {' '}({memberInst}x {formatCurrency(Math.ceil(previewCents / memberInst))})
                                  </span>
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Long-Term Default Months Bar */}
              {expenseKind === 'LONG_TERM' && (
                <div className="field">
                  <label>Dividir pelos meses (padrão inicial — cada integrante pode mudar o seu depois!)</label>
                  <div className="chips-row">
                    {[1, 2, 3, 4, 6, 10, 12].map((mCount) => (
                      <button
                        key={mCount}
                        type="button"
                        className={`chip ${suggestedInstallments === mCount ? 'active' : ''}`}
                        onClick={() => {
                          setSuggestedInstallments(mCount);
                          const updated = {};
                          activeFamily.members.forEach((m) => {
                            updated[m.userId] = mCount;
                          });
                          setMemberInstallmentsMap(updated);
                        }}
                      >
                        {mCount === 1 ? 'À vista (1 mês)' : `${mCount} meses`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {splitMode === 'SINGLE' && (
                <div className="field">
                  <label>Quem ficará responsável?</label>
                  <select
                    className="select"
                    value={singleUserId}
                    onChange={(e) => setSingleUserId(e.target.value)}
                  >
                    {activeFamily.members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.user.name} (@{m.user.username})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {splitMode === 'CUSTOM' && (
                <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
                    Deixe em branco (ou R$ 0,00) quem não comeu / não participou:
                  </div>
                  {activeFamily.members.map((m) => (
                    <div key={m.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{m.user.name}</span>
                      <input
                        className="input"
                        style={{ width: 140, padding: '7px 10px' }}
                        placeholder="R$ 0,00"
                        value={customSharesMap[m.userId] || ''}
                        onChange={(e) =>
                          setCustomSharesMap((prev) => ({
                            ...prev,
                            [m.userId]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  ))}

                  {expenseKind === 'FOOD_SPLIT' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>
                        Taxa de entrega / serviço (dividida proporcionalmente):
                      </span>
                      <input
                        className="input"
                        style={{ width: 140, padding: '7px 10px' }}
                        placeholder="R$ 0,00"
                        value={deliveryFeeInput}
                        onChange={(e) => setDeliveryFeeInput(e.target.value)}
                      />
                    </div>
                  )}

                  {liveSplitPreview.totalCents > 0 && (
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary)', textAlign: 'right' }}>
                      Total calculado: {formatCurrency(liveSplitPreview.totalCents)}
                    </div>
                  )}
                </div>
              )}

              {/* Who paid upfront + auto-settle payer share */}
              <div className="two-col-grid">
                <div className="field">
                  <label>Quem pagou / vai receber o acerto?</label>
                  <select
                    className="select"
                    value={paidByUserId}
                    onChange={(e) => setPaidByUserId(e.target.value)}
                  >
                    {activeFamily.members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.user.name} {m.userId === user.id ? '(Você)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>Observação / Chave PIX (opcional)</label>
                  <input
                    className="input"
                    placeholder="Ex: Pix celular ou detalhes do pedido"
                    value={billNotes}
                    onChange={(e) => setBillNotes(e.target.value)}
                  />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={markPayerSharePaid}
                  onChange={(e) => setMarkPayerSharePaid(e.target.checked)}
                />
                Já marcar como paga a parte de quem realizou a compra (só os demais ficam pendentes)
              </label>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Salvar na família
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Pay Share / Installments & Upload Photo/PDF Receipt */}
      {payingShareInfo && (
        <div className="modal-backdrop" onClick={() => setPayingShareInfo(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Registrar Pagamento</h3>
              <button type="button" className="icon-btn" onClick={() => setPayingShareInfo(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handlePayShareSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-soft">
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {payingShareInfo.bill.title} — {payingShareInfo.share.user.name}
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>
                  {formatCurrency(payPreviewCents)}
                </div>
                {payingShareInfo.share.installmentsTotal > 1 && (
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                    Restante total: {formatCurrency(payingShareInfo.share.remainingCents)} ({payingShareInfo.share.remainingInstallments} parcela(s) restante(s))
                  </div>
                )}
              </div>

              {/* Installment choice when paying a multi-installment share */}
              {payingShareInfo.share.installmentsTotal > 1 && payingShareInfo.share.remainingInstallments > 1 && (
                <div className="field">
                  <label>Quantas parcelas deseja pagar agora?</label>
                  <div className="chips-row">
                    <button
                      type="button"
                      className={`chip ${payMode === 'NEXT_INSTALLMENT' ? 'active' : ''}`}
                      onClick={() => setPayMode('NEXT_INSTALLMENT')}
                    >
                      1 parcela ({formatCurrency(payingShareInfo.share.nextInstallmentCents)})
                    </button>
                    <button
                      type="button"
                      className={`chip ${payMode === 'CUSTOM_INSTALLMENTS' ? 'active' : ''}`}
                      onClick={() => {
                        setPayMode('CUSTOM_INSTALLMENTS');
                        setPayInstallmentsCount(2);
                      }}
                    >
                      Escolher qtd. parcelas
                    </button>
                    <button
                      type="button"
                      className={`chip ${payMode === 'FULL_REMAINING' ? 'active' : ''}`}
                      onClick={() => setPayMode('FULL_REMAINING')}
                    >
                      Quitar tudo ({formatCurrency(payingShareInfo.share.remainingCents)})
                    </button>
                  </div>

                  {payMode === 'CUSTOM_INSTALLMENTS' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                      <span style={{ fontSize: 13 }}>Pagar agora:</span>
                      <input
                        className="input"
                        type="number"
                        min={1}
                        max={payingShareInfo.share.remainingInstallments}
                        style={{ width: 85, padding: '6px 10px' }}
                        value={payInstallmentsCount}
                        onChange={(e) => setPayInstallmentsCount(Number(e.target.value))}
                      />
                      <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                        de {payingShareInfo.share.remainingInstallments} parcela(s) restantes
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="field">
                <label>Forma de pagamento</label>
                <div className="chips-row">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm.key}
                      type="button"
                      className={`chip ${payMethod === pm.key ? 'active' : ''}`}
                      onClick={() => setPayMethod(pm.key)}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Comprovante em Imagem ou PDF (opcional)</label>
                {payReceiptDataUrl ? (
                  isPdfUrl(payReceiptDataUrl) ? (
                    <div
                      className="card-soft"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FileText size={20} color="var(--primary)" />
                        <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                          Comprovante PDF anexado
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setPayReceiptDataUrl('')}
                      >
                        Remover
                      </button>
                    </div>
                  ) : (
                    <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden' }}>
                      <img
                        src={payReceiptDataUrl}
                        alt="Comprovante"
                        style={{ width: '100%', maxHeight: 170, objectFit: 'cover' }}
                      />
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        style={{ position: 'absolute', top: 8, right: 8, background: 'var(--surface)' }}
                        onClick={() => setPayReceiptDataUrl('')}
                      >
                        Remover
                      </button>
                    </div>
                  )
                ) : (
                  <label
                    className="card-soft"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      color: 'var(--primary)',
                      fontWeight: 700,
                      borderStyle: 'dashed',
                    }}
                  >
                    <Camera size={17} /> Anexar foto, print ou PDF do comprovante
                    <input
                      type="file"
                      accept="image/*,application/pdf,.pdf"
                      hidden
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const att = await fileToAttachmentDataUrl(f);
                          setPayReceiptDataUrl(att.dataUrl);
                        }
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="field">
                <label>Observação (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Pago via Pix!"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                />
              </div>

              {payingShareInfo.share.userId === user.id && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={recordPersonal}
                    onChange={(e) => setRecordPersonal(e.target.checked)}
                  />
                  Registrar automaticamente este valor nos meus gastos pessoais
                </label>
              )}

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Confirmar envio de pagamento
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Smart Charge ("Cobrar na Família" — Notificação + PIX + WhatsApp) */}
      {chargeModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setChargeModal(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Cobrar na Família</h3>
              <button type="button" className="icon-btn" onClick={() => setChargeModal(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSendChargeInApp} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="card-soft">
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Para: <strong>{chargeModal.targetName}</strong> • {chargeModal.title}
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>
                  {formatCurrency(
                    chargeAmountChoice === 'FULL'
                      ? chargeModal.fullRemainingCents
                      : chargeModal.nextInstallmentCents
                  )}
                </div>
              </div>

              {chargeModal.fullRemainingCents !== chargeModal.nextInstallmentCents && (
                <div className="field">
                  <label>Qual valor deseja cobrar agora?</label>
                  <div className="chips-row">
                    <button
                      type="button"
                      className={`chip ${chargeAmountChoice === 'INSTALLMENT' ? 'active' : ''}`}
                      onClick={() => {
                        setChargeAmountChoice('INSTALLMENT');
                        updateChargeTemplate(chargeTone, 'INSTALLMENT', chargePixKey);
                      }}
                    >
                      Parcela atual ({formatCurrency(chargeModal.nextInstallmentCents)})
                    </button>
                    <button
                      type="button"
                      className={`chip ${chargeAmountChoice === 'FULL' ? 'active' : ''}`}
                      onClick={() => {
                        setChargeAmountChoice('FULL');
                        updateChargeTemplate(chargeTone, 'FULL', chargePixKey);
                      }}
                    >
                      Saldo total restante ({formatCurrency(chargeModal.fullRemainingCents)})
                    </button>
                  </div>
                </div>
              )}

              <div className="field">
                <label>Tom do lembrete</label>
                <div className="chips-row">
                  <button
                    type="button"
                    className={`chip ${chargeTone === 'FRIENDLY' ? 'active' : ''}`}
                    onClick={() => {
                      setChargeTone('FRIENDLY');
                      setChargeMsgEditedManually(false);
                      updateChargeTemplate('FRIENDLY', chargeAmountChoice, chargePixKey);
                    }}
                  >
                    Amigável
                  </button>
                  <button
                    type="button"
                    className={`chip ${chargeTone === 'CASUAL' ? 'active' : ''}`}
                    onClick={() => {
                      setChargeTone('CASUAL');
                      setChargeMsgEditedManually(false);
                      updateChargeTemplate('CASUAL', chargeAmountChoice, chargePixKey);
                    }}
                  >
                    Descontraído
                  </button>
                  <button
                    type="button"
                    className={`chip ${chargeTone === 'DIRECT' ? 'active' : ''}`}
                    onClick={() => {
                      setChargeTone('DIRECT');
                      setChargeMsgEditedManually(false);
                      updateChargeTemplate('DIRECT', chargeAmountChoice, chargePixKey);
                    }}
                  >
                    Resumo Direto
                  </button>
                </div>
              </div>

              <div className="field">
                <label>Chave PIX para receber (opcional)</label>
                <input
                  className="input"
                  placeholder="CPF, celular, e-mail ou chave aleatória"
                  value={chargePixKey}
                  onChange={(e) => {
                    const nextPix = e.target.value;
                    setChargePixKey(nextPix);
                    updateChargeTemplate(chargeTone, chargeAmountChoice, nextPix);
                  }}
                />
                {chargePixKey && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)', marginTop: 2, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={saveChargePixToFamily}
                      onChange={(e) => setSaveChargePixToFamily(e.target.checked)}
                    />
                    Salvar como chave PIX padrão do grupo
                  </label>
                )}
              </div>

              <div className="field">
                <label>Mensagem de cobrança</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={chargeCustomMsg}
                  onChange={(e) => {
                    setChargeMsgEditedManually(true);
                    setChargeCustomMsg(e.target.value);
                  }}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                <Send size={16} /> Enviar Cobrança no BolsoFácil
              </button>

              <div className="two-col-grid">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(chargeCustomMsg);
                    showToast('Mensagem de cobrança + PIX copiada!');
                  }}
                >
                  <Copy size={15} /> Copiar texto + PIX
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(chargeCustomMsg)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-soft"
                  style={{ textDecoration: 'none' }}
                >
                  <MessageCircle size={15} /> Enviar no WhatsApp
                </a>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
