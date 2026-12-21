import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Berkas vendor (disalin apa adanya dari Laravel untuk gif.js worker).
    "public/js/**",
    // Aset vendor MediaPipe (WASM & model) yang disalin apa adanya.
    "public/mediapipe/**",
    "public/models/**",
  ]),
]);

export default eslintConfig;
