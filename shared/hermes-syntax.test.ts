import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.[cm]?tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [full] : [];
  });
}

function hermesHazardsIn(file: string): string[] {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ES2022, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    // A top-level key makes esbuild emit from[key2], bypassing Paseo's exact from[key] getter rewrite.
    const shadowsInteropKey = ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) &&
      node.name.text === "key" && ts.isVariableStatement(node.parent.parent) && node.parent.parent.parent === sf;
    if (shadowsInteropKey || ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      found.push(`${path.relative(root, file)}:${line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

describe("Hermes compatibility", () => {
  // Hermes (React Native) has no `class` syntax, and Paseo compiles plugin client
  // bundles for es2020, so `class` would reach it. server/ runs in Node and may use it.
  it("keeps classes and module-level key bindings out of the Hermes bundle", () => {
    const files = [
      ...sourceFiles(path.join(root, "client")),
      ...sourceFiles(path.join(root, "shared")),
      path.join(root, "index.client.tsx"),
    ];
    expect(files.flatMap(hermesHazardsIn)).toEqual([]);
  }, 30_000); // Parsing every file takes ~5 s under a full parallel run, past vitest's 5 s default.
});
