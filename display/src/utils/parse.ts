const TAG_LABEL: Record<string, string> = { work: "工作", life: "生活", study: "学习" };
const PRIO_LABEL: Record<string, string> = { high: "高", medium: "中", low: "低" };
const TASK_RE = /^(\s*)- \[(.)\] (.+?)( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?( \| completed:(\d{4}-\d{2}-\d{2}))?\s*$/;

export interface TaskItem {
  id: string;
  done: boolean;
  label: string;
  priority: "high" | "medium" | "low";
  due: string;
  completedAt: string;
  children: TaskItem[];
}

export function parseTasks(md: string): TaskItem[] {
  const tasks: TaskItem[] = [];
  let currentParent: TaskItem | null = null;

  (md || "").split("\n").forEach((line) => {
    const m = line.match(TASK_RE);
    if (!m) return;

    const isChild = m[1].length > 0;
    const id = isChild && currentParent
      ? `${currentParent.id}-${currentParent.children.length + 1}`
      : `t${tasks.length + 1}`;
    const task: TaskItem = {
      id,
      done: m[2] === "x",
      label: m[3].trim(),
      priority: (m[5] as TaskItem["priority"]) || "medium",
      due: m[7] || "",
      completedAt: m[9] || "",
      children: [],
    };

    if (isChild && currentParent) {
      currentParent.children.push(task);
    } else {
      tasks.push(task);
      currentParent = task;
    }
  });

  return tasks;
}

export interface NoteBlock {
  type: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "li" | "oli" | "quote" | "code" | "hr" | "text" | "table";
  value: string;
  lines?: string[];
  tableHeader?: string[];
  tableRows?: string[][];
  tableAligns?: ("left" | "center" | "right")[];
}

const HEADING_RE = /^(#{1,6}) (.+)$/;
const UL_RE = /^[-*+] (.+)$/;
const OL_RE = /^(\d+)\. (.+)$/;
const HR_RE = /^(---|\*\*\*|___)\s*$/;

export function parseMarkdown(md: string): NoteBlock[] {
  if (!md) return [];
  const lines = md.split("\n");
  const blocks: NoteBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed === "") {
      i++;
      continue;
    }

    const headingM = trimmed.match(HEADING_RE);
    if (headingM) {
      const level = headingM[1].length;
      blocks.push({
        type: `h${level}` as NoteBlock["type"],
        value: inlineToHtml(headingM[2]),
      });
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({
        type: "code",
        value: lang,
        lines: codeLines,
      });
      continue;
    }

    const ulM = trimmed.match(UL_RE);
    if (ulM) {
      blocks.push({
        type: "li",
        value: inlineToHtml(ulM[1]),
      });
      i++;
      continue;
    }

    const olM = trimmed.match(OL_RE);
    if (olM) {
      blocks.push({
        type: "oli",
        value: inlineToHtml(olM[2]),
      });
      i++;
      continue;
    }

    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const tableBlock = tryParseTable(lines, i);
      if (tableBlock) {
        blocks.push(tableBlock);
        i = tableBlock._nextIndex!;
        continue;
      }
    }

    if (trimmed.startsWith("> ")) {
      blocks.push({
        type: "quote",
        value: inlineToHtml(trimmed.slice(2)),
      });
      i++;
      continue;
    }

    if (HR_RE.test(trimmed)) {
      blocks.push({ type: "hr", value: "" });
      i++;
      continue;
    }

    blocks.push({
      type: "text",
      value: inlineToHtml(raw),
    });
    i++;
  }

  return blocks;
}

function tryParseTable(lines: string[], start: number): (NoteBlock & { _nextIndex: number }) | null {
  const headerRaw = lines[start].trim();
  const headerCells = parseTableRow(headerRaw);
  if (headerCells.length === 0) return null;

  if (start + 1 >= lines.length) return null;
  const sepRaw = lines[start + 1].trim();
  if (!isTableSeparator(sepRaw)) return null;
  const aligns = parseTableAligns(sepRaw);

  const rows: string[][] = [];
  let j = start + 2;
  while (j < lines.length) {
    const rowRaw = lines[j].trim();
    if (!rowRaw.startsWith("|")) break;
    const cells = parseTableRow(rowRaw);
    if (cells.length === 0) break;
    rows.push(cells);
    j++;
  }

  return {
    type: "table",
    value: "",
    tableHeader: headerCells,
    tableRows: rows,
    tableAligns: aligns,
    _nextIndex: j,
  };
}

function parseTableRow(line: string): string[] {
  return line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseTableAligns(line: string): ("left" | "center" | "right")[] {
  return parseTableRow(line).map((c) => {
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    return "left";
  });
}

const BOLD_RE = /\*\*(.+?)\*\*/g;
const ITALIC_RE = /\*(.+?)\*/g;
const STRIKE_RE = /~~(.+?)~~/g;
const INLINE_CODE_RE = /`([^`]+)`/g;

function inlineToHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(INLINE_CODE_RE, '<code class="note-inline-code">$1</code>')
    .replace(BOLD_RE, "<strong>$1</strong>")
    .replace(ITALIC_RE, "<em>$1</em>")
    .replace(STRIKE_RE, "<s>$1</s>");
}

export { TAG_LABEL, PRIO_LABEL };
