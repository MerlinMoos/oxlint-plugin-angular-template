import plugin from '../src/index.ts';

describe('plugin', () => {
  it('registers every @angular-eslint/eslint-plugin-template rule under the original plugin name', () => {
    expect(plugin.meta.name).toBe('@angular-eslint/template');
    expect(Object.keys(plugin.rules)).toEqual(expect.arrayContaining(['button-has-type', 'banana-in-box', 'eqeqeq']));
  });

  it('keeps the rule meta of the original rules', () => {
    expect(plugin.rules['banana-in-box']?.meta?.fixable).toBe('code');
  });
});
