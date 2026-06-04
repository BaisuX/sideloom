import { Component, type ReactNode } from "react";
import { getDebugStore } from "../utils/debug";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    getDebugStore().recordError({
      text: `ErrorBoundary: ${error.message}`,
      stack: error.stack,
      source: "ErrorBoundary",
    });
    getDebugStore().recordConsole("error", [
      "[ErrorBoundary] componentStack:",
      info.componentStack,
    ]);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "24px",
          fontFamily: "system-ui, sans-serif",
          color: "#e0e0e0",
          background: "#1a1b23",
          textAlign: "center",
        }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>⚠</div>
          <h2 style={{ margin: "0 0 8px", fontSize: "18px" }}>页面加载异常</h2>
          <p style={{
            margin: "0 0 20px",
            fontSize: "14px",
            color: "#999",
            maxWidth: "320px",
            wordBreak: "break-word",
          }}>
            {this.state.error.message}
          </p>
          <button
            onClick={() => {
              this.setState({ error: null });
              window.location.reload();
            }}
            style={{
              padding: "10px 24px",
              fontSize: "14px",
              border: "none",
              borderRadius: "8px",
              background: "#4f6ef7",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            重新加载
          </button>
          <p style={{ marginTop: "16px", fontSize: "12px", color: "#666" }}>
            请截图此页面并反馈给开发者
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}
