# dsh-mermaid-preview

DeepSeek Harness 的 Mermaid 会话图表插件。

[GitHub 源码](https://github.com/jeweis/dsh-mermaid-preview) · [npm 包](https://www.npmjs.com/package/dsh-mermaid-preview)

在 DeepSeek Harness 会话中直接查看 Mermaid 图表，支持**图表 / 源码切换、复制源码、下载 SVG / PNG、点击放大与拖动缩放**。

使用 Mermaid 官方库，本地渲染，不依赖 CDN 或远程图表服务。提供中英文界面，跟随 DSH 明暗主题。

## 安装

需要 DeepSeek Harness **0.2.2-rc.5 或更新版本**。

打开 **插件 → 添加插件**，输入 npm 包名：

```text
dsh-mermaid-preview
```

也可输入 GitHub 安装目标：

```text
github:jeweis/dsh-mermaid-preview
```

GitHub 安装需要构建客户端，按 Harness 的提示授权构建脚本；npm 包包含构建产物。源码开发也可以先运行 `npm ci`，再通过“本地目录”添加。

建议每次只启用一个 Mermaid 渲染插件，避免多个插件争用相同的代码块插槽。

## 使用

插件界面位于**会话中每个 `mermaid` 代码块的上方**，无需单独打开页面。让助手输出这样的代码块：

````markdown
```mermaid
flowchart LR
    A[输入] --> B[渲染]
    B --> C[查看与下载]
```
````

- **图表 / 源码**：切换显示；**复制源码** 保留原始 Mermaid 文本。
- **下载 SVG / 下载 PNG**：导出当前图表，图片不包含工具栏。
- **放大查看**或点击图表：弹窗支持拖动、`+` / `-` 缩放、方向键平移、`0` 适应窗口、`Esc` 关闭。

流式接收期间显示源码，消息完成后渲染。渲染失败时显示原因及源码。重复展开相同图表可复用缓存，图表下方显示请求耗时。

### DS Bot

支持 DS Bot 使用的 DSH 会话渲染插槽。0.1.2 的“显示全部”展开与图表显示已由用户在原问题消息上复测通过。DS Bot 可能要求在 **Settings → Plugins** 批准插件；更新后文件指纹变化时，需要重新批准并刷新页面。

## 限制

- 渲染带 `mermaid` 语言标记的代码块；不会自动转换 Mermaid Live 链接。
- 严格模式禁用 HTML 标签、外部图片及可点击链接。
- PNG 自动限制为单边不超过 8192 像素、总面积不超过 1600 万像素；SVG 更适合大图。
- 图表复杂度影响首次计算时间。独立渲染文档隔离宿主样式和 DOM 监听，不保证独立系统进程。

## 开发与许可

构建、测试和验证边界见 [开发文档](https://github.com/jeweis/dsh-mermaid-preview/blob/main/docs/development.md)，发布流程见 [发布文档](https://github.com/jeweis/dsh-mermaid-preview/blob/main/docs/releasing.md)。

本插件采用 [MIT License](https://github.com/jeweis/dsh-mermaid-preview/blob/main/LICENSE)。Mermaid、DOMPurify 及其他打包依赖的许可见 [第三方许可](https://github.com/jeweis/dsh-mermaid-preview/blob/main/THIRD_PARTY_LICENSES.txt)。

---

**English:** A Mermaid diagram plugin for DeepSeek Harness. Switch between preview and source, copy code, export SVG/PNG, and open a zoomable viewer. Install `dsh-mermaid-preview` through **Plugins → Add plugin**. The controls appear above Mermaid code blocks in conversations. Rendering is local and follows the host light/dark theme.
