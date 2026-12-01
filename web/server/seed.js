export function colorHexToCss(colorHex) {
  const num = Number(colorHex) >>> 0;
  const rgb = num & 0xffffff;
  return '#' + rgb.toString(16).padStart(6, '0').toUpperCase();
}

export function cssToColorHex(css) {
  const cleaned = String(css || '#10B981').replace('#', '').trim();
  const rgb = parseInt(cleaned.slice(-6), 16);
  if (Number.isNaN(rgb)) return 0xff10b981;
  return (0xff000000 | rgb) >>> 0;
}

export const DEFAULT_CATEGORIES = [
  // 6 Gastos Essenciais
  { name: 'Moradia', type: 'EXPENSE', iconKey: 'HOME', colorHex: 0xff3b82f6, cssColor: '#3B82F6', isEssential: true, isDefault: true },
  { name: 'Alimentação', type: 'EXPENSE', iconKey: 'RESTAURANT', colorHex: 0xfff97316, cssColor: '#F97316', isEssential: true, isDefault: true },
  { name: 'Transporte', type: 'EXPENSE', iconKey: 'DIRECTIONS_CAR', colorHex: 0xff06b6d4, cssColor: '#06B6D4', isEssential: true, isDefault: true },
  { name: 'Contas Básicas', type: 'EXPENSE', iconKey: 'BOLT', colorHex: 0xffeab308, cssColor: '#EAB308', isEssential: true, isDefault: true },
  { name: 'Saúde', type: 'EXPENSE', iconKey: 'LOCAL_HOSPITAL', colorHex: 0xffef4444, cssColor: '#EF4444', isEssential: true, isDefault: true },
  { name: 'Educação', type: 'EXPENSE', iconKey: 'SCHOOL', colorHex: 0xff8b5cf6, cssColor: '#8B5CF6', isEssential: true, isDefault: true },
  // 3 Outras Despesas
  { name: 'Lazer', type: 'EXPENSE', iconKey: 'SPORTS_ESPORTS', colorHex: 0xffec4899, cssColor: '#EC4899', isEssential: false, isDefault: true },
  { name: 'Compras', type: 'EXPENSE', iconKey: 'SHOPPING_BAG', colorHex: 0xff14b8a6, cssColor: '#14B8A6', isEssential: false, isDefault: true },
  { name: 'Outros Gastos', type: 'EXPENSE', iconKey: 'CATEGORY', colorHex: 0xff64748b, cssColor: '#64748B', isEssential: false, isDefault: true },
  // 3 Receitas
  { name: 'Salário', type: 'INCOME', iconKey: 'PAYMENTS', colorHex: 0xff10b981, cssColor: '#10B981', isEssential: false, isDefault: true },
  { name: 'Renda Extra', type: 'INCOME', iconKey: 'WORK', colorHex: 0xff22c55e, cssColor: '#22C55E', isEssential: false, isDefault: true },
  { name: 'Outros Ganhos', type: 'INCOME', iconKey: 'SAVINGS', colorHex: 0xff059669, cssColor: '#059669', isEssential: false, isDefault: true },
];
