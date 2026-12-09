import { Lightbulb } from "lucide-react";

import { Callout } from "@/components/mdx/Callout";
import { CodeBlock } from "@/components/mdx/CodeBlock";
import { Mermaid } from "@/components/mdx/Mermaid";

/**
 * The MDX preview is a server action that returns rendered content. React can only send client
 * components that the current route already knows about, so this hidden block registers the ones
 * the renderer uses (code block, diagram, icons) on every admin page. It renders nothing visible.
 */
export function PreviewClientRefs() {
  return (
    <div hidden aria-hidden>
      <Callout type="tip">
        <Lightbulb size={1} />
      </Callout>
      <CodeBlock />
      <Mermaid chart="" />
    </div>
  );
}
