import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Plus,
  Receipt,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiFetch,
  CATEGORY_ICON_OPTIONS,
  COLOR_PALETTE,
  currentYearMonth,
  formatCurrency,
  formatYearMonthLabel,
  getCategoryIconComponent,
  paymentLabel,
  shiftYearMonth,
} from '../utils/api.js';
import { CategoryIconBadge } from './Charts.jsx';

export default function TransactionsView({
  user,
  yearMonth,
  onChangeMonth,
  categories,
  refreshTrigger,
  onOpenNewTransaction,
  onEditTransaction,
  onShareTransactionToFeed,
  onViewReceipt,
  onCategoriesChanged,
  showToast,
}) {
  const [allPeriods, setAllPeriods] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [onlyEssential, setOnlyEssential] = useState(false);
  const [onlyWithReceipt, setOnlyWithReceipt] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);

  const [showCatManager, setShowCatManager] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState('EXPENSE');
  const [newCatEssential, setNewCatEssential] = useState(true);
  const [newCatColor, setNewCatColor] = useState(COLOR_PALETTE[0]);
  const [newCatIcon, setNewCatIcon] = useState('RESTAURANT');

  const hide = Boolean(user?.hideValues);

  async function loadList() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('month', yearMonth);
      if (allPeriods) qs.set('allPeriods', 'true');
      if (typeFilter) qs.set('type', typeFilter);
      if (onlyEssential) qs.set('onlyEssential', 'true');
      if (onlyWithReceipt) qs.set('onlyWithReceipt', 'true');
      if (selectedCategoryId) qs.set('categoryId', selectedCategoryId);
      if (search.trim()) qs.set('search', search.trim());

      const res = await apiFetch(`/api/transactions?${qs.toString()}`);
      setTransactions(res.transactions || []);
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadList();
  }, [
    yearMonth,
    allPeriods,
    typeFilter,
    onlyEssential,
    onlyWithReceipt,
    selectedCategoryId,
    search,
    refreshTrigger,
  ]);

  async function handleDeleteTx(tx) {
    if (!window.confirm(`Excluir o lançamento "${tx.title}"?`)) return;
    try {
      await apiFetch(`/api/transactions/${tx.id}`, { method: 'DELETE' });
      showToast('Lançamento removido.');
      loadList();
      onCategoriesChanged();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: {
          name: newCatName.trim(),
          type: newCatType,
          iconKey: newCatIcon,
          cssColor: newCatColor,
          isEssential: newCatType === 'EXPENSE' ? newCatEssential : false,
        },
      });
      setNewCatName('');
      onCategoriesChanged();
      showToast('Categoria criada!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteCategory(cat) {
    if (!window.confirm(`Excluir a categoria "${cat.name}"?`)) return;
    try {
      await apiFetch(`/api/categories/${cat.id}`, { method: 'DELETE' });
      onCategoriesChanged();
      showToast('Categoria removida.');
    } catch (err) {
      showToast(err.message);
    }
  }

  // Group by brDate
  const groups = [];
  const mapByDay = new Map();
  for (const tx of transactions) {
    let g = mapByDay.get(tx.brDate);
    if (!g) {
      g = { brDate: tx.brDate, netCents: 0, items: [] };
      mapByDay.set(tx.brDate, g);
      groups.push(g);
    }
    g.netCents += tx.type === 'INCOME' ? tx.amountCents : -tx.amountCents;
    g.items.push(tx);
  }

  const totalNet = transactions.reduce(
    (acc, t) => acc + (t.type === 'INCOME' ? t.amountCents : -t.amountCents),
    0
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Extrato & Comprovantes</h1>
          <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
            Histórico detalhado sincronizado com o aplicativo Android.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowCatManager(true)}
          >
            <FolderKanban size={15} /> Categorias
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenNewTransaction('EXPENSE')}
          >
            <Plus size={15} /> Novo lançamento
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {!allPeriods && (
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
                {formatYearMonthLabel(yearMonth)}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onChangeMonth(shiftYearMonth(yearMonth, 1))}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}

          <button
            type="button"
            className={`chip ${allPeriods ? 'active' : ''}`}
            onClick={() => setAllPeriods((v) => !v)}
          >
            Todos os meses
          </button>

          <div style={{ position: 'relative', flex: 2, minWidth: 220 }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder="Buscar por descrição, categoria ou observação..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="chips-row">
          <button
            type="button"
            className={`chip ${!typeFilter && !onlyEssential && !onlyWithReceipt && !selectedCategoryId ? 'active' : ''}`}
            onClick={() => {
              setTypeFilter('');
              setOnlyEssential(false);
              setOnlyWithReceipt(false);
              setSelectedCategoryId('');
            }}
          >
            Todos
          </button>
          <button
            type="button"
            className={`chip ${typeFilter === 'EXPENSE' && !onlyEssential ? 'active' : ''}`}
            onClick={() => {
              setTypeFilter(typeFilter === 'EXPENSE' ? '' : 'EXPENSE');
              setOnlyEssential(false);
            }}
          >
            Despesas
          </button>
          <button
            type="button"
            className={`chip ${typeFilter === 'INCOME' ? 'active' : ''}`}
            onClick={() => {
              setTypeFilter(typeFilter === 'INCOME' ? '' : 'INCOME');
              setOnlyEssential(false);
            }}
          >
            Receitas
          </button>
          <button
            type="button"
            className={`chip ${onlyEssential ? 'active' : ''}`}
            onClick={() => {
              setOnlyEssential((v) => !v);
              setTypeFilter('');
            }}
          >
            Só Essenciais
          </button>
          <button
            type="button"
            className={`chip ${onlyWithReceipt ? 'active' : ''}`}
            onClick={() => setOnlyWithReceipt((v) => !v)}
          >
            <Receipt size={13} /> Com Comprovante
          </button>

          <select
            className="select"
            style={{ width: 'auto', padding: '6px 12px', fontSize: 12.5, borderRadius: 999 }}
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
          >
            <option value="">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type === 'INCOME' ? 'Receita' : 'Despesa'})
              </option>
            ))}
          </select>
        </div>

        <div
          className="card-soft"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '9px 14px',
            fontSize: 13,
          }}
        >
          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
            {transactions.length} lançamento(s) encontrado(s)
          </span>
          <strong style={{ color: totalNet >= 0 ? 'var(--primary)' : 'var(--danger)' }}>
            {formatCurrency(totalNet, { hide, signed: true })}
          </strong>
        </div>
      </div>

      {/* Grouped List */}
      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
          Carregando extrato...
        </div>
      ) : groups.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--muted)' }}>
          <p style={{ marginBottom: 12 }}>Nenhum lançamento encontrado para este filtro.</p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenNewTransaction('EXPENSE')}
          >
            <Plus size={15} /> Adicionar gasto
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {groups.map((group) => (
            <div key={group.brDate} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '0 4px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--muted)',
                }}
              >
                <span>{group.brDate}</span>
                <span style={{ color: group.netCents >= 0 ? 'var(--primary)' : 'var(--danger)' }}>
                  {formatCurrency(group.netCents, { hide, signed: true })}
                </span>
              </div>

              {group.items.map((tx) => {
                const isInc = tx.type === 'INCOME';
                return (
                  <div
                    key={tx.id}
                    className="tx-row"
                    onClick={() => onEditTransaction(tx)}
                    style={{ cursor: 'pointer' }}
                  >
                    <CategoryIconBadge
                      iconKey={tx.category.iconKey}
                      color={tx.category.cssColor}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14.5 }}>{tx.title}</strong>
                        {tx.category.isEssential && tx.type === 'EXPENSE' && (
                          <span className="badge badge-essential">Essencial</span>
                        )}
                        {tx.receiptUrl && (
                          <button
                            type="button"
                            className="badge badge-success"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewReceipt(tx);
                            }}
                          >
                            <Receipt size={11} /> {tx.isPdfReceipt ? 'Ver PDF' : 'Ver comprovante'}
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                        {tx.category.name} • {paymentLabel(tx.paymentMethod)}
                        {tx.notes ? ` • ${tx.notes}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong
                        style={{
                          fontSize: 15,
                          color: isInc ? 'var(--primary)' : 'var(--danger)',
                          marginRight: 4,
                        }}
                      >
                        {formatCurrency(isInc ? tx.amountCents : -tx.amountCents, {
                          hide,
                          signed: isInc,
                        })}
                      </strong>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Postar no Feed"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShareTransactionToFeed(tx);
                        }}
                      >
                        <Share2 size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Excluir"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteTx(tx);
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* Category Manager Modal */}
      {showCatManager && (
        <div className="modal-backdrop" onClick={() => setShowCatManager(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Gerenciar Categorias</h3>
              <button type="button" className="icon-btn" onClick={() => setShowCatManager(false)}>
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleCreateCategory}
              className="card-soft"
              style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}
            >
              <div style={{ fontSize: 13, fontWeight: 800 }}>Adicionar nova categoria</div>
              <div className="two-col-grid">
                <input
                  className="input"
                  placeholder="Nome da categoria"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  required
                />
                <select
                  className="select"
                  value={newCatType}
                  onChange={(e) => setNewCatType(e.target.value)}
                >
                  <option value="EXPENSE">Despesa</option>
                  <option value="INCOME">Receita</option>
                </select>
              </div>

              {newCatType === 'EXPENSE' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={newCatEssential}
                    onChange={(e) => setNewCatEssential(e.target.checked)}
                  />
                  Classificar como <strong>Gasto Essencial</strong>
                </label>
              )}

              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewCatColor(c)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: c,
                      border: newCatColor === c ? '2.5px solid var(--text)' : 'none',
                    }}
                  />
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {CATEGORY_ICON_OPTIONS.map((opt) => {
                  const IconC = getCategoryIconComponent(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={`chip ${newCatIcon === opt.key ? 'active' : ''}`}
                      onClick={() => setNewCatIcon(opt.key)}
                    >
                      <IconC size={13} /> {opt.label}
                    </button>
                  );
                })}
              </div>

              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={15} /> Salvar Categoria
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <CategoryIconBadge iconKey={cat.iconKey} color={cat.cssColor} size={34} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{cat.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {cat.type === 'INCOME' ? 'Receita' : 'Despesa'}
                        {cat.isEssential ? ' • Essencial' : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => handleDeleteCategory(cat)}
                    title="Excluir categoria"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
