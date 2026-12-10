module.exports = {
  root: true,
  env: { browser: true, es2022: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended-type-checked',
    'plugin:react-hooks/recommended',
    'plugin:jsx-a11y/recommended',
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: ['./tsconfig.app.json', './tsconfig.node.json'],
    tsconfigRootDir: __dirname,
  },
  plugins: ['react-refresh'],
  ignorePatterns: ['dist', 'public', 'node_modules', '.eslintrc.cjs', 'postcss.config.js'],
  rules: {
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    '@typescript-eslint/consistent-type-imports': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    // Keeps the single-accent rule enforceable: colours come from tokens only.
    'no-restricted-syntax': [
      'error',
      {
        selector: 'Literal[value=/(?:#[0-9a-fA-F]{3,8}\\b|\\brgba?\\()/]',
        message:
          'Use a design token from tailwind.config.ts instead of a raw colour. New colours belong in src/styles/tokens.css.',
      },
      {
        selector: 'Literal[value=/\\brounded-(?:lg|xl|2xl|3xl)\\b/]',
        message: 'Radius is capped at 6px — use rounded-md.',
      },
      {
        selector: 'Literal[value=/\\bshadow-(?!popover\\b|none\\b)[a-z]/]',
        message: 'The only shadow in the system is shadow-popover.',
      },
    ],
  },
  overrides: [
    {
      files: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/test/**/*', 'src/mocks/**/*'],
      rules: { 'no-restricted-syntax': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
    },
  ],
};
