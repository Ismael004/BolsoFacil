import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Receipt,
  RotateCcw,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  apiFetch,
  centsToInput,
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
import {
  BfChargeMailBellIcon,
  BfFamilyGroupIcon,
  BfFixedHouseIcon,
  BfInstallmentBoxIcon,
  BfNightFoodIcon,
  BfPixDiamondIcon,
  BfVariableBasketIcon,
} from './BrandIcons.jsx';

const EXPENSE_KIND_META = {
  MONTHLY_ESSENTIAL: {
    key: 'MONTHLY_ESSENTIAL',
    label: 'Conta Fixa do Mês',
    shortLabel: 'Fixa do Mês',
    badgeClass: 'badge-essential',
    Icon: BfFixedHouseIcon,
    hint: 'Aluguel, luz, água, internet, gás e contas essenciais todo mês.',
  },
  MONTHLY_VARIABLE: {
    key: 'MONTHLY_VARIABLE',
    label: 'Gasto Variável',
    shortLabel: 'Variável',
    badgeClass: 'badge-success',
    Icon: BfVariableBasketIcon,
    hint: 'Mercado da semana, produtos de limpeza, farmácia ou reparos.',
  },
  FOOD_SPLIT: {
    key: 'FOOD_SPLIT',
    label: 'Comida à Noite',
    shortLabel: 'Comida / Noite',
    badgeClass: 'badge-warning',
    Icon: BfNightFoodIcon,
    hint: 'Pizza, hambúrguer ou delivery: marque apenas quem comeu hoje.',
  },
  LONG_TERM: {
    key: 'LONG_TERM',
    label: 'Compra Parcelada',
    shortLabel: 'Parcelado',
    badgeClass: 'badge-success',
    Icon: BfInstallmentBoxIcon,
    hint: 'Micro-ondas, eletros e móveis: tire quem não entrou e cada um parcela em quantas vezes quiser.',
  },
};

const PRESETS_BY_KIND = {
  MONTHLY_ESSENTIAL: [
    { title: 'Aluguel / Moradia', categoryName: 'Moradia' },
    { title: 'Energia (Luz)', categoryName: 'Contas Básicas' },
    { title: 'Água & Saneamento', categoryName: 'Contas Básicas' },
    { title: 'Internet Wi-Fi', categoryName: 'Contas Básicas' },
    { title: 'Gás de Cozinha', categoryName: 'Contas Básicas' },
    { title: 'Mercado do Mês', categoryName: 'Alimentação' },
    { title: 'Condomínio', categoryName: 'Moradia' },
  ],
  MONTHLY_VARIABLE: [
    { title: 'Produtos de Limpeza', categoryName: 'Casa & Limpeza' },
    { title: 'Mercado da Semana', categoryName: 'Alimentação' },
    { title: 'Manutenção da Casa', categoryName: 'Moradia' },
    { title: 'Farmácia', categoryName: 'Saúde' },
    { title: 'Utensílios / Extras', categoryName: 'Compras' },
  ],
  FOOD_SPLIT: [
    { title: 'Pizza à Noite', categoryName: 'Alimentação' },
    { title: 'Hambúrguer / Lanche', categoryName: 'Alimentação' },
    { title: 'Sushi / Japonês', categoryName: 'Alimentação' },
    { title: 'Açaí & Sobremesa', categoryName: 'Alimentação' },
    { title: 'iFood / Delivery', categoryName: 'Alimentação' },
    { title: 'Churrasco / Jantar', categoryName: 'Alimentação' },
  ],
  LONG_TERM: [
    { title: 'Micro-ondas', categoryName: 'Eletro & Bens' },
    { title: 'Geladeira', categoryName: 'Eletro & Bens' },
    { title: 'Airfryer', categoryName: 'Eletro & Bens' },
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
  return `Oi ${memberName}! Passando pra lembrar da sua parte em "${title}" (${valueStr}) no grupo ${familyName}.${pixPart}`;
}

function firstNameOf(fullName) {
  return String(fullName || 'Membro').trim().split(/\s+/)[0];
}

export default function FamilyView({
  user,
  yearMonth,
  onChangeMonth,
  onViewReceipt,
  onPersonalDataChanged,
  onNavigateTab,
  showToast,
}) {
  const [families, setFamilies] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Active Tab ('ALL' | 'SETTLEMENTS' | 'MONTHLY_ESSENTIAL' | 'MONTHLY_VARIABLE' | 'FOOD_SPLIT' | 'LONG_TERM')
  const [kindFilter, setKindFilter] = useState('ALL');
  const [memberFilterId, setMemberFilterId] = useState(null);
  const [showGroupMenu, setShowGroupMenu] = useState(false);

  // Email server capability check
  const [emailServerReady, setEmailServerReady] = useState(false);

  // Create Family / Join / Invite / PIX Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [famName, setFamName] = useState('');
  const [famDesc, setFamDesc] = useState('');
  const [famType, setFamType] = useState('FAMILY');
  const [famPixKey, setFamPixKey] = useState('');

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteInput, setInviteInput] = useState('');

  const [showPixModal, setShowPixModal] = useState(false);
  const [pixDraft, setPixDraft] = useState('');

  // Unified Create Shared Expense Modal + Cart Total Calculator
  const [showBillModal, setShowBillModal] = useState(false);
  const [expenseKind, setExpenseKind] = useState('MONTHLY_ESSENTIAL');
  const [billTitle, setBillTitle] = useState('');
  const [billCatName, setBillCatName] = useState('Contas Básicas');
  const [billAmount, setBillAmount] = useState('');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState('');
  const [splitMode, setSplitMode] = useState('EQUAL');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [portionsMap, setPortionsMap] = useState({});
  const [customSharesMap, setCustomSharesMap] = useState({});
  const [singleUserId, setSingleUserId] = useState('');
  const [paidByUserId, setPaidByUserId] = useState('');
  const [markPayerSharePaid, setMarkPayerSharePaid] = useState(false);
  const [suggestedInstallments, setSuggestedInstallments] = useState(4);
  const [memberInstallmentsMap, setMemberInstallmentsMap] = useState({});
  const [billNotes, setBillNotes] = useState('');

  // Facilitadora de Compra (Soma rápida de itens para descobrir o Valor Total da Compra!)
  const [showCartCalc, setShowCartCalc] = useState(false);
  const [cartItems, setCartItems] = useState([]); // [{ id, name, cents }]
  const [cartItemName, setCartItemName] = useState('');
  const [cartItemPrice, setCartItemPrice] = useState('');

  // Custom installment inline editor
  const [customInstPromptShare, setCustomInstPromptShare] = useState(null);

  // Pay Single Share / Installment Modal
  const [payingShareInfo, setPayingShareInfo] = useState(null);
  const [payMode, setPayMode] = useState('NEXT_INSTALLMENT');
  const [payInstallmentsCount, setPayInstallmentsCount] = useState(1);
  const [payMethod, setPayMethod] = useState('PIX');
  const [payNote, setPayNote] = useState('');
  const [payReceiptDataUrl, setPayReceiptDataUrl] = useState('');
  const [recordPersonal, setRecordPersonal] = useState(true);

  // Bulk Settle Modal ("Marcar Tudo Pago")
  const [bulkSettleModal, setBulkSettleModal] = useState(null);
  // { scope: 'PAIR' | 'DEBTOR_ALL' | 'FAMILY_ALL', debtorUserId, debtorName, creditorUserId, creditorName, totalCents, immediateCents, itemsCount }
  const [bulkSettleMode, setBulkSettleMode] = useState('ALL_REMAINING'); // ALL_REMAINING | CURRENT_INSTALLMENT
  const [bulkPayMethod, setBulkPayMethod] = useState('PIX');
  const [bulkPayNote, setBulkPayNote] = useState('');
  const [bulkReceiptDataUrl, setBulkReceiptDataUrl] = useState('');
  const [bulkRecordPersonal, setBulkRecordPersonal] = useState(true);
  const [submittingBulkSettle, setSubmittingBulkSettle] = useState(false);

  // Smart Charge Modal (In-App + Email + PIX + WhatsApp)
  const [chargeModal, setChargeModal] = useState(null);
  const [chargeTone, setChargeTone] = useState('FRIENDLY');
  const [chargeAmountChoice, setChargeAmountChoice] = useState('INSTALLMENT');
  const [chargePixKey, setChargePixKey] = useState('');
  const [saveChargePixToFamily, setSaveChargePixToFamily] = useState(true);
  const [sendAutoEmail, setSendAutoEmail] = useState(true);
  const [chargeCustomMsg, setChargeCustomMsg] = useState('');
  const [chargeMsgEditedManually, setChargeMsgEditedManually] = useState(false);
  const [sendingCharge, setSendingCharge] = useState(false);

  const hide = Boolean(user?.hideValues);

  async function loadFamilies() {
    setLoading(true);
    try {
      const [res, mailRes] = await Promise.all([
        apiFetch(`/api/families?month=${yearMonth}`),
        apiFetch('/api/settings/email').catch(() => ({ isConfigured: false })),
      ]);
      setEmailServerReady(Boolean(mailRes?.isConfigured));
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
  const debtOverview = activeFamily?.debtOverview || {
    allTimeTotalPurchasesCents: 0,
    allTimeConfirmedCents: 0,
    allTimeWaitingCents: 0,
    allTimePendingCents: 0,
    monthTotalPurchasesCents: 0,
    totalBillsCount: 0,
    openPairsCount: 0,
    waitingSharesCount: 0,
    perMemberLedgers: [],
  };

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
      showToast(`Grupo "${res.family.name}" criado!`);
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
      setShowPixModal(false);
      showToast('Chave PIX do grupo salva!');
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
      setShowJoinModal(false);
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
      setShowInviteModal(false);
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  }

  function openExpenseModal(kind = 'MONTHLY_ESSENTIAL', openWithCalculator = false) {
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
    setMarkPayerSharePaid(kind === 'FOOD_SPLIT' || kind === 'LONG_TERM');
    setBillNotes('');
    setShowCartCalc(openWithCalculator);
    setCartItems([]);
    setCartItemName('');
    setCartItemPrice('');
    setShowBillModal(true);
  }

  function handleAddCartItem() {
    const cents = parseCurrencyInputToCents(cartItemPrice);
    if (!cents || cents <= 0) {
      showToast('Digite o valor do item para somar na compra.');
      return;
    }
    const nextList = [
      ...cartItems,
      {
        id: Date.now() + Math.random(),
        name: cartItemName.trim() || `Item ${cartItems.length + 1}`,
        cents,
      },
    ];
    setCartItems(nextList);
    setCartItemName('');
    setCartItemPrice('');
    const totalSum = nextList.reduce((acc, it) => acc + it.cents, 0);
    setBillAmount(centsToInput(totalSum));
    if (!billTitle.trim() && nextList.length === 1 && cartItemName.trim()) {
      setBillTitle(cartItemName.trim());
    }
  }

  function handleRemoveCartItem(itemId) {
    const nextList = cartItems.filter((it) => it.id !== itemId);
    setCartItems(nextList);
    const totalSum = nextList.reduce((acc, it) => acc + it.cents, 0);
    setBillAmount(totalSum > 0 ? centsToInput(totalSum) : '');
  }

  function switchModalKind(newKind) {
    setExpenseKind(newKind);
    setBillTitle('');
    setSplitMode('EQUAL');
    setMarkPayerSharePaid(newKind === 'FOOD_SPLIT' || newKind === 'LONG_TERM');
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
      showToast('Marque pelo menos 1 pessoa na divisão.');
      return;
    }

    if (!totalAmountCents || totalAmountCents <= 0) {
      showToast('Informe um valor maior que zero.');
      return;
    }

    const notesWithCart =
      cartItems.length > 1 && !billNotes.trim()
        ? `Itens: ${cartItems.map((i) => `${i.name} (${formatCurrency(i.cents)})`).join(' + ')}`
        : billNotes;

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
          notes: notesWithCart,
        },
      });
      setShowBillModal(false);
      syncUpdatedFamilyInState(res.family);
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast('Compra publicada no mural da família!');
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
      showToast(`Parcelamento atualizado para ${parsed === 1 ? 'à vista' : `${parsed}x`}!`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleExcludeMemberFromBill(bill, share) {
    if (!activeFamily) return;
    if (
      !window.confirm(
        `Tirar ${share.user.name} de "${bill.title}" e recalcular o valor entre quem ficou?`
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
      showToast(`${share.user.name} saiu desta divisão.`);
    } catch (err) {
      showToast(err.message);
    }
  }

  function openPayModal(bill, share) {
    setPayingShareInfo({ bill, share });
    setPayMode(
      share.installmentsTotal > 1 && share.remainingInstallments > 1
        ? 'NEXT_INSTALLMENT'
        : 'FULL_REMAINING'
    );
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
          ? 'Pagamento confirmado!'
          : 'Pagamento enviado para confirmação!'
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  // Bulk Settle ("Marcar Tudo Pago") Handlers
  function openBulkSettlePair(ledger, pair) {
    setBulkSettleModal({
      scope: 'PAIR',
      debtorUserId: ledger.userId,
      debtorName: ledger.user.name,
      creditorUserId: pair.creditorUserId,
      creditorName: pair.creditor.name,
      totalCents: pair.totalOwedCents + pair.waitingConfirmCents,
      immediateCents: pair.immediateOwedCents + pair.waitingConfirmCents,
      itemsCount: pair.items.length,
    });
    setBulkSettleMode('ALL_REMAINING');
    setBulkPayMethod('PIX');
    setBulkPayNote('');
    setBulkReceiptDataUrl('');
    setBulkRecordPersonal(ledger.userId === user.id);
  }

  function openBulkSettleDebtorAll(ledger) {
    const total = ledger.totalOwingCents + ledger.totalWaitingConfirmCents + (ledger.ownUnmarkedShareCents || 0);
    const imm = ledger.totalImmediateOwingCents + ledger.totalWaitingConfirmCents + (ledger.ownUnmarkedShareCents || 0);
    const count = ledger.owesTo.reduce((acc, p) => acc + p.items.length, 0) + (ledger.ownUnmarkedShareCents > 0 ? 1 : 0);
    setBulkSettleModal({
      scope: 'DEBTOR_ALL',
      debtorUserId: ledger.userId,
      debtorName: ledger.user.name,
      creditorUserId: null,
      creditorName: 'Todos do grupo',
      totalCents: total,
      immediateCents: imm,
      itemsCount: count,
    });
    setBulkSettleMode('ALL_REMAINING');
    setBulkPayMethod('PIX');
    setBulkPayNote('');
    setBulkReceiptDataUrl('');
    setBulkRecordPersonal(ledger.userId === user.id);
  }

  function openBulkSettleEntireFamily() {
    if (!activeFamily) return;
    setBulkSettleModal({
      scope: 'FAMILY_ALL',
      debtorUserId: null,
      debtorName: 'Todos os integrantes',
      creditorUserId: null,
      creditorName: activeFamily.name,
      totalCents: debtOverview.allTimePendingCents + debtOverview.allTimeWaitingCents,
      immediateCents: debtOverview.allTimePendingCents + debtOverview.allTimeWaitingCents,
      itemsCount: debtOverview.totalBillsCount,
    });
    setBulkSettleMode('ALL_REMAINING');
    setBulkPayMethod('PIX');
    setBulkPayNote('');
    setBulkReceiptDataUrl('');
    setBulkRecordPersonal(false);
  }

  async function handleConfirmAllWaitingNow() {
    if (!activeFamily) return;
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/settle?month=${yearMonth}`,
        {
          method: 'POST',
          body: { scope: 'CONFIRM_ALL_WAITING' },
        }
      );
      syncUpdatedFamilyInState(res.family);
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast(`${res.affectedSharesCount} pagamento(s) confirmado(s) de uma vez!`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleBulkSettleSubmit(e) {
    e.preventDefault();
    if (!bulkSettleModal || !activeFamily) return;
    setSubmittingBulkSettle(true);
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/settle?month=${yearMonth}`,
        {
          method: 'POST',
          body: {
            scope: bulkSettleModal.scope,
            debtorUserId: bulkSettleModal.debtorUserId,
            creditorUserId: bulkSettleModal.creditorUserId,
            settleMode: bulkSettleMode,
            paymentMethod: bulkPayMethod,
            note: bulkPayNote,
            receiptDataUrl: bulkReceiptDataUrl || undefined,
            recordPersonalExpense: bulkRecordPersonal,
          },
        }
      );
      setBulkSettleModal(null);
      setBulkReceiptDataUrl('');
      setBulkPayNote('');
      syncUpdatedFamilyInState(res.family);
      if (bulkRecordPersonal && onPersonalDataChanged) onPersonalDataChanged();

      const isDirectConfirm =
        activeFamily.isCurrentUserAuthor ||
        bulkSettleModal.creditorUserId === user.id ||
        bulkSettleModal.scope === 'FAMILY_ALL';
      showToast(
        isDirectConfirm
          ? `Tudo marcado como pago (${formatCurrency(res.totalSettledCents)})!`
          : `Quitação de ${formatCurrency(res.totalSettledCents)} enviada para confirmação!`
      );
    } catch (err) {
      showToast(err.message);
    } finally {
      setSubmittingBulkSettle(false);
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
      showToast(action === 'CONFIRM' ? 'Pagamento confirmado!' : 'Revisão solicitada.');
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
      showToast('Compra inteira marcada como 100% paga!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteBill(bill) {
    if (!activeFamily) return;
    if (!window.confirm(`Apagar "${bill.title}" do mural?`)) return;
    try {
      const res = await apiFetch(
        `/api/families/${activeFamily.id}/bills/${bill.id}?month=${yearMonth}`,
        { method: 'DELETE' }
      );
      syncUpdatedFamilyInState(res.family);
      showToast('Removido do mural.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteFamily() {
    if (!activeFamily) return;
    setShowGroupMenu(false);
    if (
      !window.confirm(
        `Apagar permanentemente "${activeFamily.name}" e todas as contas deste grupo?`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/families/${activeFamily.id}`, { method: 'DELETE' });
      setSelectedFamilyId(null);
      await loadFamilies();
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast('Família apagada.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleLeaveFamily() {
    if (!activeFamily) return;
    setShowGroupMenu(false);
    if (!window.confirm(`Deseja sair de "${activeFamily.name}"?`)) return;
    try {
      await apiFetch(`/api/families/${activeFamily.id}/leave`, { method: 'POST' });
      setSelectedFamilyId(null);
      await loadFamilies();
      if (onPersonalDataChanged) onPersonalDataChanged();
      showToast(`Você saiu de "${activeFamily.name}".`);
    } catch (err) {
      showToast(err.message);
    }
  }

  // Charge ("Cobrar") Helpers — including Pairwise Debt Charging!
  function openChargeModalForPair(ledger, pair) {
    if (!activeFamily) return;
    const pix = activeFamily.pixKey || pair.creditor.email || '';
    const itemSummary =
      pair.items.length === 1
        ? pair.items[0].title
        : `${pair.items.map((i) => i.title).slice(0, 3).join(', ')}${pair.items.length > 3 ? '...' : ''}`;
    const title = `${itemSummary} (a pagar para ${pair.creditor.name})`;
    const info = {
      mode: 'SINGLE',
      targetUserIds: [ledger.userId],
      targetName: ledger.user.name,
      targetEmails: ledger.user.email ? [ledger.user.email] : [],
      bill: pair.items.length === 1 ? { id: pair.items[0].billId } : null,
      title,
      nextInstallmentCents: pair.immediateOwedCents || pair.totalOwedCents,
      fullRemainingCents: pair.totalOwedCents,
    };
    setChargeModal(info);
    setChargeTone('FRIENDLY');
    setChargeAmountChoice('FULL');
    setChargePixKey(pix);
    setSendAutoEmail(emailServerReady);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      buildChargeText({
        tone: 'FRIENDLY',
        memberName: firstNameOf(ledger.user.name),
        title,
        amountCents: pair.totalOwedCents,
        pixKey: pix,
        familyName: activeFamily.name,
      })
    );
  }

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
      targetEmails: share.user.email ? [share.user.email] : [],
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
    setSendAutoEmail(emailServerReady);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      buildChargeText({
        tone: 'FRIENDLY',
        memberName: firstNameOf(share.user.name),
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
        : `${mb.openItems.length} divisões (${mb.openItems.map((i) => i.title).slice(0, 3).join(', ')})`;
    const info = {
      mode: 'SINGLE',
      targetUserIds: [mb.userId],
      targetName: mb.user.name,
      targetEmails: mb.user.email ? [mb.user.email] : [],
      bill: mb.openItems.length === 1 ? { id: mb.openItems[0].billId } : null,
      title: summaryTitle,
      nextInstallmentCents: mb.immediateChargeCents || mb.openCents,
      fullRemainingCents: mb.openCents,
    };
    setChargeModal(info);
    setChargeTone('FRIENDLY');
    setChargeAmountChoice('INSTALLMENT');
    setChargePixKey(pix);
    setSendAutoEmail(emailServerReady);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      buildChargeText({
        tone: 'FRIENDLY',
        memberName: firstNameOf(mb.user.name),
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
      showToast('Todo mundo está em dia neste grupo!');
      return;
    }
    const pix = activeFamily.pixKey || '';
    const totalImmediate = debtors.reduce((acc, d) => acc + (d.immediateChargeCents || d.openCents), 0);
    const totalFull = debtors.reduce((acc, d) => acc + d.openCents, 0);
    const info = {
      mode: 'ALL',
      targetUserIds: debtors.map((d) => d.userId),
      targetName: `${debtors.length} pessoa(s) pendente(s)`,
      targetEmails: debtors.map((d) => d.user.email).filter(Boolean),
      bill: null,
      title: `Divisões em ${activeFamily.name}`,
      nextInstallmentCents: totalImmediate,
      fullRemainingCents: totalFull,
    };
    setChargeModal(info);
    setChargeTone('FRIENDLY');
    setChargeAmountChoice('INSTALLMENT');
    setChargePixKey(pix);
    setSendAutoEmail(emailServerReady);
    setChargeMsgEditedManually(false);
    setChargeCustomMsg(
      `Oi pessoal! Passando pra lembrar das divisões em aberto lá no grupo ${activeFamily.name}.${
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
            ? `Resumo dos gastos em aberto no grupo ${activeFamily.name}.${nextPix ? `\nChave PIX: ${nextPix}` : ''}`
            : `Oi pessoal! Passando pra lembrar das divisões em aberto em ${activeFamily.name}.${nextPix ? `\nChave PIX: ${nextPix}` : ''}`
      );
      return;
    }
    const amt =
      nextChoice === 'FULL' ? chargeModal.fullRemainingCents : chargeModal.nextInstallmentCents;
    setChargeCustomMsg(
      buildChargeText({
        tone: nextTone,
        memberName: firstNameOf(chargeModal.targetName),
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
    setSendingCharge(true);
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
            sendEmail: sendAutoEmail,
            appUrl: window.location.origin,
          },
        }
      );
      syncUpdatedFamilyInState(res.family);
      setChargeModal(null);
      if (res.emailSentCount > 0) {
        showToast(
          `Cobrança enviada no BolsoFácil + ${res.emailSentCount} e-mail(s) disparado(s) com sucesso!`
        );
      } else {
        showToast(`Aviso enviado no BolsoFácil para ${res.sentCount} integrante(s)!`);
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setSendingCharge(false);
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
    let list = activeFamily.bills || [];
    if (kindFilter !== 'ALL' && kindFilter !== 'SETTLEMENTS') {
      list = list.filter((b) => (b.expenseKind || 'MONTHLY_ESSENTIAL') === kindFilter);
    }
    if (memberFilterId) {
      list = list.filter((b) => b.shares.some((s) => s.userId === memberFilterId));
    }
    return list;
  }, [activeFamily, kindFilter, memberFilterId]);

  const otherPendingMembersCount = useMemo(() => {
    if (!activeFamily?.memberBalances) return 0;
    return activeFamily.memberBalances.filter((m) => m.userId !== user.id && m.openCents > 0).length;
  }, [activeFamily, user?.id]);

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

  const emailComposeLinks = useMemo(() => {
    if (!chargeModal || !activeFamily) return { gmailUrl: '', mailtoUrl: '', toList: '' };
    const toList = (chargeModal.targetEmails || []).join(',');
    const amt =
      chargeAmountChoice === 'FULL'
        ? chargeModal.fullRemainingCents
        : chargeModal.nextInstallmentCents;
    const subject = `BolsoFácil (${activeFamily.name}): ${chargeModal.title} — ${formatCurrency(amt)}`;
    const body = `${chargeCustomMsg}\n\nAcesse o grupo: ${window.location.origin}`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      toList
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const mailtoUrl = `mailto:${encodeURIComponent(toList)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    return { gmailUrl, mailtoUrl, toList };
  }, [chargeModal, activeFamily, chargeAmountChoice, chargeCustomMsg]);

  const selectedMemberFilterObj = useMemo(() => {
    if (!memberFilterId || !activeFamily) return null;
    return activeFamily.members.find((m) => m.userId === memberFilterId) || null;
  }, [memberFilterId, activeFamily]);

  return (
    <div className="fb-family-shell">
      {/* Pending Invites Banner */}
      {pendingInvites.length > 0 && (
        <div className="card" style={{ borderLeft: '4px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 14.5 }}>Convites para entrar em grupos</div>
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
                <strong>{inv.invitedBy.name}</strong> chamou você para <strong>{inv.familyName}</strong>
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleRespondInvite(inv.id, true)}
                >
                  Participar
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleRespondInvite(inv.id, false)}
                >
                  Agora não
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top Group Switcher Pill Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div className="chips-row">
          {families.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`chip ${activeFamily?.id === f.id ? 'active' : ''}`}
              style={{ padding: '8px 14px', fontSize: 13.5, fontWeight: 700 }}
              onClick={() => {
                setSelectedFamilyId(f.id);
                setMemberFilterId(null);
              }}
            >
              <BfFamilyGroupIcon size={18} />
              <span>{f.name}</span>
              {f.isCurrentUserAuthor && <Crown size={13} />}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowJoinModal(true)}
          >
            Entrar com código
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={15} /> Novo grupo
          </button>
        </div>
      </div>

      {/* Empty State if User has no Family yet */}
      {!activeFamily && !loading && (
        <div className="card" style={{ textAlign: 'center', padding: '44px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <BfFamilyGroupIcon size={58} />
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 800 }}>Seu espaço de Família & Casa</h2>
            <p style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 440, margin: '6px auto 0' }}>
              Crie seu grupo para dividir as contas do mês, a pizza de sexta ou compras parceladas e ver exatamente quem deve quanto para quem.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
              <Plus size={17} /> Criar meu grupo
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setShowJoinModal(true)}>
              Tenho um código de convite
            </button>
          </div>
        </div>
      )}

      {/* Active Family Social Hub */}
      {activeFamily && (
        <>
          {/* 1. FACEBOOK-STYLE GROUP COVER HEADER + TABS */}
          <div className="fb-group-cover-card">
            <div className="fb-cover-banner">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      background: 'rgba(255,255,255,0.18)',
                      backdropFilter: 'blur(6px)',
                      padding: '4px 11px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    {activeFamily.groupType === 'HOUSEHOLD'
                      ? 'Casa Compartilhada'
                      : activeFamily.groupType === 'COUPLE'
                        ? 'Casal'
                        : activeFamily.groupType === 'GROUP'
                          ? 'Grupo & Amigos'
                          : 'Grupo da Família'}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeFamily.inviteCode);
                      showToast(`Código ${activeFamily.inviteCode} copiado!`);
                    }}
                    style={{
                      background: 'rgba(255,255,255,0.16)',
                      color: '#fff',
                      padding: '4px 11px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                    title="Clique para copiar o código de convite"
                  >
                    <Copy size={12} /> Código: {activeFamily.inviteCode}
                  </button>
                </div>

                {/* Discreet Group '...' Menu */}
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    onClick={() => setShowGroupMenu((v) => !v)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: 'rgba(255,255,255,0.18)',
                      color: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    title="Opções do grupo"
                  >
                    <MoreHorizontal size={19} />
                  </button>

                  {showGroupMenu && (
                    <div className="fb-dropdown-menu" onMouseLeave={() => setShowGroupMenu(false)}>
                      <button
                        type="button"
                        className="fb-dropdown-item"
                        onClick={() => {
                          setShowGroupMenu(false);
                          setShowInviteModal(true);
                        }}
                      >
                        <UserPlus size={15} /> Convidar participante
                      </button>
                      <button
                        type="button"
                        className="fb-dropdown-item"
                        onClick={() => {
                          setShowGroupMenu(false);
                          setPixDraft(activeFamily.pixKey || '');
                          setShowPixModal(true);
                        }}
                      >
                        <BfPixDiamondIcon size={15} /> {activeFamily.pixKey ? 'Trocar chave PIX' : 'Cadastrar chave PIX'}
                      </button>
                      {activeFamily.isCurrentUserAuthor && debtOverview.allTimePendingCents + debtOverview.allTimeWaitingCents > 0 && (
                        <button
                          type="button"
                          className="fb-dropdown-item"
                          onClick={() => {
                            setShowGroupMenu(false);
                            openBulkSettleEntireFamily();
                          }}
                        >
                          <CheckCheck size={15} color="var(--primary)" /> Marcar tudo do grupo pago
                        </button>
                      )}
                      {activeFamily.isCurrentUserAuthor ? (
                        <button
                          type="button"
                          className="fb-dropdown-item danger"
                          onClick={handleDeleteFamily}
                        >
                          <Trash2 size={15} /> Apagar família
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="fb-dropdown-item danger"
                          onClick={handleLeaveFamily}
                        >
                          <UserMinus size={15} /> Sair do grupo
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginTop: 14 }}>
                <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.3px' }}>
                  {activeFamily.name}
                </h1>
                {activeFamily.description && (
                  <div style={{ fontSize: 13, opacity: 0.88, marginTop: 2 }}>
                    {activeFamily.description}
                  </div>
                )}
              </div>
            </div>

            <div className="fb-cover-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {/* Avatar Stack + Quick Purchase Totals */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div className="fb-avatar-stack">
                    {activeFamily.members.slice(0, 6).map((m) => (
                      <div
                        key={m.userId}
                        className="avatar"
                        style={{ background: m.user.avatarColor }}
                        title={m.user.name}
                      >
                        {m.user.name.slice(0, 1).toUpperCase()}
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>
                    <strong style={{ color: 'var(--text)' }}>
                      Total em compras: {formatCurrency(debtOverview.allTimeTotalPurchasesCents, { hide })}
                    </strong>
                    {' '}• Pago{' '}
                    <strong style={{ color: 'var(--primary)' }}>
                      {formatCurrency(debtOverview.allTimeConfirmedCents, { hide })}
                    </strong>
                    {debtOverview.allTimePendingCents > 0 && (
                      <>
                        {' '}• Falta{' '}
                        <strong style={{ color: 'var(--danger)' }}>
                          {formatCurrency(debtOverview.allTimePendingCents, { hide })}
                        </strong>
                      </>
                    )}
                  </div>
                </div>

                {/* PIX Pill + Compact Month Switcher */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => {
                      if (activeFamily.pixKey) {
                        navigator.clipboard?.writeText(activeFamily.pixKey);
                        showToast(`PIX "${activeFamily.pixKey}" copiado!`);
                      } else {
                        setPixDraft('');
                        setShowPixModal(true);
                      }
                    }}
                  >
                    <BfPixDiamondIcon size={14} />
                    {activeFamily.pixKey ? (
                      <span>PIX: <strong>{activeFamily.pixKey}</strong></span>
                    ) : (
                      <span>Cadastrar PIX</span>
                    )}
                  </button>

                  <div className="month-bar" style={{ padding: '3px 8px', borderRadius: 999 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => onChangeMonth(shiftYearMonth(yearMonth, -1))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      style={{ fontWeight: 700, fontSize: 12.5, padding: '0 6px' }}
                      onClick={() => onChangeMonth(currentYearMonth())}
                    >
                      {formatYearMonthLabel(yearMonth)}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => onChangeMonth(shiftYearMonth(yearMonth, 1))}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Facebook-style Underline Navigation Tabs */}
              <div className="fb-tabs-bar">
                <button
                  type="button"
                  className={`fb-tab-btn ${kindFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setKindFilter('ALL')}
                >
                  Mural ({activeFamily.bills.length})
                </button>
                <button
                  type="button"
                  className={`fb-tab-btn ${kindFilter === 'SETTLEMENTS' ? 'active' : ''}`}
                  onClick={() => setKindFilter('SETTLEMENTS')}
                >
                  <span>Quem Deve a Quem & Totais</span>
                  {debtOverview.openPairsCount > 0 && (
                    <span className="badge badge-danger" style={{ padding: '1px 7px' }}>
                      {debtOverview.openPairsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`fb-tab-btn ${kindFilter === 'MONTHLY_ESSENTIAL' ? 'active' : ''}`}
                  onClick={() => setKindFilter('MONTHLY_ESSENTIAL')}
                >
                  Contas Fixas
                </button>
                <button
                  type="button"
                  className={`fb-tab-btn ${kindFilter === 'MONTHLY_VARIABLE' ? 'active' : ''}`}
                  onClick={() => setKindFilter('MONTHLY_VARIABLE')}
                >
                  Variáveis
                </button>
                <button
                  type="button"
                  className={`fb-tab-btn ${kindFilter === 'FOOD_SPLIT' ? 'active' : ''}`}
                  onClick={() => setKindFilter('FOOD_SPLIT')}
                >
                  Comida à Noite
                </button>
                <button
                  type="button"
                  className={`fb-tab-btn ${kindFilter === 'LONG_TERM' ? 'active' : ''}`}
                  onClick={() => setKindFilter('LONG_TERM')}
                >
                  Parcelados
                </button>
              </div>
            </div>
          </div>

          {/* Incoming Charges Alert for Logged-In User */}
          {activeFamily.myIncomingCharges?.length > 0 && (
            <div
              className="card"
              style={{
                borderLeft: '4px solid var(--warning)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: 14.5 }}>
                <BfChargeMailBellIcon size={24} />
                <span>Você recebeu um lembrete no grupo</span>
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
                        {chg.fromUser.name} lembrou você de{' '}
                        <span style={{ color: 'var(--primary)' }}>
                          {formatCurrency(chg.amountCents, { hide })}
                        </span>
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
                            showToast(`PIX "${chg.pixKey}" copiado!`);
                          }}
                        >
                          <Copy size={13} /> Copiar PIX
                        </button>
                      )}
                      {targetBill && myShare && myShare.remainingCents > 0 ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openPayModal(targetBill, myShare)}
                        >
                          Já paguei
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setKindFilter('SETTLEMENTS')}
                        >
                          Ver e quitar tudo
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleDismissCharge(chg.id)}
                      >
                        Ok, visto
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. STORIES-STYLE INTERACTIVE MEMBER CARDS */}
          <div className="fb-stories-strip">
            <div
              className="fb-story-card"
              onClick={() => setShowInviteModal(true)}
              title="Convidar alguém para a família"
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={22} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 800 }}>Convidar</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                {activeFamily.inviteCode}
              </div>
            </div>

            {(debtOverview.perMemberLedgers || []).map((ledger) => {
              const isMe = ledger.userId === user.id;
              const isFiltered = memberFilterId === ledger.userId;
              const ringState =
                ledger.totalOwingCents > 0
                  ? 'owe'
                  : ledger.totalWaitingConfirmCents > 0
                    ? 'wait'
                    : 'ok';

              return (
                <div
                  key={ledger.userId}
                  className={`fb-story-card ${isFiltered ? 'selected' : ''}`}
                  onClick={() =>
                    setMemberFilterId((prev) => (prev === ledger.userId ? null : ledger.userId))
                  }
                  title={`Clique para filtrar divisões de ${ledger.user.name}`}
                >
                  <div className={`fb-story-ring ${ringState}`}>
                    <div
                      className="avatar"
                      style={{
                        width: 44,
                        height: 44,
                        fontSize: 16,
                        background: ledger.user.avatarColor,
                        border: '2px solid var(--surface)',
                      }}
                    >
                      {ledger.user.name.slice(0, 1).toUpperCase()}
                    </div>
                  </div>

                  <div style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.2 }}>
                    {firstNameOf(ledger.user.name)} {isMe ? '(Você)' : ''}
                  </div>

                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                    {ledger.totalOwingCents > 0 ? (
                      <span style={{ color: 'var(--danger)' }}>
                        Deve {formatCurrency(ledger.totalOwingCents, { hide })}
                      </span>
                    ) : ledger.totalWaitingConfirmCents > 0 ? (
                      <span style={{ color: 'var(--warning)' }}>Confirmar</span>
                    ) : (
                      <span style={{ color: 'var(--primary)' }}>Em dia ✓</span>
                    )}
                  </div>

                  {ledger.totalToReceiveCents > 0 && (
                    <div style={{ fontSize: 10.5, color: 'var(--primary)', fontWeight: 700 }}>
                      Recebe {formatCurrency(ledger.totalToReceiveCents, { hide })}
                    </div>
                  )}

                  {ledger.totalOwingCents > 0 && (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      style={{ padding: '4px 10px', fontSize: 11, width: '100%', marginTop: 2 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setKindFilter('SETTLEMENTS');
                      }}
                    >
                      {isMe ? 'Quitar tudo' : 'Ver p/ quem'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* =================================================================
              VIEW A: "QUEM DEVE A QUEM & TOTAIS DE COMPRA" (SETTLEMENTS TAB)
              ================================================================= */}
          {kindFilter === 'SETTLEMENTS' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Grand Purchase Totals & Bulk Settle Controls */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <h2 style={{ fontSize: 19, fontWeight: 800 }}>
                      Totais de Compras & Quem Deve para Quem
                    </h2>
                    <p style={{ fontSize: 13, color: 'var(--muted)' }}>
                      Veja exatamente quanto cada pessoa deve para cada integrante no total, o valor total das compras e marque tudo como pago em 1 clique.
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openExpenseModal('FOOD_SPLIT', true)}
                    >
                      <Calculator size={15} /> Somar Nova Compra
                    </button>

                    {debtOverview.waitingSharesCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={handleConfirmAllWaitingNow}
                      >
                        <Check size={15} /> Confirmar enviados ({debtOverview.waitingSharesCount})
                      </button>
                    )}

                    {activeFamily.isCurrentUserAuthor &&
                      debtOverview.allTimePendingCents + debtOverview.allTimeWaitingCents > 0 && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={openBulkSettleEntireFamily}
                        >
                          <CheckCheck size={15} /> Marcar Tudo do Grupo Pago
                        </button>
                      )}
                  </div>
                </div>

                {/* 4 Grand Total Stat Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
                  <div className="card-soft">
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 700 }}>
                      Valor Total de Compras (Geral)
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 800, marginTop: 3 }}>
                      {formatCurrency(debtOverview.allTimeTotalPurchasesCents, { hide })}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      Neste mês: <strong>{formatCurrency(debtOverview.monthTotalPurchasesCents, { hide })}</strong>
                    </div>
                  </div>

                  <div className="card-soft">
                    <div style={{ fontSize: 11.5, color: 'var(--primary)', fontWeight: 700 }}>
                      Total Já Pago / Quitado
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--primary)', marginTop: 3 }}>
                      {formatCurrency(debtOverview.allTimeConfirmedCents, { hide })}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      {debtOverview.totalBillsCount} compra(s) registrada(s)
                    </div>
                  </div>

                  <div className="card-soft">
                    <div style={{ fontSize: 11.5, color: 'var(--warning)', fontWeight: 700 }}>
                      Aguardando Confirmação
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--warning)', marginTop: 3 }}>
                      {formatCurrency(debtOverview.allTimeWaitingCents, { hide })}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      {debtOverview.waitingSharesCount} pagamento(s) enviado(s)
                    </div>
                  </div>

                  <div className="card-soft">
                    <div style={{ fontSize: 11.5, color: 'var(--danger)', fontWeight: 700 }}>
                      Falta Acertar no Grupo
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--danger)', marginTop: 3 }}>
                      {formatCurrency(debtOverview.allTimePendingCents, { hide })}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                      {debtOverview.openPairsCount} acerto(s) entre pessoas
                    </div>
                  </div>
                </div>

                {/* Who Paid Purchases at the Register ("Facilitar a próxima compra") */}
                <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)' }}>
                    Quanto cada pessoa já pagou no caixa em compras do grupo (ajuda a decidir quem passa a próxima compra):
                  </div>
                  <div className="chips-row">
                    {(debtOverview.perMemberLedgers || []).map((l) => (
                      <span
                        key={l.userId}
                        className="chip"
                        style={{ background: 'var(--surface)', color: 'var(--text)' }}
                      >
                        <span
                          className="avatar"
                          style={{ width: 20, height: 20, fontSize: 10, background: l.user.avatarColor }}
                        >
                          {l.user.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span>
                          <strong>{firstNameOf(l.user.name)}</strong> pagou{' '}
                          <strong style={{ color: 'var(--primary)' }}>
                            {formatCurrency(l.totalFrontedPurchasesCents, { hide })}
                          </strong>
                          {' '}em compras (consumiu {formatCurrency(l.totalConsumedCents, { hide })})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Per-Person Detailed Pairwise Debt Cards ("Pessoa 1 deve X p/ Pessoa 2 e Y p/ Pessoa 3...") */}
              {(debtOverview.perMemberLedgers || [])
                .filter((l) => !memberFilterId || l.userId === memberFilterId)
                .map((ledger) => {
                  const isMe = ledger.userId === user.id;
                  const canSettleAllForThisPerson =
                    (ledger.totalOwingCents > 0 || ledger.ownUnmarkedShareCents > 0) &&
                    (isMe || activeFamily.isCurrentUserAuthor);

                  return (
                    <div key={ledger.userId} className="bf-ledger-person-card">
                      {/* Person Header */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                          <div
                            className="avatar"
                            style={{ width: 42, height: 42, fontSize: 16, background: ledger.user.avatarColor }}
                          >
                            {ledger.user.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontSize: 16.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                              <span>
                                {ledger.user.name} {isMe && '(Você)'}
                              </span>
                              {ledger.totalOwingCents > 0 ? (
                                <span className="badge badge-danger" style={{ fontSize: 12, padding: '4px 10px' }}>
                                  Deve no total: {formatCurrency(ledger.totalOwingCents, { hide })}
                                </span>
                              ) : (
                                <span className="badge badge-success" style={{ fontSize: 12, padding: '4px 10px' }}>
                                  <CheckCircle2 size={12} /> Não deve nada a ninguém
                                </span>
                              )}

                              {ledger.totalToReceiveCents > 0 && (
                                <span className="badge badge-essential" style={{ fontSize: 12, padding: '4px 10px' }}>
                                  Tem a receber: {formatCurrency(ledger.totalToReceiveCents, { hide })}
                                </span>
                              )}
                            </div>

                            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                              Já quitou {formatCurrency(ledger.totalAlreadyPaidCents, { hide })} de {formatCurrency(ledger.totalConsumedCents, { hide })} em partes suas
                              {ledger.ownUnmarkedShareCents > 0 && (
                                <span>
                                  {' '}• Cota própria em conta fixa a dar baixa: <strong>{formatCurrency(ledger.ownUnmarkedShareCents, { hide })}</strong>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {canSettleAllForThisPerson && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openBulkSettleDebtorAll(ledger)}
                          >
                            <CheckCheck size={15} />
                            {isMe
                              ? 'Marcar tudo que devo como pago'
                              : `Marcar tudo de ${firstNameOf(ledger.user.name)} pago`}
                          </button>
                        )}
                      </div>

                      {/* Outgoing Debts: "Pessoa 1 está devendo X para Pessoa 2, Y para Pessoa 3..." */}
                      {ledger.owesTo.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {ledger.owesTo.map((pair) => {
                            const canMarkPairPaid =
                              isMe ||
                              pair.creditorUserId === user.id ||
                              activeFamily.isCurrentUserAuthor;

                            return (
                              <div key={pair.creditorUserId} className="bf-pair-debt-row">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 15 }}>
                                    <strong>{firstNameOf(ledger.user.name)}</strong>
                                    <span style={{ color: 'var(--muted)', fontSize: 13 }}>está devendo</span>
                                    <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--danger)' }}>
                                      {formatCurrency(pair.totalOwedCents, { hide })}
                                    </span>
                                    <ArrowRight size={15} color="var(--muted)" />
                                    <span style={{ color: 'var(--muted)', fontSize: 13 }}>para</span>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                      <span
                                        className="avatar"
                                        style={{
                                          width: 24,
                                          height: 24,
                                          fontSize: 11,
                                          background: pair.creditor.avatarColor,
                                        }}
                                      >
                                        {pair.creditor.name.slice(0, 1).toUpperCase()}
                                      </span>
                                      <strong>{pair.creditor.name}</strong>
                                    </div>
                                  </div>

                                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                                    {!isMe && pair.totalOwedCents > 0 && (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() => openChargeModalForPair(ledger, pair)}
                                      >
                                        <Mail size={13} /> Cobrar {formatCurrency(pair.totalOwedCents, { hide })}
                                      </button>
                                    )}

                                    {canMarkPairPaid && (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => openBulkSettlePair(ledger, pair)}
                                      >
                                        <Check size={14} />
                                        {pair.creditorUserId === user.id || activeFamily.isCurrentUserAuthor
                                          ? `Confirmar tudo pago p/ ${firstNameOf(pair.creditor.name)}`
                                          : `Paguei tudo p/ ${firstNameOf(pair.creditor.name)}`}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Breakdown of every purchase in this pair + Original Total Purchase Value */}
                                <div style={{ fontSize: 12.5, color: 'var(--muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <div>
                                    Referente a <strong>{pair.items.length} compra(s)</strong> (soma total original dessas compras:{' '}
                                    <strong style={{ color: 'var(--text)' }}>
                                      {formatCurrency(pair.originalPurchasesTotalCents, { hide })}
                                    </strong>
                                    {pair.immediateOwedCents !== pair.totalOwedCents && (
                                      <span>
                                        {' '}• Parcela atual: <strong>{formatCurrency(pair.immediateOwedCents, { hide })}</strong>
                                      </span>
                                    )}
                                    ):
                                  </div>
                                  <div className="chips-row" style={{ marginTop: 2 }}>
                                    {pair.items.map((it) => (
                                      <span
                                        key={it.billId}
                                        className="chip"
                                        style={{ padding: '4px 10px', fontSize: 11.5, background: 'var(--surface)' }}
                                      >
                                        <strong>{it.title}</strong>:{' '}
                                        <span style={{ color: 'var(--danger)', fontWeight: 700 }}>
                                          {formatCurrency(it.remainingCents, { hide })}
                                        </span>
                                        {it.installmentsTotal > 1 && (
                                          <span> ({it.paidInstallments}/{it.installmentsTotal}x)</span>
                                        )}
                                        <span style={{ opacity: 0.75 }}>
                                          {' '}• compra total {formatCurrency(it.purchaseTotalCents, { hide })}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                {pair.waitingConfirmCents > 0 && (
                                  <div style={{ fontSize: 12, color: 'var(--warning)', fontWeight: 700 }}>
                                    ⏳ Já informou pagamento de {formatCurrency(pair.waitingConfirmCents, { hide })} aguardando confirmação.
                                  </div>
                                )}

                                {/* Cross-debt hint when Pessoa 2 ALSO owes Pessoa 1! */}
                                {pair.reverseOwedCents > 0 && (
                                  <div className="bf-cross-offset-tip">
                                    ↔ Encontro de contas: <strong>{firstNameOf(pair.creditor.name)}</strong> também deve{' '}
                                    <strong>{formatCurrency(pair.reverseOwedCents, { hide })}</strong> para{' '}
                                    <strong>{firstNameOf(ledger.user.name)}</strong>.
                                    {pair.netAfterOffsetCents > 0
                                      ? ` Se abaterem entre si, ${firstNameOf(ledger.user.name)} só precisa transferir a diferença de ${formatCurrency(pair.netAfterOffsetCents, { hide })}!`
                                      : ' Se abaterem entre si, essa parte fica 100% compensada!'}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Incoming Credits Footer: "Quem está devendo para esta pessoa" */}
                      {ledger.receivesFrom.length > 0 && (
                        <div style={{ paddingTop: 8, borderTop: '1px dashed var(--border)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
                            Tem a receber de:
                          </span>
                          {ledger.receivesFrom.map((rec) => (
                            <span key={rec.debtorUserId} className="badge badge-success" style={{ padding: '4px 10px', fontSize: 11.5 }}>
                              {rec.debtor.name}: {formatCurrency(rec.totalOwedCents, { hide })}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ) : (
            /* =================================================================
               VIEW B: MURAL & FILTERED EXPENSE POSTS
               ================================================================= */
            <>
              {/* Quick Summary Banner on Mural linking straight to "Quem Deve a Quem & Marcar Tudo" */}
              {(debtOverview.allTimeTotalPurchasesCents > 0 || debtOverview.allTimePendingCents > 0) && (
                <div className="bf-totals-banner">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>
                      Total em compras do grupo:{' '}
                      <span style={{ color: 'var(--primary)' }}>
                        {formatCurrency(debtOverview.allTimeTotalPurchasesCents, { hide })}
                      </span>
                      {debtOverview.allTimePendingCents > 0 && (
                        <>
                          {' '}• Falta acertar:{' '}
                          <span style={{ color: 'var(--danger)' }}>
                            {formatCurrency(debtOverview.allTimePendingCents, { hide })}
                          </span>
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      Consulte quanto cada integrante deve para cada pessoa no total e dê baixa em tudo de uma vez.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setKindFilter('SETTLEMENTS')}
                    >
                      Ver quem deve pra quem ({debtOverview.openPairsCount}) →
                    </button>
                  </div>
                </div>
              )}

              {/* Active Member Filter Indicator */}
              {selectedMemberFilterObj && (
                <div
                  className="card-soft"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 14px',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700 }}>
                    Mostrando apenas divisões com <strong>{selectedMemberFilterObj.user.name}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setMemberFilterId(null)}
                  >
                    Mostrar todos
                  </button>
                </div>
              )}

              {/* 3. FACEBOOK-STYLE QUICK COMPOSER BAR */}
              <div className="fb-composer-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <div
                    className="avatar"
                    style={{ width: 40, height: 40, background: user.avatarColor }}
                  >
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <button
                    type="button"
                    className="fb-composer-trigger"
                    onClick={() => openExpenseModal('FOOD_SPLIT', false)}
                  >
                    O que vocês vão dividir hoje, {firstNameOf(user.name)}? (ex: Pizza, Luz, Micro-ondas...)
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => openExpenseModal('FOOD_SPLIT', true)}
                    title="Somar itens de uma compra para descobrir o valor total e dividir"
                  >
                    <Calculator size={15} /> Somar Compra
                  </button>
                </div>

                <div className="fb-composer-actions">
                  <button
                    type="button"
                    className="fb-composer-action-btn"
                    onClick={() => openExpenseModal('MONTHLY_ESSENTIAL')}
                  >
                    <BfFixedHouseIcon size={24} />
                    <span>Conta Fixa</span>
                  </button>

                  <button
                    type="button"
                    className="fb-composer-action-btn"
                    onClick={() => openExpenseModal('MONTHLY_VARIABLE')}
                  >
                    <BfVariableBasketIcon size={24} />
                    <span>Variável</span>
                  </button>

                  <button
                    type="button"
                    className="fb-composer-action-btn"
                    onClick={() => openExpenseModal('FOOD_SPLIT')}
                  >
                    <BfNightFoodIcon size={24} />
                    <span>Comida à Noite</span>
                  </button>

                  <button
                    type="button"
                    className="fb-composer-action-btn"
                    onClick={() => openExpenseModal('LONG_TERM')}
                  >
                    <BfInstallmentBoxIcon size={24} />
                    <span>Parcelado</span>
                  </button>

                  <button
                    type="button"
                    className="fb-composer-action-btn"
                    onClick={openChargeAllPendingModal}
                  >
                    <BfChargeMailBellIcon size={24} />
                    <span>
                      Cobrar {otherPendingMembersCount > 0 ? `(${otherPendingMembersCount})` : ''}
                    </span>
                  </button>
                </div>
              </div>

              {/* 4. MURAL OF SHARED EXPENSES & PURCHASES */}
              {filteredBills.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--muted)' }}>
                  <p style={{ fontSize: 14, marginBottom: 14 }}>
                    Nenhuma divisão publicada aqui ainda. Use a barra acima para lançar uma conta do mês, o lanche da noite ou uma compra parcelada!
                  </p>
                </div>
              ) : (
                filteredBills.map((bill) => {
                  const kindInfo =
                    EXPENSE_KIND_META[bill.expenseKind] || EXPENSE_KIND_META.MONTHLY_ESSENTIAL;
                  const KindIcon = kindInfo.Icon;
                  const isLongTerm = bill.expenseKind === 'LONG_TERM';
                  const paidPct =
                    bill.totalAmountCents > 0
                      ? Math.min(100, Math.round((bill.confirmedCents / bill.totalAmountCents) * 100))
                      : 0;
                  const canManageBill = Boolean(bill.canCurrentUserManage || activeFamily.isCurrentUserAuthor);

                  return (
                    <div key={bill.id} className="fb-post-card">
                      {/* Post Top Header */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <KindIcon size={40} />
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <h3 style={{ fontSize: 17, fontWeight: 800 }}>{bill.title}</h3>
                              <span className={`badge ${kindInfo.badgeClass}`}>{kindInfo.shortLabel}</span>
                              {bill.allConfirmed && (
                                <span className="badge badge-success">
                                  <CheckCircle2 size={12} /> Tudo pago
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
                              Pago por <strong>{bill.paidBy?.name || bill.createdBy?.name}</strong>
                              {' '}• {bill.shares.length} na divisão
                              {bill.createdAt ? ` • ${formatRelativeTime(bill.createdAt)}` : ''}
                              {bill.deliveryFeeCents > 0 && ` • Entrega ${formatCurrency(bill.deliveryFeeCents, { hide })}`}
                              {bill.notes && ` • "${bill.notes}"`}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>
                              TOTAL DA COMPRA
                            </div>
                            <div style={{ fontSize: 19, fontWeight: 800 }}>
                              {formatCurrency(bill.totalAmountCents, { hide })}
                            </div>
                          </div>

                          {canManageBill && !bill.allConfirmed && (
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              onClick={() => handleConfirmEntireBill(bill.id)}
                              title="Marcar todos os participantes desta compra como pagos"
                            >
                              <Check size={14} /> Marcar tudo
                            </button>
                          )}

                          {canManageBill && (
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => handleDeleteBill(bill)}
                              title="Apagar do mural"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Clean Progress Bar */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
                            Arrecadado:{' '}
                            <strong style={{ color: 'var(--primary)' }}>
                              {formatCurrency(bill.confirmedCents, { hide })}
                            </strong>{' '}
                            ({bill.paidSharesCount} de {bill.shares.length} quitaram)
                          </span>
                          {bill.pendingCents > 0 && (
                            <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
                              Falta <strong>{formatCurrency(bill.pendingCents, { hide })}</strong>
                            </span>
                          )}
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${paidPct}%`,
                              background: bill.allConfirmed
                                ? 'var(--primary)'
                                : 'linear-gradient(90deg, #11c76f, #0ea5e9)',
                            }}
                          />
                        </div>
                      </div>

                      {/* Interactive Participant Tiles */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {bill.shares.map((share) => {
                          const isMe = share.userId === user.id;
                          const isPaid = share.status === 'CONFIRMED';
                          const canEditInstallments =
                            isLongTerm && !isPaid && (isMe || canManageBill);
                          const canExcludeMember = canManageBill && bill.shares.length > 1;
                          const isPromptingCustomInst =
                            customInstPromptShare?.billId === bill.id &&
                            customInstPromptShare?.userId === share.userId;

                          return (
                            <div
                              key={share.userId}
                              className={`fb-member-tile ${isPaid ? 'paid' : ''}`}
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
                                      fontSize: 13,
                                      background: share.user.avatarColor,
                                    }}
                                  >
                                    {share.user.name.slice(0, 1).toUpperCase()}
                                  </div>
                                  <div>
                                    <div style={{ fontSize: 13.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                      <span>{share.user.name} {isMe && '(Você)'}</span>
                                      {share.portions > 1 && (
                                        <span className="badge badge-warning">{share.portions}x cotas</span>
                                      )}
                                      {isLongTerm && (
                                        <span className="badge badge-essential">
                                          {share.installmentsTotal === 1
                                            ? 'À vista'
                                            : `${share.paidInstallments}/${share.installmentsTotal}x`}
                                        </span>
                                      )}
                                      {share.lastChargedAt && share.remainingCents > 0 && (
                                        <span
                                          className="badge"
                                          style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                                        >
                                          Lembrado {formatRelativeTime(share.lastChargedAt)}
                                        </span>
                                      )}
                                    </div>

                                    <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 1 }}>
                                      <span>
                                        Parte: <strong style={{ color: 'var(--text)' }}>{formatCurrency(share.amountCents, { hide })}</strong>
                                      </span>
                                      {isLongTerm && share.installmentsTotal > 1 && (
                                        <span>
                                          ({share.installmentsTotal}x de {formatCurrency(share.installmentValueCents, { hide })})
                                        </span>
                                      )}
                                      {share.paidAmountCents > 0 && !isPaid && (
                                        <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
                                          • Pagou {formatCurrency(share.paidAmountCents, { hide })} (falta {formatCurrency(share.remainingCents, { hide })})
                                        </span>
                                      )}
                                      {share.memberNote && <span>• "{share.memberNote}"</span>}
                                      {share.authorNote && (
                                        <span style={{ color: 'var(--danger)' }}>• {share.authorNote}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* 1-Tap Action Buttons */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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
                                      <Receipt size={13} /> Recibo
                                    </button>
                                  )}

                                  {isPaid && (
                                    <span className="badge badge-success" style={{ padding: '6px 11px' }}>
                                      <CheckCircle2 size={13} /> Pago ✓
                                    </span>
                                  )}

                                  {share.status === 'WAITING_AUTHOR' && (
                                    <>
                                      <span className="badge badge-warning" style={{ padding: '6px 10px' }}>
                                        <Clock size={13} /> Confirmar {formatCurrency(share.pendingAmountCents, { hide })}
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
                                          <Mail size={13} /> Cobrar
                                        </button>
                                      )}

                                      {isMe || canManageBill ? (
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          onClick={() => openPayModal(bill, share)}
                                        >
                                          {canManageBill && !isMe
                                            ? 'Marcar pago'
                                            : isLongTerm && share.installmentsTotal > 1
                                              ? `Pagar ${formatCurrency(share.nextInstallmentCents, { hide })}`
                                              : 'Já paguei'}
                                        </button>
                                      ) : (
                                        <span className="badge badge-danger" style={{ padding: '5px 10px' }}>
                                          Falta pagar
                                        </span>
                                      )}
                                    </>
                                  )}

                                  {canExcludeMember && (
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      style={{ width: 30, height: 30, color: 'var(--muted)' }}
                                      onClick={() => handleExcludeMemberFromBill(bill, share)}
                                      title={`Tirar ${share.user.name} desta divisão`}
                                    >
                                      <UserMinus size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Per-Member Free Installment Picker on Long-Term Purchases */}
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
                                    {isMe ? 'Em quantas vezes você quer pagar?' : `Parcelas de ${firstNameOf(share.user.name)}:`}
                                  </span>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                    {[1, 2, 3, 4, 6, 10, 12].map((n) => {
                                      const minReq =
                                        share.paidInstallments +
                                        share.pendingInstallmentsCount +
                                        (share.remainingCents > 0 ? 1 : 0);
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
                                          style={{ width: 62, padding: '3px 7px', fontSize: 12 }}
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
            </>
          )}
        </>
      )}

      {/* MODAL: Bulk Settle ("Marcar Tudo Pago") */}
      {bulkSettleModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setBulkSettleModal(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Marcar Tudo como Pago</h3>
              <button type="button" className="icon-btn" onClick={() => setBulkSettleModal(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleBulkSettleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-soft">
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {bulkSettleModal.scope === 'FAMILY_ALL' ? (
                    <>Quitar <strong>100% das contas em aberto</strong> em {activeFamily.name}</>
                  ) : bulkSettleModal.scope === 'DEBTOR_ALL' ? (
                    <>Quitar <strong>tudo que {bulkSettleModal.debtorName} deve</strong> no grupo ({bulkSettleModal.itemsCount} item/itens)</>
                  ) : (
                    <>
                      Quitar tudo de <strong>{bulkSettleModal.debtorName}</strong> para{' '}
                      <strong>{bulkSettleModal.creditorName}</strong> ({bulkSettleModal.itemsCount} compra/s)
                    </>
                  )}
                </div>
                <div style={{ fontSize: 25, fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>
                  {formatCurrency(
                    bulkSettleMode === 'CURRENT_INSTALLMENT'
                      ? bulkSettleModal.immediateCents
                      : bulkSettleModal.totalCents
                  )}
                </div>
              </div>

              {bulkSettleModal.scope !== 'FAMILY_ALL' &&
                bulkSettleModal.immediateCents !== bulkSettleModal.totalCents && (
                  <div className="field">
                    <label>Há compras parceladas incluídas. Como deseja dar baixa?</label>
                    <div className="chips-row">
                      <button
                        type="button"
                        className={`chip ${bulkSettleMode === 'ALL_REMAINING' ? 'active' : ''}`}
                        onClick={() => setBulkSettleMode('ALL_REMAINING')}
                      >
                        Quitar 100% de tudo ({formatCurrency(bulkSettleModal.totalCents)})
                      </button>
                      <button
                        type="button"
                        className={`chip ${bulkSettleMode === 'CURRENT_INSTALLMENT' ? 'active' : ''}`}
                        onClick={() => setBulkSettleMode('CURRENT_INSTALLMENT')}
                      >
                        Apenas parcelas atuais + à vista ({formatCurrency(bulkSettleModal.immediateCents)})
                      </button>
                    </div>
                  </div>
                )}

              <div className="field">
                <label>Forma de pagamento</label>
                <div className="chips-row">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm.key}
                      type="button"
                      className={`chip ${bulkPayMethod === pm.key ? 'active' : ''}`}
                      onClick={() => setBulkPayMethod(pm.key)}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              {bulkSettleModal.scope !== 'FAMILY_ALL' && (
                <>
                  <div className="field">
                    <label>Comprovante único do acerto em foto ou PDF (opcional)</label>
                    {bulkReceiptDataUrl ? (
                      <div className="card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}>
                          Comprovante anexado ✓
                        </span>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => setBulkReceiptDataUrl('')}
                        >
                          Remover
                        </button>
                      </div>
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
                        <Camera size={17} /> Anexar comprovante Pix / PDF
                        <input
                          type="file"
                          accept="image/*,application/pdf,.pdf"
                          hidden
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const att = await fileToAttachmentDataUrl(f);
                              setBulkReceiptDataUrl(att.dataUrl);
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
                      placeholder="Ex: Acerto geral pago via Pix!"
                      value={bulkPayNote}
                      onChange={(e) => setBulkPayNote(e.target.value)}
                    />
                  </div>

                  {bulkSettleModal.debtorUserId === user.id && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={bulkRecordPersonal}
                        onChange={(e) => setBulkRecordPersonal(e.target.checked)}
                      />
                      Registrar este acerto total nos meus gastos pessoais
                    </label>
                  )}
                </>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                style={{ height: 46 }}
                disabled={submittingBulkSettle}
              >
                <CheckCheck size={17} />
                {submittingBulkSettle ? 'Processando...' : 'Confirmar e Marcar Tudo Pago'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Invite Member */}
      {showInviteModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Convidar para {activeFamily.name}</h3>
              <button type="button" className="icon-btn" onClick={() => setShowInviteModal(false)}>
                <X size={20} />
              </button>
            </div>

            <div className="card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Código rápido do grupo</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--primary)' }}>
                  {activeFamily.inviteCode}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(activeFamily.inviteCode);
                  showToast(`Código ${activeFamily.inviteCode} copiado!`);
                }}
              >
                <Copy size={14} /> Copiar código
              </button>
            </div>

            {activeFamily.isCurrentUserAuthor && (
              <form onSubmit={handleSendDirectInvite} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field">
                  <label>Ou convide direto pelo @usuário ou e-mail cadastrado</label>
                  <input
                    className="input"
                    placeholder="Ex: @maria ou maria@email.com"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-soft">
                  <UserPlus size={16} /> Enviar convite direto
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Join by Code */}
      {showJoinModal && (
        <div className="modal-backdrop" onClick={() => setShowJoinModal(false)}>
          <div className="modal-panel" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Entrar em um grupo</h3>
              <button type="button" className="icon-btn" onClick={() => setShowJoinModal(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleJoinByCode} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label>Código de convite</label>
                <input
                  className="input"
                  style={{ textTransform: 'uppercase', fontSize: 17, fontWeight: 800 }}
                  placeholder="Ex: BF-9X2K1"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Entrar agora
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Group PIX Key */}
      {showPixModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setShowPixModal(false)}>
          <div className="modal-panel" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Chave PIX do grupo</h3>
              <button type="button" className="icon-btn" onClick={() => setShowPixModal(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSavePixKey} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label>CPF, celular, e-mail ou chave aleatória para receber</label>
                <input
                  className="input"
                  placeholder="Ex: seuemail@gmail.com ou (85) 99999-9999"
                  value={pixDraft}
                  onChange={(e) => setPixDraft(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ height: 44 }}>
                Salvar chave PIX
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create Family / Group */}
      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Novo Grupo da Família</h3>
              <button type="button" className="icon-btn" onClick={() => setShowCreateModal(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateFamily} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label>Nome do grupo</label>
                <input
                  className="input"
                  placeholder="Ex: Família Silva, Nossa Casa ou Apê 302"
                  value={famName}
                  onChange={(e) => setFamName(e.target.value)}
                  required
                />
              </div>

              <div className="two-col-grid">
                <div className="field">
                  <label>Tipo</label>
                  <select
                    className="select"
                    value={famType}
                    onChange={(e) => setFamType(e.target.value)}
                  >
                    <option value="FAMILY">Família</option>
                    <option value="HOUSEHOLD">Casa Compartilhada</option>
                    <option value="COUPLE">Casal</option>
                    <option value="GROUP">Amigos / Grupo</option>
                  </select>
                </div>

                <div className="field">
                  <label>Chave PIX padrão (opcional)</label>
                  <input
                    className="input"
                    placeholder="CPF, celular ou e-mail"
                    value={famPixKey}
                    onChange={(e) => setFamPixKey(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label>Recado ou descrição (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Contas da casa, pizzas e compras juntos"
                  value={famDesc}
                  onChange={(e) => setFamDesc(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Criar grupo
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create Shared Expense + Purchase Total Calculator */}
      {showBillModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setShowBillModal(false)}>
          <div
            className="modal-panel"
            style={{ maxWidth: 620, maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Nova compra / divisão em {activeFamily.name}</h3>
              <button type="button" className="icon-btn" onClick={() => setShowBillModal(false)}>
                <X size={20} />
              </button>
            </div>

            {/* 4 Interactive Visual Mode Buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: 8, marginBottom: 12 }}>
              {Object.values(EXPENSE_KIND_META).map((m) => {
                const MIcon = m.Icon;
                const active = expenseKind === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => switchModalKind(m.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '9px 11px',
                      borderRadius: 13,
                      border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                      background: active ? 'var(--primary-soft)' : 'var(--surface-soft)',
                      fontWeight: 700,
                      fontSize: 12.5,
                      textAlign: 'left',
                    }}
                  >
                    <MIcon size={24} />
                    <span>{m.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12 }}>
              {EXPENSE_KIND_META[expenseKind].hint}
            </div>

            {/* Quick Presets */}
            <div className="chips-row" style={{ marginBottom: 13 }}>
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

            {/* Facilitadora de Compra: Soma vários itens do carrinho para gerar o Valor Total da Compra */}
            {splitMode !== 'CUSTOM' && (
              <div style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  className="chip"
                  style={{ borderColor: showCartCalc ? 'var(--primary)' : 'var(--border)' }}
                  onClick={() => setShowCartCalc((v) => !v)}
                >
                  <Calculator size={14} color="var(--primary)" />
                  <span>
                    {showCartCalc
                      ? 'Fechar somador de itens'
                      : 'Somar vários itens para descobrir o Valor Total da Compra'}
                  </span>
                </button>

                {showCartCalc && (
                  <div className="bf-cart-calc-box" style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                      Adicione os itens do carrinho/pedido para calcular o valor total automaticamente:
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <input
                        className="input"
                        style={{ flex: 1.4, minWidth: 130, padding: '7px 10px', fontSize: 13 }}
                        placeholder="Item (ex: Pizza G, Refri, Frete)"
                        value={cartItemName}
                        onChange={(e) => setCartItemName(e.target.value)}
                      />
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 100, padding: '7px 10px', fontSize: 13 }}
                        placeholder="Valor R$ (ex: 49,90)"
                        value={cartItemPrice}
                        onChange={(e) => setCartItemPrice(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCartItem();
                          }
                        }}
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={handleAddCartItem}>
                        <Plus size={14} /> Somar
                      </button>
                    </div>

                    {cartItems.length > 0 && (
                      <>
                        <div className="chips-row">
                          {cartItems.map((it) => (
                            <span key={it.id} className="chip" style={{ background: 'var(--surface)' }}>
                              <span>{it.name}: <strong>{formatCurrency(it.cents)}</strong></span>
                              <button
                                type="button"
                                style={{ color: 'var(--danger)', fontWeight: 800, marginLeft: 4 }}
                                onClick={() => handleRemoveCartItem(it.id)}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13.5, fontWeight: 800, color: 'var(--primary)' }}>
                          <span>Valor Total da Compra ({cartItems.length} itens):</span>
                          <span style={{ fontSize: 17 }}>
                            {formatCurrency(cartItems.reduce((a, b) => a + b.cents, 0))}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleCreateBill} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="two-col-grid">
                <div className="field">
                  <label>
                    {expenseKind === 'FOOD_SPLIT'
                      ? 'O que vocês comeram / pediram?'
                      : expenseKind === 'LONG_TERM'
                        ? 'O que vocês compraram?'
                        : 'Nome da compra / conta'}
                  </label>
                  <input
                    className="input"
                    placeholder={
                      expenseKind === 'FOOD_SPLIT'
                        ? 'Ex: Pizza Grande + Guaraná'
                        : expenseKind === 'LONG_TERM'
                          ? 'Ex: Micro-ondas'
                          : 'Ex: Luz, Internet, Mercado'
                    }
                    value={billTitle}
                    onChange={(e) => setBillTitle(e.target.value)}
                    required
                  />
                </div>

                {splitMode !== 'CUSTOM' && (
                  <div className="field">
                    <label>Valor total da compra (R$)</label>
                    <input
                      className="input"
                      placeholder={
                        expenseKind === 'LONG_TERM'
                          ? 'Ex: 600,00'
                          : expenseKind === 'FOOD_SPLIT'
                            ? 'Ex: 90,00'
                            : 'Ex: 220,00'
                      }
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              {/* Live Total Purchase Summary Box */}
              {liveSplitPreview.totalCents > 0 && (
                <div
                  className="card-soft"
                  style={{
                    padding: '10px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderColor: 'rgba(17, 199, 111, 0.35)',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700 }}>
                    Valor Total da Compra:{' '}
                    <strong style={{ color: 'var(--primary)', fontSize: 16 }}>
                      {formatCurrency(liveSplitPreview.totalCents)}
                    </strong>
                  </span>
                  {splitMode === 'EQUAL' && selectedMemberIds.length > 0 && (
                    <span style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 700 }}>
                      ÷ {selectedMemberIds.length} pessoa(s) ={' '}
                      <strong style={{ color: 'var(--text)' }}>
                        {formatCurrency(Math.round(liveSplitPreview.totalCents / selectedMemberIds.length))}
                      </strong>{' '}
                      cada
                    </span>
                  )}
                </div>
              )}

              {/* Split Mode Chips */}
              <div className="field">
                <label>Jeito de dividir</label>
                <div className="chips-row">
                  <button
                    type="button"
                    className={`chip ${splitMode === 'EQUAL' ? 'active' : ''}`}
                    onClick={() => setSplitMode('EQUAL')}
                  >
                    Igual entre os marcados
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
                    {expenseKind === 'FOOD_SPLIT' ? 'Valor do pedido de cada um' : 'Valor separado por pessoa'}
                  </button>
                  {(expenseKind === 'MONTHLY_ESSENTIAL' || expenseKind === 'MONTHLY_VARIABLE') && (
                    <button
                      type="button"
                      className={`chip ${splitMode === 'SINGLE' ? 'active' : ''}`}
                      onClick={() => setSplitMode('SINGLE')}
                    >
                      1 responsável
                    </button>
                  )}
                </div>
              </div>

              {/* Visual Member Toggles */}
              {(splitMode === 'EQUAL' || splitMode === 'PORTIONS') && (
                <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 800 }}>
                      {expenseKind === 'FOOD_SPLIT'
                        ? `Toque em quem comeu (${selectedMemberIds.length} pessoa${selectedMemberIds.length === 1 ? '' : 's'})`
                        : `Quem entra nesta compra? (${selectedMemberIds.length} de ${activeFamily.members.length})`}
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
                        ? 'Desmarcar outros'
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
                          onClick={() => toggleParticipant(mem.userId)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '9px 12px',
                            borderRadius: 12,
                            border: included ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                            background: included ? 'var(--surface)' : 'transparent',
                            opacity: included ? 1 : 0.55,
                            cursor: 'pointer',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                            <div
                              className="avatar"
                              style={{ width: 30, height: 30, fontSize: 12, background: mem.user.avatarColor }}
                            >
                              {included ? '✓' : mem.user.name.slice(0, 1).toUpperCase()}
                            </div>
                            <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                              {mem.user.name} {mem.userId === user.id && '(Você)'}
                            </span>
                          </div>

                          {included && (
                            <div
                              style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                              onClick={(e) => e.stopPropagation()}
                            >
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
                                >
                                  {INSTALLMENT_QUICK_OPTIONS.map((n) => (
                                    <option key={n} value={n}>
                                      {n === 1 ? 'À vista' : `${n}x`}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--primary)' }}>
                                {formatCurrency(previewCents)}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {expenseKind === 'LONG_TERM' && (
                <div className="field">
                  <label>Meses sugeridos (cada integrante pode mudar o seu depois)</label>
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
                        {mCount === 1 ? 'À vista' : `${mCount} meses`}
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
                    Deixe vazio quem não entrou na compra:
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
                        Taxa de entrega (dividida proporcionalmente):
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
                </div>
              )}

              <div className="two-col-grid">
                <div className="field">
                  <label>Quem pagou a compra (para quem os outros vão dever)?</label>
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
                  <label>Recado / observação (opcional)</label>
                  <input
                    className="input"
                    placeholder="Ex: Compra no cartão / pizzaria"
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
                Já descontar como paga a parte de quem pagou a compra
              </label>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Publicar compra no grupo
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Pay Single Share / Installments */}
      {payingShareInfo && (
        <div className="modal-backdrop" onClick={() => setPayingShareInfo(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Informar Pagamento</h3>
              <button type="button" className="icon-btn" onClick={() => setPayingShareInfo(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handlePayShareSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-soft">
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {payingShareInfo.bill.title} — {payingShareInfo.share.user.name}
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>
                  {formatCurrency(payPreviewCents)}
                </div>
                {payingShareInfo.share.installmentsTotal > 1 && (
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                    Saldo restante: {formatCurrency(payingShareInfo.share.remainingCents)} ({payingShareInfo.share.remainingInstallments} parcela(s))
                  </div>
                )}
              </div>

              {payingShareInfo.share.installmentsTotal > 1 && payingShareInfo.share.remainingInstallments > 1 && (
                <div className="field">
                  <label>O que deseja pagar agora?</label>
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
                      Mais parcelas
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
                      <span style={{ fontSize: 13 }}>Quantidade:</span>
                      <input
                        className="input"
                        type="number"
                        min={1}
                        max={payingShareInfo.share.remainingInstallments}
                        style={{ width: 82, padding: '6px 10px' }}
                        value={payInstallmentsCount}
                        onChange={(e) => setPayInstallmentsCount(Number(e.target.value))}
                      />
                      <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                        de {payingShareInfo.share.remainingInstallments} restantes
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="field">
                <label>Como você pagou?</label>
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
                <label>Comprovante em foto ou PDF (opcional)</label>
                {payReceiptDataUrl ? (
                  isPdfUrl(payReceiptDataUrl) ? (
                    <div className="card-soft" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FileText size={20} color="var(--primary)" />
                        <span style={{ fontSize: 13.5, fontWeight: 700 }}>PDF anexado</span>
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
                    <Camera size={17} /> Anexar comprovante (Imagem ou PDF)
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
                <label>Recado rápido (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Fiz o Pix agora!"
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
                  Lançar também nos meus gastos pessoais
                </label>
              )}

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Confirmar pagamento
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Smart Charge ("Cobrar" — Notificação + E-mail Automático + Gmail + WhatsApp + PIX) */}
      {chargeModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setChargeModal(null)}>
          <div className="modal-panel" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BfChargeMailBellIcon size={28} />
                <h3 style={{ fontSize: 18, fontWeight: 800 }}>Enviar lembrete de pagamento</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setChargeModal(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSendChargeInApp} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="card-soft">
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Para: <strong style={{ color: 'var(--text)' }}>{chargeModal.targetName}</strong>
                  {emailComposeLinks.toList && <span> ({emailComposeLinks.toList})</span>}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 1 }}>
                  Referente a: <strong>{chargeModal.title}</strong>
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>
                  {formatCurrency(
                    chargeAmountChoice === 'FULL'
                      ? chargeModal.fullRemainingCents
                      : chargeModal.nextInstallmentCents
                  )}
                </div>
              </div>

              {chargeModal.fullRemainingCents !== chargeModal.nextInstallmentCents && (
                <div className="field">
                  <label>Valor da cobrança</label>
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
                      Tudo que falta ({formatCurrency(chargeModal.fullRemainingCents)})
                    </button>
                  </div>
                </div>
              )}

              <div className="field">
                <label>Estilo da mensagem</label>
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
                    Direto
                  </button>
                </div>
              </div>

              <div className="field">
                <label>Chave PIX incluída na cobrança</label>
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
                    Deixar salva como chave PIX padrão deste grupo
                  </label>
                )}
              </div>

              <div className="field">
                <label>Texto do lembrete</label>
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

              <div className="card-soft" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, cursor: emailServerReady ? 'pointer' : 'default' }}>
                  <input
                    type="checkbox"
                    checked={emailServerReady && sendAutoEmail}
                    disabled={!emailServerReady}
                    onChange={(e) => setSendAutoEmail(e.target.checked)}
                  />
                  <Mail size={15} color="var(--primary)" />
                  <span>Disparar e-mail automático junto com o aviso</span>
                </label>

                {!emailServerReady && onNavigateTab && (
                  <button
                    type="button"
                    style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}
                    onClick={() => {
                      setChargeModal(null);
                      onNavigateTab('account');
                    }}
                  >
                    Ativar envio automático →
                  </button>
                )}
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }} disabled={sendingCharge}>
                <Send size={16} />
                {sendingCharge
                  ? 'Enviando...'
                  : emailServerReady && sendAutoEmail
                    ? 'Cobrar no Site + Enviar E-mail Agora'
                    : 'Enviar Aviso no BolsoFácil'}
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 8 }}>
                {emailComposeLinks.toList && (
                  <a
                    href={emailComposeLinks.gmailUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-outline btn-sm"
                    style={{ textDecoration: 'none', height: 40 }}
                  >
                    <Mail size={14} /> Abrir no Gmail <ExternalLink size={12} />
                  </a>
                )}

                {emailComposeLinks.toList && (
                  <a
                    href={emailComposeLinks.mailtoUrl}
                    className="btn btn-outline btn-sm"
                    style={{ textDecoration: 'none', height: 40 }}
                  >
                    <Mail size={14} /> App de E-mail
                  </a>
                )}

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(chargeCustomMsg)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-soft btn-sm"
                  style={{ textDecoration: 'none', height: 40 }}
                >
                  <MessageCircle size={14} /> WhatsApp
                </a>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ height: 40 }}
                  onClick={() => {
                    navigator.clipboard?.writeText(chargeCustomMsg);
                    showToast('Texto + PIX copiados!');
                  }}
                >
                  <Copy size={14} /> Copiar PIX
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
