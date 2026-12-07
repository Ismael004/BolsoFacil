import React, { useEffect, useState } from 'react';
import {
  Bell,
  Plus,
  X,
} from 'lucide-react';
import AccountView from './components/AccountView.jsx';
import AuthView from './components/AuthView.jsx';
import {
  BfAccountVaultIcon,
  BfExtratoIcon,
  BfFamilyGroupIcon,
  BfFeedIcon,
  BfHomeIcon,
  BfLogoIcon,
} from './components/BrandIcons.jsx';
import { ImageLightbox } from './components/Charts.jsx';
import DashboardView from './components/DashboardView.jsx';
import FamilyView from './components/FamilyView.jsx';
import FeedView from './components/FeedView.jsx';
import TransactionModal from './components/TransactionModal.jsx';
import TransactionsView from './components/TransactionsView.jsx';
import {
  apiFetch,
  currentYearMonth,
  formatRelativeTime,
  getStoredToken,
  setStoredToken,
} from './utils/api.js';

const NAV_TABS = [
  { id: 'dashboard', label: 'Início', icon: BfHomeIcon },
  { id: 'transactions', label: 'Extrato', icon: BfExtratoIcon },
  { id: 'family', label: 'Família', icon: BfFamilyGroupIcon },
  { id: 'feed', label: 'Feed', icon: BfFeedIcon },
  { id: 'account', label: 'Conta', icon: BfAccountVaultIcon },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [yearMonth, setYearMonth] = useState(currentYearMonth());

  const [dashboard, setDashboard] = useState(null);
  const [categories, setCategories] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalDefaultType, setTxModalDefaultType] = useState('EXPENSE');
  const [editingTx, setEditingTx] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [feedPrefillTx, setFeedPrefillTx] = useState(null);
  const [lightboxItem, setLightboxItem] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  function showToast(msg) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 3400);
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', user?.themeMode || 'LIGHT');
  }, [user?.themeMode]);

  async function bootstrapSession() {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    try {
      const me = await apiFetch('/api/auth/me');
      setUser(me.user);
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setBooting(false);
    }
  }

  useEffect(() => {
    bootstrapSession();
  }, []);

  async function loadCoreData() {
    if (!user) return;
    try {
      const [dashRes, catRes, notifRes] = await Promise.all([
        apiFetch(`/api/dashboard?month=${yearMonth}`, {
          onUnauthorized: () => setUser(null),
        }),
        apiFetch('/api/categories'),
        apiFetch('/api/notifications'),
      ]);
      setDashboard(dashRes);
      setCategories(catRes.categories || []);
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unreadCount || 0);
    } catch (err) {
      showToast(err.message);
    }
  }

  useEffect(() => {
    loadCoreData();
  }, [user?.id, yearMonth, refreshTrigger]);

  function bumpRefresh() {
    setRefreshTrigger((n) => n + 1);
  }

  async function handleToggleHideValues() {
    if (!user) return;
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: { hideValues: !user.hideValues },
      });
      setUser(res.user);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleUpdateBudget(monthlyBudgetCents) {
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: { monthlyBudgetCents },
      });
      setUser(res.user);
      bumpRefresh();
      showToast('Orçamento mensal atualizado!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleOpenNotifications() {
    setShowNotifPanel((v) => !v);
    if (unreadCount > 0) {
      try {
        await apiFetch('/api/notifications/read-all', { method: 'POST' });
        setUnreadCount(0);
      } catch {
        // ignore
      }
    }
  }

  function handleLogout() {
    setStoredToken('');
    setUser(null);
    setDashboard(null);
  }

  if (booting) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          color: 'var(--muted)',
        }}
      >
        Carregando BolsoFácil...
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={(u) => setUser(u)} />;
  }

  return (
    <div className="app-layout">
      {/* Desktop Sidebar */}
      <aside className="desktop-sidebar">
        <div>
          <div className="brand-row">
            <BfLogoIcon size={36} />
            <div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>BolsoFácil</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>
                Rotina Financeira
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 22, height: 44 }}
            onClick={() => {
              setEditingTx(null);
              setTxModalDefaultType('EXPENSE');
              setTxModalOpen(true);
            }}
          >
            <Plus size={18} /> Novo lançamento
          </button>

          <nav className="side-nav-list">
            {NAV_TABS.map((tab) => {
              const IconComp = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`side-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <IconComp size={19} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Mini Footer */}
        <div
          className="card-soft"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div
            style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }}
            onClick={() => setActiveTab('account')}
          >
            <div className="avatar" style={{ background: user.avatarColor, width: 34, height: 34 }}>
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {user.name}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>@{user.username}</div>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            style={{ position: 'relative' }}
            onClick={handleOpenNotifications}
            title="Notificações"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'var(--danger)',
                }}
              />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="mobile-topbar">
        <div className="brand-row">
          <BfLogoIcon size={32} />
          <strong style={{ fontSize: 17 }}>BolsoFácil</strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="icon-btn"
            style={{ position: 'relative' }}
            onClick={handleOpenNotifications}
          >
            <Bell size={19} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 5,
                  right: 5,
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'var(--danger)',
                }}
              />
            )}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingTx(null);
              setTxModalDefaultType('EXPENSE');
              setTxModalOpen(true);
            }}
          >
            <Plus size={15} /> Gasto
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="main-area">
        {activeTab === 'dashboard' && (
          <DashboardView
            dashboard={dashboard}
            user={user}
            yearMonth={yearMonth}
            onChangeMonth={setYearMonth}
            onToggleHideValues={handleToggleHideValues}
            onUpdateBudget={handleUpdateBudget}
            onOpenNewTransaction={(type) => {
              setEditingTx(null);
              setTxModalDefaultType(type || 'EXPENSE');
              setTxModalOpen(true);
            }}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setTxModalOpen(true);
            }}
            onShareTransactionToFeed={(tx) => {
              setFeedPrefillTx(tx);
              setActiveTab('feed');
            }}
            onViewReceipt={(tx) => setLightboxItem(tx)}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsView
            user={user}
            yearMonth={yearMonth}
            onChangeMonth={setYearMonth}
            categories={categories}
            refreshTrigger={refreshTrigger}
            onOpenNewTransaction={(type) => {
              setEditingTx(null);
              setTxModalDefaultType(type || 'EXPENSE');
              setTxModalOpen(true);
            }}
            onEditTransaction={(tx) => {
              setEditingTx(tx);
              setTxModalOpen(true);
            }}
            onShareTransactionToFeed={(tx) => {
              setFeedPrefillTx(tx);
              setActiveTab('feed');
            }}
            onViewReceipt={(tx) => setLightboxItem(tx)}
            onCategoriesChanged={bumpRefresh}
            showToast={showToast}
          />
        )}

        {activeTab === 'family' && (
          <FamilyView
            user={user}
            yearMonth={yearMonth}
            onChangeMonth={setYearMonth}
            onViewReceipt={(item) => setLightboxItem(item)}
            onPersonalDataChanged={bumpRefresh}
            onNavigateTab={setActiveTab}
            showToast={showToast}
          />
        )}

        {activeTab === 'feed' && (
          <FeedView
            user={user}
            categories={categories}
            prefillTransaction={feedPrefillTx}
            onClearPrefill={() => setFeedPrefillTx(null)}
            onViewImage={(item) => setLightboxItem(item)}
            showToast={showToast}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            user={user}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            onRefreshDashboard={bumpRefresh}
            showToast={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav">
        {NAV_TABS.map((tab) => {
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              className={`mobile-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <IconComp size={20} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Notifications Drawer/Modal */}
      {showNotifPanel && (
        <div className="modal-backdrop" onClick={() => setShowNotifPanel(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Central de Avisos</h3>
              <button type="button" className="icon-btn" onClick={() => setShowNotifPanel(false)}>
                <X size={20} />
              </button>
            </div>
            {notifications.length === 0 ? (
              <p style={{ fontSize: 13.5, color: 'var(--muted)', padding: '18px 0', textAlign: 'center' }}>
                Nenhuma notificação por enquanto.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="card-soft"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      if (n.linkTab) setActiveTab(n.linkTab);
                      setShowNotifPanel(false);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
                      <span>{n.title}</span>
                      <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 500 }}>
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>
                      {n.message}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Global Add/Edit Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        initialTransaction={editingTx}
        defaultType={txModalDefaultType}
        categories={categories}
        onClose={() => setTxModalOpen(false)}
        onSaved={() => {
          bumpRefresh();
          showToast(editingTx ? 'Lançamento atualizado!' : 'Lançamento salvo!');
        }}
        onCategoryCreated={() => bumpRefresh()}
      />

      {/* Receipt / Feed Photo Lightbox */}
      <ImageLightbox
        imageUrl={lightboxItem?.receiptUrl}
        title={lightboxItem?.title}
        subtitle={lightboxItem?.brDate}
        onClose={() => setLightboxItem(null)}
      />

      {/* Toast Feedback */}
      {toastMsg && <div className="toast-banner">{toastMsg}</div>}
    </div>
  );
}
