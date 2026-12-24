import assert from "node:assert/strict";
import { test } from "node:test";
import { Validator } from "@seriousme/openapi-schema-validator";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { samplesFor } from "../samples.mjs";
import { resolve, spec } from "../spec.mjs";

const operations = Object.entries(spec.paths).map(([path, { get }]) => ({ path, ...get }));

/** The schema with nothing left out: a field the description does not have is an error. */
function closed(given) {
  const { description, example, ...schema } = resolve(given);
  if (schema.properties) {
    schema.properties = Object.fromEntries(Object.entries(schema.properties).map(([name, s]) => [name, closed(s)]));
    schema.additionalProperties ??= false;
  }
  for (const key of ["items", "propertyNames", "additionalProperties"]) {
    if (typeof schema[key] === "object") schema[key] = closed(schema[key]);
  }
  return schema;
}

test("openapi.yaml is a valid OpenAPI 3.1 description", async () => {
  const { valid, errors } = await new Validator().validate(structuredClone(spec));
  assert.ok(valid, JSON.stringify(errors, null, 2));
});

test("every example matches its schema", () => {
  const ajv = addFormats(new Ajv({ allErrors: true, strict: false }));
  for (const { operationId, responses } of operations) {
    for (const [status, response] of Object.entries(responses)) {
      const { schema, example } = resolve(response).content["application/json"];
      assert.ok(ajv.validate(closed(schema), example), `${operationId} ${status}: ${ajv.errorsText()}`);
    }
  }
});

test("everything has a description", () => {
  const check = (schema, where) => {
    const { properties = {}, items } = resolve(schema);
    if (items) check(items, where);
    for (const [name, field] of Object.entries(properties)) {
      assert.ok(resolve(field).description, `${where}.${name}`);
      check(field, `${where}.${name}`);
    }
  };
  for (const { operationId, description, parameters = [], responses } of operations) {
    assert.ok(description, operationId);
    for (const p of parameters.map(resolve)) assert.ok(p.description, `${operationId}, ${p.name}`);
    check(responses[200].content["application/json"].schema, operationId);
  }
});

test("the cURL samples call endpoints and parameters that exist", () => {
  for (const { operationId, path, parameters = [] } of operations) {
    const { curl } = samplesFor(operationId, "");
    const [, called] = /^curl (?:-G )?(\S*)/.exec(curl);
    const pattern = path === "/" ? "" : path.replace(/\{\w+\}/, "\\d+");
    assert.match(called, new RegExp(`^${pattern}$`), operationId);
    const names = parameters.map(p => resolve(p).name);
    for (const [, name] of curl.matchAll(/-d (\w+)=/g)) assert.ok(names.includes(name), `${operationId}: ${name}`);
  }
});
