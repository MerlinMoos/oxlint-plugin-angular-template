# oxlint-plugin-angular-template

Run the rules of [`@angular-eslint/eslint-plugin-template`](https://github.com/angular-eslint/angular-eslint) in
[oxlint](https://oxc.rs/docs/guide/usage/linter).

oxlint can neither load custom parsers or processors nor lint `.html` files, which the Angular template rules need.
This [JS plugin](https://oxc.rs/docs/guide/usage/linter/js-plugins) registers every template rule under its original
name (`@angular-eslint/template/<rule>`). For each `@Component()` it lints the inline `template` or the `templateUrl`
file with ESLint's `Linter` and `@angular-eslint/template-parser`, and reports the problems in the `.ts` file.

- **Inline templates** get exact positions, fixes and suggestions.
- **`templateUrl` files** are reported on the `templateUrl` value with the position in the HTML file, e.g.
  `Type for <button> is missing (./app.component.html:2:3)`. They cannot be auto-fixed.

## Install

```sh
pnpm add -D oxlint-plugin-angular-template oxlint eslint @angular-eslint/eslint-plugin-template @angular-eslint/template-parser
```

`eslint` and the `@angular-eslint` packages are peer dependencies, so you control which rule versions run.

## Usage

Load the plugin and enable rules with their original names. Options are passed through unchanged.

```json
{
  "jsPlugins": ["oxlint-plugin-angular-template"],
  "rules": {
    "@angular-eslint/template/button-has-type": "error",
    "@angular-eslint/template/prefer-control-flow": "error",
    "@angular-eslint/template/i18n": ["error", { "checkId": false }]
  }
}
```

### Recommended config

`configs/recommended.json` mirrors angular-eslint's `templateRecommended` + `templateAccessibility` configs and loads
the plugin for you:

```json
{
  "extends": ["./node_modules/oxlint-plugin-angular-template/configs/recommended.json"]
}
```

## How it works

1. The plugin visits every property of an object passed to `@Component()`.
2. For `template` it takes the string or template literal; for `templateUrl` it reads the referenced file.
3. It lints that template once with all template rules enabled for the file, using ESLint's `Linter` and
   `@angular-eslint/template-parser`, and each rule reports its own messages.
4. Messages, fixes and suggestions of inline templates are shifted to their offset in the `.ts` file.

`eslint-disable` comments in templates work as in ESLint. Unused ones are not reported, because rules that do not run
in this plugin (for example `no-restricted-syntax`) look unused.

## Development

```sh
pnpm install
pnpm test       # unit tests + oxlint end-to-end tests against test/fixtures
pnpm typecheck
pnpm lint
pnpm build
```

## Release

Releases are published to npm by `.github/workflows/publish.yml` when a GitHub release is published, using
[npm trusted publishing](https://docs.npmjs.com/trusted-publishers) with provenance.

```sh
npm version <patch|minor|major>   # bumps package.json and creates the tag vX.Y.Z
git push --follow-tags
gh release create vX.Y.Z --generate-notes
```

The release tag must match the `package.json` version.

## License

MIT
