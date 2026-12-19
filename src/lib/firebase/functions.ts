import { getFunctions, type Functions } from 'firebase/functions';

import { FUNCTIONS_REGION } from '@shared/constants/auth';

import { getFirebaseApp } from './app';

export function getFirebaseFunctions(): Functions {
  return getFunctions(getFirebaseApp(), FUNCTIONS_REGION);
}
