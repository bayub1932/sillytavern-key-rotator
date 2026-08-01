# SillyTavern API Key 轮询器

纯前端 SillyTavern 扩展。在扩展设置中填写一个 OpenAI 兼容 API URL 和多个 Key，每次生成时按顺序使用下一个 Key。

## 安装

### Git URL 安装（推荐）

在 SillyTavern 的扩展管理器中选择“安装扩展”，粘贴：

```text
https://github.com/bayub1932/sillytavern-key-rotator
```

安装完成后刷新或重启 SillyTavern。

### 当前用户安装

把整个 `sillytavern-key-rotator` 文件夹复制到：

```text
SillyTavern/data/default-user/extensions/sillytavern-key-rotator
```

如果你的用户名不是 `default-user`，把路径中的用户名换成实际用户目录名，然后重启 SillyTavern。

### 所有用户安装

也可以复制到：

```text
SillyTavern/public/scripts/extensions/third-party/sillytavern-key-rotator
```

然后刷新或重启 SillyTavern。

## 使用

1. 打开酒馆顶部的“扩展”面板。
2. 展开“API Key 轮询器”。
3. 填写 API URL，例如 `https://example.com/v1`。
4. 在 Key 输入框中每行粘贴一个 Key。
5. 开启“启用轮询”。
6. 点击“保存配置”。输入内容也会自动保存，按钮用于立即确认保存。
7. 在酒馆 API 连接面板选择：
   - API 类型：`Chat Completion`
   - Chat Completion Source：`Custom (OpenAI-compatible)`
8. 模型名称仍在酒馆原来的 Custom 连接区域中填写。

不需要在酒馆原生的 Custom API Key 输入框中粘贴这些 Key。扩展会在每次生成请求中覆盖 `Authorization` 请求头。

扩展通过酒馆的 `CHAT_COMPLETION_SETTINGS_READY` 事件修改最终请求，因此不会处理连接检测请求，只处理实际生成请求。

## 轮询方式

如果填入三个 Key，请求顺序为：

```text
Key 1 → Key 2 → Key 3 → Key 1 → …
```

这是“每次请求切换”的轮询。同一次请求收到 `429` 后不会自动重试；下一次发送会使用下一个 Key。

空行会被忽略，以 `#` 开头的行会被当作停用项，重复 Key 会自动去重。

## 安全提醒

这是纯前端扩展，因此 Key 会保存在 SillyTavern 的扩展设置和当前浏览器的本地存储中。其他已安装的前端扩展理论上也能读取这些值。只安装可信扩展，并尽量使用可撤销、有限额的独立 Key。

## 测试

```bash
npm test
```
