# 本地账本([local-ledger](https://github.com/colflip/local-ledger))

一个纯前端的本地数据管理工具，使用浏览器 File System Access API 直接读写本地文件，无需后端服务。

## 核心特性

* **纯本地化** : 所有数据存储在用户指定的本地文件夹中，隐私安全，无数据泄露风险。
* **无需后端** : 零服务器成本，可部署在任何静态托管平台，或在本地直接运行。
* **数据仪表盘** : 提供销售额、利润、订单量等关键指标的可视化汇总，并内置动态交易趋势分析图表。
* **多模块管理** : 支持对商品、赠品、MC 及多种交易类型（微信、闲鱼、赠品）的增删改查 (CRUD) 操作。
* **现代化交互** :
* 支持表格数据排序。
* 弹窗内嵌商品/赠品快速搜索功能。
* 自动填充默认值以简化操作。
* **响应式设计** : 自适应桌面、平板和移动设备，确保在不同终端上均有良好体验。

## 技术栈

* **前端** : HTML5, CSS3, JavaScript (ES6+)
* **核心API** : [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API)
* **依赖库** :
* [JS-YAML](https://github.com/nodeca/js-yaml): 用于解析和序列化存储在 `.md`文件中的YAML数据。
* [Frappe Charts](https://frappe.io/charts): 用于数据汇总页面的图表绘制。

## 如何使用

#### 1. 环境要求

本项目依赖 `File System Access API`，因此需要使用支持该API的现代浏览器，例如 **Chrome** 或 **Microsoft Edge** 的最新版本。

#### 2. 初始配置

1. 在浏览器中首次打开应用，会提示您选择一个文件夹用于存储数据。
2. **强烈建议**在您的项目目录旁创建一个新的、专门的文件夹（例如命名为 `data`），并在提示中选择它。
3. 授权后，应用会自动在该文件夹下创建所需的数据文件（如 `products.md`, `wechat_deals.md` 等）。

## 数据结构

应用的所有数据均以 **YAML Front Matter** 的形式存储在 `.md` (Markdown) 文件中。每个文件对应一种数据类型，例如 `products.md` 存储所有商品数据。

这种设计使得数据具有良好的可读性，并且可以被其他支持Markdown的工具（如Obsidian, Typora, VS Code）轻松识别和编辑。

 **数据文件示例 (`gifts.md`)** :

**YAML**

```
---
- id: "lwm2qps9l7a149k"
  name: "示例赠品A"
  price: 0
- id: "lwm2qrzbl7b290x"
  name: "示例赠品B"
  price: 10.5
---
```

## 部署

本项目为纯静态应用，可以轻松部署到任何静态网站托管服务，例如：

* Netlify
* Vercel
* GitHub Pages
* Cloudflare Pages
