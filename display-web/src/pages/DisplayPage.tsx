import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { KanbanUpdatePayload, SnapshotRestorePayload } from '@sideloom/shared';
import { clearSession, getSession, getStoredToken } from '../config.js';
import { renderMarkdown } from '../lib/markdown.js';
import { DisplayConnection } from '../ws/display-connection.js';

export function DisplayPage() {
  const navigate = useNavigate();
  const token = getStoredToken();
  const session = token ? getSession() : null;
  const [online, setOnline] = useState(false);
  const [html, setHtml] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ kanbanId?: string; updatedAt?: string }>({});
  const connectionRef = useRef<DisplayConnection | null>(null);
  const onlineRef = useRef(false);

  useEffect(() => {
    if (!token || !session?.wsUrl) {
      navigate('/pair', { replace: true });
      return;
    }

    const wsUrl = session.wsUrl;

    const applyContent = (kanbanId: string, content: string, deliveryId?: string) => {
      setHtml(renderMarkdown(content));
      setMeta({ kanbanId, updatedAt: new Date().toLocaleString() });
      if (deliveryId) {
        connectionRef.current?.sendAck({
          kanbanId,
          pushRecordId: deliveryId,
          receivedAt: new Date().toISOString(),
        });
      }
    };

    const conn = new DisplayConnection(wsUrl, {
      onOpen: () => {
        onlineRef.current = true;
        setOnline(true);
      },
      onClose: () => {
        onlineRef.current = false;
        setOnline(false);
      },
      onKanbanUpdate: (payload: KanbanUpdatePayload) => {
        applyContent(payload.kanbanId, payload.content, payload.deliveryId);
      },
      onSnapshotRestore: (payload: SnapshotRestorePayload) => {
        applyContent(payload.kanbanId, payload.content, payload.deliveryId);
      },
    });

    connectionRef.current = conn;
    conn.connect();

    const onVisible = () => {
      if (document.visibilityState === 'visible' && !onlineRef.current) {
        connectionRef.current?.connect();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      conn.disconnect();
      connectionRef.current = null;
      onlineRef.current = false;
    };
    // 仅依赖稳定 primitive，避免 getSession() 每次返回新对象触发重连
  }, [token, session?.wsUrl, navigate]);

  function handleUnpair() {
    connectionRef.current?.disconnect();
    clearSession();
    navigate('/pair', { replace: true });
  }

  if (!session) return null;

  return (
    <div className="app-shell">
      <header className="status-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className={`status-dot ${online ? 'online' : 'offline'}`} />
          <span>{session.deviceName}</span>
          <span style={{ color: 'var(--muted)' }}>{online ? '已连接' : '重连中…'}</span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Link to="/pair" className="btn btn-ghost" style={{ textDecoration: 'none', fontSize: '0.8rem' }}>
            设置
          </Link>
          <button type="button" className="btn btn-ghost" style={{ fontSize: '0.8rem' }} onClick={handleUnpair}>
            解除配对
          </button>
        </div>
      </header>

      <main className="kanban-view">
        {html ? (
          <>
            {meta.kanbanId && (
              <p style={{ color: 'var(--muted)', fontSize: '0.75rem', marginBottom: '1rem' }}>
                Kanban {meta.kanbanId.slice(0, 8)}… · 更新于 {meta.updatedAt}
              </p>
            )}
            <article className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
          </>
        ) : (
          <div className="empty-state">
            <p>等待 Core 推送看板内容…</p>
            <p style={{ fontSize: '0.875rem' }}>
              使用 <code>POST /api/push</code> 或 <code>POST /api/kanbans/:id/push</code> 向本 Display 发送内容。
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
