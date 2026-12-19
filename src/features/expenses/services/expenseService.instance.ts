import { isDemoMode } from '@/lib/demo/mode';

import { demoExpenseRepository } from '../repositories/demoExpenseRepository';
import { firebaseExpenseRepository } from '../repositories/firebaseExpenseRepository';
import { ExpenseService } from './expenseService';

export const expenseService = new ExpenseService(
  isDemoMode() ? demoExpenseRepository : firebaseExpenseRepository,
);
