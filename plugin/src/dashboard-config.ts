export type DashboardSection =
  | "quickCapture"
  | "tasks"
  | "projects"
  | "inbox"
  | "knowledgeMaps"
  | "reviews"
  | "quickLinks";

export interface DashboardLink {
  title: string;
  path: string;
}

export interface DashboardFolderSection {
  folder: string;
  limit: number;
}

export interface DashboardSettings {
  enabled: boolean;
  sections: DashboardSection[];
  inbox: DashboardFolderSection & {
    staleDays: number;
  };
  projects: DashboardFolderSection & {
    indexFile: string;
  };
  knowledgeMaps: DashboardLink[];
  reviews: DashboardLink[];
  quickLinks: DashboardLink[];
}

export const PARA_DASHBOARD_PRESET: Pick<
  DashboardSettings,
  "inbox" | "projects" | "knowledgeMaps" | "reviews" | "quickLinks"
> = {
  inbox: {
    folder: "00-收件箱/00-快速记录",
    staleDays: 7,
    limit: 6,
  },
  projects: {
    folder: "10-项目执行",
    indexFile: "10-项目执行/项目总览.md",
    limit: 6,
  },
  knowledgeMaps: [
    { title: "能力地图", path: "20-能力领域/能力地图.md" },
    { title: "知识资源索引", path: "30-知识资源/知识库索引.md" },
  ],
  reviews: [
    { title: "工作周报汇总", path: "40-输入输出/40-日常记录/工作日志/工作周报汇总.md" },
    { title: "知识沉淀流程", path: "90-系统管理/20-模板规范/知识沉淀流程.md" },
    { title: "收件箱清理规则", path: "90-系统管理/20-模板规范/收件箱清理规则.md" },
  ],
  quickLinks: [
    { title: "项目执行", path: "10-项目执行" },
    { title: "能力领域", path: "20-能力领域" },
    { title: "知识资源", path: "30-知识资源" },
    { title: "输入输出", path: "40-输入输出" },
    { title: "系统管理", path: "90-系统管理" },
  ],
};

export const DEFAULT_DASHBOARD_SETTINGS: DashboardSettings = {
  enabled: true,
  sections: [
    "quickCapture",
    "tasks",
    "inbox",
    "knowledgeMaps",
    "reviews",
    "quickLinks",
  ],
  inbox: {
    folder: "",
    staleDays: 7,
    limit: 6,
  },
  projects: {
    folder: "",
    indexFile: "",
    limit: 6,
  },
  knowledgeMaps: [],
  reviews: [],
  quickLinks: [],
};

export function mergeDashboardSettings(value: Partial<DashboardSettings> | undefined): DashboardSettings {
  const incoming = value || {};
  return {
    ...DEFAULT_DASHBOARD_SETTINGS,
    ...incoming,
    sections: incoming.sections || DEFAULT_DASHBOARD_SETTINGS.sections,
    inbox: {
      ...DEFAULT_DASHBOARD_SETTINGS.inbox,
      ...(incoming.inbox || {}),
    },
    projects: {
      ...DEFAULT_DASHBOARD_SETTINGS.projects,
      ...(incoming.projects || {}),
    },
    knowledgeMaps: incoming.knowledgeMaps || DEFAULT_DASHBOARD_SETTINGS.knowledgeMaps,
    reviews: incoming.reviews || DEFAULT_DASHBOARD_SETTINGS.reviews,
    quickLinks: incoming.quickLinks || DEFAULT_DASHBOARD_SETTINGS.quickLinks,
  };
}
