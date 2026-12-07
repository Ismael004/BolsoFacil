import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  LogOut,
  Mail,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  apiFetch,
  COLOR_PALETTE,
  formatCurrency,
  parseCurrencyInputToCents,
} from '../utils/api.js';
import {
  BfBackupShieldIcon,
  BfChargeMailBellIcon,
} from './BrandIcons.jsx';

const GOOGLE_APPS_SCRIPT_SNIPPET = `function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.secret !== 'bolsofacil-mail') {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Chave inválida' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    MailApp.sendEmail({
      to: data.to,
      subject: data.subject,
      body: data.text,
      htmlBody: data.html,
      name: data.senderName || 'BolsoFácil'
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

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

  // Email settings for automatic family charging
  const [mailCfg, setMailCfg] = useState({
    isConfigured: false,
    mode: 'CLIENT_FALLBACK',
    googleScriptUrl: '',
    smtpUser: '',
    hasSmtpPass: false,
    hasResendKey: false,
  });
  const [googleScriptUrl, setGoogleScriptUrl] = useState('');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [resendKey, setResendKey] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);

  // Backup & Restore Vault
  const [includeReceiptsInBackup, setIncludeReceiptsInBackup] = useState(true);
  const [restoreMode, setRestoreMode] = useState('MERGE');
  const [busyBackup, setBusyBackup] = useState(false);

  const hide = Boolean(user?.hideValues);

  async function loadCofrinhos() {
    try {
      const res = await apiFetch('/api/cofrinhos');
      setCofrinhos(res.cofrinhos || []);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function loadEmailSettings() {
    try {
      const m = await apiFetch('/api/settings/email');
      setMailCfg(m);
      setGoogleScriptUrl(m.googleScriptUrl || '');
      setSmtpUser(m.smtpUser || '');
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadCofrinhos();
    loadEmailSettings();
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

  // Export Complete Backup Vault (.json)
  async function handleExportBackup() {
    setBusyBackup(true);
    try {
      const data = await apiFetch(
        `/api/backup/export?includeReceipts=${includeReceiptsInBackup ? '1' : '0'}`
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const todayStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `bolsofacil-backup-${user?.username || 'dados'}-${todayStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Backup completo (pessoal + famílias) baixado no seu dispositivo!');
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusyBackup(false);
    }
  }

  // Import / Merge Backup into Current or Newer Version
  async function handleImportBackupFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyBackup(true);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const res = await apiFetch('/api/backup/import', {
        method: 'POST',
        body: {
          backup: parsed,
          mode: restoreMode,
        },
      });
      await loadCofrinhos();
      onRefreshDashboard();
      showToast(res.message);
    } catch (err) {
      showToast(err.message || 'Não foi possível ler o arquivo de backup.');
    } finally {
      setBusyBackup(false);
    }
  }

  // Save Automatic Email Config
  async function handleSaveEmailConfig(e) {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const payload = {
        googleScriptUrl: googleScriptUrl.trim(),
        smtpUser: smtpUser.trim(),
      };
      if (smtpPass.trim()) payload.smtpPass = smtpPass.trim();
      if (resendKey.trim()) payload.resendApiKey = resendKey.trim();
      const res = await apiFetch('/api/settings/email', {
        method: 'PUT',
        body: payload,
      });
      setSmtpPass('');
      setResendKey('');
      await loadEmailSettings();
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleTestEmail() {
    setTestingEmail(true);
    try {
      const res = await apiFetch('/api/settings/email/test', {
        method: 'POST',
        body: { appUrl: window.location.origin },
      });
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    } finally {
      setTestingEmail(false);
    }
  }

  const serverOrigin = window.location.origin;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Conta, Cofrinhos & Backup</h1>
          <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
            Proteja seus dados pessoais e de família contra qualquer atualização, configure e-mail e metas.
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
        {/* Left Column: Backup Vault, Cofrinhos, Android Sync */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 1. COFRE DE BACKUP & RESTAURAÇÃO SEGURA */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 13, borderColor: 'rgba(17, 199, 111, 0.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <BfBackupShieldIcon size={30} />
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 800 }}>Cofre de Backup (Pessoal + Famílias)</h2>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Baixe tudo para guardar no seu PC/Google Drive e restaure em futuras atualizações sem perder nada.
                </div>
              </div>
            </div>

            <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeReceiptsInBackup}
                  onChange={(e) => setIncludeReceiptsInBackup(e.target.checked)}
                />
                Incluir fotos e PDFs dos comprovantes dentro do arquivo de backup
              </label>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleExportBackup}
                disabled={busyBackup}
              >
                <Download size={16} />
                {busyBackup ? 'Processando...' : 'Baixar Backup Completo (.json)'}
              </button>
            </div>

            <div className="card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                Restaurar dados em uma nova versão ou servidor:
              </div>
              <select
                className="select"
                style={{ fontSize: 13, padding: '8px 11px' }}
                value={restoreMode}
                onChange={(e) => setRestoreMode(e.target.value)}
              >
                <option value="MERGE">
                  Mesclar com dados atuais (Recomendado — mantém novidades e não duplica)
                </option>
                <option value="REPLACE_PERSONAL_AND_FAMILIES">
                  Substituir meus lançamentos atuais pelos do backup
                </option>
              </select>

              <label
                className="btn btn-outline"
                style={{ cursor: busyBackup ? 'wait' : 'pointer', width: '100%' }}
              >
                <Upload size={15} /> Selecionar arquivo de Backup (.json) para restaurar
                <input
                  type="file"
                  accept="application/json,.json"
                  hidden
                  disabled={busyBackup}
                  onChange={handleImportBackupFile}
                />
              </label>
            </div>
          </div>

          {/* 2. MEUS COFRINHOS */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <PiggyBank size={22} color="var(--primary)" />
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 800 }}>Meus Cofrinhos (Metas)</h2>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Separe valores para reserva de emergência, viagem ou compras planejadas.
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
                placeholder="Objetivo (ex: Reserva, Viagem, Notebook)"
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
              <p style={{ fontSize: 13.5, color: 'var(--muted)', textAlign: 'center', padding: 12 }}>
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

          {/* 3. ANDROID SYNC CARD */}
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
                <strong>1.</strong> Abra o app <strong>BolsoFácil</strong> no celular e vá em{' '}
                <strong>Mais → Sincronização Web & Conta</strong>.
              </div>
              <div>
                <strong>2.</strong> Informe a URL deste servidor: <code>{serverOrigin}</code>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--primary)', fontWeight: 700 }}>
                  <CheckCircle2 size={15} /> Ativo em {serverOrigin}
                </span>
                <span className="badge badge-essential">
                  <Cloud size={11} />{' '}
                  {serverHealth.storageMode === 'SUPABASE'
                    ? 'Banco Nuvem Supabase'
                    : 'Banco Local (Fase de Testes)'}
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
                  <Copy size={13} /> Copiar URL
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

        {/* Right Column: Automatic Email Charging + Profile + Password */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 4. COBRANÇA POR E-MAIL AUTOMÁTICO */}
          <form onSubmit={handleSaveEmailConfig} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BfChargeMailBellIcon size={28} />
                <div>
                  <h2 style={{ fontSize: 17, fontWeight: 800 }}>Conta Oficial de E-mail do Site</h2>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Envie cobranças automáticas por uma conta dedicada do BolsoFácil (100% grátis no Render).
                  </div>
                </div>
              </div>
              {mailCfg.isConfigured ? (
                <span className="badge badge-success">
                  Ativo ({mailCfg.mode === 'GOOGLE_SCRIPT' ? 'Gmail Oficial' : mailCfg.mode === 'GMAIL_SMTP' ? 'SMTP' : 'Resend'})
                </span>
              ) : (
                <span className="badge badge-warning">Usando Gmail Web / App</span>
              )}
            </div>

            <div className="card-soft" style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <strong>Recomendado para Render Grátis (R$ 0 e até 100 e-mails/dia):</strong> crie um Gmail só para o site (ex: <code>bolsofacil.avisos@gmail.com</code>), abra <strong>script.google.com</strong> nessa conta, cole o script abaixo, clique em <em>Implantar → App da Web (Acesso: Qualquer pessoa)</em> e cole a URL gerada aqui:
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {
                  navigator.clipboard?.writeText(GOOGLE_APPS_SCRIPT_SNIPPET);
                  showToast('Código do Google Apps Script copiado!');
                }}
              >
                <Copy size={13} /> Copiar código pronto do Google Apps Script
              </button>
            </div>

            <div className="field">
              <label>URL do App da Web (Google Apps Script do Gmail do site)</label>
              <input
                className="input"
                type="url"
                placeholder="https://script.google.com/macros/s/XXXX/exec"
                value={googleScriptUrl}
                onChange={(e) => setGoogleScriptUrl(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingEmail}>
                <Mail size={14} /> {savingEmail ? 'Salvando...' : 'Salvar Conta de E-mail'}
              </button>
              {mailCfg.isConfigured && (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={handleTestEmail}
                  disabled={testingEmail}
                >
                  <Send size={14} /> {testingEmail ? 'Enviando...' : 'Enviar teste para meu e-mail'}
                </button>
              )}
            </div>
          </form>

          {/* 5. PROFILE */}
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
              <label>Bio</label>
              <input
                className="input"
                placeholder="Ex: Focado na organização financeira"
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

          {/* 6. PASSWORD */}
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
