const globals = require("globals");

module.exports = [
  {
    files: ["src/**/*.js", "tests/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {},
  },
  { ignores: ["uploads/**", "coverage/**", "node_modules/**"] },
];
