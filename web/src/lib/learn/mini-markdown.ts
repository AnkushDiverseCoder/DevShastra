/**
 * A small Markdown subset for practice text that is loaded in the browser (the revision page), where the
 * build-time renderer cannot run: paragraphs, "> " quotes, ``` fences, `code`, **bold**, *italic* and _italic_.
 * It returns a tree, never HTML, so nothing in the text can inject markup. Bold and italic text is parsed again
 * when rendered, so it may hold `code`.
 */
export type Inline = { kind: "text" | "code" | "strong" | "em"; text: string };
export type Block =
  | { kind: "p"; inlines: Inline[] }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "pre"; lang: string; text: string };

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|(?<![\w])_([^_\s][^_]*)_(?![\w])/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push({ kind: "text", text: s.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "code", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "strong", text: m[2] });
    else out.push({ kind: "em", text: m[3] ?? m[4] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ kind: "text", text: s.slice(last) });
  return out;
}

export function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", inlines: parseInline(para.join(" ")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^```(\w*)\s*$/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) body.push(lines[i]);
      blocks.push({ kind: "pre", lang: fence[1] || "text", text: body.join("\n") });
    } else if (line.startsWith(">")) {
      flush();
      const quoted: string[] = [];
      for (; i < lines.length && lines[i].startsWith(">"); i++) quoted.push(lines[i].replace(/^> ?/, ""));
      i--;
      blocks.push({ kind: "quote", blocks: parseBlocks(quoted.join("\n")) });
    } else if (line.trim() === "") flush();
    else para.push(line.trim());
  }
  flush();
  return blocks;
}
