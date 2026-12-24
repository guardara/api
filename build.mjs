/** Builds the API reference from openapi.yaml, samples.mjs and overview.md into dist/. */
import { readFileSync } from "node:fs";
import { samplesFor } from "./samples.mjs";
import { API, build, code, escape, heading, inline, languages, markdown, slug } from "./site.mjs";
import { resolve, source, spec } from "./spec.mjs";

const server = spec.servers[0].url;
const base = new URL(server).pathname;

const types = schema => [schema.type].flat().filter(t => t !== "null");
/** The fields inside a value: an object's own, or those of the objects in a list. */
const inside = schema => (schema.items ? inside(resolve(schema.items)) : Object.keys(schema.properties ?? {}).length ? schema : undefined);
const choices = schema => (schema.items ? choices(resolve(schema.items)) : schema.propertyNames ? resolve(schema.propertyNames).enum : schema.enum)?.filter(v => v !== null);

/** A value's type in words, such as "integer or null, 1 to 500". */
function typeOf(schema) {
  const [type] = types(schema);
  const item = schema.items && resolve(schema.items);
  const words = item ? `list of ${types(item)[0]}s`
    : schema.format === "date-time" ? "time"
    : schema.propertyNames ? "object, a count for each"
    : schema.additionalProperties ? "object of strings"
    : type;
  const { minimum, maximum, maxLength } = schema;
  const limits = minimum !== undefined && maximum !== undefined ? `${minimum} to ${maximum}`
    : minimum !== undefined && minimum > 0 ? `${minimum} or more`
    : maxLength ? `up to ${maxLength} characters` : "";
  return [words + ([schema.type].flat().includes("null") ? " or null" : ""), limits, schema.default ? `default ${schema.default}` : ""]
    .filter(Boolean).join(", ");
}

/** One parameter or field, with the fields inside it. */
function field(name, given, { id, note = "", open = false }) {
  const schema = resolve(given);
  const nested = inside(schema);
  const values = choices(schema);
  return `<li class="field" id="${id}"><div class="field-head"><code>${escape(name)}</code> <span class="field-type">${typeOf(schema)}${note}</span><a class="anchor" href="#${id}" aria-label="Link to ${escape(name)}">#</a></div>
${schema.description ? `<p>${inline(schema.description)}</p>` : ""}
${values ? `<ul class="values" aria-label="Values">${values.map(v => `<li><code>${v === "" ? '""' : escape(v)}</code></li>`).join("")}</ul>` : ""}
${nested ? `<details${open ? " open" : ""}><summary>${Object.keys(nested.properties).length} fields</summary>${fields(nested, id)}</details>` : ""}</li>`;
}

const fields = (schema, id) =>
  `<ul class="fields">${Object.entries(schema.properties).map(([name, given]) =>
    field(name, given, {
      id: `${id}.${name}`,
      note: schema.required?.includes(name) ? "" : ", optional",
      open: name === "data" && !id.includes("."), // the records of a list
    })).join("")}</ul>`;

const scopeOf = operation => (operation.security ?? []).flatMap(s => s.apiToken)[0];
const pathOf = tag => `/${slug(tag)}/`;
const operations = Object.entries(spec.paths).map(([path, { get }]) => ({
  ...get, path, address: base + (path === "/" ? "" : path), id: slug(get.summary), tag: get.tags[0], scope: scopeOf(get),
}));

function section(operation) {
  const { id, address, scope, summary, description, responses, operationId } = operation;
  const parameters = (operation.parameters ?? []).map(p => ({ ...resolve(p) }));
  const success = responses[200].content["application/json"];
  const inputs = ["path", "query"].map(where => {
    const some = parameters.filter(p => p.in === where);
    return some.length
      ? `<h3>${where === "path" ? "In the path" : "Query parameters"}</h3><ul class="fields">${some.map(p =>
          field(p.name, { ...resolve(p.schema), description: p.description }, { id: `${id}-${p.name}`, note: p.required ? ", required" : "" })).join("")}</ul>`
      : "";
  });
  const others = Object.entries(responses[200].content).slice(1)
    .map(([type, { schema }]) => `<p>${inline(schema.description)} Its content type is <code>${type}</code>.</p>`).join("");
  const codes = Object.keys(responses).filter(status => status !== "200");
  return `<section class="operation">
<div class="intro">
${heading(2, escape(summary), id)}
<p class="endpoint"><span class="method">GET</span> <span>${address.replace(/\{(\w+)\}/g, "{$1}")}</span></p>
${markdown(description)}
<p class="facts">${scope ? `Needs the <code>${scope}</code> scope.` : "Works with any token."}</p>
</div>
<div class="samples">
${languages(samplesFor(operationId, server))}
${code(JSON.stringify(success.example, null, 2), "json", "Example response").replace('class="code"', 'class="code response"')}
</div>
<div class="details">
${inputs.join("")}
<h3>Response</h3>
${fields(resolve(success.schema), id)}
${others}
<h3>Errors</h3>
<p>Answers ${codes.map(c => `<a href="/#error-${c}"><code>${c}</code></a>`).join(", ").replace(/, (?=[^,]*$)/, " or ")} when it can't.</p>
</div>
</section>`;
}

const link = o => `<a href="${pathOf(o.tag)}#${o.id}">${escape(o.summary)}</a>`;
const table = (head, rows) =>
  `<div class="table" tabindex="0"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr${r.id ? ` id="${r.id}"` : ""}>${r.cells.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

const scopes = [...new Set(operations.map(o => o.scope).filter(Boolean))];
const generated = {
  scopes: table(["Scope", "What it reads"], scopes.map(scope => ({
    cells: [`<code>${scope}</code>`, [...new Set(operations.filter(o => o.scope === scope).map(o => `<a href="${pathOf(o.tag)}">${o.tag}</a>`))].join(", ")],
  }))),
  endpoints: table(["Endpoint", "What it does", "Scope"], operations.map(o => ({
    cells: [`<code>GET ${o.address}</code>`, link(o), o.scope ? `<code>${o.scope}</code>` : "any"],
  }))),
  errors: table(["Status", "Meaning", "Example"], [...new Map(operations.flatMap(o => Object.entries(o.responses).slice(1)))]
    .sort(([a], [b]) => a - b)
    .map(([status, given]) => {
      const { description, content } = resolve(given);
      return { id: `error-${status}`, cells: [`<code>${status}</code>`, inline(description), escape(content["application/json"].example.error)] };
    })),
};

const overview = {
  path: "/",
  title: "Guardara API reference",
  description: spec.info.summary.replace("Read", "Endpoints to read"),
  source: "overview.md",
  body: markdown(readFileSync(new URL("overview.md", import.meta.url), "utf8")).replace(/<!-- (\w+) -->/g, (_, name) => generated[name]),
};

const collections = spec.tags.map(({ name, description }) => ({
  path: pathOf(name),
  title: name,
  description,
  layout: "api",
  source: "openapi.yaml",
  body: `<h1>${name}</h1><p class="lead">${inline(description)}</p>${operations.filter(o => o.tag === name).map(section).join("")}`,
}));

await build(
  {
    name: "API",
    url: API,
    repo: "https://github.com/guardara/api",
    nav: [
      ["Reference", [["Overview", "/"]]],
      ["Endpoints", collections.map(({ title: name, path }) => [name, path])],
    ],
    sub: path => operations.filter(o => pathOf(o.tag) === path).map(o => [o.summary, `#${o.id}`]),
    more: `- [openapi.yaml](${API}/openapi.yaml): The whole API as an OpenAPI 3.1 description. Also as [JSON](${API}/openapi.json).\n`,
  },
  [overview, ...collections],
  { "/openapi.yaml": source, "/openapi.json": `${JSON.stringify(spec, null, 2)}\n` },
);
