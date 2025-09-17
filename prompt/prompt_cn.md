### 1.项目架构说明

你需要构建一个名为“本地信息管理器”的 **客户端单页应用 (SPA)** 。该应用允许用户在本地计算机上直接管理多套相关的业务数据（如商品、交易、联系人等），无需后端服务器或云数据库。

**核心架构原则：**

* **技术栈:**
  * **前端:** 原生 JavaScript (ES6+), HTML5, CSS3。不使用任何外部框架，如 React, Vue, 或 Angular。
  * **数据存储:** “数据库”由用户选定的本地目录中的一组带有 YAML frontmatter 的 Markdown (`.md`) 文件组成。
  * **数据解析:** 使用 `js-yaml` 库来解析和序列化 `.md` 文件 YAML frontmatter 中的数据。
  * **图表绘制:** 使用 `frappe-charts` 库在仪表盘上显示销售趋势图。
  * **文件系统访问:** 利用现代的**文件系统访问 API** (`window.showDirectoryPicker`) 来获取对用户所选数据目录的持久化读写权限。
  * **会话持久化:** 使用 **IndexedDB** 存储目录句柄（directory handle），使得应用在后续访问时能自动重新连接到数据目录，而无需用户重新选择。
* **应用结构:**
  * 单个 `index.html` 文件作为入口点。
  * 所有样式包含在 `style.css` 文件中。
  * 所有应用逻辑，包括路由、数据操作和 DOM 渲染，都包含在 `app.js` 文件中。
* **状态管理:**
  * `app.js` 中的一个全局 `state` 对象将持有从文件加载的所有数据、当前视图、排序配置和文件句柄。所有的 UI 渲染都应该是这个 state 的函数。

### 2. 核心功能模块描述

#### 2.1. 主布局与导航

* **侧边栏:** 实现一个可折叠的侧边栏用于导航。
  * 应有一个展开宽度（例如 260px）和一个折叠宽度（例如 80px）。
  * 折叠时只显示图标，展开时显示图标和文本标签。
  * 导航链接包括：“数据汇总”、“mc”、“商品”、“赠品”，以及三种交易类型：“微信交易”、“闲鱼交易”、“赠品交易”。
  * 当前激活的视图应在侧边栏中高亮显示。
* **主内容区:** 一个灵活的区域，用于显示当前选定视图的内容。

#### 2.2. 数据持久化与初始化

* **初始状态:** 首次加载时，显示一个欢迎界面，提示用户选择他们的数据目录。
* **目录选择:** 实现一个按钮，触发 `window.showDirectoryPicker`。
* **权限与存储:** 一旦选定目录，请求读写权限。将返回的 `directoryHandle` 存储在 IndexedDB 中。
* **数据加载:** 在后续加载时，尝试从 IndexedDB 检索句柄。如果成功，验证权限并自动从目录中加载所有 `.md` 文件到全局 `state` 对象。如果任何 `.md` 文件不存在，应自动创建。

#### 2.3. 数据汇总视图 (`data-view="dashboard"`)

这是默认视图。它提供了所有来自微信、闲鱼和赠品交易数据的顶层摘要。

* **指标卡片:** 显示三个主要指标：
  1. **销售总额:** 所有交易的 `total_payable` 之和。
  2. **总利润:** 所有交易的 `profit` 之和。
  3. **总交易笔数:** 所有交易的总数量。
* **渠道汇总:** 显示每个渠道（微信、闲鱼、赠品）的销售额和订单数量的分解视图。
* **交易趋势图:**
  * 使用 `frappe-charts` 创建一个折线/条形组合图。
  * 将每个渠道每日的销售额 (`total_payable`) 显示为堆叠条形图。
  * 将每日的总利润显示为覆盖在上方的折线图。
  * 提供时间范围选择器（例如“近7日”、“近30日”、“全部”）来筛选图表数据。
* **数据洞察:**
  * 显示“平均客单价”和“最高客单价”。
  * 按所有交易中售出的总数量列出销量前5的商品/赠品。

#### 2.4. 数据表格视图

所有其他视图都是数据表。它们必须共享一致的结构和功能。

* **显示:** 在 HTML `<table>` 中渲染所选表格的数据（`mcs`, `products`, `gifts`, `wechat_deals` 等）。
* **排序:** 所有可排序的列都应有一个表头，点击时可按该列对表格数据进行排序。再次点击应反转排序顺序（升序/降序）。
* **操作:** 每一行必须有一个“操作”列，包含“编辑”和“删除”按钮。
* **交易特定视图:** 对于交易表，清晰地显示嵌套的项目（商品/赠品）。如果单笔交易有多个项目，交易级别的信息（如昵称、状态）应使用 `rowspan` 跨越该交易的所有行。
* **工具提示:** 在交易表上，鼠标悬停在昵称上时应显示一个工具提示，内容为该交易的 `notes` 字段。

#### 2.5. 添加/编辑模态框

这是一个关键的、多用途的组件，用于创建和更新记录。

* **动态表单生成:** 模态框的表单字段必须根据正在编辑的表动态生成（例如，'mcs' 的表单很简单，'wechat_deals' 的表单很复杂）。
* **交易表单逻辑:**
  * **项目管理:** 表单必须允许向一笔交易中添加多个商品/赠品。包括一个可搜索的、包含可用商品/赠品的多选列表和一个“添加”按钮。
  * **项目行:** 每个添加的项目应显示为一行，包含字段：商品/赠品名称（下拉菜单）、MC 名称（下拉菜单）、数量和一个“已购买”复选框。
  * **自动计算:** 实现逻辑以自动计算财务字段。
    1. `total_product_price`: 交易中所有项目 `(item.price * item.quantity)` 的总和。
    2. `total_payable`: 这取决于交易类型。
       * 对于微信/闲鱼交易: `total_product_price + shipping_fee + agent_fee`。
       * 对于赠品交易: `total_product_price + shipping_fee`。
    3. `profit`:
       * 对于微信/闲鱼交易: `agent_fee + shipping_fee - 6`。
       * 对于赠品交易: `total_payable - 6`。
  * **用户覆盖:** 如果用户手动编辑了一个计算字段（例如 `total_payable`），则对该特定字段的自动计算应在当前会话中停止。
* **验证:**
  * 必填字段（如 `nickname`）不能为空。
  * `mcs`、`products` 和 `gifts` 的 `name` 字段必须是唯一的。
  * 交易的 `nickname` 必须在*所有*交易表中是唯一的。如果输入了重复项，则显示验证错误。
* **保存:**
  * 一个“保存”按钮会更新 `state` 对象并触发 `saveDataFile` 函数。
  * 一个可选的“保存并继续添加”按钮，保存当前记录然后清空表单以供新的输入，并将 `generation_time` 预填充为当前时间。

#### 2.6. 通知

* 实现一个 toast 通知系统，为保存、删除或错误等操作提供用户反馈。Toast 通知应出现在角落，根据类型（信息、警告、错误）进行颜色编码，并在几秒钟后自动消失。

### 3. 数据模式与关系

数据被结构化为多个“表”，每个表都是一个 `.md` 文件。

#### 3.1. 关系图 (概念性)

**代码段**

```
erDiagram
    mcs ||--o{ wechat_deals_products : "分配给"
    mcs ||--o{ xianyu_deals_products : "分配给"
    mcs ||--o{ other_deals_mc_items : "分配给"
  
    products ||--o{ wechat_deals_products : "包含于"
    products ||--o{ xianyu_deals_products : "包含于"
  
    gifts ||--o{ other_deals_mc_items : "包含于"

    wechat_deals {
        string id PK
        string status
        string nickname
        datetime shipping_due_time
        float total_product_price
        float shipping_fee
        float agent_fee
        float total_payable
        float profit
        datetime generation_time
    }
  
    xianyu_deals {
        string id PK
        string status
        string nickname
        datetime shipping_due_time
        float total_product_price
        float shipping_fee
        float agent_fee
        float total_payable
        float profit
        datetime generation_time
    }

    other_deals {
        string id PK
        string status
        string nickname
        datetime shipping_due_time
        float total_price
        float shipping_fee
        float profit
        datetime generation_time
    }

    wechat_deals ||--|{ wechat_deals_products : "包含"
    xianyu_deals ||--|{ xianyu_deals_products : "包含"
    other_deals ||--|{ other_deals_mc_items : "包含"

```

#### 3.2. 字段说明

表: mcs.md

| 字段名 | 数据类型 | 描述 | 备注 |

| :--- | :--- | :--- | :--- |

| id | 字符串 | 唯一标识符。 | 自动生成，例如 mf5j1omonimd3juyt5h。 |

| name | 字符串 | MC（明星）的姓名。 | 必须唯一。 |

表: products.md

| 字段名 | 数据类型 | 描述 | 备注 |

| :--- | :--- | :--- | :--- |

| id | 字符串 | 唯一标识符。 | 自动生成。 |

| name | 字符串 | 商品名称。 | 必须唯一。 |

| price | 浮点数 | 商品单价。 | |

表: gifts.md

| 字段名 | 数据类型 | 描述 | 备注 |

| :--- | :--- | :--- | :--- |

| id | 字符串 | 唯一标识符。 | 自动生成。 |

| name | 字符串 | 赠品名称。 | 必须唯一。 |

| price | 浮点数 | 赠品的基础成本/价值。 | 用于利润计算。 |

表: wechat_deals.md & xianyu_deals.md

| 字段名 | 数据类型 | 描述 | 备注 |

| :--- | :--- | :--- | :--- |

| id | 字符串 | 交易的唯一标识符。 | 自动生成。 |

| status | 字符串 | 订单状态。 | 枚举: 处理中, 已完成, 已取消。 |

| nickname | 字符串 | 顾客昵称。 | 必须在所有交易表中唯一。 |

| shipping_due_time| datetime | 要求发货时间。 | 格式: YYYY-MM-DD HH:MM。 |

| total_product_price| 浮点数 | 所有商品价格的总和。 | 自动计算。 |

| shipping_fee| 浮点数 | 运费。 | 默认为 8。 |

| agent_fee | 浮点数 | 代购费。 | 默认为 20。 |

| total_payable | 浮点数 | 顾客需要支付的总金额。 | 自动计算。 |

| profit | 浮点数 | 此交易的利润。 | 自动计算。 |

| tracking_number| 字符串 | 物流单号。 | 可选。 |

| payer_mark | 整数 | 用于特殊付款状态的标记。 | 0 或 1，默认为 0。 |

| generation_time| datetime | 交易创建时的时间戳。 | 格式: YYYY-MM-DD HH:MM。 |

| last_modified_time| datetime | 最后更新的时间戳。 | 格式: YYYY-MM-DD HH:MM。 |

| notes | 字符串 | 关于订单的附加说明。 | 多行文本。 |

| products | 对象数组 | 交易中的商品列表。 | |

| products[].id| 字符串 | 此订单项的唯一ID。 | 自动生成。 |

| products[].productId| 字符串 | 引用 products.id 的外键。 | |

| products[].name | 字符串 | 商品名称（非规范化）。 | |

| products[].price | 浮点数 | 销售时的商品价格。 | |

| products[].quantity | 整数 | 此商品的数量。 | |

| products[].mcId | 字符串 | 引用 mcs.id 的外键。 | |

| products[].mc_name | 字符串 | MC 名称（非规范化）。 | |

| products[].is_purchased| 布尔值 | 此项目是否已采购。 | |

表: other_deals.md

此表与其它交易表类似，但用于追踪赠品交易，并具有更简单的费用结构。

| 字段名 | 数据类型 | 描述 | 备注 |

| :--- | :--- | :--- | :--- |

| id | 字符串 | 交易的唯一标识符。 | 自动生成。 |

| status | 字符串 | 订单状态。 | 枚举: 处理中, 已完成。 |

| nickname | 字符串 | 顾客昵称。 | 必须在所有交易表中唯一。 |

| ... | ... | 其他字段如 shipping_due_time, total_price (代替 total_product_price), shipping_fee, total_payable, profit, tracking_number, generation_time, notes 与上述类似。 | 在源数据中 total_price 和 total_product_price 被互换使用；为保持一致性，统一标准化为 total_product_price。 |

| mc_items | 对象数组 | 交易中的赠品列表。 | 注意键是 mc_items 而不是 products。 |

| mc_items[].giftId| 字符串 | 引用 gifts.id 的外键。 | 注意键是 giftId 而不是 productId。 |

| ... | ... | mc_items 内的其他字段结构与上述 products 相同。 | |

### 4. API 规范 (概念性内部函数)

由于这是一个客户端应用，这些不是 REST API，而是 `app.js` 必须实现的核心数据操作函数。

| 函数                                      | 描述                                                                                      | 参数                                                  | 返回值            |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------- |
| `loadAllData()`                         | 从目录句柄读取所有 `.md`文件并填充 `state.data`。                                     | -                                                     | `Promise<void>` |
| `saveDataFile(tableName)`               | 将给定表的数据序列化为 YAML 并将其写入相应的 `.md`文件。                                | `tableName: string`                                 | `Promise<void>` |
| `getRecordById(tableName, id)`          | 通过 ID 从 state 中检索单条记录。                                                         | `tableName: string`,`id: string`                  | `Object \| null` |
| `createRecord(tableName, data)`         | 向 state 中添加一条新记录，生成 ID 和时间戳，然后调用 `saveDataFile`。                  | `tableName: string`,`data: Object`                | `Promise<void>` |
| `updateRecord(tableName, id, data)`     | 用新数据更新 state 中的现有记录，更新 `last_modified_time`，然后调用 `saveDataFile`。 | `tableName: string`,`id: string`,`data: Object` | `Promise<void>` |
| `deleteRecord(tableName, id)`           | 通过 ID 从 state 中删除一条记录，然后调用 `saveDataFile`。                              | `tableName: string`,`id: string`                  | `Promise<void>` |
| `isNicknameUnique(nickname, currentId)` | 检查昵称是否在所有交易表中唯一，排除当前正在编辑的记录。                                  | `nickname: string`,`currentId: string`            | `boolean`       |

### 5. 业务逻辑流程图

#### 5.1. 应用初始化流程

1. **启动 `init()`**
2. 设置事件监听器。
3. **尝试从 IndexedDB 加载 `directoryHandle`。**
4. **是否找到句柄?**
   * **是:**
     1. 请求/验证文件系统权限。
     2. **权限是否被授予?**
        * **是:** 调用 `loadAllData()`，然后 `render()` 仪表盘。
        * **否:** 显示“权限被拒绝”的 toast 通知，调用 `renderInitialWelcome()`。
   * **否:** 调用 `renderInitialWelcome()`。
5. **结束。**

#### 5.2. 保存一笔新交易流程

1. **用户在交易视图上点击“添加新记录”。**
2. 调用 `openModal('add', 'tableName')`。
3. **模态框根据指定的交易类型渲染动态表单。**
4. **用户交互:**
   * 填写基本信息（`nickname`, `status` 等）。
   * 从选择器中选择商品/赠品，然后点击“添加项目”。
   * 对于每个添加的项目，在“项目列表”中出现一个新行。
   * 用户为每个项目调整数量并分配一个 MC。
5. **实时计算 (`updateCalculatedFields()`):**
   * 当项目列表（添加、移除、更改数量）或费用输入发生任何变化时：
   * 重新计算 `total_product_price`。
   * 如果用户没有手动编辑 `total_payable` 或 `profit`，则根据 2.5 节中的公式重新计算它们。
   * 更新表单输入字段中的值。
6. **用户点击“保存”。**
7. **触发 `handleSave()`:**
   * 执行验证（检查必填字段，检查昵称唯一性）。
   * 如果验证失败，显示错误并停止。
   * 从表单数据创建一个新的交易对象。
   * 生成一个唯一的 `id` 并设置 `generation_time` 和 `last_modified_time`。
   * 从表单中的项目行构建 `products` 或 `mc_items` 数组。
   * 将新的交易对象推入 `state.data` 中正确的数组。
   * 调用 `saveDataFile(tableName)`。
   * 显示“成功”的 toast 通知。
   * 调用 `closeModal()` 并 `render()` 更新后的表格视图。
8. **结束。**
