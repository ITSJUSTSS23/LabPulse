/**
 * Session-based authentication, CSRF token handling, and role-aware UI utilities for LabPulse
 */

function getCurrentUser() {
    try {
        const userJson = localStorage.getItem('currentUser');
        return userJson ? JSON.parse(userJson) : null;
    } catch (e) {
        return null;
    }
}

function setCurrentUser(user) {
    localStorage.setItem('currentUser', JSON.stringify(user));
}

function clearCurrentUser() {
    localStorage.removeItem('currentUser');
}

function isStaffRole(user = getCurrentUser()) {
    return Boolean(user && (user.role === 'ADMIN' || user.role === 'LAB_ASSISTANT'));
}

function isAdminRole(user = getCurrentUser()) {
    return Boolean(user && user.role === 'ADMIN');
}

function getCsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

async function apiFetch(url, options = {}) {
    const opts = {
        credentials: 'same-origin',
        ...options,
        headers: {
            ...(options.headers || {})
        }
    };

    const method = (opts.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
        const csrfToken = getCsrfToken();
        if (csrfToken) {
            opts.headers['X-XSRF-TOKEN'] = csrfToken;
        }
    }

    const response = await fetch(url, opts);

    if (response.status === 401 && !url.includes('/api/users/login')) {
        clearCurrentUser();
        if (!isLoginRoute()) {
            window.location.href = 'index.html?expired=1';
        }
    }

    return response;
}

function isLoginRoute() {
    const path = window.location.pathname;
    return path.endsWith('index.html') || path.endsWith('/') || path === '';
}

async function logout() {
    try {
        await apiFetch('/api/users/logout', { method: 'POST' });
    } catch (e) {
        console.warn('Logout request failed', e);
    }
    clearCurrentUser();
    if (typeof showToast === 'function') {
        showToast('Signed out successfully', 'info');
    }
    setTimeout(() => {
        window.location.href = 'index.html';
    }, 250);
}

function initSidebarDrawer() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;

    let overlay = document.getElementById('sidebarOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'sidebarOverlay';
        document.body.appendChild(overlay);
    }

    const toggleBtn = document.getElementById('sidebarToggle');
    const closeSidebar = () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('show');
    };

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            sidebar.classList.toggle('open');
            overlay.classList.toggle('show');
        });
    }

    overlay.addEventListener('click', closeSidebar);
    sidebar.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth < 992) closeSidebar();
        });
    });
}

function applyRoleBasedUi(user) {
    if (!user) return;
    const role = (user.role || 'STUDENT').toUpperCase();

    // Update topbar user chip
    document.querySelectorAll('#currentUser, .current-user-display').forEach(el => {
        el.textContent = user.name || user.email;
    });
    document.querySelectorAll('#currentUserRole').forEach(el => {
        const label = role === 'LAB_ASSISTANT' ? 'LAB ASSISTANT' : role;
        const badgeClass = role === 'ADMIN'
            ? 'badge-soft-danger'
            : (role === 'LAB_ASSISTANT' ? 'badge-soft-info' : 'badge-soft-success');
        el.className = `badge ${badgeClass}`;
        el.textContent = label;
    });

    // Enforce sidebar visibility for students
    if (role === 'STUDENT') {
        document.querySelectorAll('[data-staff-only="true"]').forEach(el => {
            el.classList.add('d-none');
        });
        const path = window.location.pathname;
        if (path.endsWith('maintenance.html') || path.endsWith('users.html')) {
            window.location.href = 'dashboard.html';
            return;
        }
    }

    // Hide admin-only elements for non-admins
    if (role !== 'ADMIN') {
        document.querySelectorAll('[data-admin-only="true"]').forEach(el => {
            el.classList.add('d-none');
        });
    }
}

function initNavbarUser() {
    document.querySelectorAll('#logoutBtn, .btn-logout').forEach(btn => {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            logout();
        });
    });
    initSidebarDrawer();
}

const authReadyPromise = (async function bootstrapAuth() {
    if (isLoginRoute()) {
        // If user already has a valid server session, redirect straight to dashboard
        try {
            const res = await fetch('/api/users/me', { credentials: 'same-origin' });
            if (res.ok) {
                const user = await res.json();
                setCurrentUser(user);
                window.location.href = 'dashboard.html';
                return null;
            }
        } catch (e) {
            // Stay on login page
        }
        return null;
    }

    // Protected page: verify session with backend
    try {
        const res = await fetch('/api/users/me', { credentials: 'same-origin' });
        if (!res.ok) {
            clearCurrentUser();
            window.location.href = 'index.html';
            return null;
        }
        const user = await res.json();
        setCurrentUser(user);

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                initNavbarUser();
                applyRoleBasedUi(user);
            });
        } else {
            initNavbarUser();
            applyRoleBasedUi(user);
        }
        return user;
    } catch (err) {
        console.error('Session verification failed:', err);
        clearCurrentUser();
        window.location.href = 'index.html';
        return null;
    }
})();

document.addEventListener('DOMContentLoaded', function () {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;

    if (new URLSearchParams(window.location.search).get('expired') === '1' && typeof showToast === 'function') {
        showToast('Your session expired. Please sign in again.', 'warning');
    }

    const togglePasswordBtn = document.getElementById('togglePasswordBtn');
    const passwordInput = document.getElementById('password');
    if (togglePasswordBtn && passwordInput) {
        togglePasswordBtn.addEventListener('click', function () {
            const isHidden = passwordInput.type === 'password';
            passwordInput.type = isHidden ? 'text' : 'password';
            const icon = togglePasswordBtn.querySelector('i');
            if (icon) {
                icon.className = isHidden ? 'bi bi-eye-slash' : 'bi bi-eye';
            }
        });
    }

    loginForm.addEventListener('submit', async function (e) {
        e.preventDefault();

        const emailInput = document.getElementById('email');
        const submitBtn = loginForm.querySelector('button[type="submit"]');
        const email = emailInput.value.trim();
        const password = passwordInput.value;

        if (!email || !password) {
            showToast('Please enter both email and password', 'error');
            return;
        }

        setButtonLoading(submitBtn, true, 'Signing in...');

        try {
            const response = await apiFetch('/api/users/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            if (response.ok) {
                const userData = await response.json();
                setCurrentUser(userData);
                showToast(`Welcome back, ${userData.name}!`, 'success');
                setTimeout(() => {
                    window.location.href = 'dashboard.html';
                }, 350);
            } else {
                const err = await response.json().catch(() => ({}));
                showToast(err.message || 'Invalid email or password', 'error');
            }
        } catch (error) {
            console.error('Login error:', error);
            showToast('Unable to connect to server. Please try again.', 'error');
        } finally {
            setButtonLoading(submitBtn, false);
        }
    });
});
