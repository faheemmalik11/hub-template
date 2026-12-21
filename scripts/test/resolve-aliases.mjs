import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const SOURCE = resolve(fileURLToPath(import.meta.url), "../../../src");
const ENDINGS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function sourceFile(path) {
  const found = ENDINGS.map((ending) => path + ending).find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
  return found ? pathToFileURL(found).href : null;
}

registerHooks({
  resolve(specifier, context, next) {
    let path = null;
    if (specifier.startsWith("@/")) path = resolve(SOURCE, specifier.slice(2));
    else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:"))
      path = fileURLToPath(new URL(specifier, context.parentURL));
    const url = path && sourceFile(path);
    return url ? next(url, context) : next(specifier, context);
  },
});
