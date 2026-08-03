# SillyTavern API Key 轮询器

纯前端 SillyTavern 扩展。可以保存多条线路，每条线路分别绑定一个 OpenAI 兼容 API URL 和多个 Key；手动选择当前线路后，每次生成按顺序使用该线路的下一个 Key。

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
3. 点击“新增线路”，按需要建立多条线路。
4. 给当前线路填写名称和 API URL，例如 `https://example.com/v1`。
5. 在当前线路的 Key 输入框中每行粘贴一个 Key。
6. 从“当前线路”下拉框手动选择本次要使用的线路。
7. 开启“启用轮询”并点击“保存配置”。输入内容也会自动保存。
8. 在酒馆 API 连接面板选择：
   - API 类型：`Chat Completion`
   - Chat Completion Source：`Custom (OpenAI-compatible)`
9. 模型名称仍在酒馆原来的 Custom 连接区域中填写。

不需要在酒馆原生的 Custom API Key 输入框中粘贴这些 Key。扩展会在每次生成请求中覆盖 `Authorization` 请求头。

扩展通过酒馆的 `CHAT_COMPLETION_SETTINGS_READY` 事件修改最终请求，因此不会处理连接检测请求，只处理实际生成请求。

## 轮询方式

如果填入三个 Key，请求顺序为：

```text
Key 1 → Key 2 → Key 3 → Key 1 → …
```

这是“每次请求切换”的轮询。同一次请求收到 `429` 后不会自动重试；下一次发送会使用下一个 Key。

每条线路分别保存自己的 URL、Key 列表和轮询位置。切换线路不会改变其他线路下一次要使用的 Key。升级自 1.0.x 时，原来的单 URL 配置会自动迁移为“线路 1”。

空行会被忽略，以 `#` 开头的行会被当作停用项，重复 Key 会自动去重。

## 安全提醒

这是纯前端扩展，因此 Key 会保存在 SillyTavern 的扩展设置和当前浏览器的本地存储中。其他已安装的前端扩展理论上也能读取这些值。只安装可信扩展，并尽量使用可撤销、有限额的独立 Key。

## 测试

```bash
npm test
```
