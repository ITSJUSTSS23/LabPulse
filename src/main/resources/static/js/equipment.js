let allEquipment = [];
let currentSessionUser = null;

document.addEventListener('DOMContentLoaded', async function () {
    currentSessionUser = await authReadyPromise;
    if (!currentSessionUser) return;

    const canManage = isStaffRole(currentSessionUser);
    const addBtn = document.getElementById('btnOpenAddEq');
    const actionsHeader = document.getElementById('eqActionsHeader');
    if (canManage && addBtn) {
        addBtn.classList.remove('d-none');
        addBtn.addEventListener('click', openAddEquipmentModal);
    } else if (actionsHeader) {
        actionsHeader.classList.add('d-none');
    }

    document.getElementById('eqForm').addEventListener('submit', function (e) {
        e.preventDefault();
        saveEquipment();
    });

    ['searchEq', 'filterEqCategory', 'filterEqStatus', 'sortEq'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const evt = el.tagName === 'INPUT' ? 'input' : 'change';
        el.addEventListener(evt, applyEquipmentFilters);
    });

    document.getElementById('resetEqFilters').addEventListener('click', function () {
        document.getElementById('searchEq').value = '';
        document.getElementById('filterEqCategory').value = 'ALL';
        document.getElementById('filterEqStatus').value = 'ALL';
        document.getElementById('sortEq').value = 'id-desc';
        applyEquipmentFilters();
    });

    loadEquipment();
});

async function loadEquipment() {
    const tbody = document.getElementById('equipmentTableBody');
    const colSpan = isStaffRole(currentSessionUser) ? 9 : 8;
    renderLoadingRows(tbody, colSpan, 'Loading equipment inventory...');

    try {
        const response = await apiFetch('/api/equipment');
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to fetch equipment');
        }
        allEquipment = await response.json();
        populateCategoryFilter(allEquipment);
        applyEquipmentFilters();
    } catch (error) {
        console.error(error);
        showToast('Error loading equipment: ' + error.message, 'error');
        renderEmptyState(tbody, colSpan, 'bi-exclamation-circle', 'Failed to load equipment', error.message);
    }
}

function populateCategoryFilter(items) {
    const select = document.getElementById('filterEqCategory');
    const prev = select.value;
    const categories = [...new Set(items.map(e => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));

    select.innerHTML = '<option value="ALL">All Categories</option>' +
        categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');

    if (categories.includes(prev)) {
        select.value = prev;
    }
}

function applyEquipmentFilters() {
    const term = document.getElementById('searchEq').value.trim().toLowerCase();
    const categoryFilter = document.getElementById('filterEqCategory').value;
    const statusFilter = document.getElementById('filterEqStatus').value;
    const sortBy = document.getElementById('sortEq').value;

    let filtered = allEquipment.filter(eq => {
        const matchesSearch = !term ||
            (eq.equipmentName || '').toLowerCase().includes(term) ||
            (eq.category || '').toLowerCase().includes(term) ||
            (eq.location || '').toLowerCase().includes(term);

        const matchesCategory = categoryFilter === 'ALL' || eq.category === categoryFilter;

        let matchesStatus = true;
        if (statusFilter === 'IN_STOCK') {
            matchesStatus = eq.status === 'AVAILABLE' && (eq.availableQuantity || 0) > 0;
        } else if (statusFilter === 'OUT_OF_STOCK') {
            matchesStatus = (eq.availableQuantity || 0) === 0;
        } else if (statusFilter !== 'ALL') {
            matchesStatus = eq.status === statusFilter;
        }

        return matchesSearch && matchesCategory && matchesStatus;
    });

    filtered.sort((a, b) => {
        switch (sortBy) {
            case 'id-asc': return (a.equipmentId || 0) - (b.equipmentId || 0);
            case 'id-desc': return (b.equipmentId || 0) - (a.equipmentId || 0);
            case 'name-asc': return (a.equipmentName || '').localeCompare(b.equipmentName || '');
            case 'name-desc': return (b.equipmentName || '').localeCompare(a.equipmentName || '');
            case 'qty-desc': return (b.quantity || 0) - (a.quantity || 0);
            case 'qty-asc': return (a.quantity || 0) - (b.quantity || 0);
            case 'avail-desc': return (b.availableQuantity || 0) - (a.availableQuantity || 0);
            case 'avail-asc': return (a.availableQuantity || 0) - (b.availableQuantity || 0);
            default: return 0;
        }
    });

    renderEquipmentTable(filtered);
}

function renderEquipmentTable(items) {
    const tbody = document.getElementById('equipmentTableBody');
    const canManage = isStaffRole(currentSessionUser);
    const colSpan = canManage ? 9 : 8;

    const countBadge = document.getElementById('eqCountBadge');
    if (countBadge) {
        countBadge.textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;
    }

    if (!items.length) {
        renderEmptyState(
            tbody,
            colSpan,
            'bi-box-seam',
            'No matching equipment found',
            allEquipment.length ? 'Try adjusting or resetting your search and filter criteria.' : 'Click "Add Equipment" to add your first laboratory item.'
        );
        return;
    }

    tbody.innerHTML = items.map(eq => {
        const statusClass = eq.status === 'AVAILABLE'
            ? 'badge-soft-success'
            : (eq.status === 'MAINTENANCE' ? 'badge-soft-warning' : 'badge-soft-secondary');

        const availBadge = (eq.availableQuantity || 0) === 0
            ? '<span class="badge badge-soft-danger">0</span>'
            : `<span class="fw-semibold text-success">${eq.availableQuantity}</span>`;

        const actionsCell = canManage ? `
            <td class="text-end text-nowrap">
                <button class="btn btn-sm btn-outline-primary btn-action-icon me-1" onclick="openEditEquipmentModal(${eq.equipmentId})" title="Edit">
                    <i class="bi bi-pencil"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger btn-action-icon" onclick="deleteEquipment(${eq.equipmentId}, this)" title="Delete">
                    <i class="bi bi-trash"></i>
                </button>
            </td>` : '';

        return `
            <tr>
                <td class="text-muted fw-medium">#${eq.equipmentId}</td>
                <td>
                    <div class="fw-semibold text-dark">${escapeHtml(eq.equipmentName)}</div>
                    ${eq.purchaseDate ? `<div class="small text-muted">Purchased: ${escapeHtml(eq.purchaseDate)}</div>` : ''}
                </td>
                <td><span class="badge badge-soft-info">${escapeHtml(eq.category)}</span></td>
                <td class="text-muted">${escapeHtml(eq.location || '-')}</td>
                <td class="fw-semibold">${eq.quantity}</td>
                <td>${availBadge}</td>
                <td class="text-muted">${escapeHtml(eq.condition || '-')}</td>
                <td><span class="badge ${statusClass}">${escapeHtml(eq.status)}</span></td>
                ${actionsCell}
            </tr>`;
    }).join('');
}

function openAddEquipmentModal() {
    document.getElementById('eqForm').reset();
    document.getElementById('editEqId').value = '';
    document.getElementById('eqModalTitle').textContent = 'Add New Equipment';
    document.getElementById('eqSubmitBtn').textContent = 'Save Equipment';
    document.getElementById('eqCondition').value = 'Good';
    document.getElementById('eqStatus').value = 'AVAILABLE';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('eqModal')).show();
}

function openEditEquipmentModal(id) {
    const eq = allEquipment.find(item => item.equipmentId === id);
    if (!eq) return;

    document.getElementById('editEqId').value = eq.equipmentId;
    document.getElementById('eqName').value = eq.equipmentName || '';
    document.getElementById('eqCategory').value = eq.category || '';
    document.getElementById('eqLocation').value = eq.location || '';
    document.getElementById('eqQty').value = eq.quantity ?? 0;
    document.getElementById('eqCondition').value = eq.condition || 'Good';
    document.getElementById('eqStatus').value = eq.status || 'AVAILABLE';
    document.getElementById('eqPurchaseDate').value = eq.purchaseDate || '';

    document.getElementById('eqModalTitle').textContent = `Edit Equipment #${eq.equipmentId}`;
    document.getElementById('eqSubmitBtn').textContent = 'Update Equipment';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('eqModal')).show();
}

async function saveEquipment() {
    const editId = document.getElementById('editEqId').value;
    const name = document.getElementById('eqName').value.trim();
    const category = document.getElementById('eqCategory').value.trim();
    const qtyRaw = document.getElementById('eqQty').value;
    const quantity = parseInt(qtyRaw, 10);

    if (!name || !category) {
        showToast('Equipment name and category are required', 'error');
        return;
    }
    if (Number.isNaN(quantity) || quantity < 0) {
        showToast('Quantity must be 0 or greater', 'error');
        return;
    }

    const payload = {
        equipmentName: name,
        category: category,
        quantity: quantity,
        location: document.getElementById('eqLocation').value.trim() || null,
        condition: document.getElementById('eqCondition').value,
        status: document.getElementById('eqStatus').value,
        purchaseDate: document.getElementById('eqPurchaseDate').value || null
    };

    const submitBtn = document.getElementById('eqSubmitBtn');
    setButtonLoading(submitBtn, true, editId ? 'Updating...' : 'Saving...');

    try {
        const url = editId ? `/api/equipment/${editId}` : '/api/equipment';
        const method = editId ? 'PUT' : 'POST';
        const response = await apiFetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to save equipment');
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById('eqModal')).hide();
        document.getElementById('eqForm').reset();
        showToast(editId ? 'Equipment updated successfully' : 'Equipment added successfully', 'success');
        await loadEquipment();
    } catch (error) {
        console.error(error);
        showToast('Error saving equipment: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

async function deleteEquipment(id, btn) {
    const confirmed = await showConfirm('Delete this equipment item permanently?', {
        title: 'Delete Equipment',
        confirmText: 'Delete',
        confirmClass: 'btn-danger'
    });
    if (!confirmed) return;

    if (btn) btn.disabled = true;
    try {
        const response = await apiFetch(`/api/equipment/${id}`, { method: 'DELETE' });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to delete equipment');
        }
        showToast('Equipment deleted successfully', 'success');
        await loadEquipment();
    } catch (error) {
        console.error(error);
        showToast('Error deleting equipment: ' + error.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}
