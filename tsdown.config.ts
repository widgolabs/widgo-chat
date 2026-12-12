import { defineConfig } from "tsdown";

const clientEntries = new Set(["index", "markdown/index"]);

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "adapters/index": "src/adapters/index.ts",
    "markdown/index": "src/markdown/index.tsx",
  },
  format: "esm",
  platform: "neutral",
  dts: true,
  deps: { neverBundle: ["react", "react-dom", "react/jsx-runtime"] },
  copy: [{ from: "src/styles.css", to: "dist" }],
  outputOptions: {
    banner: (chunk) => (chunk.isEntry && clientEntries.has(chunk.name) ? '"use client";' : ""),
  },
});
