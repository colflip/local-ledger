# [local-ledger](https://github.com/colflip/local-ledger)

A pure client-side data management tool that uses the browser's File System Access API to read and write local files directly, requiring no backend service.

## Key Features

* **Local-First** : All data is stored in a user-specified local folder, ensuring privacy and security with no risk of data leaks.
* **Serverless** : Zero server costs. It can be deployed on any static hosting platform or run directly locally.
* **Dashboard** : Provides a visual summary of key metrics like sales, profit, and order volume, with a built-in dynamic chart for trend analysis.
* **Multi-Module Management** : Supports full CRUD (Create, Read, Update, Delete) operations for various data types, including Products, Gifts, MCs, and different deal types (WeChat, Xianyu, Gifts).
* **Modern UX** :
* Table data sorting.
* In-modal quick search for products/gifts.
* Automatic default value population to streamline operations.
* **Responsive Design** : Adapts to desktops, tablets, and mobile devices for a seamless experience on any screen.

## Tech Stack

* **Frontend** : HTML5, CSS3, JavaScript (ES6+)
* **Core API** : [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API)
* **Dependencies** :
* [JS-YAML](https://github.com/nodeca/js-yaml): For parsing and serializing YAML data stored in `.md` files.
* [Frappe Charts](https://frappe.io/charts): For rendering charts on the dashboard page.

## Getting Started

#### 1. Requirements

This project relies on the `File System Access API`, which requires a modern browser that supports it, such as the latest versions of **Chrome** or  **Microsoft Edge** .

#### 2. Initial Setup

1. When you first open the application in your browser, you will be prompted to select a folder to store your data.
2. It is **strongly recommended** to create a new, dedicated folder next to your project directory (e.g., named `data`) and select it in the prompt.
3. After granting permission, the application will automatically create the necessary data files (e.g., `products.md`, `wechat_deals.md`, etc.) in that folder.

## Data Structure

All application data is stored as **YAML Front Matter** within `.md` (Markdown) files. Each file corresponds to a specific data type; for example, `products.md` stores all product data.

This design makes the data human-readable and easily recognizable and editable by other Markdown-aware tools like Obsidian, Typora, or VS Code.

 **Example Data File (`gifts.md`)** :

**YAML**

```
---
- id: "lwm2qps9l7a149k"
  name: "Sample Gift A"
  price: 0
- id: "lwm2qrzbl7b290x"
  name: "Sample Gift B"
  price: 10.5
---
```

## Deployment

This is a purely static application and can be easily deployed to any static site hosting service, such as:

* Netlify
* Vercel
* GitHub Pages
* Cloudflare Pages
