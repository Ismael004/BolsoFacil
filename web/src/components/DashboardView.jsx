import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  PiggyBank,
  Plus,
  Receipt,
  Share2,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  centsToInput,
  currentYearMonth,
  formatCurrency,
  formatYearMonthLabel,
  parseCurrencyInputToCents,
  paymentLabel,
  shiftYearMonth,
} from '../utils/api.js';
import { CategoryIconBadge, DonutChartSvg, MonthlyBarChartSvg } from './Charts.jsx';

export default function DashboardView({
  dashboard,
  user,
  yearMonth,
  onChangeMonth,
  onToggleHideValues,
  onUpdateBudget,
  onOpenNewTransaction,
  onEditTransaction,
  onShareTransactionToFeed,
  onViewReceipt,
  onNavigateTab,
}) {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetText, setBudgetText] = useState('');

  const hide = Boolean(user?.hideValues);
  const summary = dashboard?.summary || {
    totalIncomeCents: 0,
    totalExpenseCents: 0,
    balanceCents: 0,
    essentialExpenseCents: 0,
    nonEssentialExpenseCents: 0,
    essentialRatio: 0,
    receiptCount: 0,
  };
  const budgetCents = dashboard?.budgetCents || 0;
  const budgetProgress = dashboard?.budgetProgress || 0;
  const essentialPct = Math.round((summary.essentialRatio || 0) * 100);
  const nonEssentialPct = summary.totalExpenseCents > 0 ? 100 - essentialPct : 0;

  function saveBudget(e) {
    e.preventDefault();
    const parsed = budgetText.trim() === '' ? 0 : parseCurrencyInputToCents(budgetText);
    if (parsed === null && budgetText.trim() !== '') return;
    onUpdateBudget(parsed || 0);
    setEditingBudget(false);
  }

  const familyAlerts = dashboard?.familyAlerts || {
    pendingMyShares: [],
    waitingAuthorConfirmations: 0,
  };

  const routinePhrases = [];
  if (!dashboard?.summary || dashboard.summary.transactionCount === 0) {
    routinePhrases.push('Seu mês está começando limpo — registre cada gasto ou entrada em poucos segundos.');
    routinePhrases.push('Separe o que é essencial do que é extra para manter o controle sem esforço.');
    routinePhrases.push('Anexe fotos ou PDFs dos seus comprovantes para consultar sempre que precisar.');
  } else {
    if (summary.balanceCents >= 0) {
      routinePhrases.push(
        hide
          ? 'Seu saldo neste mês segue positivo e equilibrado.'
          : `Seu saldo neste mês está positivo em ${formatCurrency(summary.balanceCents)}.`
      );
    } else {
      routinePhrases.push(
        hide
          ? 'Atenção na rotina: suas despesas superaram as entradas neste mês.'
          : `Atenção: as saídas deste mês superaram as entradas em ${formatCurrency(-summary.balanceCents)}.`
      );
    }
    if (summary.totalExpenseCents > 0) {
      routinePhrases.push(
        `${essentialPct}% das suas despesas foram destinadas a gastos essenciais do dia a dia.`
      );
    }
    if (budgetCents > 0) {
      if (budgetCents >= summary.totalExpenseCents) {
        routinePhrases.push(
          hide
            ? 'Você continua dentro da meta de orçamento mensal definida.'
            : `Você ainda tem ${formatCurrency(budgetCents - summary.totalExpenseCents)} livres dentro da sua meta mensal.`
        );
      } else {
        routinePhrases.push('Seu limite mensal foi atingido — priorize apenas o essencial nos próximos dias.');
      }
    } else if (summary.receiptCount > 0) {
      routinePhrases.push(
        `Você já guardou ${summary.receiptCount} comprovante(s) em imagem ou PDF neste mês.`
      );
    } else {
      routinePhrases.push('Defina um limite mensal abaixo para acompanhar seu ritmo diário com clareza.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Routine Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>
            Olá, @{user?.username}
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Resumo da sua rotina</h1>
        </div>

        <div className="month-bar" style={{ minWidth: 230 }}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onChangeMonth(shiftYearMonth(yearMonth, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => onChangeMonth(currentYearMonth())}
            style={{ fontWeight: 700, fontSize: 14 }}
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
      </div>

      {/* Frases Simples em Resumo da Rotina */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
        }}
      >
        {routinePhrases.map((phrase, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              fontSize: 13.5,
              color: idx === 0 ? 'var(--text)' : 'var(--muted)',
              fontWeight: idx === 0 ? 700 : 500,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: idx === 0 ? 'var(--primary)' : 'var(--border)',
                flexShrink: 0,
              }}
            />
            <span>{phrase}</span>
          </div>
        ))}
      </div>

      {/* PicPay + BolsoFácil Balance Hero */}
      <div className="hero-balance-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 13, opacity: 0.88, fontWeight: 600 }}>Saldo do mês</div>
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.5px', marginTop: 2 }}>
              {formatCurrency(summary.balanceCents, { hide })}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {summary.receiptCount > 0 && (
              <span
                style={{
                  background: 'rgba(255,255,255,0.18)',
                  padding: '5px 10px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Receipt size={13} /> {summary.receiptCount} recibo(s)
              </span>
            )}
            <button
              type="button"
              onClick={onToggleHideValues}
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'rgba(255,255,255,0.18)',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title={hide ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {hide ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div className="hero-stat-grid">
          <div className="hero-stat-pill">
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: 'rgba(255,255,255,0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ArrowUpRight size={18} color="#86efac" />
            </div>
            <div>
              <div style={{ fontSize: 11.5, opacity: 0.82 }}>Receitas</div>
              <div style={{ fontSize: 15, fontWeight: 800 }}>
                {formatCurrency(summary.totalIncomeCents, { hide })}
              </div>
            </div>
          </div>

          <div className="hero-stat-pill">
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: 'rgba(255,255,255,0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ArrowDownLeft size={18} color="#fda4af" />
            </div>
            <div>
              <div style={{ fontSize: 11.5, opacity: 0.82 }}>Despesas</div>
              <div style={{ fontSize: 15, fontWeight: 800 }}>
                {formatCurrency(summary.totalExpenseCents, { hide })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PicPay-style Quick Action Strip */}
      <div className="quick-actions-strip">
        <button
          type="button"
          className="quick-action-item primary"
          onClick={() => onOpenNewTransaction('EXPENSE')}
        >
          <span className="quick-action-circle">
            <Plus size={22} />
          </span>
          <span className="quick-action-label">Novo gasto</span>
        </button>

        <button
          type="button"
          className="quick-action-item"
          onClick={() => onOpenNewTransaction('INCOME')}
        >
          <span className="quick-action-circle">
            <ArrowUpRight size={21} />
          </span>
          <span className="quick-action-label">Receita</span>
        </button>

        <button
          type="button"
          className="quick-action-item"
          onClick={() => onNavigateTab('family')}
        >
          <span className="quick-action-circle">
            <Users size={20} />
          </span>
          <span className="quick-action-label">Família / Casa</span>
        </button>

        <button
          type="button"
          className="quick-action-item"
          onClick={() => onNavigateTab('feed')}
        >
          <span className="quick-action-circle">
            <Sparkles size={20} />
          </span>
          <span className="quick-action-label">Feed Social</span>
        </button>

        <button
          type="button"
          className="quick-action-item"
          onClick={() => onNavigateTab('account')}
        >
          <span className="quick-action-circle">
            <PiggyBank size={20} />
          </span>
          <span className="quick-action-label">Cofrinhos</span>
        </button>

        <button
          type="button"
          className="quick-action-item"
          onClick={() => onNavigateTab('account')}
        >
          <span className="quick-action-circle">
            <Smartphone size={20} />
          </span>
          <span className="quick-action-label">App Sync</span>
        </button>

        <a
          href={`/api/transactions/export.csv?month=${yearMonth}`}
          target="_blank"
          rel="noreferrer"
          className="quick-action-item"
          style={{ textDecoration: 'none' }}
        >
          <span className="quick-action-circle">
            <FileSpreadsheet size={20} />
          </span>
          <span className="quick-action-label">Exportar CSV</span>
        </a>
      </div>

      {/* Family / Shared Group Bill Alerts */}
      {(familyAlerts.waitingAuthorConfirmations > 0 || familyAlerts.pendingMyShares.length > 0) && (
        <div
          className="card"
          style={{
            borderLeft: '4px solid var(--primary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: 14.5 }}>
              {familyAlerts.waitingAuthorConfirmations > 0
                ? `Você tem ${familyAlerts.waitingAuthorConfirmations} pagamento(s) do grupo aguardando sua confirmação como Autor!`
                : `Você possui ${familyAlerts.pendingMyShares.length} conta(s) básica(s) compartilhada(s) em aberto.`}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              Acompanhe os comprovantes e mantenha as contas compartilhadas em dia.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => onNavigateTab('family')}
          >
            Ver contas do grupo
          </button>
        </div>
      )}

      {/* Main 2-Column Bento Grid */}
      <div className="bento-grid">
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Monthly Budget Card */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ fontSize: 15.5, fontWeight: 800 }}>
                Orçamento Mensal {budgetCents > 0 ? `(${Math.round(budgetProgress * 100)}%)` : ''}
              </h3>
              <button
                type="button"
                style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary)' }}
                onClick={() => {
                  setBudgetText(budgetCents > 0 ? centsToInput(budgetCents) : '');
                  setEditingBudget((v) => !v);
                }}
              >
                {budgetCents > 0 ? 'Ajustar meta' : 'Definir limite'}
              </button>
            </div>

            {editingBudget ? (
              <form onSubmit={saveBudget} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="Ex: 2500,00 (ou vazio para remover)"
                  value={budgetText}
                  onChange={(e) => setBudgetText(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Salvar
                </button>
              </form>
            ) : budgetCents <= 0 ? (
              <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
                Defina um teto mensal de gastos para acompanhar quanto ainda pode gastar com tranquilidade.
              </p>
            ) : (
              <>
                <div className="progress-track" style={{ marginBottom: 8 }}>
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(100, budgetProgress * 100)}%`,
                      background:
                        budgetProgress >= 1
                          ? 'var(--danger)'
                          : budgetProgress >= 0.75
                            ? 'var(--warning)'
                            : 'var(--primary)',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: 'var(--muted)' }}>
                    {formatCurrency(summary.totalExpenseCents, { hide })} de{' '}
                    {formatCurrency(budgetCents, { hide })}
                  </span>
                  <strong
                    style={{
                      color:
                        budgetCents >= summary.totalExpenseCents
                          ? 'var(--primary)'
                          : 'var(--danger)',
                    }}
                  >
                    {hide
                      ? '•••'
                      : budgetCents >= summary.totalExpenseCents
                        ? `Livre: ${formatCurrency(budgetCents - summary.totalExpenseCents)}`
                        : `Excedido: ${formatCurrency(summary.totalExpenseCents - budgetCents)}`}
                  </strong>
                </div>
              </>
            )}
          </div>

          {/* Essential vs Non-Essential Breakdown */}
          <div className="card">
            <h3 style={{ fontSize: 15.5, fontWeight: 800, marginBottom: 10 }}>
              Gastos Essenciais vs. Não Essenciais
            </h3>
            {summary.totalExpenseCents <= 0 ? (
              <p style={{ fontSize: 13.5, color: 'var(--muted)' }}>
                Registre suas primeiras despesas do mês para analisar o peso dos gastos essenciais.
              </p>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    height: 11,
                    borderRadius: 999,
                    overflow: 'hidden',
                    background: 'var(--surface-soft)',
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      width: `${essentialPct}%`,
                      background: 'var(--essential)',
                    }}
                  />
                  <div
                    style={{
                      width: `${nonEssentialPct}%`,
                      background: 'var(--warning)',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--essential)' }}>
                      Essenciais ({essentialPct}%)
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 800 }}>
                      {formatCurrency(summary.essentialExpenseCents, { hide })}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--warning)' }}>
                      Não essenciais ({nonEssentialPct}%)
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 800 }}>
                      {formatCurrency(summary.nonEssentialExpenseCents, { hide })}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Recent Transactions */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 15.5, fontWeight: 800 }}>Últimos lançamentos</h3>
              <button
                type="button"
                style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}
                onClick={() => onNavigateTab('transactions')}
              >
                Ver extrato completo
              </button>
            </div>

            {(!dashboard?.recentTransactions || dashboard.recentTransactions.length === 0) ? (
              <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--muted)' }}>
                <p style={{ fontSize: 14, marginBottom: 12 }}>
                  Nenhum gasto ou receita registrado neste mês ainda.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onOpenNewTransaction('EXPENSE')}
                >
                  <Plus size={15} /> Registrar primeiro gasto
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {dashboard.recentTransactions.map((tx) => {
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong
                            style={{
                              fontSize: 14.5,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {tx.title}
                          </strong>
                          {tx.receiptUrl && (
                            <button
                              type="button"
                              className="badge badge-success"
                              onClick={(e) => {
                                e.stopPropagation();
                                onViewReceipt(tx);
                              }}
                              title="Ver comprovante"
                            >
                              <Receipt size={11} /> {tx.isPdfReceipt ? 'PDF' : 'Recibo'}
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span>
                            {tx.category.name} • {paymentLabel(tx.paymentMethod)} • {tx.brDate}
                          </span>
                          {tx.category.isEssential && tx.type === 'EXPENSE' && (
                            <span className="badge badge-essential">Essencial</span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong
                          style={{
                            fontSize: 14.5,
                            color: isInc ? 'var(--primary)' : 'var(--danger)',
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
                          title="Postar no Feed (sem mostrar valor)"
                          onClick={(e) => {
                            e.stopPropagation();
                            onShareTransactionToFeed(tx);
                          }}
                        >
                          <Share2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h3 style={{ fontSize: 15.5, fontWeight: 800, marginBottom: 14 }}>
              Distribuição por Categoria
            </h3>
            <DonutChartSvg
              breakdowns={dashboard?.breakdowns || []}
              totalExpenseCents={summary.totalExpenseCents}
              hideValues={hide}
            />
          </div>

          <div className="card">
            <h3 style={{ fontSize: 15.5, fontWeight: 800, marginBottom: 12 }}>
              Evolução dos Últimos 6 Meses
            </h3>
            <MonthlyBarChartSvg
              comparisons={dashboard?.monthlyComparisons || []}
              hideValues={hide}
            />
          </div>

          <div
            className="card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                className="cat-circle"
                style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
              >
                <PiggyBank size={22} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 600 }}>
                  Guardado nos Cofrinhos
                </div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {formatCurrency(dashboard?.cofrinhosSummary?.totalSavedCents || 0, { hide })}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => onNavigateTab('account')}
            >
              Abrir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
