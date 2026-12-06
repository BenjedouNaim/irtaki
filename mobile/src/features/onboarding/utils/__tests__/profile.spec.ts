import { phoneForCountry, validBirthDate } from '../profile';
describe('onboarding profile', () => {
  it('normalizes Tunisian and international phone numbers including Arabic digits', () => {
    expect(phoneForCountry('٢٠١٢٣٤٥٦', 'TN')).toBe('+21620123456');
    expect(phoneForCountry('0612345678', 'FR')).toBe('+33612345678');
    expect(phoneForCountry('+33612345678', 'TN')).toBeNull();
    expect(phoneForCountry('123', 'TN')).toBeNull();
  });
  it('accepts real past dates, rejects invalid and future dates', () => {
    expect(validBirthDate('2000-02-29')).toBe(true);
    expect(validBirthDate('2001-02-29')).toBe(false);
    expect(validBirthDate('9999-01-01')).toBe(false);
    expect(validBirthDate('0000-01-01')).toBe(false);
  });
});
