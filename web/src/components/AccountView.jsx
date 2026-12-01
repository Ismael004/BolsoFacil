import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import {
  apiFetch,
   COLOR_PALETTE,
  formatCurrency,
  parseCurrencyInputToCents,
} from '../utils/api.js';

export default function AccountView({
  user,
  onUserUpdated,
  onLogout,
  onRefreshDashboard,
  showToast,
}) {
  const [cofrinhos, setCofrinhos] = useState([]);
  const [cofName, setCofName] = useState('');
  const [cofTarget, setCofTarget] = useState('');
  const [cofInitial, setCofInitial] = useState('');
  const [moveAmounts, setMoveAmounts] = useState({});

  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#11C76F');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [serverHealth, setServerHealth] = useState({
    storageMode: 'LOCAL_DISK',
    apkDownloadUrl: 'https://github.com/Ismael004/BolsoFacil/releases/latest',
  });

  const hide = Boolean(user?.hideValues);

  async function loadCofrinhos() {
    try {
      const res = await apiFetch('/api/cofrinhos');
      setCofrinhos(res.cofrinhos || []);
    } catch (err) {
      showToast(err.message);
    }
  }

  useEffect(() => {
    loadCofrinhos();
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) setServerHealth(d);
      })
      .catch(() => {});
  }, []);

  async function handleCreateCofrinho(e) {
    e.preventDefault();
    const targetCents = parseCurrencyInputToCents(cofTarget);
    const initialCents = cofInitial.trim() ? parseCurrencyInputToCents(cofInitial) || 0 : 0;
    if (!cofName.trim() || !targetCents) {
      showToast('Preencha o nome e a meta do Cofrinho.');
      return;
    }
    try {
      await apiFetch('/api/cofrinhos', {
        method: 'POST',
        body: { name: cofName.trim(), targetCents, initialCents },
      });
      setCofName('');
      setCofTarget('');
      setCofInitial('');
      await loadCofrinhos();
      onRefreshDashboard();
      showToast('Cofrinho criado!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleMoveCofrinho(id, type) {
    const cents = parseCurrencyInputToCents(moveAmounts[id] || '');
    if (!cents) {
      showToast('Digite um valor válido para movimentar.');
      return;
    }
    try {
      await apiFetch(`/api/cofrinhos/${id}/movement`, {
        method: 'POST',
        body: { type, amountCents: cents },
      });
      setMoveAmounts((prev) => ({ ...prev, [id]: '' }));
      await loadCofrinhos();
      onRefreshDashboard();
      showToast(type === 'DEPOSIT' ? 'Valor guardado no Cofrinho!' : 'Valor resgatado!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteCofrinho(id) {
    if (!window.confirm('Remover este Cofrinho?')) return;
    try {
      await apiFetch(`/api/cofrinhos/${id}`, { method: 'DELETE' });
      await loadCofrinhos();
      onRefreshDashboard();
      showToast('Cofrinho removido.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: { name, username, bio, avatarColor },
      });
      onUserUpdated(res.user);
      showToast('Perfil atualizado com sucesso!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleTheme() {
    const nextTheme = user?.themeMode === 'DARK' ? 'LIGHT' : 'DARK';
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: { themeMode: nextTheme },
      });
      onUserUpdated(res.user);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  }

  const serverOrigin = window.location.origin;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Cofrinhos, Sincronização & Conta</h1>
          <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
            Guarde dinheiro por objetivo, conecte seu app Android e gerencie sua segurança.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleToggleTheme}>
            {user?.themeMode === 'DARK' ? <Sun size={15} /> : <Moon size={15} />}
            {user?.themeMode === 'DARK' ? 'Modo Claro' : 'Modo Escuro'}
          </button>
          <button type="button" className="btn btn-danger-outline btn-sm" onClick={onLogout}>
            <LogOut size={15} /> Sair
          </button>
        </div>
      </div>

      <div className="bento-grid">
        {/* Left: PicPay Cofrinhos */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <PiggyBank size={22} color="var(--primary)" />
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 800 }}>Meus Cofrinhos (Metas)</h2>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Separe valores para reserva de emergência, formatura ou compras planejadas.
                </div>
              </div>
            </div>

            <form
              onSubmit={handleCreateCofrinho}
              className="card-soft"
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <input
                className="input"
                placeholder="Objetivo (ex: Reserva de Emergência, Viagem, Notebook)"
                value={cofName}
                onChange={(e) => setCofName(e.target.value)}
                required
              />
              <div className="two-col-grid">
                <input
                  className="input"
                  placeholder="Meta total (ex: 1500,00)"
                  value={cofTarget}
                  onChange={(e) => setCofTarget(e.target.value)}
                  required
                />
                <input
                  className="input"
                  placeholder="Já guardei (opcional)"
                  value={cofInitial}
                  onChange={(e) => setCofInitial(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={15} /> Criar Cofrinho
              </button>
            </form>

            {cofrinhos.length === 0 ? (
              <p style={{ fontSize: 13.5, color: 'var(--muted)', textAlign: 'center', padding: 14 }}>
                Crie seu primeiro Cofrinho acima para acompanhar suas metas.
              </p>
            ) : (
              cofrinhos.map((cof) => {
                const pct = Math.min(100, Math.round((cof.savedCents / cof.targetCents) * 100));
                return (
                  <div
                    key={cof.id}
                    className="card-soft"
                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong style={{ fontSize: 15 }}>{cof.name}</strong>
                        <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                          {formatCurrency(cof.savedCents, { hide })} de{' '}
                          {formatCurrency(cof.targetCents, { hide })} ({pct}%)
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleDeleteCofrinho(cof.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: `${pct}%`, background: 'var(--primary)' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        style={{ padding: '7px 10px', fontSize: 13 }}
                        placeholder="Valor R$"
                        value={moveAmounts[cof.id] || ''}
                        onChange={(e) =>
                          setMoveAmounts((prev) => ({ ...prev, [cof.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleMoveCofrinho(cof.id, 'DEPOSIT')}
                      >
                        + Guardar
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleMoveCofrinho(cof.id, 'WITHDRAW')}
                      >
                        Resgatar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Android Sync Card */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Smartphone size={22} color="var(--primary)" />
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 800 }}>Sincronização com o App Android</h2>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Conecte seu aplicativo BolsoFácil Android com esta conta.
                </div>
              </div>
            </div>

            <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13 }}>
              <div>
                <strong>1.</strong> Baixe e abra o app <strong>BolsoFácil</strong> no Android e vá em{' '}
                <strong>Mais → Sincronização Web & Conta</strong>.
              </div>
              <div>
                <strong>2.</strong> Cole a URL deste servidor no campo <em>URL do Servidor</em>:{' '}
                <code>{serverOrigin}</code>
              </div>
              <div>
                <strong>3.</strong> Entre com seu login <strong>@{user?.username}</strong> ({user?.email}) e toque em{' '}
                <strong>Sincronizar Agora</strong>.
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--primary)', fontWeight: 700 }}>
                  <CheckCircle2 size={15} /> Ativo em {serverOrigin}
                </span>
                <span className="badge badge-essential">
                  <Cloud size={11} />{' '}
                  {serverHealth.storageMode === 'SUPABASE'
                    ? 'Banco Nuvem Supabase'
                    : 'Banco Disco Local'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(serverOrigin);
                    showToast(`URL ${serverOrigin} copiada!`);
                  }}
                >
                  <Copy size={13} /> Copiar URL do Servidor
                </button>
                <a
                  href={serverHealth.apkDownloadUrl || 'https://github.com/Ismael004/BolsoFacil/releases/latest'}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-soft btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={13} /> Baixar APK Android
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Profile & Security */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleSaveProfile} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <User size={20} color="var(--primary)" />
              <h2 style={{ fontSize: 17, fontWeight: 800 }}>Dados do Perfil</h2>
            </div>

            <div className="field">
              <label>Nome</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div className="field">
              <label>@usuário</label>
              <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>

            <div className="field">
              <label>Bio (curso, faculdade ou meta atual)</label>
              <input
                className="input"
                placeholder="Ex: Engenharia • Focado na reserva financeira"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Cor do avatar</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {COLOR_PALETTE.slice(0, 8).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: c,
                      border: avatarColor === c ? '2.5px solid var(--text)' : 'none',
                    }}
                  />
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-sm">
              <RefreshCw size={14} /> Salvar Perfil
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Shield size={20} color="var(--primary)" />
              <h2 style={{ fontSize: 17, fontWeight: 800 }}>Alterar Senha</h2>
            </div>

            <div className="field">
              <label>Senha atual</label>
              <input
                className="input"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Nova senha (mínimo 6 caracteres)</label>
              <input
                className="input"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-outline btn-sm">
              Atualizar Senha
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
