import ts from "typescript-eslint";
export default [
  {
    ignores: [
      "**/.next/**",
      "**/next-env.d.ts",
      "**/dist/**",
      "**/generated/**",
    ],
  },
  ...ts.configs.recommended,
];
