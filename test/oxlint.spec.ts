import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const oxlintBin = join(root, 'node_modules', '.bin', 'oxlint');

interface Diagnostic {
  code: string;
  message: string;
  filename: string;
  labels: { span: { line: number; column: number } }[];
}

function setup(): string {
  const dir = mkdtempSync(join(tmpdir(), 'oxlint-plugin-angular-template-'));
  cpSync(join(root, 'test', 'fixtures'), dir, { recursive: true });
  writeFileSync(
    join(dir, '.oxlintrc.json'),
    JSON.stringify({
      jsPlugins: [join(root, 'dist', 'index.js')],
      rules: {
        '@angular-eslint/template/button-has-type': 'error',
        '@angular-eslint/template/banana-in-box': 'error',
      },
    }),
  );
  return dir;
}

function lint(dir: string, ...args: string[]): Diagnostic[] {
  const result = spawnSync(oxlintBin, ['--format', 'json', ...args, '.'], { cwd: dir, encoding: 'utf-8' });
  return (JSON.parse(result.stdout) as { diagnostics: Diagnostic[] }).diagnostics;
}

describe('oxlint integration', () => {
  beforeAll(() => {
    execFileSync('pnpm', ['build'], { cwd: root, stdio: 'ignore' });
  });

  it('reports problems in inline templates at their position in the .ts file', () => {
    const diagnostics = lint(setup()).filter((d) => d.filename.endsWith('inline.component.ts'));

    expect(diagnostics.map((d) => [d.code, d.labels[0]?.span.line])).toEqual(
      expect.arrayContaining([
        ['@angular-eslint/template(button-has-type)', 7],
        ['@angular-eslint/template(banana-in-box)', 8],
      ]),
    );
  });

  it('reports problems in templateUrl files on the templateUrl value with the html position', () => {
    const diagnostics = lint(setup()).filter((d) => d.filename.endsWith('external.component.ts'));

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.code).toBe('@angular-eslint/template(button-has-type)');
    expect(diagnostics[0]?.message).toContain('(./external.component.html:2:3)');
    expect(diagnostics[0]?.labels[0]?.span.line).toBe(5);
  });

  it('does not report clean templates', () => {
    expect(lint(setup()).filter((d) => d.filename.endsWith('clean.component.ts'))).toEqual([]);
  });

  it('lints templates with eslint-disable comments for rules the plugin does not run', () => {
    const diagnostics = lint(setup()).filter((d) => d.filename.endsWith('disable-directive.component.ts'));

    expect(diagnostics.map((d) => [d.code, d.labels[0]?.span.line])).toEqual([
      ['@angular-eslint/template(button-has-type)', 7],
    ]);
  });

  it('applies fixes to inline templates', () => {
    const dir = setup();
    lint(dir, '--fix');

    expect(readFileSync(join(dir, 'inline.component.ts'), 'utf-8')).toContain('[(ngModel)]="value"');
  });
});
