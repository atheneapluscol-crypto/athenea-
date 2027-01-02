import { describe, expect, it } from 'vitest';
import { colombiaDay, licenseDays, toLicense } from '../../src/modules/support/licenses.js';

describe('licencias', () => {
  it('lee cuánto dura del nombre de la opción', () => {
    for (const [option, days] of [['30 DIAS', 30], ['365 días', 365], ['1 mes', 30], ['12 meses', 360], ['1 año', 365], ['PRINCIPAL', null], ['Secundaria', null], ['Único', undefined], ['100 + 10', undefined], ['500 MB', undefined], ['Opción 1', undefined], ['0 DIAS', undefined]] as const) expect(licenseDays(option), option).toBe(days);
  });
  it('sirve hasta el final de su último día en Colombia', () => {
    const row = { id: 'x', name: 'Game Pass', plan: '', status: 'ACTIVE', startsOn: new Date('2027-01-01'), expiresOn: new Date('2027-01-31'), orderCode: null };
    expect(toLicense(row, colombiaDay(Date.parse('2027-02-01T04:59:00Z'))).status).toBe('ACTIVE');
    expect(toLicense(row, colombiaDay(Date.parse('2027-02-01T05:00:00Z'))).status).toBe('EXPIRED');
    expect(toLicense({ ...row, status: 'SUSPENDED' }, '2027-03-01').status).toBe('SUSPENDED');
  });
});
