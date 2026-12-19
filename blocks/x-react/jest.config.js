module.exports = {
  moduleFileExtensions: ["js", "ts", "jsx", "tsx"],
  moduleDirectories: ["node_modules", "src", "test"],
  moduleNameMapper: {
    "^react$": require.resolve("react"),
    "^react-dom$": require.resolve("react-dom"),
    // 直接映射到源码, 避免依赖 dist 构建产物
    "^@block-kit/core$": "<rootDir>/../../packages/core/src",
    "^@block-kit/delta$": "<rootDir>/../../packages/delta/src",
    "^@block-kit/react$": "<rootDir>/../../packages/react/src",
    "^@block-kit/utils$": "<rootDir>/../../packages/utils/src",
    "^@block-kit/utils/dist/es/(.*)$": "<rootDir>/../../packages/utils/src/$1",
    "^@block-kit/plugin$": "<rootDir>/../../packages/plugin/src",
    "^@block-kit/x-core$": "<rootDir>/../x-core/src",
    "^@block-kit/x-json$": "<rootDir>/../x-json/src",
    "\\.(css|less|scss|sass)$": "<rootDir>/test/config/styles.ts",
  },
  transform: {
    "\\.(js|jsx|ts|tsx)$": [
      "@swc/jest",
      {
        jsc: {
          parser: { syntax: "typescript", jsx: true, decorators: true },
          transform: {
            legacyDecorator: true,
            decoratorMetadata: true,
            react: { runtime: "automatic" },
          },
        },
      },
    ],
  },
  transformIgnorePatterns: ["<rootDir>/node_modules/"],
  collectCoverage: false,
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/test/**/*.test.ts", "<rootDir>/test/**/*.test.tsx"],
  testPathIgnorePatterns: ["<rootDir>/node_modules/"],
};
