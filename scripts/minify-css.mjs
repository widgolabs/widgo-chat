// Minifies dist/styles.css in place after tsdown copies it. src/styles.css stays readable.
import { readFileSync, writeFileSync } from "node:fs";
import { transform } from "esbuild";

const file = "dist/styles.css";
const source = readFileSync(file, "utf8");

// esbuild, not lightningcss: lightningcss stores numbers as f32 and rewrites
// --widgo-z: 2147483000 to 2147480000. "esnext" means nothing is downleveled.
const { code, warnings } = await transform(source, {
  loader: "css",
  minify: true,
  target: "esnext",
});
for (const w of warnings) console.warn(`${file}: ${w.text}`);

// Fail the build if minification ever rewrites what the widget depends on.
const required = [
  /light-dark\(/,
  /color-mix\(/,
  /:has\(/,
  /field-sizing:content/,
  /:dir\(rtl\)/,
  /--widgo-z:\s*2147483000\b/,
];
for (const feature of required) {
  if (!feature.test(code)) throw new Error(`minified ${file} lost ${feature}`);
}
writeFileSync(file, code);
console.log(`${file}: ${source.length} B -> ${code.length} B`);
