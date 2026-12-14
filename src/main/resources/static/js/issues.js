let allIssues = [];
let availableEquipmentList = [];
let currentSessionUser = null;

document.addEventListener('DOMContentLoaded', async function () {
    currentSessionUser = await authReadyPromise;
    if (!currentSessionUser) return;

    const canManage = isStaffRole(currentSessionUser);
    const issueBtn = document.getElementById('btnOpenIssueModal');
    const actionsHeader = document.getElementById('issueActionsHeader');
    const subtitle = document.getElementById('issuesPageSubtitle');

    if (canManage && issueBtn) {
        issueBtn.classList.remove('d-none');
        issueBtn.addEventListener('click', openIssueModal);
    } else {
        if (actionsHeader) actionsHeader.classList.add('d-none');
        if (subtitle) subtitle.textContent = 'View your personal equipment checkouts, due dates, and return status';
    }

    document.getElementById('issueEqForm').addEventListener('submit', function (e) {
        e.preventDefault();
        issueEquipment();
    });

    document.getElementById('issueEquipmentId').addEventListener('change', updateSelectedEquipmentHint);

    ['searchIssues', 'filterStatus', 'filterIssueFrom', 'filterIssueTo'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const evt = el.type === 'text' ? 'input' : 'change';
        el.addEventListener(evt, applyIssueFilters);
    });

    document.getElementById('resetIssueFilters').addEventListener('click', function () {
        document.getElementById('searchIssues').value = '';
        document.getElementById('filterStatus').value = 'ALL';
        document.getElementById('filterIssueFrom').value = '';
        document.getElementById('filterIssueTo').value = '';
        applyIssueFilters();
    });

    loadIssues();
});

function getTodayIso() {
    const now = new Date();
    return now.getFullYear() + '-' +
        String(now.getMonth() + 1).padStart(2, '0') + '-' +
        String(now.getDate()).padStart(2, '0');
}

function isIssueOverdue(issue, today = getTodayIso()) {
    return issue.status === 'ISSUED' && issue.dueDate && issue.dueDate < today;
}

async function loadIssues() {
    const tbody = document.getElementById('issuesTableBody');
    const colSpan = isStaffRole(currentSessionUser) ? 8 : 7;
    renderLoadingRows(tbody, colSpan, 'Loading issue records...');

    try {
        const response = await apiFetch('/api/issues');
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to fetch issue records');
        }
        allIssues = await response.json();
        applyIssueFilters();
    } catch (error) {
        console.error(error);
        showToast('Error loading issues: ' + error.message, 'error');
        renderEmptyState(tbody, colSpan, 'bi-exclamation-circle', 'Failed to load issue records', error.message);
    }
}

function applyIssueFilters() {
    const term = document.getElementById('searchIssues').value.trim().toLowerCase();
    const statusFilter = document.getElementById('filterStatus').value;
    const fromDate = document.getElementById('filterIssueFrom').value;
    const toDate = document.getElementById('filterIssueTo').value;
    const today = getTodayIso();

    const filtered = allIssues.filter(issue => {
        const userName = issue.user ? (issue.user.name || '').toLowerCase() : '';
        const userEmail = issue.user ? (issue.user.email || '').toLowerCase() : '';
        const eqName = issue.equipment ? (issue.equipment.equipmentName || '').toLowerCase() : '';
        const issueIdStr = String(issue.issueId || '');

        const matchesSearch = !term ||
            userName.includes(term) ||
            userEmail.includes(term) ||
            eqName.includes(term) ||
            issueIdStr.includes(term);

        const overdue = isIssueOverdue(issue, today);
        let matchesStatus = true;
        if (statusFilter === 'OVERDUE') {
            matchesStatus = overdue;
        } else if (statusFilter !== 'ALL') {
            matchesStatus = issue.status === statusFilter;
        }

        const issueDate = issue.issueDate || '';
        const matchesFrom = !fromDate || (issueDate && issueDate >= fromDate);
        const matchesTo = !toDate || (issueDate && issueDate <= toDate);

        return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });

    renderIssuesTable(filtered, today);
}

function renderIssuesTable(issues, today) {
    const tbody = document.getElementById('issuesTableBody');
    const canManage = isStaffRole(currentSessionUser);
    const colSpan = canManage ? 8 : 7;

    const countBadge = document.getElementById('issuesCountBadge');
    if (countBadge) {
        countBadge.textContent = `${issues.length} record${issues.length === 1 ? '' : 's'}`;
    }

    if (!issues.length) {
        renderEmptyState(
            tbody,
            colSpan,
            'bi-arrow-left-right',
            'No matching issue records',
            allIssues.length ? 'Try adjusting or resetting your search and date filters.' : 'No equipment has been issued yet.'
        );
        return;
    }

    tbody.innerHTML = issues.map(issue => {
        const overdue = isIssueOverdue(issue, today);
        const userName = issue.user ? issue.user.name : '-';
        const userEmail = issue.user ? issue.user.email : '';
        const eqName = issue.equipment ? issue.equipment.equipmentName : '-';

        let statusBadge = `<span class="badge badge-soft-warning">ISSUED</span>`;
        if (issue.status === 'RETURNED') {
            statusBadge = `<span class="badge badge-soft-success">RETURNED</span>`;
        } else if (overdue) {
            statusBadge = `<span class="badge badge-soft-danger">OVERDUE</span>`;
        }

        const actionCell = canManage ? `
            <td class="text-end text-nowrap">
                ${issue.status === 'ISSUED'
                    ? `<button class="btn btn-sm btn-success" onclick="returnEquipment(${issue.issueId}, this)">
                           <i class="bi bi-box-arrow-in-down me-1"></i>Return
                       </button>`
                    : `<span class="small text-muted">Returned ${escapeHtml(issue.returnDate || '')}</span>`}
            </td>` : '';

        return `
            <tr>
                <td class="text-muted fw-medium">#${issue.issueId}</td>
                <td>
                    <div class="fw-semibold ${overdue ? 'text-danger' : 'text-dark'}">${escapeHtml(userName)}</div>
                    ${userEmail ? `<div class="small text-muted">${escapeHtml(userEmail)}</div>` : ''}
                </td>
                <td class="fw-medium">${escapeHtml(eqName)}</td>
                <td class="fw-semibold">${issue.quantity}</td>
                <td class="text-muted">${escapeHtml(issue.issueDate || '-')}</td>
                <td class="${overdue ? 'text-danger fw-semibold' : 'text-muted'}">${escapeHtml(issue.dueDate || '-')}</td>
                <td>${statusBadge}</td>
                ${actionCell}
            </tr>`;
    }).join('');
}

async function openIssueModal() {
    document.getElementById('issueEqForm').reset();
    const today = getTodayIso();
    const dueInput = document.getElementById('issueDueDate');
    dueInput.min = today;
    dueInput.value = today;
    document.getElementById('issueQty').value = 1;
    document.getElementById('issueAvailHint').textContent = 'Select an available item to check stock.';

    bootstrap.Modal.getOrCreateInstance(document.getElementById('issueEqModal')).show();
    await Promise.all([loadUsersDropdown(), loadEquipmentDropdown()]);
}

async function loadUsersDropdown() {
    const select = document.getElementById('issueUserId');
    select.innerHTML = '<option value="">Loading users...</option>';
    try {
        const res = await apiFetch('/api/users');
        if (!res.ok) throw new Error('Failed to load users');
        const users = await res.json();
        select.innerHTML = '<option value="">Choose User...</option>' +
            users.map(u => `<option value="${u.userId}">${escapeHtml(u.name)} (${escapeHtml(u.role)}) - ${escapeHtml(u.email)}</option>`).join('');
    } catch (e) {
        select.innerHTML = '<option value="">Unable to load users</option>';
        showToast('Error loading users dropdown', 'error');
    }
}

async function loadEquipmentDropdown() {
    const select = document.getElementById('issueEquipmentId');
    select.innerHTML = '<option value="">Loading equipment...</option>';
    try {
        const res = await apiFetch('/api/equipment');
        if (!res.ok) throw new Error('Failed to load equipment');
        const eq = await res.json();
        availableEquipmentList = eq.filter(e => e.status === 'AVAILABLE' && (e.availableQuantity || 0) > 0);
        if (!availableEquipmentList.length) {
            select.innerHTML = '<option value="">No available equipment in stock</option>';
            return;
        }
        select.innerHTML = '<option value="">Choose Equipment...</option>' +
            availableEquipmentList.map(e =>
                `<option value="${e.equipmentId}">${escapeHtml(e.equipmentName)} (Avail: ${e.availableQuantity})</option>`
            ).join('');
    } catch (e) {
        select.innerHTML = '<option value="">Unable to load equipment</option>';
        showToast('Error loading equipment dropdown', 'error');
    }
}

function updateSelectedEquipmentHint() {
    const eqId = parseInt(document.getElementById('issueEquipmentId').value, 10);
    const hint = document.getElementById('issueAvailHint');
    const qtyInput = document.getElementById('issueQty');
    const item = availableEquipmentList.find(e => e.equipmentId === eqId);
    if (item) {
        hint.textContent = `Available in stock: ${item.availableQuantity} unit(s).`;
        qtyInput.max = item.availableQuantity;
    } else {
        hint.textContent = 'Select an available item to check stock.';
        qtyInput.removeAttribute('max');
    }
}

async function issueEquipment() {
    const userId = parseInt(document.getElementById('issueUserId').value, 10);
    const equipmentId = parseInt(document.getElementById('issueEquipmentId').value, 10);
    const quantity = parseInt(document.getElementById('issueQty').value, 10);
    const dueDate = document.getElementById('issueDueDate').value;

    if (!userId || !equipmentId) {
        showToast('Please select both a user and equipment', 'error');
        return;
    }
    if (Number.isNaN(quantity) || quantity < 1) {
        showToast('Quantity must be at least 1', 'error');
        return;
    }
    const selectedEq = availableEquipmentList.find(e => e.equipmentId === equipmentId);
    if (selectedEq && quantity > selectedEq.availableQuantity) {
        showToast(`Only ${selectedEq.availableQuantity} unit(s) available`, 'error');
        return;
    }
    if (!dueDate || dueDate < getTodayIso()) {
        showToast('Please choose a valid due date (today or later)', 'error');
        return;
    }

    const submitBtn = document.getElementById('issueSubmitBtn');
    setButtonLoading(submitBtn, true, 'Issuing...');

    try {
        const response = await apiFetch('/api/issues/issue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId, equipmentId, quantity, dueDate })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to issue equipment');
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById('issueEqModal')).hide();
        document.getElementById('issueEqForm').reset();
        showToast('Equipment issued successfully', 'success');
        await loadIssues();
    } catch (error) {
        console.error(error);
        showToast('Error issuing equipment: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

async function returnEquipment(id, btn) {
    const confirmed = await showConfirm('Mark this issued equipment as returned and restore stock?', {
        title: 'Confirm Return',
        confirmText: 'Mark Returned',
        confirmClass: 'btn-success',
        iconClass: 'bi-box-arrow-in-down text-success'
    });
    if (!confirmed) return;

    if (btn) setButtonLoading(btn, true, 'Returning...');
    try {
        const response = await apiFetch(`/api/issues/${id}/return`, { method: 'POST' });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to return equipment');
        }
        showToast('Equipment returned successfully', 'success');
        await loadIssues();
    } catch (error) {
        console.error(error);
        showToast('Error returning equipment: ' + error.message, 'error');
    } finally {
        if (btn) setButtonLoading(btn, false);
    }
}
