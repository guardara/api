// Prints the API's record types for an SDK, from openapi.yaml:
//
//   node tools/types.mjs python      > ../guardara-python/src/guardara/models.py
//   node tools/types.mjs typescript  > ../guardara-js/src/models.d.ts
//   node tools/types.mjs go | gofmt  > ../guardara-go/models.go
//
// Run it for all three after a change to a schema or a parameter.
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const doc = parse(readFileSync(new URL("../openapi.yaml", import.meta.url), "utf8"));
const schemas = doc.components.schemas;
const SOURCE = "Generated from openapi.yaml in https://github.com/guardara/api (tools/types.mjs). Do not edit.";
/** Schemas the SDKs handle themselves. */
const INTERNAL = new Set(["Error", "NextCursor"]);

const refName = s => (s.$ref ? s.$ref.split("/").pop() : undefined);
const nullable = s => (Array.isArray(s.type) && s.type.includes("null")) || (refName(s) ? nullable(schemas[refName(s)]) : false);
/** A field's schema: `allOf: [{ $ref }]` only adds a description to the reference. */
const target = s => (s.allOf?.length === 1 ? s.allOf[0] : s);
const baseType = s => (Array.isArray(s.type) ? s.type.find(t => t !== "null") : s.type);
const isEnum = s => Array.isArray(s.enum) && baseType(s) === "string";
const values = s => s.enum.filter(v => v !== null);

/** Every named record: its fields, and the record it extends. */
function records() {
  return Object.entries(schemas)
    .filter(([name]) => !INTERNAL.has(name))
    .map(([name, s]) => {
      if (isEnum(s)) return { name, values: values(s), description: s.description };
      if (s.additionalProperties && !s.properties) return { name, map: s, description: s.description };
      const parts = s.allOf ?? [s];
      const own = parts.find(p => p.properties);
      return {
        name,
        description: s.description,
        extends: parts.map(refName).find(Boolean),
        fields: Object.entries(own.properties).map(([key, f]) => ({
          key, schema: target(f), required: own.required?.includes(key) ?? false,
          description: f.description ?? schemas[refName(target(f))]?.description ?? "",
        })),
      };
    });
}

/** The query filters of each list, without the paging parameters the SDKs handle. */
function filters() {
  const out = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    const op = item.get;
    const params = (op.parameters ?? [])
      .map(p => (p.$ref ? doc.components.parameters[refName(p)] : p))
      .filter(p => p.in === "query" && !["after", "limit", "format"].includes(p.name));
    if (params.length) out.push({ path, name: `${op.operationId.replace(/^list/, "")}Filter`, params });
  }
  return out;
}

const wrap = (text, width, prefix) => {
  const lines = []; let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && prefix.length + line.length + 1 + word.length > width) { lines.push(prefix + line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(prefix + line);
  return lines.join("\n");
};

// ---- TypeScript ----------------------------------------------------------------------------
function typescript() {
  const type = s => {
    if (refName(s)) return refName(s) + (nullable(s) ? " | null" : "");
    const n = nullable(s) ? " | null" : "";
    if (isEnum(s)) return values(s).map(v => JSON.stringify(v)).join(" | ") + n;
    const t = baseType(s);
    if (t === "array") { const inner = type(s.items); return `${/[ |]/.test(inner) ? `(${inner})` : inner}[]${n}`; }
    if (t === "object") return `Record<string, ${type(s.additionalProperties)}>${n}`;
    return { string: "string", integer: "number", number: "number", boolean: "boolean" }[t] + n;
  };
  const comment = (text, indent) => {
    if (!text) return "";
    const one = `${indent}/** ${text} */`;
    return one.length <= 110 ? `${one}\n` : `${indent}/**\n${wrap(text, 108, `${indent} * `)}\n${indent} */\n`;
  };
  const out = [`// ${SOURCE}\n`];
  for (const r of records()) {
    if (r.values) out.push(`${comment(r.description, "")}export type ${r.name} = ${r.values.map(v => JSON.stringify(v)).join(" | ")};\n`);
    else if (r.map) out.push(`${comment(r.description, "")}export type ${r.name} = Partial<Record<${refName(r.map.propertyNames)}, ${type(r.map.additionalProperties)}>>;\n`);
    else out.push(`${comment(r.description, "")}export interface ${r.name}${r.extends ? ` extends ${r.extends}` : ""} {\n${r.fields.map(f => `${comment(f.description, "  ")}  ${f.key}${f.required ? "" : "?"}: ${type(f.schema)};\n`).join("")}}\n`);
  }
  for (const f of filters()) {
    out.push(`/** Filters for \`${f.path}\`. */\nexport interface ${f.name} {\n${f.params.map(p => {
      const s = target(p.schema);
      const bool = isEnum(s) && values(s).join() === "true,false";
      const t = bool ? "boolean" : s.format === "date-time" ? "string | Date" : type(s);
      return `${comment(p.description, "  ")}  ${p.name}?: ${t};\n`;
    }).join("")}}\n`);
  }
  return out.join("\n");
}

// ---- Python --------------------------------------------------------------------------------
function python() {
  const type = s => {
    const n = nullable(s) ? " | None" : "";
    if (refName(s)) return refName(s) + n;
    if (isEnum(s)) return `Literal[${values(s).map(v => JSON.stringify(v)).join(", ")}]${n}`;
    const t = baseType(s);
    if (t === "array") return `list[${type(s.items)}]${n}`;
    if (t === "object") return `dict[str, ${type(s.additionalProperties)}]${n}`;
    return { string: "str", integer: "int", number: "float", boolean: "bool" }[t] + n;
  };
  const doc_ = (text, indent) => {
    if (!text) return "";
    text = text.replace(/\bNull\b/g, "None").replace(/\bnull\b/g, "None");
    const one = `${indent}"""${text}"""`;
    return one.length <= 100 ? `${one}\n` : `${indent}"""${wrap(text, 94, indent).slice(indent.length)}"""\n`;
  };
  const recs = records(); const done = new Set(); const ordered = [];
  // A class is written after the ones it uses.
  const visit = r => {
    if (!r || done.has(r.name)) return; done.add(r.name);
    const uses = JSON.stringify(r.fields?.map(f => f.schema) ?? r.map ?? "").match(/schemas\/\w+/g) ?? [];
    for (const u of [...(r.extends ? [`schemas/${r.extends}`] : []), ...uses]) visit(recs.find(x => x.name === u.slice(8)));
    ordered.push(r);
  };
  recs.forEach(visit);
  const simple = ordered.filter(r => r.values || r.map), classes = ordered.filter(r => r.fields);
  const literal = (name, vals) => {
    const one = `${name} = Literal[${vals.map(v => JSON.stringify(v)).join(", ")}]`;
    return one;
  };
  let out = `# ${SOURCE}\n"""The records the API returns, as typed dictionaries."""\n\nfrom typing import Literal, NotRequired, TypedDict\n\n`;
  out += simple.map(r => (r.values ? literal(r.name, r.values) : `${r.name} = dict[${refName(r.map.propertyNames)}, ${type(r.map.additionalProperties)}]`) + "\n" + doc_(r.description, "")).join("") + "\n";
  for (const r of classes) {
    out += `\nclass ${r.name}(${r.extends ?? "TypedDict"}):\n${doc_(r.description, "    ")}\n`;
    out += r.fields.map(f => {
      const t = f.required ? type(f.schema) : `NotRequired[${type(f.schema)}]`;
      let line = `    ${f.key}: ${t}`;
      if (line.length > 100) line = line.replace("Literal[", "Literal[\n        ").replace(/\]( \| None)?(\])?$/, (_, n = "", c = "") => `,\n    ]${n}${c}`);
      if (line.split("\n").some(l => l.length > 100)) line = line.replace(/\n {8}(.+),\n/, (_, v) => `\n${v.split(", ").map(x => `        ${x},`).join("\n")}\n`);
      return `${line}\n${doc_(f.description, "    ")}`;
    }).join("") + "\n";
  }
  return out.trimEnd() + "\n";
}

// ---- Go ------------------------------------------------------------------------------------
function go() {
  const INITIALISMS = new Set(["id", "url", "cve", "epss", "sha", "ip", "os", "purl"]);
  const goName = key => key.replace(/([a-z])([A-Z])/g, "$1_$2").split("_")
    .map(w => (INITIALISMS.has(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join("");
  const scalar = (key, s) => {
    if (s.format === "date-time") return "time.Time";
    return { string: "string", integer: /(^id$|_id$|Id$)/.test(key) && baseType(s) === "integer" ? "int64" : "int", number: "float64", boolean: "bool" }[baseType(s)];
  };
  const type = (key, s, required = true) => {
    const name = refName(s);
    if (name) {
      const r = schemas[name];
      if (isEnum(r)) return name;
      if (r.additionalProperties && !r.properties) return name;
      return (nullable(s) || !required ? "*" : "") + typeName(name);
    }
    const t = baseType(s);
    if (t === "array") return `[]${type(key, s.items)}`;
    if (t === "object") return `map[string]${type(key, s.additionalProperties)}`;
    if (nullable(s)) return `*${isEnum(s) && values(s).join() === schemas.Severity.enum.join() ? "Severity" : scalar(key, s)}`;
    return (!required && s.format === "date-time" ? "*" : "") + scalar(key, s);
  };
  const goText = text => text.replace(/`/g, "").replace(/\bNull\b/g, "Nil").replace(/\bnull\b/g, "nil");
  const comment = (text, indent) => (text ? wrap(goText(text), 98, `${indent}// `) + "\n" : "");
  const typeName = name => name.replace(/Sbom/g, "SBOM");
  const oneOf = s => (isEnum(s) && !refName(s) ? ` One of ${values(s).filter(Boolean).join(", ")}.` : "");
  const lead = (name, text) => comment(`${typeName(name)} is ${text[0].toLowerCase()}${text.slice(1)}`, "");
  let out = `// Code generated from openapi.yaml in https://github.com/guardara/api (tools/types.mjs). DO NOT EDIT.\n\npackage guardara\n\nimport "time"\n`;
  for (const r of records()) {
    if (r.values) out += `\n${lead(r.name, r.description)}type ${r.name} string\n\nconst (\n${r.values.map(v => `\t${r.name}${goName(v)} ${r.name} = ${JSON.stringify(v)}`).join("\n")}\n)\n`;
    else if (r.map) out += `\n${lead(r.name, r.description)}type ${r.name} map[${refName(r.map.propertyNames)}]${type("", r.map.additionalProperties)}\n`;
    else out += `\n${lead(r.name, r.description)}type ${typeName(r.name)} struct {\n${r.extends ? `\t${typeName(r.extends)}\n` : ""}${r.fields.map(f => `${comment(f.description + (nullable(f.schema) && /One of/.test(oneOf(f.schema)) ? "" : oneOf(f.schema)), "\t")}\t${goName(f.key)} ${type(f.key, f.schema, f.required)} \`json:"${f.key}${f.required ? "" : ",omitempty"}"\`\n`).join("")}}\n`;
  }
  for (const f of filters()) {
    out += `\n${comment(`${typeName(f.name)} narrows ${f.path}. A field left at its zero value is not sent.`, "")}type ${typeName(f.name)} struct {\n${f.params.map(p => {
      const s = target(p.schema);
      const bool = isEnum(s) && values(s).join() === "true,false";
      // 0 and false are values of their own here, so these are pointers: see Ptr.
      const t = bool ? "*bool" : p.name === "min_risk" ? "*int" : refName(s) ?? scalar(p.name, s);
      return `${comment(p.description + (bool ? "" : oneOf(s)), "\t")}\t${goName(p.name)} ${t}\n`;
    }).join("")}}\n`;
  }
  return out;
}

const print = { typescript, python, go }[process.argv[2]];
if (!print) { console.error("usage: node tools/types.mjs typescript|python|go"); process.exit(2); }
process.stdout.write(print());
