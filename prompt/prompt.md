## 1. Project Architecture Explanation

You are to build a **Client-Side Single-Page Application (SPA)** called "Local Data Manager". This application allows users to manage several sets of related business data (e.g., products, deals, contacts) directly on their local machine without a backend server or cloud database.

**Core Architectural Principles:**

* **Technology Stack:**
  * **Frontend:** Vanilla JavaScript (ES6+), HTML5, CSS3. No external frameworks like React, Vue, or Angular are to be used.
  * **Data Storage:** The "database" consists of a set of Markdown files (`.md`) with YAML frontmatter located in a user-selected local directory.
  * **Data Parsing:** Use the `js-yaml` library to parse and serialize data from/to the YAML frontmatter of the `.md` files.
  * **Charting:** Use the `frappe-charts` library to display a sales trend chart on the dashboard.
  * **File System Access:** Utilize the modern **File System Access API** (`window.showDirectoryPicker`) to gain persistent read/write access to the user's chosen data directory.
  * **Session Persistence:** Use **IndexedDB** to store the directory handle, allowing the application to automatically reconnect to the data directory on subsequent visits without requiring the user to re-select it.
* **Application Structure:**
  * A single `index.html` file serves as the entry point.
  * All styling is contained within `style.css`.
  * All application logic, including routing, data manipulation, and DOM rendering, is contained within `app.js`.
* **State Management:**
  * A single global `state` object in `app.js` will hold all loaded data from the files, the current view, sorting configurations, and file handles. All UI rendering should be a function of this state.

### 2. Core Functional Modules Description

#### 2.1. Main Layout & Navigation

* **Sidebar:** Implement a collapsible sidebar for navigation.
  * It should have an expanded width (e.g., 260px) and a collapsed width (e.g., 80px).
  * When collapsed, it should only show icons. When expanded, it should show icons and text labels.
  * Navigation links include: "数据汇总" (Dashboard), "mc", "商品" (Products), "赠品" (Gifts), and three types of deals: "微信交易", "闲鱼交易", "赠品交易".
  * The active view should be highlighted in the sidebar.
* **Main Content Area:** A flexible area that displays the content for the currently selected view.

#### 2.2. Data Persistence & Initialization

* **Initial State:** On first load, display a welcome screen prompting the user to select their data directory.
* **Directory Selection:** Implement a button that triggers `window.showDirectoryPicker`.
* **Permission & Storage:** Once a directory is selected, request read/write permissions. Store the returned `directoryHandle` in IndexedDB.
* **Data Loading:** On subsequent loads, attempt to retrieve the handle from IndexedDB. If successful, verify permissions and automatically load all `.md` files from the directory into the global `state` object. If any `.md` file does not exist, it should be created automatically.

#### 2.3. Dashboard View (`data-view="dashboard"`)

This is the default view. It provides a high-level summary of all transaction data from WeChat, Xianyu, and Other deals.

* **Metric Cards:** Display three main metrics:
  1. **销售总额 (Total Sales):** Sum of `total_payable` from all deals.
  2. **总利润 (Total Profit):** Sum of `profit` from all deals.
  3. **总交易笔数 (Total Orders):** Total count of all deals.
* **Channel Summary:** Display a breakdown of sales and order counts for each channel (WeChat, Xianyu, Other).
* **Transaction Trend Chart:**
  * Use `frappe-charts` to create a line/bar combination chart.
  * Display sales volume (`total_payable`) per day for each channel as stacked bars.
  * Display total profit per day as an overlaying line chart.
  * Provide time range selectors (e.g., "近7日", "近30日", "全部") to filter the chart data.
* **Data Insights:**
  * Display "平均客单价" (Average Order Value) and "最高客单价" (Highest Order Value).
  * List the Top 5 best-selling products/gifts by total quantity sold across all deals.

#### 2.4. Data Table Views

All other views are data tables. They must share a consistent structure and functionality.

* **Display:** Render the data for the selected table (`mcs`, `products`, `gifts`, `wechat_deals`, etc.) in an HTML `<table>`.
* **Sorting:** All sortable columns should have a header that, when clicked, sorts the table data by that column. Clicking again should reverse the sort order (ASC/DESC).
* **Actions:** Each row must have an "Actions" column with "Edit" and "Delete" buttons.
* **Deal-Specific View:** For deal tables, display nested items (products/gifts) clearly. If a single deal has multiple items, the deal-level information (like Nickname, Status) should span across all rows for that deal using `rowspan`.
* **Tooltips:** On deal tables, hovering over a nickname should show a tooltip with the content of the `notes` field for that deal.

#### 2.5. Add/Edit Modal

This is a critical, multi-purpose component for creating and updating records.

* **Dynamic Form Generation:** The modal's form fields must be generated dynamically based on the table being edited (e.g., 'mcs' form is simple, 'wechat_deals' form is complex).
* **Deal Form Logic:**
  * **Item Management:** The form must allow adding multiple products/gifts to a deal. Include a searchable multi-select list of available products/gifts and an "Add" button.
  * **Item Rows:** Each added item should appear as a row with fields for: Product/Gift Name (dropdown), MC Name (dropdown), Quantity, and a "Purchased" checkbox.
  * **Automatic Calculation:** Implement logic to automatically calculate financial fields.
    1. `total_product_price`: The sum of `(item.price * item.quantity)` for all items in the deal.
    2. `total_payable`: This depends on the deal type.
       * For WeChat/Xianyu: `total_product_price + shipping_fee + agent_fee`.
       * For Other Deals: `total_product_price + shipping_fee`.
    3. `profit`:
       * For WeChat/Xianyu: `agent_fee + shipping_fee - 6`.
       * For Other Deals: `total_payable - 6`.
  * **User Override:** If a user manually edits a calculated field (e.g., `total_payable`), the automatic calculation for that specific field should stop for that session.
* **Validation:**
  * Required fields (e.g., `nickname`) must not be empty.
  * The `name` field for `mcs`, `products`, and `gifts` must be unique.
  * The `nickname` for deals must be unique across *all* deal tables. Show a validation error if a duplicate is entered.
* **Saving:**
  * A "Save" button updates the `state` object and triggers the `saveDataFile` function.
  * An optional "Save and Continue Adding" button saves the current record and then clears the form for new input, pre-filling the `generation_time` to the current time.

#### 2.6. Notifications

* Implement a toast notification system to provide user feedback for actions like saving, deleting, or errors. Toasts should appear in a corner, be color-coded by type (info, warning, error), and automatically disappear after a few seconds.

### 3. Data Schema and Relationships

The data is structured across multiple "tables," where each table is a `.md` file.

#### 3.1. Relationship Diagram (Conceptual)

**代码段**

```
erDiagram
    mcs ||--o{ wechat_deals_products : "assigned to"
    mcs ||--o{ xianyu_deals_products : "assigned to"
    mcs ||--o{ other_deals_mc_items : "assigned to"
  
    products ||--o{ wechat_deals_products : "included in"
    products ||--o{ xianyu_deals_products : "included in"
  
    gifts ||--o{ other_deals_mc_items : "included in"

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

    wechat_deals ||--|{ wechat_deals_products : "contains"
    xianyu_deals ||--|{ xianyu_deals_products : "contains"
    other_deals ||--|{ other_deals_mc_items : "contains"

```

#### 3.2. Field Explanations

Table: mcs.md

| Field Name | Data Type | Description | Notes |

| :--- | :--- | :--- | :--- |

| id | string | Unique identifier. | Auto-generated, e.g., mf5j1omonimd3juyt5h |

| name | string | The name of the MC (celebrity). | Must be unique. |

Table: products.md

| Field Name | Data Type | Description | Notes |

| :--- | :--- | :--- | :--- |

| id | string | Unique identifier. | Auto-generated. |

| name | string | The name of the product. | Must be unique. |

| price | float | The unit price of the product. | |

Table: gifts.md

| Field Name | Data Type | Description | Notes |

| :--- | :--- | :--- | :--- |

| id | string | Unique identifier. | Auto-generated. |

| name | string | The name of the gift item. | Must be unique. |

| price | float | The base cost/value of the gift. | Used for profit calculation. |

Table: wechat_deals.md & xianyu_deals.md

| Field Name | Data Type | Description | Notes |

| :--- | :--- | :--- | :--- |

| id | string | Unique identifier for the deal. | Auto-generated. |

| status | string | Order status. | Enum: 处理中, 已完成, 已取消. |

| nickname | string | Customer's nickname. | Must be unique across all deal tables. |

| shipping_due_time| datetime | Deadline for shipping. | Format: YYYY-MM-DD HH:MM. |

| total_product_price| float | Sum of prices of all products. | Auto-calculated. |

| shipping_fee| float | Shipping cost. | Defaults to 8. |

| agent_fee | float | Agent/proxy fee. | Defaults to 20. |

| total_payable | float | Total amount customer needs to pay. | Auto-calculated. |

| profit | float | Profit from this deal. | Auto-calculated. |

| tracking_number| string | Logistics tracking number. | Optional. |

| payer_mark | integer | A flag for special payment status. | 0 or 1. Defaults to 0. |

| generation_time| datetime | Timestamp when the deal was created. | Format: YYYY-MM-DD HH:MM. |

| last_modified_time| datetime | Timestamp of the last update. | Format: YYYY-MM-DD HH:MM. |

| notes | string | Additional notes about the order. | Multi-line text. |

| products | Array`<Object>` | List of products in the deal. | |

| products[].id| string | Unique ID for this line item. | Auto-generated. |

| products[].productId| string | Foreign key referencing products.id. | |

| products[].name | string | Product name (denormalized). | |

| products[].price | float | Product price at time of sale. | |

| products[].quantity | integer | Quantity of this product. | |

| products[].mcId | string | Foreign key referencing mcs.id. | |

| products[].mc_name | string | MC name (denormalized). | |

| products[].is_purchased| boolean | Whether the item has been sourced. | |

Table: other_deals.md

This table is similar to the other deals but tracks gift transactions and has a simpler fee structure.

| Field Name | Data Type | Description | Notes |

| :--- | :--- | :--- | :--- |

| id | string | Unique identifier for the deal. | Auto-generated. |

| status | string | Order status. | Enum: 处理中, 已完成. |

| nickname | string | Customer's nickname. | Must be unique across all deal tables. |

| ... | ... | Other fields like shipping_due_time, total_price (instead of total_product_price), shipping_fee, total_payable, profit, tracking_number, generation_time, notes are similar to above. | total_price and total_product_price are used interchangeably in the source data; standardize on total_product_price for consistency. |

| mc_items | Array`<Object>` | List of gifts in the deal. | Note the key is mc_items, not products. |

| mc_items[].giftId| string | Foreign key referencing gifts.id. | Note the key is giftId, not productId. |

| ... | ... | Other fields within mc_items are identical in structure to products above. | |

### 4. API Specification (Conceptual Internal Functions)

Since this is a client-side application, these are not REST APIs but represent the core data manipulation functions that `app.js` must implement.

| Function                                  | Description                                                                                                         | Parameters                                            | Returns           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------- |
| `loadAllData()`                         | Reads all `.md`files from the directory handle and populates `state.data`.                                      | -                                                     | `Promise<void>` |
| `saveDataFile(tableName)`               | Serializes the data for a given table to YAML and writes it to the corresponding `.md`file.                       | `tableName: string`                                 | `Promise<void>` |
| `getRecordById(tableName, id)`          | Retrieves a single record from the state by its ID.                                                                 | `tableName: string`,`id: string`                  | `Object \| null` |
| `createRecord(tableName, data)`         | Adds a new record to the state, generates an ID and timestamps, then calls `saveDataFile`.                        | `tableName: string`,`data: Object`                | `Promise<void>` |
| `updateRecord(tableName, id, data)`     | Updates an existing record in the state with new data, updates `last_modified_time`, then calls `saveDataFile`. | `tableName: string`,`id: string`,`data: Object` | `Promise<void>` |
| `deleteRecord(tableName, id)`           | Removes a record from the state by its ID, then calls `saveDataFile`.                                             | `tableName: string`,`id: string`                  | `Promise<void>` |
| `isNicknameUnique(nickname, currentId)` | Checks if a nickname is unique across all deal tables, excluding the current record being edited.                   | `nickname: string`,`currentId: string`            | `boolean`       |

### 5. Business Logic Flowcharts

#### 5.1. Application Initialization Flow

1. **Start `init()`**
2. Setup Event Listeners.
3. **Try to load `directoryHandle` from IndexedDB.**
4. **Handle Found?**
   * **Yes:**
     1. Request/Verify file system permissions.
     2. **Permission Granted?**
        * **Yes:** Call `loadAllData()`, then `render()` dashboard.
        * **No:** Show "Permission Denied" toast, `renderInitialWelcome()`.
   * **No:** `renderInitialWelcome()`.
5. **End.**

#### 5.2. Saving a New Deal Flow

1. **User clicks "Add New Record" on a deal view.**
2. `openModal('add', 'tableName')` is called.
3. **The modal is rendered with a dynamic form for the specified deal type.**
4. **User Interaction:**
   * Fills in basic info (`nickname`, `status`, etc.).
   * Selects products/gifts from the selector and clicks "Add Item".
   * For each added item, a new row appears in the "Item List".
   * The user adjusts quantities and assigns an MC for each item.
5. **Live Calculation (`updateCalculatedFields()`):**
   * On any change to the item list (add, remove, change quantity) or fee inputs:
   * Recalculate `total_product_price`.
   * If the user has not manually edited `total_payable` or `profit`, recalculate them based on the formulas in Section 2.5.
   * Update the values in the form's input fields.
6. **User clicks "Save".**
7. **`handleSave()` is triggered:**
   * Perform validation (check required fields, check nickname uniqueness).
   * If validation fails, show errors and stop.
   * Create a new deal object from form data.
   * Generate a unique `id` and set `generation_time` and `last_modified_time`.
   * Construct the `products` or `mc_items` array from the item rows in the form.
   * Push the new deal object into the correct array in `state.data`.
   * Call `saveDataFile(tableName)`.
   * Show a "Success" toast.
   * `closeModal()` and `render()` the updated table view.
8. **End.**
