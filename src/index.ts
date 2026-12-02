/**
 * Runs the rules of `@angular-eslint/eslint-plugin-template` in oxlint.
 *
 * oxlint can neither use custom parsers nor processors nor lint `.html` files, which the template rules need. This
 * plugin registers every template rule under the original name (`@angular-eslint/template/<rule>`). For each
 * `@Component()` it lints the inline `template` (like the `extract-inline-html` processor) or the `templateUrl` file
 * with ESLint's `Linter` and `@angular-eslint/template-parser`, and maps the messages back onto the `.ts` file.
 * Fixes and suggestions are supported for inline templates; problems in `templateUrl` files are reported on the
 * `templateUrl` value with their position in the HTML file.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import angularTemplatePlugin from '@angular-eslint/eslint-plugin-template';
import templateParser from '@angular-eslint/template-parser';
import type { TSESTree } from '@typescript-eslint/utils';
import { type ESLint, Linter, type Rule } from 'eslint';

const PLUGIN = '@angular-eslint/template';

// typescript-eslint and eslint ship different (structurally incompatible) plugin types.
const templatePlugin = angularTemplatePlugin as unknown as ESLint.Plugin & { rules: Record<string, Rule.RuleModule> };

// cwd `/`, so templates outside the process cwd still match `files`.
const linter = new Linter({ configType: 'flat', cwd: '/' });

interface Template {
  text: string;
  filename: string;
  /** Offset of the template text in the `.ts` file, only for inline templates. */
  start?: number;
}

function componentTemplate(property: TSESTree.Property, source: string, filename: string): Template | undefined {
  if (property.key.type !== 'Identifier') return undefined;
  const { value } = property;
  const isString = value.type === 'Literal' && typeof value.value === 'string';

  if (property.key.name === 'template' && (isString || value.type === 'TemplateLiteral')) {
    const start = value.range[0] + 1;
    return { text: source.slice(start, value.range[1] - 1), filename: `${filename}.inline-template.html`, start };
  }
  if (property.key.name === 'templateUrl' && isString) {
    const path = resolve(dirname(filename), value.value as string);
    try {
      return { text: readFileSync(path, 'utf-8'), filename: path };
    } catch {
      return undefined;
    }
  }
  return undefined;
}

interface FileState {
  filename: string;
  /** Enabled template rules of the file with their options, as ESLint rule entries. */
  rules: Map<string, Linter.RuleEntry>;
  /** Messages per rule id, per template. */
  results: Map<string, Map<string, Linter.LintMessage[]>>;
  walked: boolean;
}

/**
 * Rules and options enabled for the file being linted; templates are linted once with all of them.
 * oxlint calls `create()` for every rule of a file before the AST walk, so the first `create()` after a walk starts
 * a new file. A new filename or a repeated rule also starts one, for a file that stopped before its walk.
 */
let file: FileState = { filename: '', rules: new Map(), results: new Map(), walked: false };

function enable(filename: string, rule: string, options: unknown[]): void {
  const key = `${PLUGIN}/${rule}`;
  if (file.walked || file.filename !== filename || file.rules.has(key)) {
    file = { filename, rules: new Map(), results: new Map(), walked: false };
  }
  file.rules.set(key, ['error', ...options] as Linter.RuleEntry);
}

function lintTemplate(rule: string, template: Template): Linter.LintMessage[] {
  const key = `${template.filename}:${template.start ?? -1}`;
  let byRule = file.results.get(key);
  if (!byRule) {
    const config: Linter.Config = {
      files: ['**/*.html'],
      languageOptions: { parser: templateParser },
      linterOptions: { reportUnusedDisableDirectives: 'off' },
      plugins: { [PLUGIN]: templatePlugin },
      rules: Object.fromEntries(file.rules),
    };
    byRule = new Map();
    for (const message of linter.verify(template.text, [config], { filename: template.filename })) {
      if (message.fatal || !message.ruleId) continue;
      const list = byRule.get(message.ruleId) ?? [];
      list.push(message);
      byRule.set(message.ruleId, list);
    }
    file.results.set(key, byRule);
  }
  return byRule.get(`${PLUGIN}/${rule}`) ?? [];
}

/** 0-based offset of a 1-based line/column in `text`. */
function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    offset = text.indexOf('\n', offset) + 1;
  }
  return offset + column - 1;
}

function wrap(name: string, original: Rule.RuleModule): Rule.RuleModule {
  return {
    meta: original.meta,
    create(context) {
      const { sourceCode } = context;
      enable(context.filename, name, context.options);
      const shift =
        (start: number) =>
        ({ range, text }: Rule.Fix) =>
        (fixer: Rule.RuleFixer) =>
          fixer.replaceTextRange([start + range[0], start + range[1]], text);

      return {
        Program() {
          file.walked = true;
        },
        'CallExpression[callee.name="Component"] > ObjectExpression > Property'(node: Rule.Node) {
          const property = node as unknown as TSESTree.Property;
          const template = componentTemplate(property, sourceCode.text, context.filename);
          if (!template) return;

          for (const message of lintTemplate(name, template)) {
            const { start } = template;
            if (start === undefined) {
              const where = `${property.value.type === 'Literal' ? property.value.value : ''}:${message.line}:${message.column}`;
              context.report({
                node: property.value as unknown as Rule.Node,
                message: `${message.message} (${where})`,
              });
              continue;
            }
            const at = (line: number, column: number) =>
              sourceCode.getLocFromIndex(start + offsetOf(template.text, line, column));
            context.report({
              loc: {
                start: at(message.line, message.column),
                end: at(message.endLine ?? message.line, message.endColumn ?? message.column),
              },
              message: message.message,
              fix: message.fix ? shift(start)(message.fix) : null,
              suggest: message.suggestions?.map((s) => ({ desc: s.desc, fix: shift(start)(s.fix) })),
            });
          }
        },
      };
    },
  };
}

const plugin: { meta: { name: string }; rules: Record<string, Rule.RuleModule> } = {
  meta: { name: PLUGIN },
  rules: Object.fromEntries(Object.entries(templatePlugin.rules).map(([name, rule]) => [name, wrap(name, rule)])),
};

export default plugin;
