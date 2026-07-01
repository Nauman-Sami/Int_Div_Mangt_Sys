// Intelligence Division - Material Management System (frontend)
// Talks to the backend API. Auth-gated. Role-aware (ADMIN / OPERATOR).

let currentPage = '';
let currentUser = null;
let selectedIndex = null;
let formMode = 'add';
const state = {
    contracts: [],
    inventory: [],
    challans: [],
    users: [],
};

window.addEventListener('DOMContentLoaded', function () {
    loadXLSXLibrary();
    init();
});

// ───────────────────────────── API helper ──────────────────────────────────
async function api(method, path, body) {
    const opts = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    if (res.status === 401) {
        location.href = 'login.html';
        throw new Error('Not authenticated');
    }
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { data = text; } }
    if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
    return data;
}

// ───────────────────────────── XLSX loader ─────────────────────────────────
function loadXLSXLibrary() {
    if (typeof XLSX !== 'undefined') return Promise.resolve();
    if (window.xlsxLoadPromise) return window.xlsxLoadPromise;

    window.xlsxLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'js/xlsx.full.min.js';
        script.onload = resolve;
        script.onerror = function () {
            const fallback = document.createElement('script');
            fallback.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
            fallback.onload = resolve;
            fallback.onerror = () => reject(new Error('Unable to load the Excel library.'));
            document.head.appendChild(fallback);
        };
        document.head.appendChild(script);
    });
    return window.xlsxLoadPromise;
}

function ensureXLSXLoaded() {
    if (typeof XLSX !== 'undefined' && XLSX.utils && XLSX.utils.book_new && XLSX.utils.sheet_to_json) {
        return Promise.resolve();
    }
    return loadXLSXLibrary();
}

// ───────────────────────────── Init / auth ─────────────────────────────────
async function init() {
    currentPage = document.body.dataset.page || getPageFromPath();

    try {
        const me = await api('GET', '/api/auth/me');
        currentUser = me.user;
    } catch {
        return; // api() already redirected to login
    }

    renderAccountBar();
    applyRoleUI();

    try {
        await loadCurrentPageData();
    } catch (err) {
        console.error(err);
        alert('Error loading data: ' + err.message);
    }

    initSearch();
}

function getPageFromPath() {
    const fileName = window.location.pathname.split('/').pop().toLowerCase();
    if (fileName === 'gatepass.html') return 'contracts';
    if (fileName === 'item.html') return 'inventory';
    if (fileName === 'deliveryadvice.html') return 'challan';
    if (fileName === 'users.html') return 'users';
    return 'dashboard';
}

async function loadCurrentPageData() {
    if (currentPage === 'contracts') {
        state.contracts = await api('GET', '/api/contracts');
        renderContracts();
    } else if (currentPage === 'inventory') {
        [state.contracts, state.inventory] = await Promise.all([
            api('GET', '/api/contracts'), api('GET', '/api/inventory'),
        ]);
        updateContractSelectors();
        renderInventory();
    } else if (currentPage === 'challan') {
        [state.contracts, state.challans] = await Promise.all([
            api('GET', '/api/contracts'), api('GET', '/api/challans'),
        ]);
        updateContractSelectors();
        renderChallans();
    } else if (currentPage === 'users') {
        if (currentUser.role !== 'ADMIN') { location.href = 'index.html'; return; }
        state.users = await api('GET', '/api/users');
        renderUsers();
    } else if (currentPage === 'dashboard') {
        [state.contracts, state.inventory, state.challans] = await Promise.all([
            api('GET', '/api/contracts'), api('GET', '/api/inventory'), api('GET', '/api/challans'),
        ]);
        renderDashboard();
    }
}

// ──────────────────────── Account bar / role UI ────────────────────────────
function renderAccountBar() {
    const navbar = document.querySelector('.navbar');
    if (navbar && currentUser) {
        const navLinks = navbar.querySelector('.nav-links');
        if (navLinks && currentUser.role === 'ADMIN' && !navLinks.querySelector('[data-users-link]')) {
            const li = document.createElement('li');
            const active = currentPage === 'users' ? ' class="active"' : '';
            li.innerHTML = `<a href="users.html" data-users-link${active}>Users</a>`;
            navLinks.appendChild(li);
        }
        if (!navbar.querySelector('.account-menu')) {
            const div = document.createElement('div');
            div.className = 'account-menu';
            div.innerHTML = `
                <span class="account-name">${currentUser.fullName || currentUser.username}
                    <small class="role-badge">${currentUser.role}</small></span>
                <button type="button" onclick="openChangePassword()">Change Password</button>
                <button type="button" class="logout-btn" onclick="logout()">Logout</button>`;
            navbar.appendChild(div);
        }
    }

    if (!document.getElementById('changePasswordModal')) {
        const modal = document.createElement('div');
        modal.id = 'changePasswordModal';
        modal.className = 'modal hidden';
        modal.innerHTML = `
            <div class="modal-content" style="max-width:420px;">
                <button class="close-button" onclick="closeChangePassword()">×</button>
                <h2>Change Password</h2>
                <form onsubmit="submitChangePassword(event)">
                    <div class="form-grid">
                        <label class="full-span">Current Password
                            <input type="password" id="cpCurrent" required></label>
                        <label class="full-span">New Password
                            <input type="password" id="cpNew" minlength="6" required></label>
                        <label class="full-span">Confirm New Password
                            <input type="password" id="cpConfirm" minlength="6" required></label>
                    </div>
                    <div class="modal-actions">
                        <button type="submit" class="primary">Update Password</button>
                    </div>
                </form>
            </div>`;
        document.body.appendChild(modal);
    }
}

function applyRoleUI() {
    const isAdmin = currentUser && currentUser.role === 'ADMIN';
    document.querySelectorAll('.admin-only').forEach((el) => {
        el.style.display = isAdmin ? '' : 'none';
    });
}

async function logout() {
    try { await api('POST', '/api/auth/logout'); } catch {}
    location.href = 'login.html';
}

function openChangePassword() {
    const m = document.getElementById('changePasswordModal');
    if (m) { m.querySelector('form').reset(); m.classList.remove('hidden'); }
}
function closeChangePassword() {
    document.getElementById('changePasswordModal')?.classList.add('hidden');
}
async function submitChangePassword(event) {
    event.preventDefault();
    const current = document.getElementById('cpCurrent').value;
    const next = document.getElementById('cpNew').value;
    const confirmPw = document.getElementById('cpConfirm').value;
    if (next !== confirmPw) { alert('New password and confirmation do not match.'); return; }
    try {
        await api('POST', '/api/auth/change-password', { currentPassword: current, newPassword: next });
        alert('Password updated successfully.');
        closeChangePassword();
    } catch (err) {
        alert(err.message);
    }
}

// ───────────────────────────── Search ──────────────────────────────────────
function initSearch() {
    const searchInput = document.getElementById('searchInput');
    if (!searchInput) return;
    searchInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); searchData(); }
    });
}

function searchData() {
    const searchInput = document.getElementById('searchInput');
    const query = searchInput ? searchInput.value.toLowerCase().trim() : '';
    document.querySelectorAll('#tableBody tr').forEach((row) => {
        const text = row.textContent.toLowerCase();
        row.style.display = query ? (text.includes(query) ? '' : 'none') : '';
    });
}

// ───────────────────────────── Renderers ───────────────────────────────────
function renderContracts() {
    const tbody = document.getElementById('tableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    let sumQuantity = 0, sumValue = 0;

    state.contracts.forEach((contract, index) => {
        const row = document.createElement('tr');
        row.addEventListener('click', () => selectRow(index));
        if (selectedIndex === index) row.classList.add('selected');

        const period = calculatePeriod(contract.contractDate, contract.deliveryDate);
        const isOverdue = isDateOverdue(contract.deliveryDate);

        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${contract.contractNo}</td>
            <td>${contract.client}</td>
            <td>${contract.department}</td>
            <td>${contract.projectName}</td>
            <td>${contract.numberOfContracts}</td>
            <td>${displayDate(contract.contractDate)}</td>
            <td>${displayDate(contract.deliveryDate)}</td>
            <td>${isOverdue ? `<span class="late-delivery">${period}</span>` : period}</td>
            <td>${contract.totalQuantity}</td>
            <td>${contract.totalValue}</td>`;

        sumQuantity += Number(contract.totalQuantity) || 0;
        sumValue += Number(contract.totalValue) || 0;
        tbody.appendChild(row);
    });

    const sumQtyEl = document.getElementById('sumTotalQuantity');
    const sumValEl = document.getElementById('sumTotalValue');
    if (sumQtyEl) sumQtyEl.textContent = sumQuantity;
    if (sumValEl) sumValEl.textContent = sumValue;
}

function renderInventory() {
    const tbody = document.getElementById('tableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    state.inventory.forEach((record, index) => {
        const row = document.createElement('tr');
        row.addEventListener('click', () => selectRow(index));
        if (selectedIndex === index) row.classList.add('selected');
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${record.erpNo}</td>
            <td>${record.contractNo}</td>
            <td>${record.client || '-'}</td>
            <td>${record.department || '-'}</td>
            <td>${record.projectName || '-'}</td>
            <td>${record.item}</td>
            <td>${record.brand || '-'}</td>
            <td>${record.partNo || '-'}</td>
            <td>${record.nrtcStoreCode || '-'}</td>
            <td>${record.quantity}</td>
            <td>${displayDate(record.contractDate)}</td>
            <td>${displayDate(record.deliveryDate)}</td>`;
        tbody.appendChild(row);
    });
}

function renderChallans() {
    const tbody = document.getElementById('tableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    state.challans.forEach((challan, index) => {
        const row = document.createElement('tr');
        row.addEventListener('click', () => selectRow(index));
        if (selectedIndex === index) row.classList.add('selected');
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${challan.contractNo}</td>
            <td>${challan.contractDetails}</td>
            <td>${challan.product}</td>
            <td>${challan.erpAdvice}</td>
            <td>${challan.materialGatePass}</td>
            <td>${challan.vehicleMake}</td>
            <td>${challan.vehicleModel}</td>
            <td>${displayDate(challan.challanDate)}</td>`;
        tbody.appendChild(row);
    });
}

function renderUsers() {
    const tbody = document.getElementById('tableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    state.users.forEach((u, index) => {
        const row = document.createElement('tr');
        row.addEventListener('click', () => selectRow(index));
        if (selectedIndex === index) row.classList.add('selected');
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${u.username}</td>
            <td>${u.fullName || '-'}</td>
            <td>${u.role}</td>
            <td>${u.isActive ? 'Active' : 'Disabled'}</td>
            <td>${displayDate(u.createdAt)}</td>`;
        tbody.appendChild(row);
    });
}

function renderDashboard() {
    const totalContractsEl = document.getElementById('totalContracts');
    if (!totalContractsEl) return;

    const totalContracts = state.contracts.length;
    const totalInventory = state.inventory.length;
    const totalChallans = state.challans.length;
    const pendingTasks = Math.max(0, totalContracts - totalChallans);

    totalContractsEl.textContent = totalContracts;
    document.getElementById('totalInventory').textContent = totalInventory;
    document.getElementById('totalChallans').textContent = totalChallans;
    document.getElementById('pendingTasks').textContent = pendingTasks;
    const overdueCount = state.contracts.filter(c => isDateOverdue(c.deliveryDate) && !state.challans.some(ch => ch.contractNo === c.contractNo)).length;
    const overdueEl = document.getElementById('overdueTasks');
    if (overdueEl) {
        overdueEl.textContent = overdueCount;
        overdueEl.classList.toggle('late-delivery', overdueCount > 0);
    }
    drawDashboardPieChart(totalContracts, totalInventory, totalChallans, pendingTasks);
    drawDashboardLineChart(totalContracts, totalInventory, totalChallans, pendingTasks);
}

function drawDashboardPieChart(totalContracts, totalInventory, totalChallans, pendingTasks) {
    const canvas = document.getElementById('dashboardPieChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const values = [totalChallans, pendingTasks, totalInventory];
    const colors = ['#16a34a', '#f59e0b', '#0ea5e9'];
    const total = values.reduce((sum, value) => sum + value, 0) || 1;
    let startAngle = -0.5 * Math.PI;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    values.forEach((value, index) => {
        const sliceAngle = (value / total) * 2 * Math.PI;
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, canvas.height / 2);
        ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) / 2.6, startAngle, startAngle + sliceAngle);
        ctx.closePath();
        ctx.fillStyle = colors[index];
        ctx.fill();
        startAngle += sliceAngle;
    });

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) / 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '20px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText('Progress', canvas.width / 2, canvas.height / 2 + 8);
}

function drawDashboardLineChart(totalContracts, totalInventory, totalChallans, pendingTasks) {
    const canvas = document.getElementById('dashboardLineChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const labels = ['Contracts', 'Inventory', 'Challans', 'Pending'];
    const values = [totalContracts, totalInventory, totalChallans, pendingTasks];
    const maxVal = Math.max(...values, 1);
    const padding = 40;
    const width = canvas.width, height = canvas.height;
    const chartHeight = height - padding * 2;
    const chartWidth = width - padding * 2;

    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    for (let i = 0; i <= 4; i += 1) {
        const y = padding + (chartHeight / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(width - padding, y);
        ctx.stroke();
    }
    ctx.setLineDash([]);

    const points = values.map((value, index) => ({
        x: padding + (chartWidth / (labels.length - 1)) * index,
        y: padding + chartHeight - (value / maxVal) * chartHeight,
    }));

    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    points.forEach((point) => { ctx.beginPath(); ctx.arc(point.x, point.y, 6, 0, Math.PI * 2); ctx.fill(); });

    ctx.fillStyle = '#0f172a';
    ctx.font = '14px Segoe UI';
    ctx.textAlign = 'center';
    points.forEach((point, index) => ctx.fillText(values[index], point.x, point.y - 12));
    labels.forEach((label, index) => {
        const x = padding + (chartWidth / (labels.length - 1)) * index;
        ctx.fillText(label, x, height - 12);
    });
    ctx.font = '16px Segoe UI';
    ctx.fillText('Trend', width / 2, 22);
}

// ───────────────────────────── Selection ───────────────────────────────────
function selectRow(index) {
    selectedIndex = index;
    if (currentPage === 'contracts') renderContracts();
    else if (currentPage === 'inventory') renderInventory();
    else if (currentPage === 'challan') renderChallans();
    else if (currentPage === 'users') renderUsers();
}

function getCurrentRecord() {
    if (selectedIndex === null) return null;
    if (currentPage === 'contracts') return state.contracts[selectedIndex] || null;
    if (currentPage === 'inventory') return state.inventory[selectedIndex] || null;
    if (currentPage === 'challan') return state.challans[selectedIndex] || null;
    if (currentPage === 'users') return state.users[selectedIndex] || null;
    return null;
}

// ───────────────────────── Record form (contracts/inv/challan) ─────────────
function openRecordForm(mode) {
    formMode = mode;
    selectedIndex = mode === 'add' ? null : selectedIndex;
    const modal = document.getElementById('recordModal');
    const title = document.getElementById('modalTitle');
    const form = document.getElementById('recordForm');
    if (!modal || !title || !form) return;

    form.reset();
    modal.classList.remove('hidden');
    updateContractSelectors();

    if (mode === 'edit') {
        if (selectedIndex === null) { alert('Please select a record from the table before editing.'); closeForm(); return; }
        const record = getCurrentRecord();
        if (!record) { alert('Selected record was not found.'); closeForm(); return; }
        title.textContent = `Edit ${getPageLabel()}`;
        fillForm(record);
    } else {
        title.textContent = `Add ${getPageLabel()}`;
        updateContractInfo();
    }
}

function closeForm() {
    document.getElementById('recordModal')?.classList.add('hidden');
}

function getPageLabel() {
    if (currentPage === 'contracts') return 'Contract';
    if (currentPage === 'inventory') return 'Inventory Record';
    if (currentPage === 'challan') return 'Delivery Challan';
    return 'Record';
}

function fillForm(record) {
    if (currentPage === 'contracts') {
        document.getElementById('contractNo').value = record.contractNo || '';
        document.getElementById('clientName').value = record.client || '';
        document.getElementById('department').value = record.department || '';
        document.getElementById('projectName').value = record.projectName || '';
        document.getElementById('numberOfContracts').value = record.numberOfContracts || 1;
        document.getElementById('contractDate').value = record.contractDate || '';
        document.getElementById('deliveryDate').value = record.deliveryDate || '';
        document.getElementById('totalQuantity').value = record.totalQuantity || '';
        document.getElementById('totalValue').value = record.totalValue || '';
    } else if (currentPage === 'inventory') {
        document.getElementById('erpNo').value = record.erpNo || '';
        document.getElementById('contractNo').value = record.contractNo || '';
        document.getElementById('item').value = record.item || '';
        document.getElementById('brand').value = record.brand || '';
        document.getElementById('partNo').value = record.partNo || '';
        document.getElementById('nrtcStoreCode').value = record.nrtcStoreCode || '';
        document.getElementById('quantity').value = record.quantity || 1;
        document.getElementById('contractDate').value = record.contractDate || '';
        document.getElementById('deliveryDate').value = record.deliveryDate || '';
        updateContractInfo();
    } else if (currentPage === 'challan') {
        document.getElementById('contractNo').value = record.contractNo || '';
        document.getElementById('product').value = record.product || '';
        document.getElementById('erpAdvice').value = record.erpAdvice || '';
        document.getElementById('materialGatePass').value = record.materialGatePass || '';
        document.getElementById('vehicleMake').value = record.vehicleMake || '';
        document.getElementById('vehicleModel').value = record.vehicleModel || '';
        document.getElementById('contractDetails').value = record.contractDetails || '';
        document.getElementById('challanDate').value = record.challanDate || '';
        updateContractInfo();
    }
}

function getFormData() {
    if (currentPage === 'contracts') {
        return {
            contractNo: document.getElementById('contractNo').value.trim(),
            client: document.getElementById('clientName').value.trim(),
            department: document.getElementById('department').value.trim(),
            projectName: document.getElementById('projectName').value.trim(),
            numberOfContracts: Number(document.getElementById('numberOfContracts').value) || 1,
            contractDate: document.getElementById('contractDate').value,
            deliveryDate: document.getElementById('deliveryDate').value,
            totalQuantity: Number(document.getElementById('totalQuantity').value) || 0,
            totalValue: Number(document.getElementById('totalValue').value) || 0,
        };
    }
    if (currentPage === 'inventory') {
        return {
            erpNo: document.getElementById('erpNo').value.trim(),
            contractNo: document.getElementById('contractNo').value,
            item: document.getElementById('item').value.trim(),
            brand: document.getElementById('brand').value.trim(),
            partNo: document.getElementById('partNo').value.trim(),
            nrtcStoreCode: document.getElementById('nrtcStoreCode').value.trim(),
            quantity: Number(document.getElementById('quantity').value) || 0,
        };
    }
    if (currentPage === 'challan') {
        return {
            contractNo: document.getElementById('contractNo').value,
            contractDetails: document.getElementById('contractDetails').value.trim(),
            product: document.getElementById('product').value.trim(),
            erpAdvice: document.getElementById('erpAdvice').value.trim(),
            materialGatePass: document.getElementById('materialGatePass').value.trim(),
            vehicleMake: document.getElementById('vehicleMake').value.trim(),
            vehicleModel: document.getElementById('vehicleModel').value.trim(),
            challanDate: document.getElementById('challanDate').value,
        };
    }
    return null;
}

async function saveRecord(event) {
    event.preventDefault();
    const record = getFormData();
    if (!record) return;

    try {
        if (currentPage === 'contracts') {
            if (formMode === 'add') await api('POST', '/api/contracts', record);
            else await api('PUT', '/api/contracts/' + getCurrentRecord().id, record);
            state.contracts = await api('GET', '/api/contracts');
            updateContractSelectors();
            renderContracts();
        } else if (currentPage === 'inventory') {
            if (formMode === 'add') await api('POST', '/api/inventory', record);
            else await api('PUT', '/api/inventory/' + getCurrentRecord().id, record);
            state.inventory = await api('GET', '/api/inventory');
            renderInventory();
        } else if (currentPage === 'challan') {
            if (formMode === 'add') await api('POST', '/api/challans', record);
            else await api('PUT', '/api/challans/' + getCurrentRecord().id, record);
            state.challans = await api('GET', '/api/challans');
            renderChallans();
        }
        selectedIndex = null;
        closeForm();
    } catch (err) {
        alert(err.message);
    }
}

async function deleteRecord() {
    const record = getCurrentRecord();
    if (!record) { alert('Please select a record to delete.'); return; }
    if (!confirm('Delete the selected record?')) return;

    try {
        if (currentPage === 'contracts') {
            await api('DELETE', '/api/contracts/' + record.id);
            state.contracts = await api('GET', '/api/contracts');
            updateContractSelectors();
            renderContracts();
        } else if (currentPage === 'inventory') {
            await api('DELETE', '/api/inventory/' + record.id);
            state.inventory = await api('GET', '/api/inventory');
            renderInventory();
        } else if (currentPage === 'challan') {
            await api('DELETE', '/api/challans/' + record.id);
            state.challans = await api('GET', '/api/challans');
            renderChallans();
        }
        selectedIndex = null;
    } catch (err) {
        alert(err.message);
    }
}

// ───────────────────────────── Users (admin) ───────────────────────────────
function openUserForm(mode) {
    formMode = mode;
    const modal = document.getElementById('userModal');
    const title = document.getElementById('userModalTitle');
    const form = document.getElementById('userForm');
    if (!modal || !title || !form) return;
    form.reset();

    const usernameEl = document.getElementById('uUsername');
    const passwordEl = document.getElementById('uPassword');
    const activeRow = document.getElementById('uActiveRow');

    if (mode === 'edit') {
        const u = getCurrentRecord();
        if (!u) { alert('Please select a user to edit.'); return; }
        title.textContent = 'Edit User';
        usernameEl.value = u.username;
        usernameEl.disabled = true;
        document.getElementById('uFullName').value = u.fullName || '';
        document.getElementById('uRole').value = u.role;
        document.getElementById('uActive').checked = !!u.isActive;
        if (activeRow) activeRow.style.display = '';
        passwordEl.required = false;
        passwordEl.placeholder = 'Leave blank to keep current password';
        document.getElementById('uPasswordLabel').childNodes[0].nodeValue = 'Reset Password (optional) ';
    } else {
        title.textContent = 'Add User';
        usernameEl.disabled = false;
        if (activeRow) activeRow.style.display = 'none';
        passwordEl.required = true;
        passwordEl.placeholder = 'At least 6 characters';
        document.getElementById('uPasswordLabel').childNodes[0].nodeValue = 'Password ';
    }
    modal.classList.remove('hidden');
}

function closeUserForm() {
    document.getElementById('userModal')?.classList.add('hidden');
}

async function saveUser(event) {
    event.preventDefault();
    const username = document.getElementById('uUsername').value.trim();
    const fullName = document.getElementById('uFullName').value.trim();
    const role = document.getElementById('uRole').value;
    const password = document.getElementById('uPassword').value;

    try {
        if (formMode === 'add') {
            await api('POST', '/api/users', { username, fullName, role, password });
        } else {
            const u = getCurrentRecord();
            const body = { fullName, role, isActive: document.getElementById('uActive').checked };
            if (password) body.password = password;
            await api('PUT', '/api/users/' + u.id, body);
        }
        state.users = await api('GET', '/api/users');
        selectedIndex = null;
        renderUsers();
        closeUserForm();
    } catch (err) {
        alert(err.message);
    }
}

async function deleteUser() {
    const u = getCurrentRecord();
    if (!u) { alert('Please select a user to delete.'); return; }
    if (!confirm(`Delete user "${u.username}"?`)) return;
    try {
        await api('DELETE', '/api/users/' + u.id);
        state.users = await api('GET', '/api/users');
        selectedIndex = null;
        renderUsers();
    } catch (err) {
        alert(err.message);
    }
}

// ───────────────────────── Contract selectors / info ───────────────────────
function updateContractSelectors() {
    document.querySelectorAll('select.contract-selector').forEach((select) => {
        const previousValue = select.value;
        select.innerHTML = '<option value="">Select Contract</option>';
        state.contracts.forEach((contract) => {
            const option = document.createElement('option');
            option.value = contract.contractNo;
            option.textContent = `${contract.contractNo} — ${contract.projectName}`;
            select.appendChild(option);
        });
        if (previousValue) select.value = previousValue;
    });
    updateContractInfo();
}

function onContractSelection() { updateContractInfo(); }

function updateContractInfo() {
    const contractNoSelect = document.getElementById('contractNo');
    const selectedContractNo = contractNoSelect ? contractNoSelect.value : '';
    const contract = state.contracts.find((item) => item.contractNo === selectedContractNo);
    const clientLabel = document.getElementById('contractClient');
    const departmentLabel = document.getElementById('contractDepartment');
    const projectLabel = document.getElementById('contractProject');
    const periodLabel = document.getElementById('contractPeriod');

    if (contract) {
        if (clientLabel) clientLabel.textContent = contract.client;
        if (departmentLabel) departmentLabel.textContent = contract.department;
        if (projectLabel) projectLabel.textContent = contract.projectName;
        if (periodLabel) periodLabel.textContent = `${displayDate(contract.contractDate)} → ${displayDate(contract.deliveryDate)}`;
        if (currentPage === 'inventory') {
            const cd = document.getElementById('contractDate');
            const dd = document.getElementById('deliveryDate');
            if (cd) cd.value = contract.contractDate || '';
            if (dd) dd.value = contract.deliveryDate || '';
        }
    } else {
        if (clientLabel) clientLabel.textContent = '-';
        if (departmentLabel) departmentLabel.textContent = '-';
        if (projectLabel) projectLabel.textContent = '-';
        if (periodLabel) periodLabel.textContent = '-';
    }
}

// ───────────────────────────── Dates ───────────────────────────────────────
function displayDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-GB');
}

function calculatePeriod(startStr, endStr) {
    if (!startStr || !endStr) return '-';
    const start = new Date(startStr), end = new Date(endStr);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return '-';
    if (end < start) return '0 days 0 months 0 years';

    let years = end.getFullYear() - start.getFullYear();
    let months = end.getMonth() - start.getMonth();
    let days = end.getDate() - start.getDate();
    if (days < 0) { months -= 1; days += new Date(end.getFullYear(), end.getMonth(), 0).getDate(); }
    if (months < 0) { years -= 1; months += 12; }
    return `${days} days ${months} months ${years} years`;
}

function isDateOverdue(endStr) {
    if (!endStr) return false;
    const end = new Date(endStr);
    if (isNaN(end.getTime())) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return end < today;
}

// ───────────────────────────── Excel export ────────────────────────────────
function exportCurrentPage() {
    if (currentPage === 'contracts') {
        const headers = ['Sr. No.', 'Contract No.', 'Client', 'Department', 'Project Name', 'No. of Contracts', 'Contract Date', 'Delivery Date', 'Delivery Period', 'Total Quantity', 'Total Value'];
        const rows = state.contracts.map((contract, index) => [
            index + 1, contract.contractNo, contract.client, contract.department, contract.projectName,
            contract.numberOfContracts, contract.contractDate, contract.deliveryDate,
            calculatePeriod(contract.contractDate, contract.deliveryDate), contract.totalQuantity, contract.totalValue,
        ]);
        downloadExcel('contracts.xlsx', headers, rows);
    } else if (currentPage === 'inventory') {
        const headers = ['Sr. No.', 'ERP No.', 'Contract No.', 'Client', 'Department', 'Project Name', 'Item', 'Brand', 'Part No.', 'NRTC Store Code', 'Quantity', 'Contract Date', 'Delivery Date'];
        const rows = state.inventory.map((record, index) => [
            index + 1, record.erpNo, record.contractNo, record.client, record.department, record.projectName,
            record.item, record.brand || '', record.partNo || '', record.nrtcStoreCode || '', record.quantity,
            record.contractDate, record.deliveryDate,
        ]);
        downloadExcel('inventory.xlsx', headers, rows);
    } else if (currentPage === 'challan') {
        const headers = ['Sr. No.', 'Contract No.', 'Contract Details', 'Product', 'ERP Advice', 'Material Gate Pass', 'Vehicle Make', 'Vehicle Model', 'Challan Date'];
        const rows = state.challans.map((challan, index) => [
            index + 1, challan.contractNo, challan.contractDetails, challan.product, challan.erpAdvice,
            challan.materialGatePass, challan.vehicleMake, challan.vehicleModel, challan.challanDate,
        ]);
        downloadExcel('challans.xlsx', headers, rows);
    }
}

function downloadExcel(filename, headers, rows) {
    const writeWorkbook = () => {
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        worksheet['!cols'] = headers.map(() => ({ wch: 18 }));
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');
        XLSX.writeFile(workbook, filename);
    };
    if (typeof XLSX !== 'undefined' && XLSX.utils && XLSX.writeFile) {
        try { writeWorkbook(); } catch (e) { alert('Error exporting file: ' + e.message); }
        return;
    }
    ensureXLSXLoaded()
        .then(() => { try { writeWorkbook(); } catch (e) { alert('Error exporting file: ' + e.message); } })
        .catch(() => alert('Excel library is not loaded. Please check your connection and try again.'));
}

// ───────────────────────────── Excel import ────────────────────────────────
function importData() {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        if (!/\.xlsx?$/.test(file.name.toLowerCase())) { alert('Please select a valid Excel file (.xls or .xlsx).'); return; }

        try { await ensureXLSXLoaded(); }
        catch { alert('Excel library is not loaded. Please check your connection and try again.'); return; }

        const reader = new FileReader();
        reader.onerror = () => alert('Error reading file. Please try again.');
        reader.onload = async () => {
            try {
                const data = new Uint8Array(reader.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const worksheet = workbook.Sheets[workbook.SheetNames[0]];
                if (!worksheet) throw new Error('No worksheet found in the Excel file.');
                const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: false });
                if (!rows.length) { alert('No data found in the selected file.'); return; }

                const headers = rows[0].map((h) => h.toString().trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim());
                const dataRows = rows.slice(1).filter(row => row.some(cell => cell));
                const imported = dataRows.map((row) => row.reduce((entry, cell, index) => {
                    entry[headers[index]] = cell ? cell.toString().trim() : '';
                    return entry;
                }, {}));

                const records = [];
                if (currentPage === 'contracts') {
                    imported.forEach((item) => {
                        if (!item['contract no'] || !item['client']) return;
                        records.push({
                            contractNo: item['contract no'], client: item['client'],
                            department: item['department'] || '', projectName: item['project name'] || '',
                            numberOfContracts: Number(item['no of contracts']) || 1,
                            contractDate: item['contract date'] || '', deliveryDate: item['delivery date'] || '',
                            totalQuantity: Number(item['total quantity']) || 0, totalValue: Number(item['total value']) || 0,
                        });
                    });
                } else if (currentPage === 'inventory') {
                    imported.forEach((item) => {
                        if (!item['erp no'] || !item['contract no']) return;
                        records.push({
                            erpNo: item['erp no'], contractNo: item['contract no'], item: item['item'] || '',
                            brand: item['brand'] || '', partNo: item['part no'] || item['partno'] || '',
                            nrtcStoreCode: item['nrtc store code'] || item['nrtc store'] || item['nrtc code'] || '',
                            quantity: Number(item['quantity']) || 0,
                        });
                    });
                } else if (currentPage === 'challan') {
                    imported.forEach((item) => {
                        if (!item['contract no'] || !item['product']) return;
                        records.push({
                            contractNo: item['contract no'], contractDetails: item['contract details'] || '',
                            product: item['product'] || '', erpAdvice: item['erp advice'] || '',
                            materialGatePass: item['material gate pass'] || '',
                            vehicleMake: item['vehicle make'] || '', vehicleModel: item['vehicle model'] || '',
                            challanDate: item['challan date'] || '',
                        });
                    });
                } else { alert('Cannot import on this page.'); return; }

                if (!records.length) { alert('No valid records found to import. Please check the Excel headers and data.'); return; }

                const endpoint = currentPage === 'contracts' ? '/api/contracts'
                    : currentPage === 'inventory' ? '/api/inventory' : '/api/challans';

                let ok = 0;
                const errors = [];
                for (const rec of records) {
                    try { await api('POST', endpoint, rec); ok += 1; }
                    catch (e) { errors.push(e.message); }
                }

                await loadCurrentPageData();

                let msg = `Import finished. ${ok} of ${records.length} records imported.`;
                if (errors.length) msg += `\n\nSkipped ${errors.length}:\n- ` + [...new Set(errors)].slice(0, 5).join('\n- ');
                alert(msg);
            } catch (error) {
                alert('Error importing file: ' + error.message);
            }
        };
        reader.readAsArrayBuffer(file);
    });
    fileInput.click();
}

// ───────────────────────────── PDF ─────────────────────────────────────────
function downloadPDF() {
    let html = '', title = '', rows = [], headers = [];

    if (currentPage === 'contracts') {
        title = 'Intelligence Division Contract Report';
        rows = state.contracts;
        headers = ['Sr. No.', 'Contract No.', 'Client', 'Department', 'Project Name', 'No. of Contracts', 'Contract Date', 'Delivery Date', 'Total Quantity', 'Total Value'];
    } else if (currentPage === 'inventory') {
        title = 'Intelligence Division Inventory Report';
        rows = state.inventory;
        headers = ['Sr. No.', 'ERP No.', 'Contract No.', 'Client', 'Department', 'Project Name', 'Item', 'Brand', 'Part No.', 'NRTC Store Code', 'Quantity', 'Contract Date', 'Delivery Date'];
    } else if (currentPage === 'challan') {
        title = 'Intelligence Division Delivery Challan Report';
        rows = state.challans;
        headers = ['Sr. No.', 'Contract No.', 'Contract Details', 'Product', 'ERP Advice', 'Material Gate Pass', 'Vehicle', 'Challan Date'];
    } else {
        return;
    }

    const logoSrc = (typeof window.NRTC_LOGO_DATA_URL !== 'undefined' && window.NRTC_LOGO_DATA_URL)
        ? window.NRTC_LOGO_DATA_URL : 'assets/nrt.png';

    html = `
        <html><head><title>${title}</title><style>
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
            .report-header { display: flex; align-items: center; gap: 16px; border-bottom: 3px solid #0f3f74; padding-bottom: 12px; margin-bottom: 16px; }
            .report-header img { width: 70px; height: 70px; object-fit: contain; }
            .report-header h1 { margin: 0; font-size: 22px; color: #0f3f74; }
            .report-header .subtitle { font-size: 13px; color: #475569; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 10px; text-align: left; font-size: 13px; }
            th { background: #0f3f74; color: white; }
        </style></head><body>
            <div class="report-header">
                <img class="pdf-logo" src="${logoSrc}" alt="NRTC Logo">
                <div><h1>${title}</h1><div class="subtitle">Intelligence Division — Material Management System</div></div>
            </div>
            <table><thead><tr>`;

    headers.forEach(header => { html += `<th>${header}</th>`; });
    html += `</tr></thead><tbody>`;

    if (currentPage === 'contracts') {
        rows.forEach((c, i) => {
            html += `<tr><td>${i + 1}</td><td>${c.contractNo}</td><td>${c.client}</td><td>${c.department}</td><td>${c.projectName}</td><td>${c.numberOfContracts}</td><td>${displayDate(c.contractDate)}</td><td>${displayDate(c.deliveryDate)}</td><td>${c.totalQuantity}</td><td>${c.totalValue}</td></tr>`;
        });
    } else if (currentPage === 'inventory') {
        rows.forEach((r, i) => {
            html += `<tr><td>${i + 1}</td><td>${r.erpNo}</td><td>${r.contractNo}</td><td>${r.client || '-'}</td><td>${r.department || '-'}</td><td>${r.projectName || '-'}</td><td>${r.item}</td><td>${r.brand || '-'}</td><td>${r.partNo || '-'}</td><td>${r.nrtcStoreCode || '-'}</td><td>${r.quantity}</td><td>${displayDate(r.contractDate)}</td><td>${displayDate(r.deliveryDate)}</td></tr>`;
        });
    } else if (currentPage === 'challan') {
        rows.forEach((c, i) => {
            html += `<tr><td>${i + 1}</td><td>${c.contractNo}</td><td>${c.contractDetails}</td><td>${c.product}</td><td>${c.erpAdvice}</td><td>${c.materialGatePass}</td><td>${c.vehicleMake} ${c.vehicleModel}</td><td>${displayDate(c.challanDate)}</td></tr>`;
        });
    }

    html += `</tbody></table></body></html>`;
    const win = window.open('', '_blank');
    if (!win) { alert('Please allow pop-ups to download the PDF.'); return; }
    win.document.write(html);
    win.document.close();
    win.focus();

    let printed = false;
    const triggerPrint = () => { if (printed) return; printed = true; win.focus(); win.print(); };
    const logo = win.document.querySelector('.pdf-logo');
    if (logo && !logo.complete) {
        logo.addEventListener('load', triggerPrint);
        logo.addEventListener('error', triggerPrint);
        setTimeout(triggerPrint, 1500);
    } else {
        setTimeout(triggerPrint, 200);
    }
}

function addNewClient() {
    const newClient = prompt('Enter new client name:');
    if (newClient === null) return;
    const trimmedClient = newClient.trim();
    if (!trimmedClient) { alert('Client name cannot be empty.'); return; }

    const clientInput = document.getElementById('clientName');
    const clientList = document.getElementById('clientList');
    if (!clientInput || !clientList) return;

    const existing = Array.from(clientList.querySelectorAll('option')).map(opt => opt.value);
    if (existing.includes(trimmedClient)) { alert('This client already exists.'); return; }

    const option = document.createElement('option');
    option.value = trimmedClient;
    clientList.appendChild(option);
    clientInput.value = trimmedClient;
}
