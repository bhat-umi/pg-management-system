import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { PgSummary } from '@shared/types/pg';

import { normalizeError } from '@/lib/errors/normalizeError';

import { useAuth } from '@/features/auth/hooks/useAuth';

import { getActivePgs, resolveSelectedPgId, selectedPgStorageKey } from '../services/pgService';
import { pgService } from '../services/pgService.instance';
import { PgContext, type PgContextValue } from './pg-context';

interface Preference {
  uid: string;
  pgId: string | null;
}

function readStoredPgId(uid: string): string | null {
  try {
    return localStorage.getItem(selectedPgStorageKey(uid));
  } catch {
    return null;
  }
}

function writeStoredPgId(uid: string, pgId: string | null): void {
  try {
    const key = selectedPgStorageKey(uid);
    if (pgId) {
      localStorage.setItem(key, pgId);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Selection still works for this session when storage is unavailable.
  }
}

export function PgProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const uid = profile?.uid ?? '';
  const pgIds = useMemo(() => profile?.pgIds ?? [], [profile?.pgIds]);
  const [preference, setPreference] = useState<Preference | null>(null);

  const pgsQuery = useQuery({
    queryKey: ['owner', 'pgs', uid, pgIds],
    queryFn: () => pgService.listByIds(pgIds),
    enabled: uid !== '' && pgIds.length > 0,
  });

  useEffect(() => {
    if (!uid) {
      setPreference(null);
      return;
    }
    setPreference({ uid, pgId: readStoredPgId(uid) });
  }, [uid]);

  const pgs = useMemo<PgSummary[]>(() => pgsQuery.data ?? [], [pgsQuery.data]);
  const activePgs = useMemo(() => getActivePgs(pgs), [pgs]);
  const preferenceLoaded = uid !== '' && preference?.uid === uid;
  const selectedPgId = preferenceLoaded ? resolveSelectedPgId(activePgs, preference.pgId) : null;

  const queryError = pgsQuery.error ? normalizeError(pgsQuery.error) : null;

  useEffect(() => {
    if (!preferenceLoaded || !preference) {
      return;
    }
    // Wait for the first PG read. Otherwise the stored choice is removed while
    // the query is still loading and the selection falls back to the first PG.
    if (pgIds.length > 0 && (pgsQuery.isLoading || queryError)) {
      return;
    }
    writeStoredPgId(preference.uid, selectedPgId);
  }, [preferenceLoaded, preference, selectedPgId, pgIds.length, pgsQuery.isLoading, queryError]);

  const selectPg = useCallback(
    (pgId: string) => {
      if (!uid || !activePgs.some((pg) => pg.id === pgId)) {
        return;
      }
      setPreference({ uid, pgId });
      writeStoredPgId(uid, pgId);
    },
    [uid, activePgs],
  );

  const refreshPgs = useCallback(() => {
    if (uid && pgIds.length > 0) {
      void pgsQuery.refetch();
    }
  }, [uid, pgIds, pgsQuery]);

  const isLoading = uid !== '' && (!preferenceLoaded || (pgIds.length > 0 && pgsQuery.isLoading));
  const selectedPg = activePgs.find((pg) => pg.id === selectedPgId) ?? null;

  const value = useMemo<PgContextValue>(
    () => ({
      pgs,
      activePgs,
      selectedPgId,
      selectedPg,
      isLoading,
      error: queryError,
      selectPg,
      refreshPgs,
    }),
    [pgs, activePgs, selectedPgId, selectedPg, isLoading, queryError, selectPg, refreshPgs],
  );

  return <PgContext.Provider value={value}>{children}</PgContext.Provider>;
}
