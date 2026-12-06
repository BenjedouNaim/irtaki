import { requiresUpdate } from './version-policy';

describe('Android minimum store version', () => {
  it.each([
    ['1.0.0', '1.1.0', true],
    ['1.9.9', '1.10.0', true],
    ['1.10.0', '1.9.9', false],
    ['1.0.0', '1.0.0', false],
    ['2.0.0', '1.99.99', false],
    ['1.0.1', '1.0.2', true],
    ['1.0.0', '', false],
    ['1.0.0', 'garbage', false],
    ['1.0.0', '1.2', false],
    [null, '2.0.0', false],
  ])('installed %s, minimum %s -> %s', (installed, minimum, expected) => {
    expect(requiresUpdate(installed, minimum)).toBe(expected);
  });
});
