/** @type {import("jest").Config} */
const config = {
  preset: "ts-jest",
  transform: {
    "^.+\\.[cm]?[jt]sx?$": "<rootDir>/test/transformers/import-meta-env.cjs",
    "^.+\\.png$": "<rootDir>/test/transformers/asset-file.cjs",
  },
  transformIgnorePatterns: [
    "node_modules/.pnpm/(?!(?:htmlparser2|domhandler|domutils|domelementtype|dom-serializer|entities|@dtrippers\\+mollulog-sdk|openid-client|oauth4webapi|jose)@)",
    "node_modules/(?!\\.pnpm/|htmlparser2/|domhandler/|domutils/|domelementtype/|dom-serializer/|entities/|@dtrippers/mollulog-sdk/|openid-client/|oauth4webapi/|jose/)",
  ],
  moduleNameMapper: {
    "^~/(.*)$": "<rootDir>/app/$1",
  },
  testPathIgnorePatterns: [
    "\\.slow\\.test\\.ts$",
    "<rootDir>/scripts/local-dev.test.mjs",
    "<rootDir>/scripts/student-state-migration.test.mjs",
  ],
};

export default config;
