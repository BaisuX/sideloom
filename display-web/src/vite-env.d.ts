/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CORE_BASE_URL?: string;
  readonly VITE_CORE_PORT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
