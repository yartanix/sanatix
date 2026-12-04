// ESLint 10 (bumped alongside Expo SDK 58, Dec 2026) dropped support for
// .eslintrc.* entirely — flat config is now the only format. This replaces
// the old .eslintrc.json's `{ "extends": "expo" }`.
const expoConfig = require("eslint-config-expo/flat");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "node_modules/*", ".expo/*"],
  },
]);
