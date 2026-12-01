import React, { useEffect, useState } from 'react';
import { Camera, FileText, Plus, Share2, Trash2, X } from 'lucide-react';
import {
  apiFetch,
  CATEGORY_ICON_OPTIONS,
  centsToInput,
  COLOR_PALETTE,
  fileToAttachmentDataUrl,
  getCategoryIconComponent,
  isPdfUrl,
  parseCurrencyInputToCents,
  PAYMENT_METHODS,
  todayIsoDate,
  yesterdayIsoDate,
} from '../utils/api.js';

export default function TransactionModal({
  open,
  initialTransaction = null,
  defaultType = 'EXPENSE',
  categories = [],
  onClose,
  onSaved,
  onCategoryCreated,
}) {
  const isEditing = Boolean(initialTransaction?.id);
  const [type, setType] = useState(defaultType);
  const [amountInput, setAmountInput] = useState('');
  const [title, setTitle] = useState('');
  const [isoDate, setIsoDate] = useState(todayIsoDate());
  const [categoryId, setCategoryId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [notes, setNotes] = useState('');
  const [receiptPreview, setReceiptPreview] = useState('');
  const [receiptFileNameLabel, setReceiptFileNameLabel] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [shareOnFeed, setShareOnFeed] = useState(false);
  const [showAmountOnFeed, setShowAmountOnFeed] = useState(false);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatEssential, setNewCatEssential] = useState(true);
  const [newCatColor, setNewCatColor] = useState(COLOR_PALETTE[0]);
  const [newCatIcon, setNewCatIcon] = useState('RESTAURANT');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setShowNewCat(false);
    setShareOnFeed(false);
    setShowAmountOnFeed(false);
    if (initialTransaction) {
      setType(initialTransaction.type || 'EXPENSE');
      setAmountInput(centsToInput(initialTransaction.amountCents));
      setTitle(initialTransaction.title || '');
      setIsoDate(initialTransaction.isoDate || todayIsoDate());
      setCategoryId(initialTransaction.categoryId);
      setPaymentMethod(initialTransaction.paymentMethod || 'PIX');
      setNotes(initialTransaction.notes || '');
      setReceiptPreview(initialTransaction.receiptUrl || '');
      setReceiptFileNameLabel(
        initialTransaction.isPdfReceipt ? 'Comprovante em PDF' : ''
      );
      setReceiptDataUrl('');
      setRemoveReceipt(false);
    } else {
      setType(defaultType || 'EXPENSE');
      setAmountInput('');
      setTitle('');
      setIsoDate(todayIsoDate());
      const firstOfType = categories.find((c) => c.type === (defaultType || 'EXPENSE'));
      setCategoryId(firstOfType?.id || null);
      setPaymentMethod('PIX');
      setNotes('');
      setReceiptPreview('');
      setReceiptFileNameLabel('');
      setReceiptDataUrl('');
      setRemoveReceipt(false);
    }
  }, [open, initialTransaction, defaultType, categories]);

  if (!open) return null;

  const filteredCategories = categories.filter((c) => c.type === type);
  const activeCatId = filteredCategories.some((c) => c.id === categoryId)
    ? categoryId
    : filteredCategories[0]?.id || null;

  async function handleFilePicked(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const att = await fileToAttachmentDataUrl(file);
      setReceiptDataUrl(att.dataUrl);
      setReceiptPreview(att.dataUrl);
      setReceiptFileNameLabel(att.fileName || '');
      setRemoveReceipt(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateCategory() {
    if (!newCatName.trim()) return;
    try {
      const res = await apiFetch('/api/categories', {
        method: 'POST',
        body: {
          name: newCatName.trim(),
          type,
          iconKey: newCatIcon,
          cssColor: newCatColor,
          isEssential: type === 'EXPENSE' ? newCatEssential : false,
        },
      });
      setCategoryId(res.category.id);
      setNewCatName('');
      setShowNewCat(false);
      if (onCategoryCreated) onCategoryCreated(res.category);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    const amountCents = parseCurrencyInputToCents(amountInput);
    if (!amountCents) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    if (!title.trim()) {
      setError('Descreva o que você gastou ou recebeu.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amountCents,
        type,
        categoryId: activeCatId,
        isoDate,
        paymentMethod,
        notes: notes.trim(),
      };
      if (receiptDataUrl) payload.receiptDataUrl = receiptDataUrl;
      if (removeReceipt) payload.removeReceipt = true;

      const res = isEditing
        ? await apiFetch(`/api/transactions/${initialTransaction.id}`, {
            method: 'PUT',
            body: payload,
          })
        : await apiFetch('/api/transactions', {
            method: 'POST',
            body: payload,
          });

      if (!isEditing && shareOnFeed && res.transaction) {
        await apiFetch('/api/feed', {
          method: 'POST',
          body: {
            transactionId: res.transaction.id,
            title: res.transaction.title,
            caption: notes.trim(),
            showAmount: showAmountOnFeed,
            reuseReceiptImage: true,
          },
        });
      }

      onSaved(res.transaction);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const today = todayIsoDate();
  const yesterday = yesterdayIsoDate();

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <h3 style={{ fontSize: 19, fontWeight: 800 }}>
            {isEditing ? 'Editar Lançamento' : 'Novo Lançamento'}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div className="segmented">
            <button
              type="button"
              className={type === 'EXPENSE' ? 'active-expense' : ''}
              onClick={() => setType('EXPENSE')}
            >
              Despesa / Gasto
            </button>
            <button
              type="button"
              className={type === 'INCOME' ? 'active-income' : ''}
              onClick={() => setType('INCOME')}
            >
              Receita / Entrada
            </button>
          </div>

          <div className="field">
            <label>Valor (R$)</label>
            <input
              className="input input-lg"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label>{type === 'EXPENSE' ? 'O que você gastou?' : 'Origem da receita'}</label>
            <input
              className="input"
              type="text"
              placeholder={
                type === 'EXPENSE'
                  ? 'Ex: Supermercado, Aluguel, Energia, Livros'
                  : 'Ex: Bolsa estágio, Salário, Freelance'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label>{type === 'EXPENSE' ? 'Dia que gastou' : 'Dia do recebimento'}</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`chip ${isoDate === today ? 'active' : ''}`}
                onClick={() => setIsoDate(today)}
              >
                Hoje
              </button>
              <button
                type="button"
                className={`chip ${isoDate === yesterday ? 'active' : ''}`}
                onClick={() => setIsoDate(yesterday)}
              >
                Ontem
              </button>
              <input
                className="input"
                type="date"
                style={{ width: 'auto', padding: '7px 12px' }}
                value={isoDate}
                onChange={(e) => setIsoDate(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Categoria</label>
              <button
                type="button"
                style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                onClick={() => setShowNewCat((v) => !v)}
              >
                <Plus size={15} /> Nova categoria
              </button>
            </div>

            {showNewCat && (
              <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <input
                  className="input"
                  placeholder="Nome da nova categoria (ex: Farmácia, Assinaturas)"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                {type === 'EXPENSE' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text)' }}>
                    <input
                      type="checkbox"
                      checked={newCatEssential}
                      onChange={(e) => setNewCatEssential(e.target.checked)}
                    />
                    Marcar como <strong>Gasto Essencial</strong>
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
                  {CATEGORY_ICON_OPTIONS.slice(0, 10).map((opt) => {
                    const IconC = getCategoryIconComponent(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        className={`chip ${newCatIcon === opt.key ? 'active' : ''}`}
                        onClick={() => setNewCatIcon(opt.key)}
                      >
                        <IconC size={14} /> {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowNewCat(false)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleCreateCategory}>
                    Criar categoria
                  </button>
                </div>
              </div>
            )}

            <div className="chips-row">
              {filteredCategories.map((cat) => {
                const IconComp = getCategoryIconComponent(cat.iconKey);
                const selected = activeCatId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`chip ${selected ? 'active' : ''}`}
                    onClick={() => setCategoryId(cat.id)}
                  >
                    <IconComp size={15} style={{ color: cat.cssColor }} />
                    {cat.name}
                    {cat.isEssential && cat.type === 'EXPENSE' && (
                      <span style={{ fontSize: 10, opacity: 0.85 }}>• Essencial</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label>Forma de pagamento</label>
            <div className="chips-row">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm.key}
                  type="button"
                  className={`chip ${paymentMethod === pm.key ? 'active' : ''}`}
                  onClick={() => setPaymentMethod(pm.key)}
                >
                  {pm.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Comprovante em Imagem ou PDF (opcional)</label>
            {receiptPreview ? (
              isPdfUrl(receiptPreview) ? (
                <div
                  className="card-soft"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <FileText size={22} color="var(--primary)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {receiptFileNameLabel || 'Documento PDF anexado'}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        Comprovante em PDF pronto para salvar
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => {
                      setReceiptPreview('');
                      setReceiptFileNameLabel('');
                      setReceiptDataUrl('');
                      setRemoveReceipt(true);
                    }}
                  >
                    <Trash2 size={14} /> Remover
                  </button>
                </div>
              ) : (
                <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border)' }}>
                  <img
                    src={receiptPreview}
                    alt="Comprovante"
                    style={{ width: '100%', maxHeight: 190, objectFit: 'cover', display: 'block' }}
                  />
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    style={{ position: 'absolute', top: 10, right: 10, background: 'var(--surface)' }}
                    onClick={() => {
                      setReceiptPreview('');
                      setReceiptFileNameLabel('');
                      setReceiptDataUrl('');
                      setRemoveReceipt(true);
                    }}
                  >
                    <Trash2 size={14} /> Remover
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
                  gap: 10,
                  cursor: 'pointer',
                  borderStyle: 'dashed',
                  padding: 16,
                  color: 'var(--primary)',
                  fontWeight: 700,
                }}
              >
                <Camera size={18} /> Anexar foto, imagem ou PDF do comprovante
                <input
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  hidden
                  onChange={handleFilePicked}
                />
              </label>
            )}
          </div>

          <div className="field">
            <label>Observações (opcional)</label>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Detalhes adicionais, parcela ou local"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {!isEditing && (
            <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={shareOnFeed}
                  onChange={(e) => setShareOnFeed(e.target.checked)}
                />
                <Share2 size={15} style={{ color: 'var(--primary)' }} />
                Publicar também no Feed Social
              </label>
              {shareOnFeed && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--muted)', paddingLeft: 24, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={showAmountOnFeed}
                    onChange={(e) => setShowAmountOnFeed(e.target.checked)}
                  />
                  Mostrar o valor gasto no post (desmarcado = valor fica oculto 🔒)
                </label>
              )}
            </div>
          )}

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{error}</div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ height: 48, fontSize: 15 }}
            disabled={saving}
          >
            {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Confirmar lançamento'}
          </button>
        </form>
      </div>
    </div>
  );
}
