import { getFirestore, type Firestore } from 'firebase/firestore';

import { getFirebaseApp } from './app';

export function getFirebaseDb(): Firestore {
  return getFirestore(getFirebaseApp());
}
