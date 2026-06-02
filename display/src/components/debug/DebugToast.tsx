import { useEffect, useRef, useState } from "react";
import { getDebugStore, useDebugStore } from "../../utils/debug";

const TOAST_TTL = 3000;
const MAX_TOASTS = 3;

interface ToastItem {
  id: number;
  text: string;
}

export function DebugToast() {
  const { errors } = useDebugStore();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seenRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (errors.length === 0) return;
    const newest = errors[errors.length - 1];
    if (seenRef.current.has(newest.id)) return;
    seenRef.current.add(newest.id);

    setToasts((cur) => [...cur, { id: newest.id, text: newest.text }].slice(-MAX_TOASTS));
    const t = setTimeout(() => {
      setToasts((cur) => cur.filter((x) => x.id !== newest.id));
    }, TOAST_TTL);
    return () => clearTimeout(t);
  }, [errors]);

  if (toasts.length === 0) return null;

  const overflow = toasts.length > MAX_TOASTS ? toasts.length - MAX_TOASTS : 0;
  const visible = toasts.slice(-MAX_TOASTS);

  return (
    <div className="dbg-toasts">
      {overflow > 0 && (
        <div className="dbg-toast-overflow">+{overflow} more</div>
      )}
      {visible.map((t) => (
        <div
          key={t.id}
          className="dbg-toast"
          onClick={() => getDebugStore().openPanel()}
          role="alert"
        >
          <span className="dbg-toast-msg">{t.text}</span>
          <button className="dbg-toast-btn">查看</button>
        </div>
      ))}
    </div>
  );
}
