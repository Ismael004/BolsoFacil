import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  FileText,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  apiFetch,
  currentYearMonth,
  fileToAttachmentDataUrl,
  formatCurrency,
  formatYearMonthLabel,
  isPdfUrl,
  parseCurrencyInputToCents,
  PAYMENT_METHODS,
  shiftYearMonth,
} from '../utils/api.js';

const BASIC_BILL_PRESETS = [
  { title: 'Aluguel / Moradia', categoryName: 'Moradia', icon: 'HOME', color: '#3B82F6' },
  { title: 'Conta de Energia (Luz)', categoryName: 'Contas Básicas', icon: 'BOLT', color: '#EAB308' },
  { title: 'Água & Saneamento', categoryName: 'Contas Básicas', icon: 'BOLT', color: '#06B6D4' },
  { title: 'Internet Fibra Wi-Fi', categoryName: 'Contas Básicas', icon: 'BOLT', color: '#8B5CF6' },
  { title: 'Gás de Cozinha', categoryName: 'Contas Básicas', icon: 'BOLT', color: '#F97316' },
  { title: 'Mercado / Compras do Mês', categoryName: 'Alimentação', icon: 'SHOPPING_CART', color: '#11C76F' },
  { title: 'Condomínio / Taxas', categoryName: 'Moradia', icon: 'HOME', color: '#64748B' },
];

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

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [famName, setFamName] = useState('');
  const [famDesc, setFamDesc] = useState('');
  const [famType, setFamType] = useState('FAMILY');
  const [closingDay, setClosingDay] = useState(10);

  const [joinCode, setJoinCode] = useState('');
  const [inviteInput, setInviteInput] = useState('');

  const [showBillModal, setShowBillModal] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billCatName, setBillCatName] = useState('Contas Básicas');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDate, setBillDueDate] = useState('');
  const [splitMode, setSplitMode] = useState('EQUAL');
  const [customSharesMap, setCustomSharesMap] = useState({});
  const [singleUserId, setSingleUserId] = useState('');
  const [billNotes, setBillNotes] = useState('');

  const [payingShareInfo, setPayingShareInfo] = useState(null); // { bill, share }
  const [payMethod, setPayMethod] = useState('PIX');
  const [payNote, setPayNote] = useState('');
  const [payReceiptDataUrl, setPayReceiptDataUrl] = useState('');
  const [recordPersonal, setRecordPersonal] = useState(true);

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

  async function handleCreateFamily(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/families', {
        method: 'POST',
        body: {
          name: famName,
          description: famDesc,
          groupType: famType,
          closingDay,
        },
      });
      setFamName('');
      setFamDesc('');
      setShowCreateModal(false);
      await loadFamilies();
      setSelectedFamilyId(res.family.id);
      showToast(`Grupo "${res.family.name}" criado! Convide os integrantes.`);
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

  function openNewBillModal() {
    if (!activeFamily) return;
    setBillTitle('');
    setBillCatName('Contas Básicas');
    setBillAmount('');
    const [y, m] = yearMonth.split('-');
    const dayStr = String(activeFamily.closingDay || 10).padStart(2, '0');
    setBillDueDate(`${dayStr}/${m}/${y}`);
    setSplitMode('EQUAL');
    setSingleUserId(String(user.id));
    const initCustom = {};
    activeFamily.members.forEach((mem) => {
      initCustom[mem.userId] = '';
    });
    setCustomSharesMap(initCustom);
    setBillNotes('');
    setShowBillModal(true);
  }

  async function handleCreateBill(e) {
    e.preventDefault();
    if (!activeFamily) return;

    let totalAmountCents = parseCurrencyInputToCents(billAmount);
    let customShares = [];

    if (splitMode === 'CUSTOM') {
      customShares = Object.entries(customSharesMap)
        .map(([uid, txt]) => ({
          userId: Number(uid),
          amountCents: parseCurrencyInputToCents(txt) || 0,
        }))
        .filter((s) => s.amountCents > 0);
      totalAmountCents = customShares.reduce((acc, s) => acc + s.amountCents, 0);
    }

    if (!totalAmountCents || totalAmountCents <= 0) {
      showToast('Informe um valor válido para a conta básica.');
      return;
    }

    try {
      await apiFetch(`/api/families/${activeFamily.id}/bills`, {
        method: 'POST',
        body: {
          title: billTitle,
          categoryName: billCatName,
          totalAmountCents,
          dueDate: billDueDate,
          competenceMonth: yearMonth,
          splitMode,
          responsibleUserId: Number(singleUserId || user.id),
          customShares,
          notes: billNotes,
        },
      });
      setShowBillModal(false);
      await loadFamilies();
      showToast('Conta básica adicionada para o grupo!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handlePayShareSubmit(e) {
    e.preventDefault();
    if (!payingShareInfo || !activeFamily) return;
    const { bill, share } = payingShareInfo;
    try {
      await apiFetch(
        `/api/families/${activeFamily.id}/bills/${bill.id}/shares/${share.userId}/pay`,
        {
          method: 'POST',
          body: {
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
      await loadFamilies();
      if (recordPersonal && onPersonalDataChanged) onPersonalDataChanged();
      showToast(
        activeFamily.isCurrentUserAuthor
          ? 'Pagamento registrado e confirmado!'
          : 'Pagamento enviado! Aguardando confirmação do autor da família.'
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
      await apiFetch(
        `/api/families/${activeFamily.id}/bills/${billId}/shares/${memberUserId}/confirm`,
        {
          method: 'POST',
          body: { action, authorNote },
        }
      );
      await loadFamilies();
      showToast(
        action === 'CONFIRM'
          ? 'Pagamento confirmado pelo Autor!'
          : 'Revisão solicitada ao integrante.'
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleConfirmEntireBill(billId) {
    if (!activeFamily) return;
    try {
      await apiFetch(`/api/families/${activeFamily.id}/bills/${billId}/confirm-all`, {
        method: 'POST',
      });
      await loadFamilies();
      showToast('Conta básica inteira confirmada como paga!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteBill(bill) {
    if (!activeFamily) return;
    if (!window.confirm(`Remover a conta básica "${bill.title}"?`)) return;
    try {
      await apiFetch(`/api/families/${activeFamily.id}/bills/${bill.id}`, {
        method: 'DELETE',
      });
      await loadFamilies();
      showToast('Conta básica removida.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteFamily() {
    if (!activeFamily) return;
    if (
      !window.confirm(
        `Apagar permanentemente "${activeFamily.name}" e todas as contas básicas vinculadas?`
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Família & Contas Compartilhadas</h1>
          <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
            Organize contas básicas em grupo, envie comprovantes em foto ou PDF e acompanhe a confirmação do autor.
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
          <div className="bento-grid">
            {/* Group Header & Bills Summary */}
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

              {/* Month Selector inside Family */}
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
                    style={{ fontWeight: 700, fontSize: 14 }}
                    onClick={() => onChangeMonth(currentYearMonth())}
                  >
                    Contas de {formatYearMonthLabel(yearMonth)}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onChangeMonth(shiftYearMonth(yearMonth, 1))}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={openNewBillModal}
                >
                  <Plus size={15} /> Definir Conta Básica
                </button>
              </div>

              {/* Stats Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 700 }}>Total das Contas</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.totalMonthCents, { hide })}
                  </div>
                </div>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--primary)', fontWeight: 700 }}>Confirmado (Autor)</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.confirmedMonthCents, { hide })}
                  </div>
                </div>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--warning)', fontWeight: 700 }}>Aguardando Autor</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--warning)', marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.waitingMonthCents, { hide })}
                  </div>
                </div>
                <div className="card-soft">
                  <div style={{ fontSize: 11.5, color: 'var(--danger)', fontWeight: 700 }}>Em Aberto</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--danger)', marginTop: 2 }}>
                    {formatCurrency(activeFamily.stats.pendingMonthCents, { hide })}
                  </div>
                </div>
              </div>
            </div>

            {/* Members & Invite Panel */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ fontSize: 15.5, fontWeight: 800 }}>
                Integrantes ({activeFamily.members.length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {activeFamily.members.map((mem) => (
                  <div
                    key={mem.userId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div
                        className="avatar"
                        style={{
                          width: 34,
                          height: 34,
                          fontSize: 13,
                          background: mem.user.avatarColor,
                        }}
                      >
                        {mem.user.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                          {mem.user.name}{' '}
                          <span style={{ color: 'var(--muted)', fontWeight: 500 }}>
                            @{mem.user.username}
                          </span>
                        </div>
                      </div>
                    </div>
                    {mem.isOwner ? (
                      <span className="badge badge-essential">
                        <Crown size={11} /> Autor
                      </span>
                    ) : (
                      <span className="badge badge-success">Membro</span>
                    )}
                  </div>
                ))}
              </div>

              {activeFamily.isCurrentUserAuthor && (
                <form
                  onSubmit={handleSendDirectInvite}
                  style={{
                    display: 'flex',
                    gap: 8,
                    marginTop: 6,
                    paddingTop: 12,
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

          {/* Basic Household Bills List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: 16.5, fontWeight: 800 }}>
              Contas Básicas de {formatYearMonthLabel(yearMonth)}
            </h3>

            {activeFamily.bills.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: 34, color: 'var(--muted)' }}>
                <p style={{ marginBottom: 12 }}>
                  Nenhuma conta básica definida para este mês ainda (ex: Aluguel, Luz, Água, Internet).
                </p>
                <button type="button" className="btn btn-primary btn-sm" onClick={openNewBillModal}>
                  <Plus size={15} /> Adicionar primeira conta básica
                </button>
              </div>
            ) : (
              activeFamily.bills.map((bill) => (
                <div key={bill.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h4 style={{ fontSize: 16.5, fontWeight: 800 }}>{bill.title}</h4>
                        <span className="badge badge-essential">{bill.categoryName}</span>
                        {bill.allConfirmed ? (
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> 100% Confirmada pelo Autor
                          </span>
                        ) : (
                          <span className="badge badge-warning">
                            Vence em {bill.dueDate}
                          </span>
                        )}
                      </div>
                      {bill.notes && (
                        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>
                          {bill.notes}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Valor Total</div>
                        <div style={{ fontSize: 18, fontWeight: 800 }}>
                          {formatCurrency(bill.totalAmountCents, { hide })}
                        </div>
                      </div>

                      {activeFamily.isCurrentUserAuthor && !bill.allConfirmed && (
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => handleConfirmEntireBill(bill.id)}
                          title="Confirmar pagamento de todos os integrantes"
                        >
                          <Check size={14} /> Confirmar tudo
                        </button>
                      )}

                      {activeFamily.isCurrentUserAuthor && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => handleDeleteBill(bill)}
                          title="Remover conta"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-Member Shares */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {bill.shares.map((share) => {
                      const isMe = share.userId === user.id;
                      return (
                        <div
                          key={share.userId}
                          className="card-soft"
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
                                width: 32,
                                height: 32,
                                fontSize: 12,
                                background: share.user.avatarColor,
                              }}
                            >
                              {share.user.name.slice(0, 1).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                                {share.user.name} {isMe && '(Você)'}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                <span>Cota: <strong>{formatCurrency(share.amountCents, { hide })}</strong></span>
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

                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            {share.receiptUrl && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() =>
                                  onViewReceipt({
                                    receiptUrl: share.receiptUrl,
                                    title: `${bill.title} — ${share.user.name}`,
                                    brDate: bill.dueDate,
                                  })
                                }
                              >
                                <Receipt size={13} /> Comprovante
                              </button>
                            )}

                            {share.status === 'CONFIRMED' && (
                              <span className="badge badge-success" style={{ padding: '6px 11px' }}>
                                <CheckCircle2 size={13} /> Confirmado pelo Autor
                              </span>
                            )}

                            {share.status === 'WAITING_AUTHOR' && (
                              <>
                                <span className="badge badge-warning" style={{ padding: '6px 10px' }}>
                                  <Clock size={13} /> Aguardando Autor
                                </span>
                                {activeFamily.isCurrentUserAuthor && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() =>
                                        handleAuthorConfirmShare(bill.id, share.userId, 'CONFIRM')
                                      }
                                    >
                                      <Check size={14} /> Confirmar Pago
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

                            {share.status === 'PENDING' && (
                              <>
                                {(isMe || activeFamily.isCurrentUserAuthor) ? (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                      setPayingShareInfo({ bill, share });
                                      setPayMethod('PIX');
                                      setPayNote('');
                                      setPayReceiptDataUrl('');
                                      setRecordPersonal(isMe);
                                    }}
                                  >
                                    {activeFamily.isCurrentUserAuthor && !isMe
                                      ? 'Marcar e Confirmar'
                                      : 'Informar Pagamento'}
                                  </button>
                                ) : (
                                  <span className="badge badge-danger" style={{ padding: '6px 10px' }}>
                                    Pendente
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* Modal: Create Family / Group */}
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
                <label>Nome do grupo</label>
                <input
                  className="input"
                  placeholder="Ex: Família Silva, Casa da Praia ou Contas do Apê"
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
                  <label>Dia padrão de vencimento</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={28}
                    value={closingDay}
                    onChange={(e) => setClosingDay(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="field">
                <label>Descrição ou regras da casa (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Contas fecham todo dia 10 via Pix"
                  value={famDesc}
                  onChange={(e) => setFamDesc(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Criar grupo e gerar código de convite
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Define Basic Bill */}
      {showBillModal && activeFamily && (
        <div className="modal-backdrop" onClick={() => setShowBillModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Nova Conta Básica da Casa</h3>
              <button type="button" className="icon-btn" onClick={() => setShowBillModal(false)}>
                <X size={20} />
              </button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                Atalhos de contas essenciais compartilhadas:
              </div>
              <div className="chips-row">
                {BASIC_BILL_PRESETS.map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    className={`chip ${billTitle === p.title ? 'active' : ''}`}
                    onClick={() => {
                      setBillTitle(p.title);
                      setBillCatName(p.categoryName);
                    }}
                  >
                    {p.title.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateBill} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="field">
                <label>Descrição da conta básica</label>
                <input
                  className="input"
                  placeholder="Ex: Conta de Luz Enel, Internet, Aluguel"
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  required
                />
              </div>

              <div className="two-col-grid">
                {splitMode !== 'CUSTOM' && (
                  <div className="field">
                    <label>Valor total (R$)</label>
                    <input
                      className="input"
                      placeholder="Ex: 360,00"
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                      required
                    />
                  </div>
                )}
                <div className="field">
                  <label>Data de vencimento</label>
                  <input
                    className="input"
                    placeholder="DD/MM/AAAA"
                    value={billDueDate}
                    onChange={(e) => setBillDueDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label>Como dividir entre os integrantes?</label>
                <div className="chips-row">
                  <button
                    type="button"
                    className={`chip ${splitMode === 'EQUAL' ? 'active' : ''}`}
                    onClick={() => setSplitMode('EQUAL')}
                  >
                    Divisão igual ({activeFamily.members.length} pessoas)
                  </button>
                  <button
                    type="button"
                    className={`chip ${splitMode === 'CUSTOM' ? 'active' : ''}`}
                    onClick={() => setSplitMode('CUSTOM')}
                  >
                    Valor por integrante
                  </button>
                  <button
                    type="button"
                    className={`chip ${splitMode === 'SINGLE' ? 'active' : ''}`}
                    onClick={() => setSplitMode('SINGLE')}
                  >
                    Responsável único
                  </button>
                </div>
              </div>

              {splitMode === 'SINGLE' && (
                <div className="field">
                  <label>Quem ficará responsável por pagar?</label>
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
                <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeFamily.members.map((m) => (
                    <div key={m.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{m.user.name}</span>
                      <input
                        className="input"
                        style={{ width: 130, padding: '7px 10px' }}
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
                </div>
              )}

              <div className="field">
                <label>Chave Pix / Observações para pagamento (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Pix para chave do autor ou código de barras"
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Publicar conta básica na família
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Member Pays Share & Uploads Receipt */}
      {payingShareInfo && (
        <div className="modal-backdrop" onClick={() => setPayingShareInfo(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Informar Pagamento da Cota</h3>
              <button type="button" className="icon-btn" onClick={() => setPayingShareInfo(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handlePayShareSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-soft">
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{payingShareInfo.bill.title}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)' }}>
                  {formatCurrency(payingShareInfo.share.amountCents)}
                </div>
              </div>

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
                <label>Comprovante em Imagem ou PDF (recomendado para o Autor confirmar)</label>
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
                <label>Mensagem para o autor (opcional)</label>
                <input
                  className="input"
                  placeholder="Ex: Pago via Pix agora à tarde!"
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
                  Registrar automaticamente esta cota nos meus gastos pessoais
                </label>
              )}

              <button type="submit" className="btn btn-primary" style={{ height: 46 }}>
                Enviar pagamento
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
