import type { ScenarioItem } from '../shared/catalog';
import type { HeroShowcaseImage } from '../shared/heroRotation';

export type LeadpageStyleFilterId =
  | 'destaques'
  | 'luxo'
  | 'viagens'
  | 'carreira'
  | 'cinema';

export interface LeadpageStyleFilter {
  id: LeadpageStyleFilterId;
  label: string;
  categoryIds: readonly string[];
}

export const LEADPAGE_STYLE_FILTERS: readonly LeadpageStyleFilter[] = [
  {
    id: 'destaques',
    label: 'Destaques',
    categoryIds: [],
  },
  {
    id: 'luxo',
    label: 'Luxo & Carros',
    categoryIds: ['luxo', 'carros', 'festas'],
  },
  {
    id: 'viagens',
    label: 'Viagens',
    categoryIds: ['viagens', 'praia', 'lifestyle'],
  },
  {
    id: 'carreira',
    label: 'Executivo',
    categoryIds: ['profissoes', 'fotografia'],
  },
  {
    id: 'cinema',
    label: 'Moda & Cinema',
    categoryIds: ['moda', 'cinematografico'],
  },
];

/**
 * Seleciona até `limit` cenários ativos para a vitrine interativa da Leadpage.
 * Quando o filtro é 'destaques', prioriza cenários marcados como populares
 * evitando repetição por categoria para mostrar variedade real do catálogo.
 */
export function filterLeadpageScenarios(
  scenarios: readonly ScenarioItem[],
  filterId: LeadpageStyleFilterId,
  limit = 6
): ScenarioItem[] {
  const active = scenarios.filter((s) => s.active !== false);
  if (active.length === 0 || limit <= 0) return [];

  if (filterId === 'destaques') {
    const popular = active.filter((s) => s.popular);
    const source = popular.length > 0 ? popular : active;
    const picked: ScenarioItem[] = [];
    const seenCategories = new Set<string>();

    for (const item of source) {
      if (picked.length >= limit) break;
      if (!seenCategories.has(item.categoryId)) {
        seenCategories.add(item.categoryId);
        picked.push(item);
      }
    }

    if (picked.length < limit) {
      const pickedIds = new Set(picked.map((p) => p.id));
      for (const item of source) {
        if (picked.length >= limit) break;
        if (!pickedIds.has(item.id)) {
          pickedIds.add(item.id);
          picked.push(item);
        }
      }
    }

    return picked;
  }

  const filterDef = LEADPAGE_STYLE_FILTERS.find((f) => f.id === filterId);
  if (!filterDef) return active.slice(0, limit);

  const matching = active.filter((s) => filterDef.categoryIds.includes(s.categoryId));
  const popularFirst = [
    ...matching.filter((s) => s.popular),
    ...matching.filter((s) => !s.popular),
  ];

  return popularFirst.slice(0, limit);
}

/**
 * Retorna uma janela fixa de miniaturas para o seletor rápido do Hero,
 * garantindo que o item ativo atual esteja sempre incluído no rail.
 */
export function getHeroFilmstripItems(
  pool: readonly HeroShowcaseImage[],
  activeId: string,
  maxItems = 6
): HeroShowcaseImage[] {
  if (pool.length <= maxItems) return [...pool];
  const base = pool.slice(0, maxItems);
  if (base.some((item) => item.id === activeId)) return base;
  const activeItem = pool.find((item) => item.id === activeId);
  if (!activeItem) return base;
  return [...base.slice(0, maxItems - 1), activeItem];
}
