import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type ESLint, Linter } from 'eslint';

import plugin from '../src/index.ts';

const BUTTON_TYPE = '@angular-eslint/template/button-has-type';
const ELEMENTS_CONTENT = '@angular-eslint/template/elements-content';

// Rule types of typescript-eslint and eslint differ structurally; the plugin is a valid ESLint plugin.
const eslintPlugin = plugin as unknown as ESLint.Plugin;
const dir = mkdtempSync(join(tmpdir(), 'oxlint-plugin-angular-template-'));
const linter = new Linter({ configType: 'flat', cwd: dir });

function lint(code: string, rules: Linter.RulesRecord, name = 'a.component.js'): string[] {
  const config: Linter.Config = { files: ['**/*.js'], plugins: { '@angular-eslint/template': eslintPlugin }, rules };
  return linter.verify(code, [config], { filename: join(dir, name) }).map((m) => `${m.ruleId}:${m.line}`);
}

const inline = (template: string) => `Component({ template: \`${template}\` });`;
const EMPTY_BUTTON = inline('<button></button>');

describe('plugin', () => {
  it('registers every @angular-eslint/eslint-plugin-template rule under the original plugin name', () => {
    expect(plugin.meta.name).toBe('@angular-eslint/template');
    expect(Object.keys(plugin.rules)).toEqual(expect.arrayContaining(['button-has-type', 'banana-in-box', 'eqeqeq']));
  });

  it('keeps the rule meta of the original rules', () => {
    expect(plugin.rules['banana-in-box']?.meta?.fixable).toBe('code');
  });

  it('reports each enabled rule once per template', () => {
    expect(lint(EMPTY_BUTTON, { [BUTTON_TYPE]: 'error', [ELEMENTS_CONTENT]: 'error' })).toEqual([
      `${BUTTON_TYPE}:1`,
      `${ELEMENTS_CONTENT}:1`,
    ]);
  });

  it('reports a rule linted alone after another rule linted the same file', () => {
    lint(EMPTY_BUTTON, { [BUTTON_TYPE]: 'error' });

    expect(lint(EMPTY_BUTTON, { [ELEMENTS_CONTENT]: 'error' })).toEqual([`${ELEMENTS_CONTENT}:1`]);
  });

  it('uses the options of the current run', () => {
    const code = inline('<button globalClose></button>');
    lint(code, { [ELEMENTS_CONTENT]: 'error' });

    expect(lint(code, { [ELEMENTS_CONTENT]: ['error', { allowList: ['globalClose'] }] })).toEqual([]);
  });

  it('keeps all rules of a file after a file without a template and other rules', () => {
    lint('const x = 1;', { [ELEMENTS_CONTENT]: 'error' }, 'b.js');

    expect(lint(EMPTY_BUTTON, { [BUTTON_TYPE]: 'error', [ELEMENTS_CONTENT]: 'error' })).toEqual([
      `${BUTTON_TYPE}:1`,
      `${ELEMENTS_CONTENT}:1`,
    ]);
  });

  it('does not run the rules of a previous file', () => {
    lint('const x = 1;', { [BUTTON_TYPE]: 'error' }, 'b.js');

    expect(lint(EMPTY_BUTTON, { [ELEMENTS_CONTENT]: 'error' })).toEqual([`${ELEMENTS_CONTENT}:1`]);
  });

  it('lints a changed templateUrl file again', () => {
    const code = "Component({ templateUrl: './url.component.html' });";
    writeFileSync(join(dir, 'url.component.html'), '<button></button>');
    expect(lint(code, { [ELEMENTS_CONTENT]: 'error' })).toEqual([`${ELEMENTS_CONTENT}:1`]);

    writeFileSync(join(dir, 'url.component.html'), '<button>ok</button>');
    expect(lint(code, { [ELEMENTS_CONTENT]: 'error' })).toEqual([]);
  });

  it('lints each component of a file', () => {
    const code = `${EMPTY_BUTTON}\n${inline('<button>ok</button>')}\n${EMPTY_BUTTON}`;

    expect(lint(code, { [ELEMENTS_CONTENT]: 'error' })).toEqual([`${ELEMENTS_CONTENT}:1`, `${ELEMENTS_CONTENT}:3`]);
  });

  it('applies eslint-disable comments in templates', () => {
    const code = inline(`<!-- eslint-disable-next-line ${ELEMENTS_CONTENT} -->\n<button></button>`);

    expect(lint(code, { [BUTTON_TYPE]: 'error', [ELEMENTS_CONTENT]: 'error' })).toEqual([`${BUTTON_TYPE}:2`]);
  });

  it('ignores eslint-disable comments for rules that do not run in the plugin', () => {
    const code = inline('<!-- eslint-disable-next-line no-restricted-syntax -->\n<button></button>');

    expect(lint(code, { [BUTTON_TYPE]: 'error' })).toEqual([`${BUTTON_TYPE}:2`]);
  });
});
