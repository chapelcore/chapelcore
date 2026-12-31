// eslint.config.mjs — ESLint rules for the component library.
// Why: CLAUDE.md coding standards: Vue follows the official style guide, priority A–C
// (eslint-plugin-vue's `recommended` set), over the same strict, type-aware TypeScript rules
// as every other package. B and C rules only warn, so the `lint` script fails on any warning.
// Layout rules are off, because Prettier formats the files, except html-self-closing, which
// Prettier doesn't decide; void elements may be written either way, as Prettier writes `<br />`.
// How it connects: `pnpm lint` runs `eslint --max-warnings 0 .` here; ESLint 10 uses this file
// for this folder. It builds on the root eslint.config.mjs and adds how to read .vue files.
import pluginVue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';
import vueParser from 'vue-eslint-parser';
import root from '../../../../eslint.config.mjs';

const layoutRulesOff = Object.fromEntries(
  Object.entries(pluginVue.rules)
    .filter(([, rule]) => rule.meta.type === 'layout')
    .map(([name]) => [`vue/${name}`, 'off']),
);

export default [
  ...root,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.ts', '**/*.vue'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: ['.vue'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parser: vueParser, parserOptions: { parser: tseslint.parser } },
    // TypeScript already reports unknown names, and knows the DOM's globals.
    rules: { 'no-undef': 'off' },
  },
  { rules: layoutRulesOff },
  {
    files: ['**/*.vue'],
    rules: {
      'vue/html-self-closing': [
        'error',
        { html: { void: 'any', normal: 'always', component: 'always' } },
      ],
    },
  },
];
