import { writeFile } from "node:fs/promises";
import * as z from "zod";
import { contractSchemas } from "../src/registry.js";

type JsonSchema = Record<string, unknown> & {
  $schema?: string;
  $defs?: Record<string, JsonSchema>;
  $ref?: string;
};

// Pydantic types format date/uuid itself and rejects a pattern next to them
function dropFormatPatterns(node: unknown): void {
  if (Array.isArray(node)) return node.forEach(dropFormatPatterns);
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  if (typeof obj.format === "string") delete obj.pattern;
  Object.values(obj).forEach(dropFormatPatterns);
}

// One bundle with every schema under $defs; datamodel-codegen turns it into Pydantic models
const defs: Record<string, JsonSchema> = {};
for (const [name, schema] of Object.entries(contractSchemas)) {
  const {
    $schema: _,
    $defs = {},
    ...root
  } = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    io: "input",
  }) as JsonSchema;
  Object.assign(defs, $defs);
  // A schema with a meta id comes back as a $ref to itself; its body is already in $defs
  if (root.$ref !== `#/$defs/${name}`) defs[name] = { ...root, title: name };
}

dropFormatPatterns(defs);
const bundle = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "DiagnosisContract",
  $defs: defs,
};
await writeFile(
  new URL("../schema/diagnosis-contract.json", import.meta.url),
  JSON.stringify(bundle, null, 2) + "\n",
);
