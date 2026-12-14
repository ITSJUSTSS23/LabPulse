let allMaintenance = [];
let currentSessionUser = null;

document.addEventListener('DOMContentLoaded', async function () {
    currentSessionUser = await authReadyPromise;
    if (!currentSessionUser) return;

    document.getElementById('btnOpenSendMaint').addEventListener('click', openSendMaintenanceModal);

    document.getElementById('sendMaintenanceForm').addEventListener('submit', function (e) {
        e.preventDefault();
        sendToMaintenance();
    });

    document.getElementById('completeMaintForm').addEventListener('submit', function (e) {
        e.preventDefault();
        submitCompleteMaintenance();
    });

    ['searchMaint', 'filterMaintStatus', 'filterMaintEquipment', 'filterMaintDate'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const evt = el.type === 'text' ? 'input' : 'change';
        el.addEventListener(evt, applyMaintenanceFilters);
    });

    document.getElementById('resetMaintFilters').addEventListener('click', function () {
        document.getElementById('searchMaint').value = '';
        document.getElementById('filterMaintStatus').value = 'ALL';
        document.getElementById('filterMaintEquipment').value = 'ALL';
        document.getElementById('filterMaintDate').value = '';
        applyMaintenanceFilters();
    });

    loadMaintenance();
});

async function loadMaintenance() {
    const tbody = document.getElementById('maintenanceTableBody');
    renderLoadingRows(tbody, 6, 'Loading maintenance records...');

    try {
        const response = await apiFetch('/api/maintenance');
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to fetch maintenance records');
        }
        allMaintenance = await response.json();
        populateEquipmentFilter(allMaintenance);
        applyMaintenanceFilters();
    } catch (error) {
        console.error(error);
        showToast('Error loading maintenance records: ' + error.message, 'error');
        renderEmptyState(tbody, 6, 'bi-exclamation-circle', 'Failed to load maintenance logs', error.message);
    }
}

function populateEquipmentFilter(records) {
    const select = document.getElementById('filterMaintEquipment');
    const prev = select.value;
    const names = [...new Set(records.map(r => r.equipment && r.equipment.equipmentName).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b));

    select.innerHTML = '<option value="ALL">All Equipment</option>' +
        names.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');

    if (names.includes(prev)) {
        select.value = prev;
    }
}

function applyMaintenanceFilters() {
    const term = document.getElementById('searchMaint').value.trim().toLowerCase();
    const statusFilter = document.getElementById('filterMaintStatus').value;
    const eqFilter = document.getElementById('filterMaintEquipment').value;
    const dateFilter = document.getElementById('filterMaintDate').value;

    const filtered = allMaintenance.filter(rec => {
        const eqName = rec.equipment ? (rec.equipment.equipmentName || '') : '';
        const matchesSearch = !term ||
            eqName.toLowerCase().includes(term) ||
            (rec.reason || '').toLowerCase().includes(term) ||
            (rec.description || '').toLowerCase().includes(term) ||
            String(rec.maintenanceId || '').includes(term);

        const isPending = rec.status === 'IN_MAINTENANCE' || rec.status === 'MAINTENANCE';
        let matchesStatus = true;
        if (statusFilter === 'IN_MAINTENANCE') matchesStatus = isPending;
        else if (statusFilter === 'COMPLETED') matchesStatus = rec.status === 'COMPLETED';

        const matchesEq = eqFilter === 'ALL' || eqName === eqFilter;
        const matchesDate = !dateFilter || rec.maintenanceDate === dateFilter;

        return matchesSearch && matchesStatus && matchesEq && matchesDate;
    });

    renderMaintenanceTable(filtered);
}

function renderMaintenanceTable(records) {
    const tbody = document.getElementById('maintenanceTableBody');
    const countBadge = document.getElementById('maintCountBadge');
    if (countBadge) {
        countBadge.textContent = `${records.length} record${records.length === 1 ? '' : 's'}`;
    }

    if (!records.length) {
        renderEmptyState(
            tbody,
            6,
            'bi-tools',
            'No matching maintenance logs',
            allMaintenance.length ? 'Try adjusting or resetting your filter criteria.' : 'No equipment has been sent for maintenance yet.'
        );
        return;
    }

    tbody.innerHTML = records.map(record => {
        const isPending = record.status === 'IN_MAINTENANCE' || record.status === 'MAINTENANCE';
        const statusBadge = isPending
            ? '<span class="badge badge-soft-danger">IN MAINTENANCE</span>'
            : '<span class="badge badge-soft-success">COMPLETED</span>';

        const completeBtn = isPending
            ? `<button class="btn btn-sm btn-success" onclick="openCompleteModal(${record.maintenanceId})">
                   <i class="bi bi-check-circle me-1"></i>Complete
               </button>`
            : `<span class="small text-muted">Serviced</span>`;

        return `
            <tr>
                <td class="text-muted fw-medium">#${record.maintenanceId}</td>
                <td class="fw-semibold text-dark">${escapeHtml(record.equipment ? record.equipment.equipmentName : '-')}</td>
                <td>
                    <div class="fw-medium text-dark">${escapeHtml(record.reason)}</div>
                    ${record.description ? `<div class="small text-muted">${escapeHtml(record.description)}</div>` : ''}
                </td>
                <td class="text-muted">${escapeHtml(record.maintenanceDate || '-')}</td>
                <td>${statusBadge}</td>
                <td class="text-end text-nowrap">${completeBtn}</td>
            </tr>`;
    }).join('');
}

async function openSendMaintenanceModal() {
    document.getElementById('sendMaintenanceForm').reset();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('sendMaintenanceModal')).show();
    await loadEquipmentDropdown();
}

async function loadEquipmentDropdown() {
    const select = document.getElementById('maintEquipmentId');
    select.innerHTML = '<option value="">Loading equipment...</option>';
    try {
        const res = await apiFetch('/api/equipment');
        if (!res.ok) throw new Error('Failed to load equipment');
        const eq = await res.json();
        const eligible = eq.filter(e => e.status !== 'MAINTENANCE');
        if (!eligible.length) {
            select.innerHTML = '<option value="">No eligible equipment found</option>';
            return;
        }
        select.innerHTML = '<option value="">Choose Equipment...</option>' +
            eligible.map(e => `<option value="${e.equipmentId}">${escapeHtml(e.equipmentName)} (${escapeHtml(e.status)})</option>`).join('');
    } catch (e) {
        select.innerHTML = '<option value="">Unable to load equipment</option>';
        showToast('Error loading equipment dropdown', 'error');
    }
}

async function sendToMaintenance() {
    const equipmentId = parseInt(document.getElementById('maintEquipmentId').value, 10);
    const reason = document.getElementById('maintReason').value.trim();
    const description = document.getElementById('maintDescription').value.trim();

    if (!equipmentId || !reason) {
        showToast('Please select equipment and provide a reason', 'error');
        return;
    }

    const submitBtn = document.getElementById('maintSubmitBtn');
    setButtonLoading(submitBtn, true, 'Submitting...');

    try {
        const response = await apiFetch('/api/maintenance/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                equipmentId,
                reason,
                description: description || null
            })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to send to maintenance');
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById('sendMaintenanceModal')).hide();
        document.getElementById('sendMaintenanceForm').reset();
        showToast('Equipment sent to maintenance', 'success');
        await loadMaintenance();
    } catch (error) {
        console.error(error);
        showToast('Error sending to maintenance: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

function openCompleteModal(id) {
    document.getElementById('completeMaintId').value = id;
    document.getElementById('completeEqStatus').value = 'AVAILABLE';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('completeMaintModal')).show();
}

async function submitCompleteMaintenance() {
    const id = document.getElementById('completeMaintId').value;
    const equipmentStatus = document.getElementById('completeEqStatus').value;
    const submitBtn = document.getElementById('completeMaintSubmitBtn');
    setButtonLoading(submitBtn, true, 'Updating...');

    try {
        const response = await apiFetch(`/api/maintenance/${id}/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ equipmentStatus })
        });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to complete maintenance');
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById('completeMaintModal')).hide();
        showToast('Maintenance marked as completed', 'success');
        await loadMaintenance();
    } catch (error) {
        console.error(error);
        showToast('Error completing maintenance: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}
