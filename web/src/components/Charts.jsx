import React, { useState } from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';
import { formatCurrency, getCategoryIconComponent, isPdfUrl } from '../utils/api.js';

export function CategoryIconBadge({ iconKey, color = '#11C76F', size = 42 }) {
  const IconComp = getCategoryIconComponent(iconKey);
  return (
    <div
      className="cat-circle"
      style={{
        width: size,
        height: size,
        background: `${color}22`,
        color,
      }}
    >
      <IconComp size={Math.round(size * 0.5)} />
    </div>
  );
}

export function DonutChartSvg({ breakdowns = [], totalExpenseCents = 0, hideValues = false }) {
  const [selectedIdx, setSelectedIdx] = useState(null);
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(
    1,
    breakdowns.reduce((acc, b) => acc + b.totalCents, 0)
  );

  let cumulativeFraction = 0;
  const active = selectedIdx !== null ? breakdowns[selectedIdx] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <div style={{ position: 'relative', width: 196, height: 196 }}>
        <svg width="196" height="196" viewBox="0 0 196 196">
          <circle
            cx="98"
            cy="98"
            r={radius}
            fill="none"
            stroke="var(--surface-soft)"
            strokeWidth="24"
          />
          {breakdowns.map((item, idx) => {
            const fraction = item.totalCents / total;
            const dash = Math.max(2, fraction * circumference - (breakdowns.length > 1 ? 3 : 0));
            const offset = -cumulativeFraction * circumference;
            cumulativeFraction += fraction;
            const isSelected = selectedIdx === idx;
            return (
              <circle
                key={item.categoryId}
                cx="98"
                cy="98"
                r={radius}
                fill="none"
                stroke={item.cssColor || '#11C76F'}
                strokeWidth={isSelected ? 29 : 24}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                transform="rotate(-90 98 98)"
                style={{
                  cursor: 'pointer',
                  opacity: selectedIdx === null || isSelected ? 1 : 0.42,
                  transition: '0.2s ease',
                }}
                onClick={() => setSelectedIdx(isSelected ? null : idx)}
              />
            );
          })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
            padding: 28,
          }}
        >
          <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>
            {active ? active.categoryName : 'Total gasto'}
          </span>
          <strong style={{ fontSize: 15.5, marginTop: 2 }}>
            {formatCurrency(active ? active.totalCents : totalExpenseCents, { hide: hideValues })}
          </strong>
          {active && (
            <span style={{ fontSize: 11, fontWeight: 700, color: active.cssColor }}>
              {active.percentage.toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {breakdowns.slice(0, 6).map((b, idx) => (
          <div
            key={b.categoryId}
            onClick={() => setSelectedIdx(selectedIdx === idx ? null : idx)}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 8px',
              borderRadius: 9,
              cursor: 'pointer',
              background: selectedIdx === idx ? 'var(--surface-soft)' : 'transparent',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: b.cssColor || '#11C76F',
                }}
              />
              <span style={{ fontSize: 13, fontWeight: 600 }}>{b.categoryName}</span>
              {b.isEssential && <span className="badge badge-essential">Essencial</span>}
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>
              {hideValues ? '•••' : `${b.percentage.toFixed(0)}%`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MonthlyBarChartSvg({ comparisons = [], hideValues = false }) {
  const maxVal = Math.max(
    1,
    ...comparisons.map((c) => Math.max(c.incomeCents || 0, c.expenseCents || 0))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <i style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--primary)' }} />
          Receitas
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <i style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--danger)' }} />
          Despesas
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, comparisons.length)}, 1fr)`,
          gap: 8,
          height: 146,
          alignItems: 'end',
          paddingTop: 12,
          borderBottom: '1px solid var(--border)',
        }}
      >
        {comparisons.map((m) => {
          const incPct = Math.max(m.incomeCents > 0 ? 6 : 0, (m.incomeCents / maxVal) * 100);
          const expPct = Math.max(m.expenseCents > 0 ? 6 : 0, (m.expenseCents / maxVal) * 100);
          return (
            <div
              key={m.yearMonth}
              title={
                hideValues
                  ? m.shortLabel
                  : `${m.shortLabel}: +${formatCurrency(m.incomeCents)} / -${formatCurrency(
                      m.expenseCents
                    )}`
              }
              style={{
                height: '100%',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                gap: 4,
              }}
            >
              <div
                style={{
                  width: 12,
                  height: `${incPct}%`,
                  background: 'var(--primary)',
                  borderRadius: '4px 4px 0 0',
                }}
              />
              <div
                style={{
                  width: 12,
                  height: `${expPct}%`,
                  background: 'var(--danger)',
                  borderRadius: '4px 4px 0 0',
                }}
              />
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, comparisons.length)}, 1fr)`,
          textAlign: 'center',
          fontSize: 11.5,
          color: 'var(--muted)',
          fontWeight: 600,
        }}
      >
        {comparisons.map((m) => (
          <span key={m.yearMonth}>{m.shortLabel}</span>
        ))}
      </div>
    </div>
  );
}

export function ImageLightbox({ imageUrl, title, subtitle, onClose }) {
  if (!imageUrl) return null;
  const isPdf = isPdfUrl(imageUrl);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        style={{
          maxWidth: isPdf ? 900 : 760,
          width: '100%',
          background: '#0b1120',
          borderRadius: 20,
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 18px',
            color: '#fff',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isPdf && <FileText size={19} color="#11c76f" />}
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{title || 'Comprovante'}</div>
              {subtitle && <div style={{ fontSize: 12, opacity: 0.75 }}>{subtitle}</div>}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a
              href={imageUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-soft btn-sm"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={14} /> Abrir arquivo
            </a>
            <button
              type="button"
              className="icon-btn"
              style={{ color: '#fff' }}
              onClick={onClose}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div style={{ maxHeight: '78vh', overflow: 'auto', textAlign: 'center', background: isPdf ? '#1e293b' : '#000' }}>
          {isPdf ? (
            <iframe
              src={imageUrl}
              title={title || 'Comprovante PDF'}
              style={{ width: '100%', height: '74vh', border: 'none', background: '#fff' }}
            />
          ) : (
            <img
              src={imageUrl}
              alt={title || 'Imagem'}
              style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain' }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
