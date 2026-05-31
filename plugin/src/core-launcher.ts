import { Notice, Platform } from "obsidian";
import type { ChildProcess } from "child_process";

export type CoreLaunchStatus = "stopped" | "starting" | "running" | "failed";

const MAX_LOG_LINES = 200;

export class CoreLauncher {
  private process: ChildProcess | null = null;
  private status: CoreLaunchStatus = "stopped";
  private logLines: string[] = [];
  private listeners: Set<() => void> = new Set();

  isSupported(): boolean {
    return !Platform.isMobile;
  }

  getStatus(): CoreLaunchStatus {
    return this.status;
  }

  getPid(): number | null {
    return this.process?.pid ?? null;
  }

  getLogs(): string[] {
    return [...this.logLines];
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    // 异步触发，避免同步调用链导致订阅者中 unsubscribe/subscribe 引发死循环
    const snapshot = Array.from(this.listeners);
    queueMicrotask(() => {
      for (const listener of snapshot) {
        try {
          listener();
        } catch (e) {
          console.error("[Sideloom] CoreLauncher 监听器异常", e);
        }
      }
    });
  }

  private appendLog(line: string) {
    this.logLines.push(line);
    if (this.logLines.length > MAX_LOG_LINES) {
      this.logLines.splice(0, this.logLines.length - MAX_LOG_LINES);
    }
    this.notify();
  }

  async start(binaryPath: string): Promise<boolean> {
    if (!this.isSupported()) {
      new Notice("Sideloom: 当前平台不支持插件启动 Core");
      return false;
    }
    if (this.status === "running" || this.status === "starting") {
      new Notice("Sideloom: Core 已在运行");
      return true;
    }
    if (!binaryPath.trim()) {
      new Notice("Sideloom: 请先在设置中指定 Core 可执行文件路径");
      return false;
    }

    let spawn: typeof import("child_process").spawn;
    let fs: typeof import("fs");
    try {
      spawn = require("child_process").spawn;
      fs = require("fs");
    } catch (e) {
      console.error("[Sideloom] CoreLauncher: 无法加载 Node 模块", e);
      new Notice("Sideloom: 当前环境不支持启动 Core");
      this.status = "failed";
      this.notify();
      return false;
    }

    try {
      const stat = fs.statSync(binaryPath);
      if (!stat.isFile()) {
        new Notice("Sideloom: Core 路径不是文件");
        this.status = "failed";
        this.notify();
        return false;
      }
    } catch (e) {
      console.error("[Sideloom] CoreLauncher: 文件不存在", e);
      new Notice(`Sideloom: 找不到 Core 可执行文件 ${binaryPath}`);
      this.status = "failed";
      this.notify();
      return false;
    }

    if (process.platform !== "win32") {
      try {
        fs.chmodSync(binaryPath, 0o755);
      } catch (e) {
        console.warn("[Sideloom] CoreLauncher: chmod 失败（可忽略）", e);
      }
    }

    this.status = "starting";
    this.logLines = [];
    this.notify();

    try {
      this.process = spawn(binaryPath, [], {
        stdio: ["ignore", "pipe", "pipe"],
        detached: false,
      });
    } catch (e) {
      console.error("[Sideloom] CoreLauncher: spawn 失败", e);
      new Notice(`Sideloom: 启动 Core 失败 - ${(e as Error).message}`);
      this.status = "failed";
      this.process = null;
      this.notify();
      return false;
    }

    this.process.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split(/\r?\n/)) {
        if (line) this.appendLog(line);
      }
      if (this.status === "starting" && text.includes("listening")) {
        this.status = "running";
        this.notify();
      }
    });

    this.process.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split(/\r?\n/)) {
        if (line) this.appendLog(`[stderr] ${line}`);
      }
    });

    this.process.on("error", (err) => {
      console.error("[Sideloom] CoreLauncher: 子进程错误", err);
      this.appendLog(`[error] ${err.message}`);
      this.status = "failed";
      this.process = null;
      this.notify();
      new Notice(`Sideloom: Core 进程错误 - ${err.message}`);
    });

    this.process.on("exit", (code, signal) => {
      this.appendLog(`[exit] code=${code} signal=${signal}`);
      this.process = null;
      this.status = code === 0 || signal === "SIGTERM" ? "stopped" : "failed";
      this.notify();
    });

    // 假设 1.5s 内未崩溃即视为运行
    setTimeout(() => {
      if (this.status === "starting" && this.process) {
        this.status = "running";
        this.notify();
      }
    }, 1500);

    return true;
  }

  stop(): boolean {
    if (!this.process) {
      this.status = "stopped";
      this.notify();
      return true;
    }
    try {
      this.process.kill("SIGTERM");
      // 兜底 3s 后强杀
      const handle = this.process;
      setTimeout(() => {
        if (handle && !handle.killed) {
          try {
            handle.kill("SIGKILL");
          } catch (e) {
            console.error("[Sideloom] CoreLauncher: SIGKILL 失败", e);
          }
        }
      }, 3000);
      return true;
    } catch (e) {
      console.error("[Sideloom] CoreLauncher: stop 失败", e);
      return false;
    }
  }

  isRunning(): boolean {
    return this.status === "running" || this.status === "starting";
  }
}
