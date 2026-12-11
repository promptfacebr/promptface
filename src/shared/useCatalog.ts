import { useEffect, useState } from 'react';
import {
  CATEGORIES,
  INITIAL_SCENARIOS,
  type CategoryItem,
  type ScenarioItem,
} from './catalog';
import { loadCatalog } from '../lib/db';

interface CatalogSnapshot {
  categories: CategoryItem[];
  scenarios: ScenarioItem[];
}

const FALLBACK_CATALOG: CatalogSnapshot = {
  categories: CATEGORIES,
  scenarios: INITIAL_SCENARIOS,
};

let resolvedCatalogCache: CatalogSnapshot | null = null;
let inFlightCatalogPromise: Promise<CatalogSnapshot> | null = null;

function fetchAndCacheCatalog(): Promise<CatalogSnapshot> {
  if (resolvedCatalogCache) {
    return Promise.resolve(resolvedCatalogCache);
  }
  if (!inFlightCatalogPromise) {
    inFlightCatalogPromise = loadCatalog()
      .then((loaded) => {
        const snapshot = loaded ?? FALLBACK_CATALOG;
        resolvedCatalogCache = snapshot;
        return snapshot;
      })
      .catch(() => {
        resolvedCatalogCache = FALLBACK_CATALOG;
        return FALLBACK_CATALOG;
      })
      .finally(() => {
        inFlightCatalogPromise = null;
      });
  }
  return inFlightCatalogPromise;
}

/**
 * Catálogo vivo: evita piscar os dados estáticos antes da resposta do Supabase
 * expondo `catalogLoading` até a primeira leitura assentar, e reaproveita o
 * resultado em cache entre navegações.
 */
export function useCatalog(): {
  categories: CategoryItem[];
  scenarios: ScenarioItem[];
  catalogLoading: boolean;
} {
  const [catalog, setCatalog] = useState<CatalogSnapshot>(
    () => resolvedCatalogCache ?? FALLBACK_CATALOG
  );
  const [catalogLoading, setCatalogLoading] = useState<boolean>(
    () => resolvedCatalogCache === null
  );

  useEffect(() => {
    if (resolvedCatalogCache) {
      setCatalog(resolvedCatalogCache);
      setCatalogLoading(false);
      return;
    }

    let alive = true;
    void fetchAndCacheCatalog().then((snapshot) => {
      if (!alive) return;
      setCatalog(snapshot);
      setCatalogLoading(false);
    });

    return () => {
      alive = false;
    };
  }, []);

  return {
    categories: catalog.categories,
    scenarios: catalog.scenarios,
    catalogLoading,
  };
}
