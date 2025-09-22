// app.js
'use strict';

document.addEventListener('DOMContentLoaded', () => {

    // --- 全局状态和DOM元素 ---
    const state = {
        currentView: 'dashboard',
        directoryHandle: null,
        data: {
            mcs: [], products: [], gifts: [],
            wechat_deals: [], xianyu_deals: [], other_deals: []
        },
        fileHandles: {},
        lastSaveTime: null,
        sortConfig: {
            key: 'generation_time',
            direction: 'desc'
        }
    };
    
    let modalBaselineTime = null; 
    let trendChartInstance = null;
    let userModifiedFees = {}; // 跟踪用户是否手动修改了费用字段

    const dom = {
        sidebar: document.getElementById('sidebar'),
        sidebarToggle: document.getElementById('sidebar-toggle'),
        sidebarMenuItems: document.querySelectorAll('.sidebar-menu li'),
        mainContent: document.getElementById('main-content'),
        modalContainer: document.getElementById('modal-container'),
        toastContainer: document.getElementById('toast-container'),
        customTooltip: document.getElementById('custom-tooltip'),
    };
    
    const TABLE_NAMES = ['mcs', 'products', 'gifts', 'wechat_deals', 'xianyu_deals', 'other_deals'];

    // --- IndexedDB 帮助函数 ---
    const DB_NAME = 'LocalDataManagerDB';
    const STORE_NAME = 'appState';
    let db;

    async function initDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);
            request.onerror = (event) => reject("IndexedDB error: " + request.errorCode);
            request.onsuccess = (event) => {
                db = event.target.result;
                resolve(db);
            };
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                db.createObjectStore(STORE_NAME);
            };
        });
    }

    async function saveDirectoryHandle(handle) {
        if (!db) await initDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.put(handle, 'directoryHandle');
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async function loadDirectoryHandle() {
        if (!db) await initDB();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readonly');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.get('directoryHandle');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function verifyPermission(fileHandle) {
        const options = { mode: 'readwrite' };
        if ((await fileHandle.queryPermission(options)) === 'granted') {
            return true;
        }
        if ((await fileHandle.requestPermission(options)) === 'granted') {
            return true;
        }
        return false;
    }

    // --- 初始化 ---
    init();

    async function init() {
        setupEventListeners();
        setupSidebarFooter();
        try {
            await initDB();
            const handle = await loadDirectoryHandle();
            if (handle) {
                showToast("检测到已保存的目录，正在请求权限...", 'info');
                const hasPermission = await verifyPermission(handle);
                if (hasPermission) {
                    state.directoryHandle = handle;
                    await loadAllData();
                    render();
                } else {
                    state.directoryHandle = null;
                    showToast("访问目录权限被拒绝，请重新选择。", 'warning');
                    renderInitialWelcome();
                }
            } else {
                renderInitialWelcome();
            }
        } catch (e) {
            console.error("初始化失败:", e);
            showToast("应用初始化失败，请检查浏览器设置。", 'error');
            renderInitialWelcome();
        }
    }

    // --- 事件监听设置 ---
    function setupEventListeners() {
        dom.sidebarToggle.addEventListener('click', () => {
            dom.sidebar.classList.toggle('collapsed');
        });

        dom.sidebarMenuItems.forEach(item => {
            item.addEventListener('click', () => {
                if (!state.directoryHandle) {
                    showToast('请先选择数据目录以启用功能', 'warning');
                    return;
                }
                const view = item.getAttribute('data-view');
                if (view) {
                    state.currentView = view;
                    state.sortConfig = { key: view.includes('_deals') || view === 'z_payment' ? 'generation_time' : 'name', direction: view.includes('_deals') || view === 'z_payment' ? 'desc' : 'asc' };
                    render();
                }
            });
        });
        
        dom.modalContainer.addEventListener('click', (e) => {
            if (e.target === dom.modalContainer) {
                closeModal();
            }
        });
    }
    
    function setupSidebarFooter() {
        const footer = document.querySelector('.sidebar-footer');
        if (!footer) return;
        footer.innerHTML = '';

        const folderIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`;
        const buttonText = `<span>更换目录</span>`;
        
        const changeDirBtn = createButton(`${folderIcon}${buttonText}`, 'btn-secondary', handleDirectoryPickAndLoad);
        footer.appendChild(changeDirBtn);
    }

    // --- 核心渲染函数 ---
    async function render() {
        if (!state.directoryHandle) {
            renderInitialWelcome();
            return;
        }
        dom.sidebarMenuItems.forEach(item => {
            item.classList.toggle('active', item.dataset.view === state.currentView);
        });

        dom.mainContent.innerHTML = '';
        const viewHeader = createViewHeader();
        dom.mainContent.appendChild(viewHeader);

        let viewContent;
        if (state.currentView === 'dashboard') {
            viewContent = await createDashboardView();
        } else {
            viewContent = createTableView();
        }
        dom.mainContent.appendChild(viewContent);

        if (state.currentView !== 'dashboard') {
            renderTable();
        }
    }

    function renderInitialWelcome() {
        dom.mainContent.innerHTML = `
            <div class="welcome-container">
                <h2>欢迎使用本地信息管理器</h2>
                <p>为了开始使用，您需要指定一个文件夹来存储您的数据文件。我们建议在您的项目文件夹中创建一个名为 <strong>"data"</strong> 的子文件夹，并选择它。</p>
                <button id="initial-select-dir" class="btn btn-primary">选择 "data" 文件夹</button>
            </div>
        `;
        document.getElementById('initial-select-dir').addEventListener('click', handleDirectoryPickAndLoad);
    }

    function createViewHeader() {
        const header = document.createElement('div');
        header.className = 'view-header';

        const titles = {
            dashboard: '数据汇总', mcs: 'MC 列表', products: '商品列表', gifts: '赠品列表',
            wechat_deals: '微信交易', xianyu_deals: '闲鱼交易', 
            other_deals: '赠品交易', z_payment: 'Z-Payment'
        };
        header.innerHTML = `<h2>${titles[state.currentView] || '未知视图'}</h2>`;

        const buttonContainer = document.createElement('div');
        buttonContainer.style.display = 'flex';
        buttonContainer.style.gap = '8px';
        
        if (state.currentView !== 'dashboard' && state.currentView !== 'z_payment') {
            const addBtn = createButton('&#43; 添加新记录', 'btn-primary', () => openModal('add', state.currentView));
            buttonContainer.appendChild(addBtn);
        }
        
        header.appendChild(buttonContainer);
        return header;
    }
    
    async function createDashboardView() {
        const dealsData = [
            ...state.data.wechat_deals.map(d => ({ ...d, source: 'wechat_deals', sourceName: '微信交易' })),
            ...state.data.xianyu_deals.map(d => ({ ...d, source: 'xianyu_deals', sourceName: '闲鱼交易' })),
            ...state.data.other_deals.map(d => ({ ...d, source: 'other_deals', sourceName: '赠品交易' })),
        ];
        const dealsToAnalyze = dealsData;

        const totalSales = dealsToAnalyze.reduce((sum, deal) => sum + (deal.total_payable || 0), 0);
        const totalProfit = dealsToAnalyze.reduce((sum, deal) => sum + (deal.profit || 0), 0);
        const totalOrders = dealsToAnalyze.length;
        
        const avgOrderValue = totalOrders > 0 ? (totalSales / totalOrders) : 0;
        const highestOrderValue = dealsToAnalyze.length > 0 ? Math.max(...dealsToAnalyze.map(d => d.total_payable || 0)) : 0;

        const productSales = {};
        dealsToAnalyze.forEach(deal => {
            const items = deal.products || deal.mc_items || [];
            items.forEach(item => {
                const id = item.productId || item.giftId;
                if (!productSales[id]) {
                    productSales[id] = { name: item.name, quantity: 0 };
                }
                productSales[id].quantity += item.quantity;
            });
        });
        const topProducts = Object.values(productSales).sort((a, b) => b.quantity - a.quantity);
        const top5Products = topProducts.slice(0, 5);
        
        const channelSummary = {
            wechat_deals: { name: '微信交易', orders: 0, sales: 0 },
            xianyu_deals: { name: '闲鱼交易', orders: 0, sales: 0 },
            other_deals: { name: '赠品交易', orders: 0, sales: 0 },
        };
        dealsToAnalyze.forEach(deal => {
            if (channelSummary[deal.source]) {
                channelSummary[deal.source].orders++;
                channelSummary[deal.source].sales += (deal.total_payable || 0);
            }
        });

        const view = document.createElement('div');
        view.className = 'dashboard';
        view.innerHTML = `
            <div class="dashboard-row row-1">
                <div class="metric-card">
                    <div class="icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg></div>
                    <div>
                        <div class="value">${totalSales.toFixed(2)}</div>
                        <div class="label">销售总额</div>
                    </div>
                </div>
                <div class="metric-card">
                    <div class="icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg></div>
                    <div>
                        <div class="value">${totalProfit.toFixed(2)}</div>
                        <div class="label">总利润</div>
                    </div>
                </div>
                <div class="metric-card">
                    <div class="icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><polyline points="17 11 19 13 23 9"></polyline></svg></div>
                    <div>
                        <div class="value">${totalOrders}</div>
                        <div class="label">总交易笔数</div>
                    </div>
                </div>
            </div>
            <div class="dashboard-row row-2">
                <div class="chart-container chart-container-channels">
                    <h3>各渠道汇总</h3>
                    <div class="channel-summary-grid">
                        ${Object.values(channelSummary).map(ch => `
                            <div class="channel-item">
                                <div class="channel-name">${ch.name}</div>
                                <div class="channel-stats">
                                    <div class="channel-sales">${ch.sales.toFixed(2)}</div>
                                    <div class="channel-orders">${ch.orders} 笔交易</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
                <div class="chart-container chart-container-trend">
                    <div class="chart-header">
                        <h3>交易趋势分析</h3>
                        <div class="time-range-selector">
                            <input type="radio" id="7days" name="time-range" value="7" checked><label for="7days">近7日</label>
                            <input type="radio" id="30days" name="time-range" value="30"><label for="30days">近30日</label>
                            <input type="radio" id="all" name="time-range" value="all"><label for="all">全部</label>
                        </div>
                    </div>
                    <div id="trend-chart"></div>
                </div>
                <div class="insight-card">
                    <h3>数据洞察</h3>
                    <div class="insight-item">
                      <span class="icon">💰</span>
                      <div><div class="value">${avgOrderValue.toFixed(2)}</div><div class="label">平均客单价</div></div>
                    </div>
                    <div class="insight-item">
                      <span class="icon">🚀</span>
                      <div><div class="value">${highestOrderValue.toFixed(2)}</div><div class="label">最高客单价</div></div>
                    </div>
                    <div class="insight-item">
                      <span class="icon">🏆</span>
                      <div>
                        <a href="#" id="view-all-top-products" class="top-products-link">热销商品 Top 5</a>
                        <div class="top-products-list">${top5Products.map(p => `<div class="top-product-item">${p.name} (售出 ${p.quantity} 件)</div>`).join('') || '无销售记录'}</div>
                      </div>
                    </div>
                </div>
            </div>
            <div class="dashboard-row row-3">
                <div class="dashboard-footer">
                    <span id="last-save-time">本地数据最后储存时间: ${state.lastSaveTime ? new Date(state.lastSaveTime).toLocaleString() : '尚未保存'}</span>
                    <a href="https://github.com/colflip/local-ledger" target="_blank" title="GitHub Repository">
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-github"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path></svg>
                    </a>
                </div>
            </div>
        `;
        
        setTimeout(() => {
            document.getElementById('view-all-top-products').addEventListener('click', (e) => {
                e.preventDefault();
                const top20Products = topProducts.slice(0, 20);
                const tableRows = top20Products.map((p, index) => `
                    <tr>
                        <td>#${index + 1}</td>
                        <td>${p.name}</td>
                        <td>${p.quantity} 件</td>
                    </tr>
                `).join('');

                const modalHTML = `
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3>热销商品 Top 20</h3>
                            <button class="close-modal-btn">&times;</button>
                        </div>
                        <div class="modal-body">
                            <table class="top-products-modal-table">
                                <thead>
                                    <tr>
                                        <th>排名</th>
                                        <th>商品/赠品名称</th>
                                        <th style="text-align: right;">下单量</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${tableRows}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
                dom.modalContainer.innerHTML = modalHTML;
                dom.modalContainer.classList.add('visible');
                dom.modalContainer.querySelector('.close-modal-btn').addEventListener('click', closeModal);
            });

            const renderTrendChart = (period) => {
                const now = new Date();
                now.setHours(23, 59, 59, 999);
                let startDate = new Date(0);
                if (period !== 'all') {
                    startDate = new Date(now);
                    startDate.setDate(now.getDate() - (period - 1));
                    startDate.setHours(0, 0, 0, 0);
                }

                const filteredDeals = dealsToAnalyze.filter(deal => {
                    const dealDate = new Date(deal.generation_time.replace(' ', 'T'));
                    return dealDate >= startDate && dealDate <= now;
                });
                
                const dailyData = {};
                
                let currentDate = new Date(startDate);
                if(filteredDeals.length > 0) {
                    const firstDate = new Date(Math.min(...filteredDeals.map(d => new Date(d.generation_time.replace(' ', 'T')))));
                    firstDate.setHours(0,0,0,0);
                    currentDate = period === 'all' ? firstDate : new Date(startDate);
                }
                
                while(currentDate <= now) {
                    const year = currentDate.getFullYear();
                    const month = (currentDate.getMonth() + 1).toString().padStart(2, '0');
                    const day = currentDate.getDate().toString().padStart(2, '0');
                    const dateString = `${year}-${month}-${day}`;

                    dailyData[dateString] = {
                        wechat_deals: 0, xianyu_deals: 0, other_deals: 0, totalProfit: 0
                    };
                    currentDate.setDate(currentDate.getDate() + 1);
                }

                filteredDeals.forEach(deal => {
                    const dealDate = new Date(deal.generation_time.replace(' ', 'T'));
                    const year = dealDate.getFullYear();
                    const month = (dealDate.getMonth() + 1).toString().padStart(2, '0');
                    const day = dealDate.getDate().toString().padStart(2, '0');
                    const dateString = `${year}-${month}-${day}`;
                    
                    if (dailyData[dateString]) {
                        dailyData[dateString][deal.source] += (deal.total_payable || 0);
                        dailyData[dateString].totalProfit += (deal.profit || 0);
                    }
                });

                const sortedDates = Object.keys(dailyData).sort();
                const chartData = {
                    labels: sortedDates.map(d => d.substring(5)),
                    datasets: [
                        { name: "微信交易", values: sortedDates.map(d => dailyData[d].wechat_deals) },
                        { name: "闲鱼交易", values: sortedDates.map(d => dailyData[d].xianyu_deals) },
                        { name: "赠品交易", values: sortedDates.map(d => dailyData[d].other_deals) },
                        { name: "总利润", values: sortedDates.map(d => dailyData[d].totalProfit), chartType: 'line' }
                    ]
                };

                const trendChartElement = document.getElementById('trend-chart');
                trendChartElement.innerHTML = '';

                // **修复**: 检查数据点是否足够渲染图表
                if (sortedDates.length < 2) {
                    if (filteredDeals.length > 0) {
                        trendChartElement.innerText = '数据点不足 (少于2个)，无法绘制趋势图。';
                    } else {
                        trendChartElement.innerText = '该时间范围内无交易数据。';
                    }
                } else {
                    trendChartInstance = new frappe.Chart("#trend-chart", {
                        data: chartData,
                        type: 'line',
                        height: 280,
                        colors: ['#22C55E', '#3B82F6', '#A855F7', '#64748B', '#F97316'],
                        lineOptions: { 
                            spline: 1, 
                            hideDots: 1,
                            heatline: 1,
                            regionFill: 1
                        },
                        axisOptions: { xAxisMode: 'tick', xIsSeries: true },
                        tooltipOptions: { formatTooltipY: d => `${(d || 0).toFixed(2)}` }
                    });
                }
            };

            document.querySelectorAll('input[name="time-range"]').forEach(radio => {
                radio.addEventListener('change', (e) => {
                    const period = e.target.value === 'all' ? 'all' : parseInt(e.target.value);
                    renderTrendChart(period);
                });
            });
            renderTrendChart(7);

        }, 0);

        return view;
    }


    function createTableView() {
        const container = document.createElement('div');
        container.className = 'table-container';
        container.innerHTML = `
            <table>
                <thead></thead>
                <tbody></tbody>
            </table>
        `;
        return container;
    }
    
    function renderTable() {
        const thead = dom.mainContent.querySelector('thead');
        const tbody = dom.mainContent.querySelector('tbody');
        if (!thead || !tbody) return;
    
        const { headers, data } = getTableData();
    
        thead.innerHTML = `<tr>${headers.map(h => {
            const sortableClass = h.sortKey ? 'sortable' : '';
            const sortDirectionClass = state.sortConfig.key === h.sortKey ? state.sortConfig.direction : '';
            const sortIcon = state.sortConfig.key === h.sortKey ? (state.sortConfig.direction === 'asc' ? '▲' : '▼') : '';
            return `<th class="${sortableClass} ${sortDirectionClass}" data-sort-key="${h.sortKey || ''}">
                        ${h.label} <span class="sort-icon">${sortIcon}</span>
                    </th>`;
        }).join('')}</tr>`;
    
        if (state.sortConfig.key) {
            data.sort((a, b) => {
                let valA = a[state.sortConfig.key];
                let valB = b[state.sortConfig.key];

                if (typeof valA === 'number' && typeof valB === 'number') {
                    return state.sortConfig.direction === 'asc' ? valA - valB : valB - valA;
                }
                if (typeof valA === 'string' && valA.match(/^\d{4}-\d{2}-\d{2}/)) {
                     valA = new Date(valA.replace(' ', 'T')).getTime();
                     valB = new Date(valB.replace(' ', 'T')).getTime();
                     return state.sortConfig.direction === 'asc' ? valA - valB : valB - valA;
                }
                
                return (valA || '').toString().localeCompare((valB || '').toString(), undefined, { numeric: true }) * (state.sortConfig.direction === 'asc' ? 1 : -1);
            });
        }
        
        tbody.innerHTML = '';
        const dealViews = ['wechat_deals', 'xianyu_deals', 'other_deals', 'z_payment'];
        
        if (dealViews.includes(state.currentView)) {
            data.forEach(deal => {
                const items = deal.products || deal.mc_items || [];
                const rowspan = items.length > 0 ? items.length : 1;
    
                if (items.length > 0) {
                    items.forEach((item, index) => {
                        const tr = document.createElement('tr');
                        tr.dataset.dealId = deal.id;
    
                        if (index === 0) {
                            tr.innerHTML = headers.map(h => {
                                const rowspanAttr = h.rowspan ? `rowspan="${rowspan}"` : '';
                                const content = h.key === 'item_list' ? renderItemListCell(item) : renderCell(deal, h.key);
                                return `<td ${rowspanAttr}>${content}</td>`;
                            }).join('');
                        } else {
                            tr.innerHTML = headers
                                .filter(h => !h.rowspan)
                                .map(h => `<td>${renderItemListCell(item)}</td>`)
                                .join('');
                        }
                        tbody.appendChild(tr);
                    });
                } else {
                    const tr = document.createElement('tr');
                    tr.dataset.dealId = deal.id;
                    tr.innerHTML = headers.map(h => `<td>${renderCell(deal, h.key)}</td>`).join('');
                    tbody.appendChild(tr);
                }
            });
        } else {
            data.forEach(item => {
                const tr = document.createElement('tr');
                tr.innerHTML = headers.map(h => `<td>${renderCell(item, h.key)}</td>`).join('');
                tbody.appendChild(tr);
            });
        }
        
        setupTableEventListeners(thead, tbody);
    }

    function setupTableEventListeners(thead, tbody){
        const tooltip = dom.customTooltip;

        thead.querySelectorAll('.sortable').forEach(th => {
            th.addEventListener('click', () => {
                const key = th.dataset.sortKey;
                if (!key) return;

                if (state.sortConfig.key === key) {
                    state.sortConfig.direction = state.sortConfig.direction === 'asc' ? 'desc' : 'asc';
                } else {
                    state.sortConfig.key = key;
                    state.sortConfig.direction = 'asc';
                }
                renderTable();
            });
        });

        tbody.addEventListener('click', (e) => {
            const deleteBtn = e.target.closest('.btn-delete');
            if(deleteBtn) {
                const id = deleteBtn.dataset.id;
                const sourceTable = deleteBtn.dataset.source || state.currentView;
                handleDelete(id, sourceTable);
                return;
            }
            
            const editBtn = e.target.closest('.btn-edit');
            if(editBtn) {
                const id = editBtn.dataset.id;
                const sourceTable = editBtn.dataset.source || state.currentView;
                openModal('edit', sourceTable, id);
                return;
            }
        });
        
        tbody.addEventListener('mouseover', (e) => {
            const tr = e.target.closest('tr[data-deal-id]');
            if (tr) {
                const dealId = tr.dataset.dealId;
                tbody.querySelectorAll(`tr[data-deal-id="${dealId}"]`).forEach(row => row.classList.add('highlight'));
            }
            
            const tooltipTarget = e.target.closest('[data-tooltip]');
            if (!tooltipTarget || !tooltip) return;

            tooltip.innerHTML = tooltipTarget.dataset.tooltip;
            tooltip.style.display = 'block';
        });

        tbody.addEventListener('mouseout', (e) => {
             const tr = e.target.closest('tr[data-deal-id]');
            if (tr) {
                const dealId = tr.dataset.dealId;
                tbody.querySelectorAll(`tr[data-deal-id="${dealId}"]`).forEach(row => row.classList.remove('highlight'));
            }

            const tooltipTarget = e.target.closest('[data-tooltip]');
            if (!tooltipTarget || !tooltip) return;
            tooltip.style.display = 'none';
        });
        
        tbody.addEventListener('mousemove', (e) => {
            if (tooltip.style.display === 'block') {
                tooltip.style.left = `${e.pageX + 15}px`;
                tooltip.style.top = `${e.pageY + 15}px`;
            }
        });
    }

    function getTableData() {
        let headers = [];
        let data = [];
        
        let wechatLikeHeaders = [
            { label: '状态', key: 'status', rowspan: true, sortKey: 'status' },
            { label: '下单昵称', key: 'nickname', rowspan: true, sortKey: 'nickname' },
            { label: '商品清单', key: 'item_list' }, 
            { label: '商品总价', key: 'total_product_price', rowspan: true, sortKey: 'total_product_price' },
            { label: '运费', key: 'shipping_fee', rowspan: true, sortKey: 'shipping_fee' },
            { label: '代购费', key: 'agent_fee', rowspan: true, sortKey: 'agent_fee' },
            { label: '应付总额', key: 'total_payable', rowspan: true, sortKey: 'total_payable' },
            { label: '利润', key: 'profit', rowspan: true, sortKey: 'profit' },
            { label: '要求发货时间', key: 'shipping_due_time', rowspan: true, sortKey: 'shipping_due_time' },
            { label: '物流单号', key: 'tracking_number', rowspan: true, sortKey: 'tracking_number' },
            { label: '操作', key: 'actions', rowspan: true }
        ];

        switch (state.currentView) {
            case 'mcs':
                headers = [
                    { label: '姓名', key: 'name', sortKey: 'name' }, 
                    { label: '操作', key: 'actions' }
                ];
                data = state.data.mcs;
                break;
            case 'products':
            case 'gifts':
                headers = [
                    { label: '名称', key: 'name', sortKey: 'name' }, 
                    { label: '价格', key: 'price', sortKey: 'price' }, 
                    { label: '操作', key: 'actions' }
                ];
                data = state.data[state.currentView];
                break;
            case 'wechat_deals':
            case 'xianyu_deals':
                headers = wechatLikeHeaders;
                data = state.data[state.currentView];
                break;
            case 'other_deals':
                headers = [
                    { label: '状态', key: 'status', rowspan: true, sortKey: 'status' },
                    { label: '下单昵称', key: 'nickname', rowspan: true, sortKey: 'nickname' },
                    { label: '赠品清单', key: 'item_list' },
                    { label: '总价', key: 'total_product_price', rowspan: true, sortKey: 'total_product_price' },
                    { label: '运费', key: 'shipping_fee', rowspan: true, sortKey: 'shipping_fee' },
                    { label: '应付总额', key: 'total_payable', rowspan: true, sortKey: 'total_payable' },
                    { label: '利润', key: 'profit', rowspan: true, sortKey: 'profit' },
                    { label: '要求发货时间', key: 'shipping_due_time', rowspan: true, sortKey: 'shipping_due_time' },
                    { label: '物流单号', key: 'tracking_number', rowspan: true, sortKey: 'tracking_number' },
                    { label: '操作', key: 'actions', rowspan: true }
                ];
                data = state.data.other_deals;
                break;
            case 'z_payment':
                 headers = [
                    { label: '来源渠道', key: 'source', rowspan: true, sortKey: 'source' },
                    ...wechatLikeHeaders
                ];
                data = [
                    ...state.data.wechat_deals.map(d => ({ ...d, source: '微信交易', sourceTable: 'wechat_deals' })),
                    ...state.data.xianyu_deals.map(d => ({ ...d, source: '闲鱼交易', sourceTable: 'xianyu_deals' })),
                ].filter(d => d.payer_mark === 1);
                break;
        }
        return { headers, data: [...data] };
    }

    function formatDateTimeForStorage(timeValue) {
        if (!timeValue) return ''; 
        let date = timeValue instanceof Date ? timeValue : new Date(timeValue);
        if (isNaN(date.getTime())) return '';

        const year = date.getFullYear();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');

        return `${year}-${month}-${day} ${hours}:${minutes}`;
    }

    function formatForDateTimeInput(storageString) {
        if (typeof storageString !== 'string' || !storageString.includes(' ')) {
            return '';
        }
        return storageString.replace(' ', 'T');
    }

    function renderCell(item, key) {
        if (key === 'item_list') return '无商品'; 
        
        const value = item[key];
        switch (key) {
            case 'name':
                return `<span class="cell-primary-text">${value || ''}</span>`;
            case 'nickname':
                const notes = item.notes ? item.notes.replace(/"/g, '&quot;') : '';
                return `<span class="cell-primary-text" ${notes ? `data-tooltip="备注: ${notes}"` : ''}>${value || ''}</span>`;
            case 'price':
            case 'total_payable':
            case 'profit':
            case 'total_product_price':
            case 'total_price':
            case 'shipping_fee':
            case 'agent_fee':
                return (value || 0).toFixed(2);
            case 'status':
                const statusMap = { '处理中': 'pending', '已完成': 'completed', '已取消': 'cancelled' };
                return `<span class="status-badge ${statusMap[value] || ''}">${value}</span>`;
            case 'actions':
                return `
                    <div class="actions-cell">
                        <button class="btn btn-secondary btn-sm btn-edit" data-id="${item.id}" data-source="${item.sourceTable || ''}">编辑</button>
                        <button class="btn btn-danger btn-sm btn-delete" data-id="${item.id}" data-source="${item.sourceTable || ''}">删除</button>
                    </div>`;
            case 'source':
                 return `<span>${item.source || ''}</span>`;
            case 'shipping_due_time':
            case 'generation_time':
                return formatDateTimeForStorage(value);
            default:
                return value === undefined || value === null ? '' : value;
        }
    }
    
    function renderItemListCell(item) {
        if (!item) return '无商品';
        const purchaseIcon = item.is_purchased ? '✅' : '❌';
        const mcName = item.mc_name ? `(${item.mc_name})` : '';
        return `${purchaseIcon} ${mcName} ${item.name} x ${item.quantity}`;
    }

    function openModal(mode, tableName, id = null) {
        userModifiedFees = {}; // 重置手动修改标志
        if (mode === 'add' && !modalBaselineTime) {
            modalBaselineTime = formatDateTimeForStorage(new Date());
        } else if (mode !== 'add') {
            modalBaselineTime = null;
        }
    
        const item = id ? state.data[tableName].find(i => i.id === id) : null;
        const modalContent = createModalContent(mode, tableName, item);
        dom.modalContainer.innerHTML = '';
        dom.modalContainer.appendChild(modalContent);
        setupModalEventListeners(mode, tableName, id);
        updateCalculatedFields(tableName); 
        dom.modalContainer.classList.add('visible');
    }
    
    function closeModal() {
        dom.modalContainer.classList.remove('visible');
        modalBaselineTime = null;
    }

    function createModalContent(mode, tableName, item) {
        const modal = document.createElement('div');
        modal.className = 'modal-content';
        const titles = {
            mcs: 'MC', products: '商品', gifts: '赠品',
            wechat_deals: '微信交易', xianyu_deals: '闲鱼交易',
            other_deals: '赠品交易'
        };
        const title = `${mode === 'add' ? '添加' : '编辑'} ${titles[tableName]}`;
        modal.innerHTML = `
            <div class="modal-header">
                <h3>${title}</h3>
                <button class="close-modal-btn">&times;</button>
            </div>
            <div class="modal-body">
                <form id="modal-form" autocomplete="off" novalidate></form>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" id="cancel-btn">取消</button>
                ${mode === 'add' ? '<button type="button" class="btn btn-secondary" id="save-continue-btn">保存并继续添加</button>' : ''}
                <button type="submit" class="btn btn-primary" id="save-btn">保存</button>
            </div>
        `;
        const form = modal.querySelector('#modal-form');
        form.innerHTML = getFormFields(tableName, item);
        return modal;
    }

    function getFormFields(tableName, item) {
        const data = item || {};
        const isDeal = tableName.includes('_deals');
    
        if (!isDeal) {
            return `
                <fieldset>
                    <legend>基本信息</legend>
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="name">名称</label>
                            <input type="text" id="name" name="name" value="${data.name || ''}" required>
                            <div class="validation-message"></div>
                        </div>
                        ${tableName !== 'mcs' ? `
                        <div class="form-group">
                            <label for="price">价格</label>
                            <input type="number" id="price" name="price" step="0.01" value="${data.price || 0}" required>
                        </div>` : ''}
                    </div>
                </fieldset>
            `;
        }
        
        const isOtherDeal = tableName === 'other_deals';
        const items = data.products || data.mc_items || [];
    
        const feeProfitSection = isOtherDeal ? `
            <div class="form-group">
                <label>商品总价</label>
                <input type="number" step="0.01" id="total_product_price" name="total_product_price" value="${data.total_product_price || 0}">
            </div>
            <div class="form-group">
                <label for="shipping_fee">运费</label>
                <input type="number" step="0.01" id="shipping_fee" name="shipping_fee" value="${data.shipping_fee !== undefined ? data.shipping_fee : 8}" required>
            </div>
            <div class="form-group">
                <label>应付总额</label>
                <input type="number" step="0.01" id="total_payable" name="total_payable" value="${data.total_payable || 0}">
            </div>
            <div class="form-group">
                <label>利润</label>
                <input type="number" step="0.01" id="profit" name="profit" value="${data.profit || 0}">
            </div>
        ` : `
            <div class="form-group">
                <label>商品总价</label>
                <input type="number" step="0.01" id="total_product_price" name="total_product_price" value="${data.total_product_price || 0}">
            </div>
            <div class="form-group">
                <label for="shipping_fee">运费</label>
                <input type="number" step="0.01" id="shipping_fee" name="shipping_fee" value="${data.shipping_fee !== undefined ? data.shipping_fee : 8}" required>
            </div>
            <div class="form-group">
                <label for="agent_fee">代购费</label>
                <input type="number" step="0.01" id="agent_fee" name="agent_fee" value="${data.agent_fee !== undefined ? data.agent_fee : 20}" required>
            </div>
            <div class="form-group">
                <label>客户应付总额</label>
                <input type="number" step="0.01" id="total_payable" name="total_payable" value="${data.total_payable || 0}">
            </div>
            <div class="form-group">
                <label>利润</label>
                <input type="number" step="0.01" id="profit" name="profit" value="${data.profit || 0}">
            </div>
        `;

        return `
            <fieldset>
                <legend>基本信息</legend>
                <div class="form-grid grid-col-3">
                    <div class="form-group">
                        <label for="status">状态</label>
                        <select id="status" name="status">
                            <option value="处理中" ${!data.status || data.status === '处理中' ? 'selected' : ''}>处理中</option>
                            <option value="已完成" ${data.status === '已完成' ? 'selected' : ''}>已完成</option>
                            <option value="已取消" ${data.status === '已取消' ? 'selected' : ''}>已取消</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="nickname">下单昵称</label>
                        <input type="text" id="nickname" name="nickname" value="${data.nickname || ''}" required>
                        <div class="validation-message"></div>
                    </div>
                    <div class="form-group">
                        <label for="shipping_due_time">要求发货时间</label>
                        <input type="datetime-local" id="shipping_due_time" name="shipping_due_time" value="${formatForDateTimeInput(data.shipping_due_time || '')}">
                    </div>
                </div>

                <div class="item-section-columns">
                    <div class="item-selector-column">
                        <div class="form-group">
                            <label for="item-search-input">搜索商品/赠品</label>
                            <input type="text" id="item-search-input" placeholder="输入名称进行筛选...">
                        </div>
                        <div class="form-group">
                            <label>从列表选择并添加</label>
                            <select id="item-selector" multiple>
                                ${state.data[isOtherDeal ? 'gifts' : 'products'].map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
                            </select>
                        </div>
                        <button type="button" class="btn btn-secondary" id="add-item-btn">添加选中</button>
                    </div>
                    <div class="item-list-column">
                        <label>${isOtherDeal ? '已添加赠品' : '已添加商品'}</label>
                        <div id="item-list-container">
                            ${items.map((p, i) => renderItemRow(p, i, tableName)).join('')}
                        </div>
                    </div>
                </div>
            </fieldset>
    
            <fieldset>
                <legend>费用与利润</legend>
                <div class="fee-profit-row">
                    ${feeProfitSection}
                </div>
            </fieldset>

            <fieldset>
                <legend>其他信息</legend>
                <div class="form-grid grid-col-4">
                     <div class="form-group">
                        <label for="tracking_number">物流单号</label>
                        <input type="text" id="tracking_number" name="tracking_number" value="${data.tracking_number || ''}">
                    </div>
                    ${!isOtherDeal ? `
                    <div class="form-group form-group-narrow">
                        <label for="payer_mark">付款人标记</label>
                        <input type="number" id="payer_mark" name="payer_mark" min="0" max="1" value="${data.payer_mark !== undefined ? data.payer_mark : 0}">
                    </div>` : '<div class="form-group"></div>'}
                    <div class="form-group">
                        <label>生成时间 (只读)</label>
                        <input type="text" value="${formatDateTimeForStorage(data.generation_time) || modalBaselineTime}" readonly style="background-color: #f1f5f9;">
                        <input type="hidden" name="generation_time" value="${formatDateTimeForStorage(data.generation_time) || modalBaselineTime}">
                    </div>
                    <div class="form-group">
                        <label>最后修改时间 (只读)</label>
                        <input type="text" value="${formatDateTimeForStorage(data.last_modified_time) || ''}" readonly style="background-color: #f1f5f9;">
                    </div>
                </div>
                <div class="form-group" style="grid-column: 1 / -1;">
                    <label for="notes">备注</label>
                    <textarea id="notes" name="notes">${data.notes || ''}</textarea>
                </div>
            </fieldset>
        `;
    }
    
    function renderItemRow(item, index, tableName) {
        const isOtherDeal = tableName === 'other_deals';
        const itemIdKey = isOtherDeal ? 'giftId' : 'productId';
        
        const selectedItemId = item[itemIdKey];
        const selectedMcId = item.mcId;

        return `
            <div class="item-list-row" data-index="${index}">
                <select name="${itemIdKey}" class="item-input item-id-selector" required>
                    <option value="">选择${isOtherDeal ? '赠品' : '商品'}</option>
                    ${state.data[isOtherDeal ? 'gifts' : 'products'].map(p => `<option value="${p.id}" ${p.id === selectedItemId ? 'selected' : ''}>${p.name}</option>`).join('')}
                </select>
                <select name="mcId" class="item-input">
                    <option value="">选择MC</option>
                    ${state.data.mcs.map(mc => `<option value="${mc.id}" ${mc.id === selectedMcId ? 'selected' : ''}>${mc.name}</option>`).join('')}
                </select>
                <input type="number" name="quantity" value="${item.quantity || 1}" min="1" class="item-input" required placeholder="数量">
                <input type="checkbox" name="is_purchased" class="item-input" title="是否已购买" ${item.is_purchased ? 'checked' : ''}>
                <button type="button" class="btn btn-danger btn-sm remove-item-btn">&times;</button>
                <input type="hidden" name="price" value="${item.price || 0}">
            </div>
        `;
    }

    function setupModalEventListeners(mode, tableName, id) {
        const form = document.getElementById('modal-form');
        if (!form) return;
        
        document.querySelector('.close-modal-btn').addEventListener('click', closeModal);
        document.getElementById('cancel-btn').addEventListener('click', closeModal);
        document.getElementById('save-btn').addEventListener('click', (e) => handleSave(e, form, mode, tableName, id, false));
        if (mode === 'add') {
            document.getElementById('save-continue-btn').addEventListener('click', (e) => handleSave(e, form, mode, tableName, id, true));
        }
        form.addEventListener('submit', (e) => handleSave(e, form, mode, tableName, id, false));

        const nameInput = document.getElementById('name');
        if (nameInput) {
            nameInput.addEventListener('input', () => validateUniqueness(nameInput, tableName, 'name', id));
        }

        const nicknameInput = document.getElementById('nickname');
        if (nicknameInput) {
            const dealTables = ['wechat_deals', 'xianyu_deals', 'other_deals'];
            nicknameInput.addEventListener('input', () => validateUniqueness(nicknameInput, dealTables, 'nickname', id));
        }
        
        if (tableName.includes('_deals')) {
            const container = document.getElementById('item-list-container');
            const addItemBtn = document.getElementById('add-item-btn');
            const feeInputs = form.querySelectorAll('.fee-profit-row input[type="number"]');
            const searchInput = form.querySelector('#item-search-input');
            const itemSelector = form.querySelector('#item-selector');

            const handleItemChange = () => updateCalculatedFields(tableName);

            ['total_product_price', 'total_payable', 'profit'].forEach(fieldName => {
                const input = form.querySelector(`#${fieldName}`);
                if (input) {
                    input.addEventListener('input', () => {
                        userModifiedFees[fieldName] = true;
                    });
                }
            });

            if(searchInput && itemSelector) {
                searchInput.addEventListener('input', (e) => {
                    const searchTerm = e.target.value.toLowerCase();
                    Array.from(itemSelector.options).forEach(option => {
                        const optionText = option.textContent.toLowerCase();
                        option.style.display = optionText.includes(searchTerm) ? '' : 'none';
                    });
                });
            }
            
            addItemBtn.addEventListener('click', () => {
                const selector = document.getElementById('item-selector');
                const isOtherDeal = tableName === 'other_deals';
                const itemType = isOtherDeal ? 'gifts' : 'products';
                const itemIdKey = isOtherDeal ? 'giftId' : 'productId';
                const selectedOptions = Array.from(selector.selectedOptions);
                const firstMcId = state.data.mcs.length > 0 ? state.data.mcs[0].id : '';

                selectedOptions.forEach(option => {
                    const selectedId = option.value;
                    const existingItemRow = Array.from(container.querySelectorAll('.item-id-selector')).find(sel => sel.value === selectedId);
                    if (existingItemRow) {
                        const qtyInput = existingItemRow.closest('.item-list-row').querySelector('input[name="quantity"]');
                        qtyInput.value = parseInt(qtyInput.value) + 1;
                    } else {
                        const itemData = state.data[itemType].find(p => p.id === selectedId);
                        if (!itemData) return;
                        const newItem = {
                            id: generateId(), 
                            [itemIdKey]: itemData.id, 
                            name: itemData.name,
                            price: itemData.price, 
                            quantity: 1, 
                            mcId: firstMcId, 
                            mc_name: '', 
                            is_purchased: isOtherDeal
                        };
                        const newIndex = container.children.length;
                        container.insertAdjacentHTML('beforeend', renderItemRow(newItem, newIndex, tableName));
                    }
                });
                selector.selectedIndex = -1;
                handleItemChange(); 
            });

            container.addEventListener('click', (e) => {
                if(e.target.classList.contains('remove-item-btn')) {
                    e.target.closest('.item-list-row').remove();
                    handleItemChange();
                }
            });
            
            container.addEventListener('change', handleItemChange);
            container.addEventListener('input', (e) => {
                if(e.target.name === 'quantity') {
                    handleItemChange();
                }
            });
            feeInputs.forEach(input => input.addEventListener('input', handleItemChange));
        }
    }
    
    function validateUniqueness(inputElement, tableNames, key, currentId) {
        const value = inputElement.value.trim().toLowerCase();
        const validationMessageEl = inputElement.nextElementSibling;
        if (!value) {
            validationMessageEl.textContent = '';
            inputElement.setCustomValidity('');
            return true;
        }

        const tablesToCheck = Array.isArray(tableNames) ? tableNames : [tableNames];
        let isDuplicate = false;
        for (const tableName of tablesToCheck) {
            if (state.data[tableName].some(item => item[key].toLowerCase() === value && item.id !== currentId)) {
                isDuplicate = true;
                break;
            }
        }

        if (isDuplicate) {
            const msg = "该名称已存在，请修改后重试";
            validationMessageEl.textContent = msg;
            inputElement.setCustomValidity(msg);
            return false;
        } else {
            validationMessageEl.textContent = '';
            inputElement.setCustomValidity('');
            return true;
        }
    }

    function updateCalculatedFields(tableName) {
        if (!tableName.includes('_deals')) return;
        const form = document.getElementById('modal-form');
        if (!form) return;
    
        const isOtherDeal = tableName === 'other_deals';
        let itemTotal = 0;
        form.querySelectorAll('.item-list-row').forEach(row => {
            const selector = row.querySelector('.item-id-selector');
            if (!selector || !selector.value) return;
            const selectedId = selector.value;
            const itemData = state.data[isOtherDeal ? 'gifts' : 'products'].find(p => p.id === selectedId);
            const price = itemData ? itemData.price : 0;
            row.querySelector('input[name="price"]').value = price;
            const quantity = parseInt(row.querySelector('input[name="quantity"]').value) || 0;
            itemTotal += price * quantity;
        });
    
        const totalProductPriceEl = form.querySelector('#total_product_price');
        const shippingFeeEl = form.querySelector('#shipping_fee');
        const agentFeeEl = form.querySelector('#agent_fee');
        const totalPayableEl = form.querySelector('#total_payable');
        const profitEl = form.querySelector('#profit');
    
        const shippingFee = parseFloat(shippingFeeEl?.value) || 0;
    
        if (totalProductPriceEl && !userModifiedFees.total_product_price) {
            totalProductPriceEl.value = itemTotal.toFixed(2);
        }
        const currentTotalProductPrice = parseFloat(totalProductPriceEl?.value) || 0;
    
        if (isOtherDeal) {
            if (totalPayableEl && !userModifiedFees.total_payable) {
                const totalPayable = currentTotalProductPrice + shippingFee;
                totalPayableEl.value = totalPayable.toFixed(2);
            }
            if (profitEl && !userModifiedFees.profit) {
                const currentTotalPayable = parseFloat(totalPayableEl?.value) || 0;
                const profit = currentTotalPayable - 6;
                profitEl.value = profit.toFixed(2);
            }
        } else { // For wechat, xianyu
            const agentFee = parseFloat(agentFeeEl?.value) || 0;
            if (totalPayableEl && !userModifiedFees.total_payable) {
                const totalPayable = currentTotalProductPrice + shippingFee + agentFee;
                totalPayableEl.value = totalPayable.toFixed(2);
            }
            if (profitEl && !userModifiedFees.profit) {
                const profit = agentFee + shippingFee - 6;
                profitEl.value = profit.toFixed(2);
            }
        }
    }
    
    async function handleSave(e, form, mode, tableName, id, continueAdding) {
        e.preventDefault();
        
        if (!form.checkValidity()) {
            form.reportValidity();
            showToast('表单中有未填写或无效内容，请检查。', 'error');
            return;
        }
    
        let isFormValid = true;
        const nameInput = form.querySelector('#name');
        if (nameInput && !validateUniqueness(nameInput, tableName, 'name', id)) isFormValid = false;
    
        const nicknameInput = form.querySelector('#nickname');
        if (nicknameInput) {
            const dealTables = ['wechat_deals', 'xianyu_deals', 'other_deals'];
            if(!validateUniqueness(nicknameInput, dealTables, 'nickname', id)) isFormValid = false;
        }
    
        if(!isFormValid) {
            showToast('该名称已存在，请修改后重试', 'error');
            return;
        }
        
        const formData = new FormData(form);
        const data = {};
        const isDeal = tableName.includes('_deals');
    
        // 从FormData中收集数据
        for (let [key, value] of formData.entries()) {
            if (isDeal) {
                const dealItemKeys = ['productId', 'giftId', 'mcId', 'quantity', 'is_purchased', 'price'];
                if (dealItemKeys.includes(key)) {
                    continue; 
                }
            }
            data[key] = value;
        }
    
        if ((tableName === 'products' || tableName === 'gifts') && data.price !== undefined) {
            data.price = parseFloat(data.price) || 0;
        }
        
        if (isDeal) {
            data.shipping_due_time = formatDateTimeForStorage(data.shipping_due_time);
            
            ['total_product_price', 'total_price', 'shipping_fee', 'agent_fee', 'total_payable', 'profit', 'payer_mark'].forEach(key => {
                if(data[key] !== undefined && data[key] !== '') {
                    data[key] = parseFloat(data[key]);
                }
            });

            const isOtherDeal = tableName === 'other_deals';
            const itemKey = isOtherDeal ? 'mc_items' : 'products';
            const idKey = isOtherDeal ? 'giftId' : 'productId';
            data[itemKey] = [];
            
            const itemRows = Array.from(form.querySelectorAll('.item-list-row'));
    
            itemRows.forEach(row => {
                const selector = row.querySelector('.item-id-selector');
                if (!selector || !selector.value) return;
    
                const itemId = selector.value;
                const mcId = row.querySelector('select[name="mcId"]').value;
                const quantity = parseInt(row.querySelector('input[name="quantity"]').value) || 1;
                const isPurchased = row.querySelector('input[name="is_purchased"]').checked;
                
                const itemSource = state.data[isOtherDeal ? 'gifts' : 'products'].find(p => p.id === itemId);
                const mcDataSource = state.data.mcs.find(m => m.id === mcId);
    
                if (itemSource) {
                    data[itemKey].push({
                        id: generateId(),
                        [idKey]: itemId,
                        name: itemSource.name,
                        price: parseFloat(itemSource.price) || 0,
                        quantity: quantity,
                        mcId: mcId,
                        mc_name: mcDataSource ? mcDataSource.name : '',
                        is_purchased: isPurchased
                    });
                }
            });
        }
        
        data.last_modified_time = formatDateTimeForStorage(new Date());
        
        if (mode === 'add') {
            data.id = generateId();
            if (isDeal) {
                data.generation_time = formatDateTimeForStorage(data.generation_time);
            }
            state.data[tableName].push(data);
        } else {
            const index = state.data[tableName].findIndex(i => i.id === id);
            if (index > -1) {
                const originalItem = state.data[tableName][index];
                state.data[tableName][index] = { ...originalItem, ...data };
            }
        }
    
        await saveDataFile(tableName);
        showToast('保存成功!', 'info');
    
        if (continueAdding) {
             form.reset();
             if (isDeal) {
                document.getElementById('item-list-container').innerHTML = '';
             }
             modalBaselineTime = formatDateTimeForStorage(new Date());
             const genTimeHiddenInput = form.querySelector('input[name="generation_time"]');
             if(genTimeHiddenInput) {
                 genTimeHiddenInput.value = modalBaselineTime;
                 genTimeHiddenInput.previousElementSibling.value = modalBaselineTime;
             }
             
             updateCalculatedFields(tableName);
             showToast('可以继续添加新记录', 'info');
             render(); 
        } else {
            closeModal();
            render();
        }
    }
    
    async function handleDelete(id, sourceTable) {
        if (!confirm('确定要删除这条记录吗？此操作无法撤销。')) return;

        const index = state.data[sourceTable].findIndex(item => item.id === id);
        if (index > -1) {
            state.data[sourceTable].splice(index, 1);
            await saveDataFile(sourceTable);
            showToast('删除成功', 'info');
            render();
        } else {
            showToast('删除失败：未找到记录', 'error');
        }
    }

    async function handleDirectoryPickAndLoad() {
        await handleDirectoryPick();
        if (state.directoryHandle) {
            await loadAllData();
            state.currentView = 'dashboard';
            render();
        }
    }
    
    async function handleDirectoryPick() {
        try {
            const handle = await window.showDirectoryPicker();
            if (handle.name !== 'data') {
                showToast('建议选择名为 "data" 的文件夹。', 'warning');
            }
            state.directoryHandle = handle;
            await saveDirectoryHandle(handle);
            showToast('目录已选择，将加载/创建数据文件。', 'info');
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('选择目录失败:', error);
                showToast('选择目录失败', 'error');
            }
        }
    }
    
    async function loadAllData() {
        if (!state.directoryHandle) {
             showToast('数据目录未设置', 'error');
             return;
        }

        for (const tableName of TABLE_NAMES) {
            try {
                const fileHandle = await state.directoryHandle.getFileHandle(`${tableName}.md`, { create: true });
                state.fileHandles[tableName] = fileHandle;
                const file = await fileHandle.getFile();
                const content = await file.text();
                
                if(content.trim()){
                    const parsed = parseMarkdown(content);
                    state.data[tableName] = parsed.data || [];
                } else {
                    state.data[tableName] = [];
                }
            } catch (error) {
                console.error(`加载 ${tableName}.md 失败:`, error);
                state.data[tableName] = [];
            }
        }
        showToast('数据加载完成', 'info');
    }
    
    async function saveDataFile(tableName) {
        if (!state.directoryHandle) {
            showToast('数据目录未设置, 保存失败', 'error');
            return;
        }
        try {
            if (!state.fileHandles[tableName]) {
                 state.fileHandles[tableName] = await state.directoryHandle.getFileHandle(`${tableName}.md`, { create: true });
            }
            const fileHandle = state.fileHandles[tableName];
            const writable = await fileHandle.createWritable();
            const content = serializeToMarkdown(state.data[tableName]);
            await writable.write(content);
            await writable.close();

            state.lastSaveTime = new Date();
            if(state.currentView === 'dashboard') {
                const timeEl = document.getElementById('last-save-time');
                if (timeEl) timeEl.innerText = `本地数据最后储存时间: ${state.lastSaveTime.toLocaleString()}`;
            }

        } catch (error) {
            console.error(`保存 ${tableName}.md 失败:`, error);
            showToast(`保存文件 ${tableName}.md 失败`, 'error');
        }
    }
    
    function parseMarkdown(content) {
        try {
            const match = content.match(/^---\s*([\s\S]*?)\s*---/);
            if (match && match[1]) {
                const data = jsyaml.load(match[1]);
                return { data: Array.isArray(data) ? data : [] };
            }
            return { data: [] };
        } catch (e) {
            console.error('YAML解析失败:', e);
            showToast('一个或多个数据文件格式损坏，已加载为空白数据。请检查文件内容。', 'error');
            return { data: [] };
        }
    }

    function serializeToMarkdown(data) {
        try {
            const yamlString = jsyaml.dump(data, { indent: 2, noRefs: true });
            return `---\n${yamlString}---\n`;
        } catch (e) {
            console.error('YAML序列化失败:', e);
            return '';
        }
    }

    function createButton(text, className, onClick) {
        const btn = document.createElement('button');
        btn.innerHTML = text;
        btn.className = `btn ${className}`;
        btn.addEventListener('click', onClick);
        return btn;
    }
    
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        const timestamp = new Date().toLocaleTimeString('en-GB');

        let typeLabel, typeClass;
        switch(type) {
            case 'warning':
                typeLabel = '警告';
                typeClass = 'warning';
                break;
            case 'error':
                typeLabel = '错误';
                typeClass = 'error';
                break;
            case 'info':
            default:
                typeLabel = '信息';
                typeClass = 'success';
                break;
        }

        toast.className = `toast ${typeClass}`;
        toast.innerHTML = `
            <div class="toast-content">
                <strong>[${typeLabel}]</strong>
                <span>${message}</span>
            </div>
            <button class="toast-close-btn">&times;</button>
        `;

        const closeBtn = toast.querySelector('.toast-close-btn');
        
        const close = () => {
            if (toast.parentElement) {
                toast.style.opacity = '0';
                toast.style.transform = 'translateX(100%)';
                setTimeout(() => {
                    toast.remove();
                }, 400); 
            }
        };

        closeBtn.addEventListener('click', close);
        setTimeout(close, 5000);

        dom.toastContainer.appendChild(toast);
    }
});