import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, GraduationCap, Lock, ShieldCheck, Smartphone, Users, Wallet } from 'lucide-react';
import { apiFetch, setStoredToken } from '../utils/api.js';

export default function AuthView({ onAuthenticated }) {
  const [apkUrl, setApkUrl] = useState('https://github.com/Ismael004/BolsoFacil/releases/latest');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d?.apkDownloadUrl) setApkUrl(d.apkDownloadUrl);
      })
      .catch(() => {});
  }, []);
  const [mode, setMode] = useState('LOGIN'); // LOGIN | REGISTER | RECOVER
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState('PERSONAL');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [generatedPreviewCode, setGeneratedPreviewCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'LOGIN') {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: { identifier, password },
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'REGISTER') {
        const res = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: { name, username, email, password, accountType },
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'RECOVER') {
        if (!generatedPreviewCode) {
          const res = await apiFetch('/api/auth/recover', {
            method: 'POST',
            body: { email },
          });
          setGeneratedPreviewCode(res.recoveryCodePreview || '');
          setRecoveryCode(res.recoveryCodePreview || '');
          setInfo(`Código de verificação gerado: ${res.recoveryCodePreview}`);
        } else {
          const res = await apiFetch('/api/auth/reset-password', {
            method: 'POST',
            body: { email, code: recoveryCode, newPassword },
          });
          setInfo(res.message);
          setGeneratedPreviewCode('');
          setMode('LOGIN');
          setIdentifier(email);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <div className="auth-hero">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  background: 'rgba(255,255,255,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wallet size={24} />
              </div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>BolsoFácil</div>
                <div style={{ fontSize: 12.5, opacity: 0.85 }}>Web & App Android Sincronizados</div>
              </div>
            </div>

            <h1 style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.2, marginBottom: 14 }}>
              Sua rotina financeira simples, direta e conectada.
            </h1>
            <p style={{ fontSize: 15, opacity: 0.9, marginBottom: 28 }}>
              Controle gastos essenciais, anexe comprovantes em foto ou PDF, divida contas em família ou grupo e compartilhe conquistas sem precisar expor valores.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <FeatureItem
                icon={<Smartphone size={18} />}
                title="Sincronizado com o App Android"
                desc="Tudo o que você lança no celular aparece aqui — inclusive comprovantes em imagem ou PDF."
              />
              <FeatureItem
                icon={<Users size={18} />}
                title="Família & Contas Compartilhadas"
                desc="Crie seu grupo, convide participantes e confirme quem já pagou as contas básicas."
              />
              <FeatureItem
                icon={<ShieldCheck size={18} />}
                title="Feed Social com Privacidade"
                desc="Poste o que comprou ou pagou estilo Instagram, sem obrigação de mostrar quanto gastou."
              />
            </div>
          </div>

          <div style={{ fontSize: 12.5, opacity: 0.8, marginTop: 32 }}>
            BolsoFácil v2.0 • Autenticação criptografada & controle total de privacidade
          </div>
        </div>

        <div className="auth-form-pane">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
            <div>
              <h2 style={{ fontSize: 22, fontWeight: 800 }}>
                {mode === 'LOGIN' && 'Entrar na sua conta'}
                {mode === 'REGISTER' && 'Criar conta gratuita'}
                {mode === 'RECOVER' && 'Recuperar senha'}
              </h2>
              <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 2 }}>
                {mode === 'LOGIN' && 'Use a mesma conta no site e no aplicativo Android.'}
                {mode === 'REGISTER' && 'Configure sua rotina financeira pessoal, familiar ou em grupo.'}
                {mode === 'RECOVER' && 'Redefina sua senha de acesso rapidamente.'}
              </p>
            </div>
          </div>

          {mode !== 'RECOVER' && (
            <div className="segmented" style={{ marginBottom: 20 }}>
              <button
                type="button"
                className={mode === 'LOGIN' ? 'active-neutral' : ''}
                onClick={() => {
                  setMode('LOGIN');
                  setError('');
                }}
              >
                Já tenho conta
              </button>
              <button
                type="button"
                className={mode === 'REGISTER' ? 'active-neutral' : ''}
                onClick={() => {
                  setMode('REGISTER');
                  setError('');
                }}
              >
                Criar conta
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mode === 'LOGIN' && (
              <>
                <div className="field">
                  <label>E-mail ou @usuário</label>
                  <input
                    className="input"
                    type="text"
                    placeholder="Ex: voce@email.com ou @ismael"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Senha</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Sua senha"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            {mode === 'REGISTER' && (
              <>
                <div className="field">
                  <label>Nome completo</label>
                  <input
                    className="input"
                    type="text"
                    placeholder="Ex: Ismael Silva"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="two-col-grid">
                  <div className="field">
                    <label>@usuário (para convites e feed)</label>
                    <input
                      className="input"
                      type="text"
                      placeholder="Ex: ismael004"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Perfil principal</label>
                    <select
                      className="select"
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value)}
                    >
                      <option value="PERSONAL">Uso Pessoal</option>
                      <option value="FAMILY">Família / Casa</option>
                      <option value="SHARED">Grupo / Contas Compartilhadas</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>E-mail</label>
                  <input
                    className="input"
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Senha (mínimo 6 caracteres)</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Crie uma senha segura"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            {mode === 'RECOVER' && (
              <>
                <div className="field">
                  <label>E-mail cadastrado</label>
                  <input
                    className="input"
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                {generatedPreviewCode && (
                  <>
                    <div className="field">
                      <label>Código de 6 dígitos</label>
                      <input
                        className="input"
                        type="text"
                        value={recoveryCode}
                        onChange={(e) => setRecoveryCode(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Nova senha</label>
                      <input
                        className="input"
                        type="password"
                        placeholder="Mínimo 6 caracteres"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}
              </>
            )}

            {error && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            {info && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {info}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ height: 48, marginTop: 4, fontSize: 15 }}
              disabled={loading}
            >
              <Lock size={17} />
              {loading
                ? 'Processando...'
                : mode === 'LOGIN'
                  ? 'Entrar no BolsoFácil'
                  : mode === 'REGISTER'
                    ? 'Criar minha conta'
                    : generatedPreviewCode
                      ? 'Confirmar nova senha'
                      : 'Gerar código de recuperação'}
            </button>
          </form>

          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            {mode === 'LOGIN' ? (
              <button
                type="button"
                style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}
                onClick={() => {
                  setMode('RECOVER');
                  setError('');
                  setInfo('');
                }}
              >
                Esqueci minha senha
              </button>
            ) : (
              mode === 'RECOVER' && (
                <button
                  type="button"
                  style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 700 }}
                  onClick={() => {
                    setMode('LOGIN');
                    setGeneratedPreviewCode('');
                    setError('');
                  }}
                >
                  Voltar para o login
                </button>
              )
            )}

            <a
              href={apkUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-soft btn-sm"
              style={{ textDecoration: 'none', width: '100%' }}
            >
              <Download size={14} /> Baixar Aplicativo Android (.APK)
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureItem({ icon, title, desc }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          background: 'rgba(255,255,255,0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{title}</div>
        <div style={{ fontSize: 12.5, opacity: 0.85 }}>{desc}</div>
      </div>
    </div>
  );
}
