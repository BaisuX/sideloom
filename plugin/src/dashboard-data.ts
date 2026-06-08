import { App, TFile, TFolder } from "obsidian";
import type { DashboardLink, DashboardSettings } from "./dashboard-config";

export interface DashboardFileItem {
  title: string;
  path: string;
  mtime: number;
  ageDays: number;
}

export interface InboxSummary {
  folder: string;
  configured: boolean;
  exists: boolean;
  total: number;
  stale: number;
  items: DashboardFileItem[];
}

export interface ProjectSummary {
  folder: string;
  indexFile: string;
  configured: boolean;
  exists: boolean;
  indexExists: boolean;
  items: DashboardFileItem[];
}

export interface LinkState extends DashboardLink {
  exists: boolean;
  isFolder: boolean;
}

export interface DashboardData {
  currentFile: DashboardFileItem | null;
  inbox: InboxSummary;
  projects: ProjectSummary;
  knowledgeMaps: LinkState[];
  reviews: LinkState[];
  quickLinks: LinkState[];
}

function nowAgeDays(mtime: number): number {
  return Math.max(0, Math.floor((Date.now() - mtime) / 86400000));
}

function toFileItem(file: TFile): DashboardFileItem {
  return {
    title: file.basename,
    path: file.path,
    mtime: file.stat.mtime,
    ageDays: nowAgeDays(file.stat.mtime),
  };
}

function isInFolder(file: TFile, folder: string): boolean {
  const normalized = folder.replace(/\/+$/, "");
  if (!normalized) return !file.path.includes("/");
  return file.path === normalized || file.path.startsWith(`${normalized}/`);
}

function sortRecent(files: TFile[]): TFile[] {
  return [...files].sort((a, b) => b.stat.mtime - a.stat.mtime);
}

function resolveLinks(app: App, links: DashboardLink[]): LinkState[] {
  return links.map((link) => {
    const node = app.vault.getAbstractFileByPath(link.path);
    return {
      ...link,
      exists: !!node,
      isFolder: node instanceof TFolder,
    };
  });
}

function collectInbox(app: App, settings: DashboardSettings): InboxSummary {
  const folder = settings.inbox.folder;
  const configured = folder.trim().length > 0;
  if (!configured) {
    return {
      folder,
      configured,
      exists: false,
      total: 0,
      stale: 0,
      items: [],
    };
  }
  const folderNode = app.vault.getAbstractFileByPath(folder);
  const exists = folderNode instanceof TFolder;
  const files = exists
    ? app.vault.getFiles()
        .filter((file) => file.extension === "md")
        .filter((file) => isInFolder(file, folder))
    : [];
  const sorted = sortRecent(files);
  const stale = sorted.filter((file) => nowAgeDays(file.stat.mtime) >= settings.inbox.staleDays).length;
  return {
    folder,
    configured,
    exists,
    total: sorted.length,
    stale,
    items: sorted.slice(0, settings.inbox.limit).map(toFileItem),
  };
}

function collectProjects(app: App, settings: DashboardSettings): ProjectSummary {
  const folder = settings.projects.folder;
  const configured = folder.trim().length > 0;
  if (!configured) {
    return {
      folder,
      indexFile: settings.projects.indexFile,
      configured,
      exists: false,
      indexExists: false,
      items: [],
    };
  }
  const folderNode = app.vault.getAbstractFileByPath(folder);
  const exists = folderNode instanceof TFolder;
  const indexExists = !!app.vault.getAbstractFileByPath(settings.projects.indexFile);
  const files = exists
    ? app.vault.getFiles()
        .filter((file) => file.extension === "md")
        .filter((file) => isInFolder(file, folder))
        .filter((file) => file.path !== settings.projects.indexFile)
        .filter((file) => !/(archive|归档|template|模板)/i.test(file.path))
    : [];

  return {
    folder,
    indexFile: settings.projects.indexFile,
    configured,
    exists,
    indexExists,
    items: sortRecent(files).slice(0, settings.projects.limit).map(toFileItem),
  };
}

export function collectDashboardData(app: App, settings: DashboardSettings): DashboardData {
  const activeFile = app.workspace.activeEditor?.file || app.workspace.getActiveFile();
  return {
    currentFile: activeFile ? toFileItem(activeFile) : null,
    inbox: collectInbox(app, settings),
    projects: collectProjects(app, settings),
    knowledgeMaps: resolveLinks(app, settings.knowledgeMaps),
    reviews: resolveLinks(app, settings.reviews),
    quickLinks: resolveLinks(app, settings.quickLinks),
  };
}
