let allUsers = [];
let currentSessionUser = null;

document.addEventListener('DOMContentLoaded', async function () {
    currentSessionUser = await authReadyPromise;
    if (!currentSessionUser) return;

    const isAdmin = isAdminRole(currentSessionUser);
    const addBtn = document.getElementById('btnOpenAddUser');
    const actionsHeader = document.getElementById('userActionsHeader');
    if (isAdmin && addBtn) {
        addBtn.classList.remove('d-none');
        addBtn.addEventListener('click', openAddUserModal);
    } else if (actionsHeader) {
        actionsHeader.classList.add('d-none');
    }

    document.getElementById('userRole').addEventListener('change', updateRoleFields);
    document.getElementById('userForm').addEventListener('submit', function (e) {
        e.preventDefault();
        saveUser();
    });

    ['searchUser', 'filterUserRole', 'filterUserDept'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const evt = el.tagName === 'INPUT' ? 'input' : 'change';
        el.addEventListener(evt, applyUserFilters);
    });

    document.getElementById('resetUserFilters').addEventListener('click', function () {
        document.getElementById('searchUser').value = '';
        document.getElementById('filterUserRole').value = 'ALL';
        document.getElementById('filterUserDept').value = 'ALL';
        applyUserFilters();
    });

    loadUsers();
});

function updateRoleFields() {
    const role = document.getElementById('userRole').value;
    const isEdit = Boolean(document.getElementById('editUserId').value);
    const studentIdGroup = document.getElementById('studentIdGroup');
    const classGroup = document.getElementById('classDivisionGroup');
    const passwordReqStar = document.getElementById('passwordReqStar');
    const passwordHelpText = document.getElementById('passwordHelpText');

    if (role === 'STUDENT') {
        studentIdGroup.classList.remove('d-none');
        classGroup.classList.remove('d-none');
    } else {
        studentIdGroup.classList.add('d-none');
        classGroup.classList.add('d-none');
    }

    const passwordRequired = !isEdit && (role === 'ADMIN' || role === 'LAB_ASSISTANT');
    passwordReqStar.classList.toggle('d-none', !passwordRequired);
    if (isEdit) {
        passwordHelpText.textContent = 'Leave blank to keep existing password (minimum 6 characters if changing).';
    } else if (role === 'STUDENT') {
        passwordHelpText.textContent = 'Optional for students. Set a password (min 6 chars) to allow student login.';
    } else {
        passwordHelpText.textContent = 'Required for Admin and Lab Assistant accounts (minimum 6 characters).';
    }
}

async function loadUsers() {
    const tbody = document.getElementById('usersTableBody');
    const colSpan = isAdminRole(currentSessionUser) ? 7 : 6;
    renderLoadingRows(tbody, colSpan, 'Loading users...');

    try {
        const response = await apiFetch('/api/users');
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to fetch users');
        }
        allUsers = await response.json();
        populateDepartmentFilter(allUsers);
        applyUserFilters();
    } catch (error) {
        console.error(error);
        showToast('Error loading users: ' + error.message, 'error');
        renderEmptyState(tbody, colSpan, 'bi-exclamation-circle', 'Failed to load users', error.message);
    }
}

function populateDepartmentFilter(users) {
    const select = document.getElementById('filterUserDept');
    const prev = select.value;
    const depts = [...new Set(users.map(u => u.department).filter(Boolean))].sort((a, b) => a.localeCompare(b));

    select.innerHTML = '<option value="ALL">All Departments</option>' +
        depts.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');

    if (depts.includes(prev)) {
        select.value = prev;
    }
}

function applyUserFilters() {
    const term = document.getElementById('searchUser').value.trim().toLowerCase();
    const roleFilter = document.getElementById('filterUserRole').value;
    const deptFilter = document.getElementById('filterUserDept').value;

    const filtered = allUsers.filter(u => {
        const matchesSearch = !term ||
            (u.name || '').toLowerCase().includes(term) ||
            (u.email || '').toLowerCase().includes(term) ||
            (u.studentId || '').toLowerCase().includes(term) ||
            (u.department || '').toLowerCase().includes(term);

        const matchesRole = roleFilter === 'ALL' || (u.role || '').toUpperCase() === roleFilter;
        const matchesDept = deptFilter === 'ALL' || u.department === deptFilter;

        return matchesSearch && matchesRole && matchesDept;
    });

    renderUsersTable(filtered);
}

function renderUsersTable(users) {
    const tbody = document.getElementById('usersTableBody');
    const isAdmin = isAdminRole(currentSessionUser);
    const colSpan = isAdmin ? 7 : 6;

    const countBadge = document.getElementById('usersCountBadge');
    if (countBadge) {
        countBadge.textContent = `${users.length} user${users.length === 1 ? '' : 's'}`;
    }

    if (!users.length) {
        renderEmptyState(
            tbody,
            colSpan,
            'bi-people',
            'No matching users found',
            allUsers.length ? 'Try adjusting or resetting your search and filters.' : 'No users registered yet.'
        );
        return;
    }

    tbody.innerHTML = users.map(user => {
        const role = (user.role || 'STUDENT').toUpperCase();
        const roleBadgeClass = role === 'ADMIN'
            ? 'badge-soft-danger'
            : (role === 'LAB_ASSISTANT' ? 'badge-soft-info' : 'badge-soft-success');
        const roleLabel = role === 'LAB_ASSISTANT' ? 'LAB ASSISTANT' : role;

        const deptInfo = [user.department, user.classDivision].filter(Boolean).join(' • ');
        const isSelf = currentSessionUser && currentSessionUser.userId === user.userId;

        const actionsCell = isAdmin ? `
            <td class="text-end text-nowrap">
                <button class="btn btn-sm btn-outline-primary btn-action-icon me-1" onclick="openEditUserModal(${user.userId})" title="Edit">
                    <i class="bi bi-pencil"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger btn-action-icon" onclick="deleteUser(${user.userId}, this)" ${isSelf ? 'disabled title="Cannot delete active session user"' : 'title="Delete"'}>
                    <i class="bi bi-trash"></i>
                </button>
            </td>` : '';

        return `
            <tr>
                <td class="text-muted fw-medium">#${user.userId}</td>
                <td class="fw-semibold text-dark">
                    ${escapeHtml(user.name)}
                    ${isSelf ? '<span class="badge badge-soft-secondary ms-1">You</span>' : ''}
                </td>
                <td class="text-muted">${escapeHtml(user.email)}</td>
                <td><span class="badge ${roleBadgeClass}">${escapeHtml(roleLabel)}</span></td>
                <td class="text-muted">${escapeHtml(user.studentId || '-')}</td>
                <td class="text-muted">${escapeHtml(deptInfo || '-')}</td>
                ${actionsCell}
            </tr>`;
    }).join('');
}

function openAddUserModal() {
    document.getElementById('userForm').reset();
    document.getElementById('editUserId').value = '';
    document.getElementById('userRole').value = 'STUDENT';
    document.getElementById('userModalTitle').textContent = 'Add New User';
    document.getElementById('userSubmitBtn').textContent = 'Save User';
    updateRoleFields();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('userModal')).show();
}

function openEditUserModal(id) {
    const user = allUsers.find(u => u.userId === id);
    if (!user) return;

    document.getElementById('editUserId').value = user.userId;
    document.getElementById('userName').value = user.name || '';
    document.getElementById('userEmail').value = user.email || '';
    document.getElementById('userRole').value = (user.role || 'STUDENT').toUpperCase();
    document.getElementById('userStudentId').value = user.studentId || '';
    document.getElementById('userDepartment').value = user.department || '';
    document.getElementById('userClassDivision').value = user.classDivision || '';
    document.getElementById('userPassword').value = '';

    document.getElementById('userModalTitle').textContent = `Edit User #${user.userId}`;
    document.getElementById('userSubmitBtn').textContent = 'Update User';
    updateRoleFields();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('userModal')).show();
}

async function saveUser() {
    const editId = document.getElementById('editUserId').value;
    const role = document.getElementById('userRole').value;
    const name = document.getElementById('userName').value.trim();
    const email = document.getElementById('userEmail').value.trim();
    const studentId = document.getElementById('userStudentId').value.trim();
    const department = document.getElementById('userDepartment').value.trim();
    const classDivision = document.getElementById('userClassDivision').value.trim();
    const password = document.getElementById('userPassword').value;

    if (!name || !email) {
        showToast('Name and email address are required', 'error');
        return;
    }

    if (!editId && (role === 'ADMIN' || role === 'LAB_ASSISTANT') && (!password || password.trim().length < 6)) {
        showToast('Password (min 6 characters) is required for Admin and Lab Assistant accounts', 'error');
        return;
    }

    if (password && password.trim().length > 0 && password.trim().length < 6) {
        showToast('Password must be at least 6 characters', 'error');
        return;
    }

    const payload = {
        name,
        email,
        role,
        studentId: role === 'STUDENT' ? (studentId || null) : null,
        department: department || null,
        classDivision: role === 'STUDENT' ? (classDivision || null) : null
    };

    if (password && password.trim().length > 0) {
        payload.password = password;
    }

    const submitBtn = document.getElementById('userSubmitBtn');
    setButtonLoading(submitBtn, true, editId ? 'Updating...' : 'Saving...');

    try {
        const url = editId ? `/api/users/${editId}` : '/api/users';
        const method = editId ? 'PUT' : 'POST';
        const response = await apiFetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to save user');
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById('userModal')).hide();
        document.getElementById('userForm').reset();
        showToast(editId ? 'User updated successfully' : 'User account created successfully', 'success');
        await loadUsers();
    } catch (error) {
        console.error(error);
        showToast(error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

async function deleteUser(id, btn) {
    const confirmed = await showConfirm('Delete this user account permanently?', {
        title: 'Delete User',
        confirmText: 'Delete',
        confirmClass: 'btn-danger'
    });
    if (!confirmed) return;

    if (btn) btn.disabled = true;
    try {
        const response = await apiFetch(`/api/users/${id}`, { method: 'DELETE' });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to delete user');
        }
        showToast('User deleted successfully', 'success');
        await loadUsers();
    } catch (error) {
        console.error(error);
        showToast('Error deleting user: ' + error.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}
