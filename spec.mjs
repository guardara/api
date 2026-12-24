import { readFileSync } from "node:fs";
import { parse } from "yaml";

export const source = readFileSync(new URL("openapi.yaml", import.meta.url), "utf8");
export const spec = parse(source);

/** Follows a schema's references, and keeps what is written next to one. */
export function resolve({ $ref, ...schema }) {
  if ($ref) return { ...resolve($ref.slice(2).split("/").reduce((at, key) => at[key], spec)), ...schema };
  if (!schema.allOf) return schema;
  const parts = schema.allOf.map(resolve);
  const merged = Object.assign({}, ...parts);
  if (schema.description) merged.description = schema.description;
  if (parts.some(p => p.properties)) {
    merged.properties = Object.assign({}, ...parts.map(p => p.properties));
    merged.required = parts.flatMap(p => p.required ?? []);
  }
  return merged;
}
