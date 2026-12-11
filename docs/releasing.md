# 发布

默认先完成公开仓库和安装包发布。npm 发布工作流只在仓库变量 `NPM_PUBLISH_ENABLED=true` 时启用，避免尚未完成新包首发/OIDC 配置就触发发布。

## 检查与打包

```sh
npm ci --ignore-scripts
npm run build
npm run check
npm pack
```

确认打包产物包含客户端、bundle patch、locale、图标及第三方许可，不包含环境变量、认证资料或本机路径。`engines.dsh` 与 peer 范围声明最低支持版本；新增 API 后同步调整。

GitHub 安装使用自包含 `prepare` 构建，遵循 Harness 的构建授权。npm tarball 已内置客户端，运行时不需安装开发依赖。

## npm 首发与后续自动发布

1. 在可信终端完成 npm 登录并核对 `dsh-mermaid-preview` 包的发布权限；不要将凭据写入仓库。
2. 手动执行该包首次发布，验证精确版本元数据、tarball 内容与完整性。
3. 在该 npm 包 Settings → Trusted Publisher 配置 GitHub Actions：仓库 `jeweis/dsh-mermaid-preview`，工作流 `publish.yml`，Environment 留空，允许 publish。
4. 完成配置后设置仓库变量 `NPM_PUBLISH_ENABLED=true`。之后 main 的有效新版本经验证后自动使用 OIDC 发布，不使用 `NPM_TOKEN` 回退。
5. 用真正的新版本验证 OIDC；重跑已发布版本只会跳过，不能证明发布权限已生效。

README 中的 npm/GitHub 安装目标必须在实际发布时再核对；未完成 npm 首发时不宣称 npm 可安装。稳定版本不能覆盖，也不要删除后重发。

GitHub About 应说明 DeepSeek Harness 与用户可用功能，并包含 `dsh-plugin`、`deepseek-harness`、`dsh`、`mermaid` 等准确 topics。
