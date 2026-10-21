module.exports = {
  preset: "jest-expo",
  testMatch: ["**/__tests__/**/*.test.[jt]s?(x)"],
  setupFilesAfterEnv: [],
  moduleNameMapper: {
    "^react-test-renderer$": require.resolve("react-test-renderer"),
    "^react-test-renderer/(.*)$": require("node:path").join(
      require.resolve("react-test-renderer/package.json"),
      "..",
      "$1",
    ),
    "^@peregrine/types/mobile$": "<rootDir>/../../packages/types/src/mobile.ts",
    "^@peregrine/types$": "<rootDir>/../../packages/types/src/index.ts",
  },
};
