/**
 * Remark plugins for content MDX.
 *
 * Content comes from the database and is edited in the admin console, so it is treated as
 * data, never as code: `import`/`export`, `{expressions}` and unknown components are rejected.
 * Only the components in ALLOWED_COMPONENTS may be used, and only with plain string attributes.
 */

type Node = {
  type: string;
  name?: string | null;
  lang?: string | null;
  value?: string;
  attributes?: Array<{ type: string; name?: string; value?: unknown }>;
  children?: Node[];
  position?: { start?: { line?: number } };
};

export const ALLOWED_COMPONENTS = new Set(["Callout", "Sheet", "Card", "Mermaid"]);

export class UnsafeMdxError extends Error {}

function walk(node: Node, visit: (node: Node, parent: Node | null, index: number) => void, parent: Node | null = null, index = 0) {
  visit(node, parent, index);
  node.children?.forEach((child, i) => walk(child, visit, node, i));
}

function line(node: Node) {
  return node.position?.start?.line ? ` (line ${node.position.start.line})` : "";
}

/** Rejects anything in MDX that could run code or render unknown components. */
export function remarkSafeMdx() {
  return (tree: Node) => {
    walk(tree, (node) => {
      switch (node.type) {
        case "mdxjsEsm":
          throw new UnsafeMdxError(`import/export is not allowed in content${line(node)}`);
        case "mdxFlowExpression":
        case "mdxTextExpression":
          throw new UnsafeMdxError(`{expressions} are not allowed in content${line(node)}`);
        case "mdxJsxFlowElement":
        case "mdxJsxTextElement": {
          if (!node.name || !ALLOWED_COMPONENTS.has(node.name)) {
            throw new UnsafeMdxError(
              `<${node.name ?? "fragment"}> is not allowed${line(node)}. Use: ${[...ALLOWED_COMPONENTS].join(", ")}`,
            );
          }
          for (const attr of node.attributes ?? []) {
            if (attr.type !== "mdxJsxAttribute" || (attr.value !== null && typeof attr.value !== "string")) {
              throw new UnsafeMdxError(`<${node.name}> attributes must be plain strings${line(node)}`);
            }
          }
          break;
        }
      }
    });
  };
}

/** Turns ```mermaid code blocks into <Mermaid chart="..."/> so they render as diagrams. */
export function remarkMermaid() {
  return (tree: Node) => {
    walk(tree, (node, parent, index) => {
      if (node.type === "code" && node.lang === "mermaid" && parent?.children) {
        parent.children[index] = {
          type: "mdxJsxFlowElement",
          name: "Mermaid",
          attributes: [{ type: "mdxJsxAttribute", name: "chart", value: node.value ?? "" }],
          children: [],
        };
      }
    });
  };
}
