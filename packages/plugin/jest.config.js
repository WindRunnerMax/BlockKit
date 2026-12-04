module.exports = {
  moduleFileExtensions: ["js", "ts", "jsx", "tsx"],
  moduleDirectories: ["node_modules", "src", "test"],
  moduleNameMapper: {
    "\\.(css|less|scss|sass)$": "<rootDir>/test/config/styles.ts",
    // 直接映射到源码, 避免依赖 dist 构建产物
    "^@block-kit/core$": "<rootDir>/../core/src",
    "^@block-kit/delta$": "<rootDir>/../delta/src",
    "^@block-kit/react$": "<rootDir>/../react/src",
    "^@block-kit/utils$": "<rootDir>/../utils/src",
    "^@block-kit/utils/dist/es/(.*)$": "<rootDir>/../utils/src/$1",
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
  transformIgnorePatterns: ["/node_modules/"],
  collectCoverage: false,
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/test/**/*.test.ts", "<rootDir>/test/**/*.test.tsx"],
};
