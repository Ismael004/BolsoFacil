import React, { useId } from 'react';

/**
 * Conjunto exclusivo de ícones vetoriais duotone/gradiente do BolsoFácil,
 * desenhados sob medida para a paleta esmeralda + petróleo (#11C76F / #0F766E / #0B5D4B)
 * com inspiração nos ícones preenchidos de alta leitura de redes sociais (estilo Facebook).
 */

export function BfLogoIcon({ size = 24 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-w`} x1="4" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34F59B" />
          <stop offset="55%" stopColor="#11C76F" />
          <stop offset="100%" stopColor="#0B5D4B" />
        </linearGradient>
      </defs>
      <rect x="3" y="8" width="28" height="21" rx="7" fill={`url(#${uid}-w)`} />
      <path
        d="M7 8V7.2C7 5.43 8.43 4 10.2 4H24.5C26.43 4 28 5.57 28 7.5V8H7Z"
        fill="#A7F3D0"
        fillOpacity="0.88"
      />
      <rect x="21" y="14.5" width="12" height="8" rx="4" fill="#FFFFFF" />
      <circle cx="25" cy="18.5" r="2" fill="#0F766E" />
    </svg>
  );
}

export function BfHomeIcon({ size = 22 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-h`} x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1AD17A" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <path
        d="M14.3 4.6C15.28 3.82 16.72 3.82 17.7 4.6L27.1 12.15C27.67 12.61 28 13.3 28 14.03V25.2C28 26.75 26.75 28 25.2 28H6.8C5.25 28 4 26.75 4 25.2V14.03C4 13.3 4.33 12.61 4.9 12.15L14.3 4.6Z"
        fill={`url(#${uid}-h)`}
      />
      <rect x="12.5" y="18" width="7" height="10" rx="2.5" fill="#ECFDF5" />
    </svg>
  );
}

export function BfExtratoIcon({ size = 22 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-r`} x1="6" y1="3" x2="26" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#14B8A6" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M7 6.5C7 4.84 8.34 3.5 10 3.5H22C23.66 3.5 25 4.84 25 6.5V26.8L22.2 24.9L19.1 26.9L16 24.9L12.9 26.9L9.8 24.9L7 26.8V6.5Z"
        fill={`url(#${uid}-r)`}
      />
      <rect x="10.5" y="9" width="11" height="2.6" rx="1.3" fill="#FFFFFF" />
      <rect x="10.5" y="14" width="8" height="2.6" rx="1.3" fill="#E0F2FE" />
      <rect x="10.5" y="19" width="11" height="2.6" rx="1.3" fill="#99F6E4" />
    </svg>
  );
}

export function BfFamilyGroupIcon({ size = 22 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-g`} x1="3" y1="3" x2="29" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1AD17A" />
          <stop offset="55%" stopColor="#11C76F" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill={`url(#${uid}-g)`} />
      <circle cx="10.4" cy="13.2" r="2.5" fill="#D1FAE5" />
      <circle cx="21.6" cy="13.2" r="2.5" fill="#D1FAE5" />
      <path
        d="M6.4 20.6C6.4 18.7 8.05 17.2 10.2 17.2C11.15 17.2 12 17.5 12.66 18.02C11.7 18.93 11.1 20.17 11.05 21.55H6.9C6.62 21.55 6.4 21.13 6.4 20.6Z"
        fill="#D1FAE5"
      />
      <path
        d="M25.6 20.6C25.6 18.7 23.95 17.2 21.8 17.2C20.85 17.2 20 17.5 19.34 18.02C20.3 18.93 20.9 20.17 20.95 21.55H25.1C25.38 21.55 25.6 21.13 25.6 20.6Z"
        fill="#D1FAE5"
      />
      <circle cx="16" cy="12.2" r="3.3" fill="#FFFFFF" />
      <path
        d="M10.8 21.7C10.8 19.05 13.13 16.9 16 16.9C18.87 16.9 21.2 19.05 21.2 21.7C21.2 22.35 20.68 22.8 20.02 22.8H11.98C11.32 22.8 10.8 22.35 10.8 21.7Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function BfFeedIcon({ size = 22 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-f`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="50%" stopColor="#14B8A6" />
          <stop offset="100%" stopColor="#11C76F" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="7.5" fill={`url(#${uid}-f)`} />
      <circle cx="11.2" cy="11.2" r="2.5" fill="#FEF08A" />
      <path
        d="M6.5 23.2L12.1 17.4C12.78 16.7 13.9 16.72 14.55 17.45L17.1 20.3L20.35 16.3C21.02 15.48 22.27 15.52 22.9 16.38L26 20.6V23.2C26 24.47 24.97 25.5 23.7 25.5H8.8C7.53 25.5 6.5 24.47 6.5 23.2Z"
        fill="#FFFFFF"
        fillOpacity="0.93"
      />
    </svg>
  );
}

export function BfAccountVaultIcon({ size = 22 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-a`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#11C76F" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="13.5" fill={`url(#${uid}-a)`} />
      <circle cx="16" cy="12.5" r="4" fill="#FFFFFF" />
      <path
        d="M9.5 23.5C10.5 20.2 13 18.4 16 18.4C19 18.4 21.5 20.2 22.5 23.5C20.7 25.05 18.45 26 16 26C13.55 26 11.3 25.05 9.5 23.5Z"
        fill="#D1FAE5"
      />
    </svg>
  );
}

export function BfFixedHouseIcon({ size = 26 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-fh`} x1="4" y1="5" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="30" height="30" rx="10" fill={`url(#${uid}-fh)`} />
      <path
        d="M18 9.2L27 16.5V26.2C27 27.19 26.19 28 25.2 28H10.8C9.81 28 9 27.19 9 26.2V16.5L18 9.2Z"
        fill="#FFFFFF"
      />
      <path d="M19.1 14.5L14.8 20.1H18.1L16.9 25L21.2 19.4H17.9L19.1 14.5Z" fill="#F59E0B" />
    </svg>
  );
}

export function BfVariableBasketIcon({ size = 26 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-vb`} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#14B8A6" />
          <stop offset="100%" stopColor="#11C76F" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="30" height="30" rx="10" fill={`url(#${uid}-vb)`} />
      <path
        d="M13.5 14.5V12.8C13.5 10.31 15.51 8.3 18 8.3C20.49 8.3 22.5 10.31 22.5 12.8V14.5"
        stroke="#CCFBF1"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M9.8 14.5H26.2L24.5 25.4C24.33 26.5 23.39 27.3 22.28 27.3H13.72C12.61 27.3 11.67 26.5 11.5 25.4L9.8 14.5Z"
        fill="#FFFFFF"
      />
      <circle cx="15.2" cy="20.5" r="1.5" fill="#0F766E" />
      <circle cx="20.8" cy="20.5" r="1.5" fill="#11C76F" />
    </svg>
  );
}

export function BfNightFoodIcon({ size = 26 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-nf`} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="30" height="30" rx="10" fill={`url(#${uid}-nf)`} />
      <path
        d="M18.2 8.5C22.9 8.6 26.8 11.2 28.2 15.1L16.4 27.4C15.7 28.1 14.5 27.8 14.2 26.8L9.3 11.3C11.9 9.5 14.9 8.5 18.2 8.5Z"
        fill="#FEF3C7"
      />
      <path
        d="M18.2 8.5C22.9 8.6 26.8 11.2 28.2 15.1L25.8 17.5C24.4 14.2 21.3 12 17.6 11.9C15.1 11.8 12.8 12.5 10.6 13.9L9.3 11.3C11.9 9.5 14.9 8.5 18.2 8.5Z"
        fill="#F59E0B"
      />
      <circle cx="16.2" cy="17.2" r="2" fill="#E11D48" />
      <circle cx="20.5" cy="18.8" r="1.7" fill="#E11D48" />
      <circle cx="16.5" cy="22.1" r="1.5" fill="#11C76F" />
    </svg>
  );
}

export function BfInstallmentBoxIcon({ size = 26 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-ib`} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#11C76F" />
          <stop offset="100%" stopColor="#0B5D4B" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="30" height="30" rx="10" fill={`url(#${uid}-ib)`} />
      <rect x="8.5" y="10.5" width="19" height="15" rx="3.5" fill="#FFFFFF" />
      <rect x="8.5" y="14" width="19" height="3" fill="#11C76F" fillOpacity="0.28" />
      <rect x="11.5" y="20" width="4" height="2.6" rx="1.3" fill="#11C76F" />
      <rect x="16.8" y="20" width="4" height="2.6" rx="1.3" fill="#0F766E" />
      <rect x="22" y="20" width="2.8" height="2.6" rx="1.3" fill="#94A3B8" />
    </svg>
  );
}

export function BfChargeMailBellIcon({ size = 26 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cm`} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="30" height="30" rx="10" fill={`url(#${uid}-cm)`} />
      <rect x="8.5" y="11" width="19" height="14" rx="3.2" fill="#FFFFFF" />
      <path
        d="M9.8 12.6L17.1 18.2C17.63 18.6 18.37 18.6 18.9 18.2L26.2 12.6"
        stroke="#0F766E"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="26" cy="11.5" r="3.6" fill="#11C76F" stroke="#FFFFFF" strokeWidth="1.6" />
    </svg>
  );
}

export function BfPixDiamondIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="12"
        y="2.2"
        width="13.8"
        height="13.8"
        rx="3.2"
        transform="rotate(45 12 2.2)"
        fill="#11C76F"
      />
      <path
        d="M8.5 12L11.2 9.3C11.64 8.86 12.36 8.86 12.8 9.3L15.5 12L12.8 14.7C12.36 15.14 11.64 15.14 11.2 14.7L8.5 12Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function BfBackupShieldIcon({ size = 24 }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bs`} x1="5" y1="3" x2="27" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#11C76F" />
          <stop offset="100%" stopColor="#0B5D4B" />
        </linearGradient>
      </defs>
      <path
        d="M16 3.2L26.5 7.4V15.4C26.5 21.8 22.05 27.25 16 29C9.95 27.25 5.5 21.8 5.5 15.4V7.4L16 3.2Z"
        fill={`url(#${uid}-bs)`}
      />
      <path
        d="M16 10.5V19.2M16 19.2L12.6 15.8M16 19.2L19.4 15.8M11.5 22.2H20.5"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
