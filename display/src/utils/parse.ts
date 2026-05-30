const TAG_LABEL: Record<string, string> = { work: "工作", life: "生活", study: "学习" };
const PRIO_LABEL: Record<string, string> = { high: "高", medium: "中", low: "低" };
const TASK_RE = /^- \[(.)\] (.+?)( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?( \| completed:\S+)?\s*$/;

export interface TaskItem {
  id: string;
  done: boolean;
  label: string;
  priority: "high" | "medium" | "low";
  due: string;
}

export function parseTasks(md: string): TaskItem[] {
  return (md || "").split("\n").reduce<TaskItem[]>((acc, line) => {
    const m = line.match(TASK_RE);
    if (!m) return acc;
    acc.push({
      id: `s${Math.random().toString(36).slice(2, 8)}`,
      done: m[1] === "x",
      label: m[2].trim(),
      priority: (m[4] as TaskItem["priority"]) || "medium",
      due: m[6] || "",
    });
    return acc;
  }, []);
}

export interface NoteBlock {
  type: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "li" | "oli" | "quote" | "code" | "hr" | "text";
  value: string;
  lines?: string[];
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