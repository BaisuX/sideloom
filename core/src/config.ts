import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Config } from "./types";

const CONFIG_FILE = "config.json";

let config: Config;

export function getConfig(): Config {
  if (!config) {
    config = loadConfig();
  }
  return config;
}

function loadConfig(): Config {
  const homeDir = process.env.HOME || process.env.USERPROFILE || "/tmp";
  const dataDir = join(homeDir, ".sideloom");

  ensureDir(dataDir);

  const configPath = join(dataDir, CONFIG_FILE);

  if (existsSync(configPath)) {
    try {
      const raw = readFileSync(configPath, "utf-8");
      return { ...defaultConfig(), ...JSON.parse(raw) };
    } catch (e) {
      console.error("[Core] Config: config.json 文件损坏，使用默认配置", e);
      // corrupted config, use defaults
    }
  }

  const cfg = defaultConfig();
  writeFileSync(configPath, JSON.stringify(cfg, null, 2), "utf-8");
  return cfg;
}

function defaultConfig(): Config {
  return {
    port: 30001,
    host: "0.0.0.0",
    dataDir: join(process.env.HOME || process.env.USERPROFILE || "/tmp", ".sideloom"),
  };
}

function ensureDir(dir: string) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}
