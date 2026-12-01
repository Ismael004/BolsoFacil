import {
  Bolt,
  Briefcase,
  Car,
  CheckCircle2,
  FolderKanban,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  Home,
  PawPrint,
  PiggyBank,
  Plane,
  Repeat,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  Wallet,
} from 'lucide-react';

const TOKEN_KEY = 'bolsofacil_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, { method = 'GET', body, onUnauthorized } = {}) {
  const token = getStoredToken();
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && !path.startsWith('/api/auth/login')) {
    setStoredToken('');
    if (onUnauthorized) onUnauthorized();
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro na requisição (${response.status})`);
  }
  return data;
}

export function formatCurrency(cents, { hide = false, signed = false } = {}) {
  if (hide) return 'R$ •••••';
  const val = Number(cents || 0) / 100;
  const abs = Math.abs(val).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (cents < 0) return `-R$ ${abs}`;
  if (cents > 0 && signed) return `+R$ ${abs}`;
  return `R$ ${abs}`;
}

export function parseCurrencyInputToCents(input) {
  const cleaned = String(input || '')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned || cleaned.startsWith('-') || !/^[0-9.,]+$/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (lastComma >= 0) {
    if ((cleaned.match(/,/g) || []).length > 1) return null;
    normalized = cleaned.replace(',', '.');
  } else if (lastDot >= 0 && (cleaned.match(/\./g) || []).length > 1) {
    normalized = cleaned.replace(/\./g, '');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function centsToInput(cents) {
  if (!cents || cents <= 0) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function todayIsoDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function yesterdayIsoDate() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function currentYearMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftYearMonth(ym, delta) {
  const [y, m] = String(ym).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatYearMonthLabel(ym) {
  const [y, m] = String(ym).split('-').map(Number);
  const names = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Mai',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  names[4] = 'Maio';
  return `${names[(m - 1 + 12) % 12]} ${y}`;
}

export function formatRelativeTime(timestamp) {
  const diffSec = Math.max(1, Math.floor((Date.now() - Number(timestamp || 0)) / 1000));
  if (diffSec < 60) return 'agora';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  const days = Math.floor(h / 24);
  if (days < 7) return `há ${days}d`;
  return new Date(timestamp).toLocaleDateString('pt-BR');
}

export function isPdfUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  return lower.endsWith('.pdf') || lower.startsWith('data:application/pdf');
}

export async function fileToAttachmentDataUrl(file) {
  const isPdf =
    file.type === 'application/pdf' ||
    String(file.name || '').toLowerCase().endsWith('.pdf');

  if (isPdf) {
    if (file.size > 12 * 1024 * 1024) {
      throw new Error('O PDF excede o tamanho máximo de 12 MB.');
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Falha ao ler o arquivo PDF.'));
      reader.onload = () =>
        resolve({
          dataUrl: reader.result,
          isPdf: true,
          fileName: file.name || 'comprovante.pdf',
        });
      reader.readAsDataURL(file);
    });
  }

  const dataUrl = await fileToCompressedDataUrl(file);
  return {
    dataUrl,
    isPdf: false,
    fileName: file.name || 'comprovante.jpg',
  };
}

export async function fileToCompressedDataUrl(file, maxDim = 1400, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export const PAYMENT_METHODS = [
  { key: 'PIX', label: 'Pix' },
  { key: 'DEBIT', label: 'Débito' },
  { key: 'CREDIT', label: 'Crédito' },
  { key: 'CASH', label: 'Dinheiro' },
  { key: 'BOLETO', label: 'Boleto' },
  { key: 'TRANSFER', label: 'Transferência' },
];

export function paymentLabel(key) {
  return PAYMENT_METHODS.find((p) => p.key === key)?.label || key || 'Pix';
}

export const ICON_MAP = {
  HOME: Home,
  RESTAURANT: Utensils,
  DIRECTIONS_CAR: Car,
  BOLT: Bolt,
  LOCAL_HOSPITAL: HeartPulse,
  SCHOOL: GraduationCap,
  SPORTS_ESPORTS: Gamepad2,
  SHOPPING_BAG: ShoppingBag,
  PAYMENTS: Wallet,
  WORK: Briefcase,
  SAVINGS: PiggyBank,
  PETS: PawPrint,
  FITNESS_CENTER: CheckCircle2,
  CHECKROOM: Shirt,
  FLIGHT: Plane,
  SUBSCRIPTIONS: Repeat,
  SHOPPING_CART: ShoppingCart,
  CATEGORY: FolderKanban,
};

export const CATEGORY_ICON_OPTIONS = [
  { key: 'HOME', label: 'Moradia' },
  { key: 'RESTAURANT', label: 'Alimentação' },
  { key: 'DIRECTIONS_CAR', label: 'Transporte' },
  { key: 'BOLT', label: 'Contas' },
  { key: 'LOCAL_HOSPITAL', label: 'Saúde' },
  { key: 'SCHOOL', label: 'Educação' },
  { key: 'SPORTS_ESPORTS', label: 'Lazer' },
  { key: 'SHOPPING_BAG', label: 'Compras' },
  { key: 'SHOPPING_CART', label: 'Mercado' },
  { key: 'PAYMENTS', label: 'Salário' },
  { key: 'WORK', label: 'Extra' },
  { key: 'SAVINGS', label: 'Reserva' },
  { key: 'PETS', label: 'Pets' },
  { key: 'CHECKROOM', label: 'Roupas' },
  { key: 'FLIGHT', label: 'Viagem' },
  { key: 'SUBSCRIPTIONS', label: 'Assinaturas' },
  { key: 'CATEGORY', label: 'Outros' },
];

export const COLOR_PALETTE = [
  '#11C76F',
  '#0F766E',
  '#3B82F6',
  '#F97316',
  '#06B6D4',
  '#EAB308',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#6366F1',
  '#64748B',
];

export function getCategoryIconComponent(key) {
  return ICON_MAP[key] || FolderKanban;
}
