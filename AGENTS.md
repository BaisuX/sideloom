## 构建产物版本管理

Display 的构建产物（`display/dist/`）已纳入 Git 版本管理，方便使用 HbuildX 打包时直接拉取。修改 Display 源码后，必须执行以下流程确保 dist 同步：

1. `cd display && npm run build`
2. `git add display/dist/`
3. 在同一个 commit 中提交 dist 变更