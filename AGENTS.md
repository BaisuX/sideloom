## 构建产物版本管理

Display 的构建产物（`display/dist/`）已纳入 Git 版本管理，方便使用 HbuildX 打包时直接拉取。修改 Display 源码后，必须执行以下流程确保 dist 同步：

1. `cd display && npm run build`
2. `git add -f display/dist/`
3. 在同一个 commit 中提交 dist 变更

> **注意**：`dist/` 被 `.gitignore` 忽略，需使用 `-f` 强制添加。
> `display/public/manifest.json` 是 HBuilderX 5+ App 打包配置，Vite 构建时会自动复制到 `dist/`。
> `vite.config.ts` 已配置 `base: './'`，确保 APK 中资源路径正确。