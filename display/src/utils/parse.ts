const TAG_LABEL: Record<string, string> = { work: "工作", life: "生活", study: "学习" };
const PRIO_LABEL: Record<string, string> = { high: "高", medium: "中", low: "低" };
const TASK_RE = /^- \[(.)\] (.+?)( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?\s*$/;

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

interface NoteBlock {
  type: "h3" | "h4" | "li" | "quote" | "text";
  value: string;
}

export type { NoteBlock };

export function parseMarkdown(md: string): NoteBlock[] {
  if (!md) return [];
  return md.split("\n").reduce<NoteBlock[]>((acc, line) => {
    if (!line.trim()) return acc;
    if (line.startsWith("### ")) acc.push({ type: "h4", value: line.slice(4) });
    else if (line.startsWith("## ")) acc.push({ type: "h3", value: line.slice(3) });
    else if (line.startsWith("- ")) acc.push({ type: "li", value: line.slice(2) });
    else if (line.startsWith("> ")) acc.push({ type: "quote", value: line.slice(2) });
    else acc.push({ type: "text", value: line });
    return acc;
  }, []);
}

export { TAG_LABEL, PRIO_LABEL };