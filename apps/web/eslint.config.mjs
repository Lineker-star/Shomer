import { FlatCompat } from "@eslint/eslintrc";
import base from "../../packages/config/eslint/base.mjs";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  ...base,
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  { ignores: ["next-env.d.ts", "mock-media/**", "test-results/**"] },
];

export default config;
