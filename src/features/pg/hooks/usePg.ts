import { useContext } from 'react';

import { PgContext, type PgContextValue } from '../context/pg-context';

export function usePg(): PgContextValue {
  const context = useContext(PgContext);
  if (!context) {
    throw new Error('usePg must be used inside PgProvider.');
  }
  return context;
}
