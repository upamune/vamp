import { parseSync, Visitor } from "vite";
import { expect, test } from "vitest";

const nativeControls = new Set([
  "button",
  "input",
  "textarea",
  "select",
  "option",
  "optgroup",
  "datalist",
  "details",
  "summary",
  "dialog",
  "meter",
  "progress",
]);

const nativeDialogs = new Set(["confirm", "alert", "prompt"]);

test("dashboard controls, tooltips and dialogs use shared components", () => {
  const sources = import.meta.glob<string>("./**/*.{ts,tsx}", {
    eager: true,
    query: "?raw",
    import: "default",
  });
  expect(sources).toHaveProperty(["./main.tsx"]);
  expect(sources).toHaveProperty(["./components/ui/textarea.tsx"]);
  const violations: string[] = [];
  for (const [file, source] of Object.entries(sources)) {
    const { program, errors } = parseSync(file, source);
    expect(errors, file).toEqual([]);
    function report(start: number, what: string) {
      const line = source.slice(0, start).split("\n").length;
      violations.push(`${file}:${line} ${what}`);
    }
    new Visitor({
      JSXOpeningElement({ name, attributes, start }) {
        if (name.type !== "JSXIdentifier" || !/^[a-z]/.test(name.name)) return;
        if (nativeControls.has(name.name)) report(start, `<${name.name}> — use components/ui`);
        for (const attr of attributes) {
          if (
            attr.type === "JSXAttribute" &&
            attr.name.type === "JSXIdentifier" &&
            attr.name.name === "title"
          ) {
            report(attr.start, "title — use Tooltip");
          }
        }
      },
      CallExpression({ callee, start }) {
        let name: string | undefined;
        if (callee.type === "Identifier") {
          name = callee.name;
        } else if (
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          ["window", "globalThis"].includes(callee.object.name)
        ) {
          const { property, computed } = callee;
          if (!computed && property.type === "Identifier") name = property.name;
          if (property.type === "Literal" && typeof property.value === "string")
            name = property.value;
        }
        if (name && nativeDialogs.has(name)) report(start, `${name}() — use a shared dialog`);
      },
    }).visit(program);
  }
  expect(violations).toEqual([]);
});
