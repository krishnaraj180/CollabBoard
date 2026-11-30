const reactHooksCompat = {
  rules: {
    "exhaustive-deps": {
      meta: { type: "problem", docs: { description: "Compatibility placeholder for existing disable directives" }, schema: [] },
      create: () => ({}),
    },
  },
};

export default [
  {
    ignores: [".next/**", "node_modules/**"],
  },
  {
    files: ["**/*.{js,jsx,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": reactHooksCompat },
    rules: {},
  },
];
