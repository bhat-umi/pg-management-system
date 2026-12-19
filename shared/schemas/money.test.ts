import { describe, expect, it } from 'vitest';

import { parseRupeesToPaise } from '../utils/pg';
import { adjustRentBillFormSchema, createTenantFormSchema } from './billing';
import { recordPaymentFormSchema } from './payment';

describe('money input rules', () => {
  it('parses rupees to integer paise', () => {
    expect(parseRupeesToPaise('6500')).toBe(650_000);
    expect(parseRupeesToPaise('6500.5')).toBe(650_050);
    expect(parseRupeesToPaise('6500.50')).toBe(650_050);
    expect(parseRupeesToPaise('6500.555')).toBeNull();
    expect(parseRupeesToPaise('-10')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
  });

  it('accepts a valid payment form', () => {
    const parsed = recordPaymentFormSchema.safeParse({
      amountRupees: '2500.50',
      method: 'upi',
      referenceNo: 'UPI123',
      notes: '',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.amountRupees).toBe('2500.50');
    }
  });

  it('rejects zero, negative, and over-precise payments', () => {
    for (const amountRupees of ['0', '-5', '10.999', '']) {
      const parsed = recordPaymentFormSchema.safeParse({
        amountRupees,
        method: 'cash',
        referenceNo: '',
        notes: '',
      });
      expect(parsed.success).toBe(false);
    }
  });

  it('rejects a payment without a manual method', () => {
    const parsed = recordPaymentFormSchema.safeParse({
      amountRupees: '100',
      method: 'deposit_adjustment',
      referenceNo: '',
      notes: '',
    });
    expect(parsed.success).toBe(false);
  });

  it('validates adjustment and tenant forms', () => {
    expect(
      adjustRentBillFormSchema.safeParse({
        mode: 'discount',
        label: 'Partial month',
        amountRupees: '500',
        reason: 'Joined on the 15th',
      }).success,
    ).toBe(true);
    expect(
      adjustRentBillFormSchema.safeParse({
        mode: 'discount',
        label: 'Partial month',
        amountRupees: '0',
        reason: 'Joined on the 15th',
      }).success,
    ).toBe(false);

    const tenant = createTenantFormSchema.safeParse({
      fullName: 'Neha Rao',
      phone: '+919876543210',
      email: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      emergencyContactRelation: '',
      depositRupees: '10000',
      bedId: 'room-1_b1',
      joiningDate: '2026-12-19',
    });
    expect(tenant.success).toBe(true);
  });
});
