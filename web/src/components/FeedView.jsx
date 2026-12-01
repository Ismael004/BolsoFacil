import React, { useEffect, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  apiFetch,
  centsToInput,
  fileToCompressedDataUrl,
  formatCurrency,
  formatRelativeTime,
  getCategoryIconComponent,
  parseCurrencyInputToCents,
} from '../utils/api.js';

export default function FeedView({
  user,
  categories,
  prefillTransaction,
  onClearPrefill,
  onViewImage,
  showToast,
}) {
  const [scope, setScope] = useState('ALL'); // ALL | FAMILY | MINE
  const [posts, setPosts] = useState([]);
  const [families, setFamilies] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showCompose, setShowCompose] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [categoryName, setCategoryName] = useState('Alimentação');
  const [categoryIcon, setCategoryIcon] = useState('RESTAURANT');
  const [categoryColor, setCategoryColor] = useState('#11C76F');
  const [isEssential, setIsEssential] = useState(false);
  const [showAmount, setShowAmount] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [familyId, setFamilyId] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [linkedTxId, setLinkedTxId] = useState(null);
  const [reuseReceipt, setReuseReceipt] = useState(false);

  const [commentDrafts, setCommentDrafts] = useState({});

  async function loadFeed() {
    setLoading(true);
    try {
      const [feedRes, famRes] = await Promise.all([
        apiFetch(`/api/feed?scope=${scope}`),
        apiFetch('/api/families'),
      ]);
      setPosts(feedRes.posts || []);
      setFamilies(famRes.families || []);
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed();
  }, [scope]);

  useEffect(() => {
    if (prefillTransaction) {
      setLinkedTxId(prefillTransaction.id);
      setTitle(prefillTransaction.title || '');
      setCaption(prefillTransaction.notes || '');
      setCategoryName(prefillTransaction.category?.name || 'Compras');
      setCategoryIcon(prefillTransaction.category?.iconKey || 'SHOPPING_BAG');
      setCategoryColor(prefillTransaction.category?.cssColor || '#11C76F');
      setIsEssential(Boolean(prefillTransaction.category?.isEssential));
      setAmountInput(centsToInput(prefillTransaction.amountCents));
      // Privacy-first: keep showAmount OFF by default even when sharing a transaction!
      setShowAmount(false);
      setImageDataUrl('');
      setReuseReceipt(Boolean(prefillTransaction.receiptUrl));
      setShowCompose(true);
      if (onClearPrefill) onClearPrefill();
    }
  }, [prefillTransaction]);

  function openBlankCompose() {
    setLinkedTxId(null);
    setTitle('');
    setCaption('');
    const defaultCat = categories[0];
    setCategoryName(defaultCat?.name || 'Compras');
    setCategoryIcon(defaultCat?.iconKey || 'SHOPPING_BAG');
    setCategoryColor(defaultCat?.cssColor || '#11C76F');
    setIsEssential(Boolean(defaultCat?.isEssential));
    setShowAmount(false);
    setAmountInput('');
    setVisibility('PUBLIC');
    setFamilyId(families[0]?.id ? String(families[0].id) : '');
    setImageDataUrl('');
    setReuseReceipt(false);
    setShowCompose(true);
  }

  async function handlePublish(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const amountCents = showAmount ? parseCurrencyInputToCents(amountInput) : null;
    if (showAmount && !amountCents) {
      showToast('Informe um valor válido ou desative "Mostrar quanto gastei".');
      return;
    }

    try {
      await apiFetch('/api/feed', {
        method: 'POST',
        body: {
          transactionId: linkedTxId,
          title: title.trim(),
          caption: caption.trim(),
          categoryName,
          categoryIcon,
          categoryColor,
          isEssential,
          showAmount,
          amountCents,
          visibility,
          familyId: visibility === 'FAMILY' ? Number(familyId) : null,
          imageDataUrl: imageDataUrl || undefined,
          reuseReceiptImage: reuseReceipt && !imageDataUrl,
        },
      });
      setShowCompose(false);
      await loadFeed();
      showToast('Publicado no Feed com sucesso!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleLike(postId) {
    try {
      const res = await apiFetch(`/api/feed/${postId}/like`, { method: 'POST' });
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleAddComment(e, postId) {
    e.preventDefault();
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    try {
      const res = await apiFetch(`/api/feed/${postId}/comments`, {
        method: 'POST',
        body: { text },
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeletePost(postId) {
    if (!window.confirm('Excluir esta publicação do Feed?')) return;
    try {
      await apiFetch(`/api/feed/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('Publicação excluída.');
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <div className="feed-column">
      {/* Feed Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Feed Financeiro</h1>
          <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
            Compartilhe conquistas, compras e rotina sem obrigação de revelar valores.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openBlankCompose}>
          <Plus size={16} /> Novo Post
        </button>
      </div>

      {/* Scope Tabs */}
      <div className="chips-row">
        <button
          type="button"
          className={`chip ${scope === 'ALL' ? 'active' : ''}`}
          onClick={() => setScope('ALL')}
        >
          <Globe size={14} /> Comunidade & Família
        </button>
        <button
          type="button"
          className={`chip ${scope === 'FAMILY' ? 'active' : ''}`}
          onClick={() => setScope('FAMILY')}
        >
          <Users size={14} /> Só Minha Família / República
        </button>
        <button
          type="button"
          className={`chip ${scope === 'MINE' ? 'active' : ''}`}
          onClick={() => setScope('MINE')}
        >
          Meus Posts
        </button>
      </div>

      {/* Feed Stream */}
      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--muted)' }}>
          Carregando publicações...
        </div>
      ) : posts.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
          <p style={{ fontSize: 14.5, marginBottom: 12 }}>
            Nenhuma publicação por aqui ainda. Que tal registrar uma conquista ou compra da semana?
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openBlankCompose}>
            <Plus size={15} /> Criar primeira publicação
          </button>
        </div>
      ) : (
        posts.map((post) => {
          const IconComp = getCategoryIconComponent(post.categoryIcon);
          return (
            <article key={post.id} className="feed-card">
              {/* Top Author Bar */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    className="avatar"
                    style={{
                      background: post.author.avatarColor,
                      boxShadow: '0 0 0 2px var(--surface), 0 0 0 4px var(--primary)',
                    }}
                  >
                    {post.author.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>
                      {post.author.name}{' '}
                      <span style={{ color: 'var(--muted)', fontWeight: 500 }}>
                        @{post.author.username}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span>{formatRelativeTime(post.createdAt)}</span>
                      {post.family && (
                        <span className="badge badge-essential">
                          <Users size={10} /> {post.family.name}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {post.isMine && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => handleDeletePost(post.id)}
                    title="Excluir post"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              {/* Visual Media OR Stylized Card */}
              {post.imageUrl ? (
                <img
                  src={post.imageUrl}
                  alt={post.title}
                  className="feed-media-img"
                  onClick={() =>
                    onViewImage({
                      receiptUrl: post.imageUrl,
                      title: post.title,
                      brDate: `@${post.author.username}`,
                    })
                  }
                />
              ) : (
                <div
                  className="feed-stylized-banner"
                  style={{
                    background: `linear-gradient(135deg, #0b1120 0%, ${post.categoryColor || '#0f766e'} 100%)`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        background: 'rgba(255,255,255,0.18)',
                        padding: '5px 11px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <IconComp size={14} /> {post.categoryName}
                      {post.isEssential && ' • Essencial'}
                    </span>

                    {post.showAmount && post.amountCents ? (
                      <span
                        style={{
                          background: 'rgba(255,255,255,0.22)',
                          padding: '5px 12px',
                          borderRadius: 999,
                          fontSize: 13,
                          fontWeight: 800,
                        }}
                      >
                        {formatCurrency(post.amountCents)}
                      </span>
                    ) : (
                      <span
                        style={{
                          background: 'rgba(255,255,255,0.14)',
                          padding: '5px 11px',
                          borderRadius: 999,
                          fontSize: 11.5,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <Lock size={12} /> Valor privado
                      </span>
                    )}
                  </div>

                  <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.25, marginTop: 6 }}>
                    {post.title}
                  </div>
                </div>
              )}

              {/* Post Body & Actions */}
              <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {post.imageUrl && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className="badge badge-success">
                        <IconComp size={12} /> {post.categoryName}
                      </span>
                      {post.isEssential && <span className="badge badge-essential">Essencial</span>}
                    </div>
                    {post.showAmount && post.amountCents ? (
                      <strong style={{ fontSize: 15, color: 'var(--text)' }}>
                        {formatCurrency(post.amountCents)}
                      </strong>
                    ) : (
                      <span className="badge" style={{ background: 'var(--surface-soft)', color: 'var(--muted)' }}>
                        <Lock size={11} /> Valor oculto
                      </span>
                    )}
                  </div>
                )}

                {post.imageUrl && (
                  <div style={{ fontSize: 16, fontWeight: 800 }}>{post.title}</div>
                )}

                {post.caption && (
                  <p style={{ fontSize: 14, color: 'var(--text)' }}>
                    <strong>@{post.author.username}</strong> {post.caption}
                  </p>
                )}

                {/* Like & Comment Counters */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, paddingTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => handleToggleLike(post.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontWeight: 700,
                      fontSize: 13.5,
                      color: post.likedByMe ? 'var(--danger)' : 'var(--muted)',
                    }}
                  >
                    <Heart
                      size={20}
                      fill={post.likedByMe ? 'var(--danger)' : 'none'}
                    />
                    {post.likeCount} {post.likeCount === 1 ? 'curtida' : 'curtidas'}
                  </button>

                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontWeight: 700,
                      fontSize: 13.5,
                      color: 'var(--muted)',
                    }}
                  >
                    <MessageCircle size={19} /> {post.comments.length}
                  </span>
                </div>

                {/* Comments List */}
                {post.comments.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      paddingTop: 8,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    {post.comments.map((c) => (
                      <div key={c.id} style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span>
                          <strong>@{c.author.username}</strong> {c.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add Comment Form */}
                <form
                  onSubmit={(e) => handleAddComment(e, post.id)}
                  style={{ display: 'flex', gap: 8, marginTop: 4 }}
                >
                  <input
                    className="input"
                    style={{ padding: '8px 12px', fontSize: 13 }}
                    placeholder="Adicionar comentário..."
                    value={commentDrafts[post.id] || ''}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                  />
                  <button type="submit" className="btn btn-soft btn-sm">
                    <Send size={14} />
                  </button>
                </form>
              </div>
            </article>
          );
        })
      )}

      {/* Compose Post Modal */}
      {showCompose && (
        <div className="modal-backdrop" onClick={() => setShowCompose(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Publicar no Feed</h3>
              <button type="button" className="icon-btn" onClick={() => setShowCompose(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handlePublish} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label>O que você comprou, pagou ou conquistou?</label>
                <input
                  className="input"
                  placeholder="Ex: Livros novos da faculdade, Feira da semana garantida!"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label>Legenda / Comentário (opcional)</label>
                <textarea
                  className="textarea"
                  rows={2}
                  placeholder="Conte um pouco sobre essa compra ou meta atingida..."
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                />
              </div>

              <div className="field">
                <label>Categoria</label>
                <div className="chips-row">
                  {categories.slice(0, 10).map((cat) => {
                    const IconC = getCategoryIconComponent(cat.iconKey);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`chip ${categoryName === cat.name ? 'active' : ''}`}
                        onClick={() => {
                          setCategoryName(cat.name);
                          setCategoryIcon(cat.iconKey);
                          setCategoryColor(cat.cssColor);
                          setIsEssential(Boolean(cat.isEssential));
                        }}
                      >
                        <IconC size={14} style={{ color: cat.cssColor }} /> {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Privacy Switch for Amount */}
              <div
                className="card-soft"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  borderLeft: '3px solid var(--primary)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {showAmount ? <Eye size={15} /> : <EyeOff size={15} />}
                      Mostrar quanto gastei neste post?
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {showAmount
                        ? 'O valor em R$ ficará visível na publicação.'
                        : 'Desativado: você compartilha o que gastou sem revelar o valor!'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={showAmount}
                    onChange={(e) => setShowAmount(e.target.checked)}
                    style={{ width: 18, height: 18 }}
                  />
                </div>

                {showAmount && (
                  <input
                    className="input"
                    placeholder="Valor gasto (ex: 89,90)"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                  />
                )}
              </div>

              {/* Visibility */}
              <div className="two-col-grid">
                <div className="field">
                  <label>Quem pode ver?</label>
                  <select
                    className="select"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value)}
                  >
                    <option value="PUBLIC">Comunidade (Todos)</option>
                    {families.length > 0 && (
                      <option value="FAMILY">Apenas Minha Família / República</option>
                    )}
                  </select>
                </div>

                {visibility === 'FAMILY' && families.length > 0 && (
                  <div className="field">
                    <label>Grupo</label>
                    <select
                      className="select"
                      value={familyId}
                      onChange={(e) => setFamilyId(e.target.value)}
                    >
                      {families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Optional Photo */}
              <div className="field">
                <label>Foto da compra ou comprovante (opcional)</label>
                {imageDataUrl ? (
                  <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden' }}>
                    <img
                      src={imageDataUrl}
                      alt="Post"
                      style={{ width: '100%', maxHeight: 190, objectFit: 'cover' }}
                    />
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      style={{ position: 'absolute', top: 8, right: 8, background: 'var(--surface)' }}
                      onClick={() => setImageDataUrl('')}
                    >
                      Remover foto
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
                      borderStyle: 'dashed',
                      color: 'var(--primary)',
                      fontWeight: 700,
                    }}
                  >
                    <Camera size={17} />{' '}
                    {reuseReceipt
                      ? 'Comprovante do gasto anexado (clique para trocar foto)'
                      : 'Adicionar foto (ou publique sem foto com card estilizado)'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setImageDataUrl(await fileToCompressedDataUrl(f));
                      }}
                    />
                  </label>
                )}
              </div>

              <button type="submit" className="btn btn-primary" style={{ height: 48 }}>
                Publicar agora
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
