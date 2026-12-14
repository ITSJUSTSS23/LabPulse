/**
 * Shared UI feedback utilities: escaping, toasts, confirmations, button loading, and table states
 */

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function createNotifyContainers() {
    if (!document.getElementById('toast-container')) {
        const toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'toast-container position-fixed top-0 end-0 p-3';
        toastContainer.style.zIndex = '1080';
        document.body.appendChild(toastContainer);
    }

    if (!document.getElementById('confirm-modal')) {
        const modalHtml = `
        <div class="modal fade" id="confirm-modal" tabindex="-1" aria-hidden="true">
          <div class="modal-dialog modal-dialog-centered modal-sm">
            <div class="modal-content border-0 shadow">
              <div class="modal-body text-center p-4">
                <div id="confirm-icon-wrap" class="mb-3">
                  <i id="confirm-icon" class="bi bi-exclamation-triangle-fill text-warning fs-1"></i>
                </div>
                <h6 id="confirm-title" class="fw-bold mb-2 text-dark">Confirm Action</h6>
                <p id="confirm-message" class="mb-4 text-muted small"></p>
                <div class="d-flex justify-content-center gap-2">
                  <button type="button" class="btn btn-light border w-50" id="confirm-btn-no">Cancel</button>
                  <button type="button" class="btn btn-danger w-50" id="confirm-btn-yes">Confirm</button>
                </div>
              </div>
            </div>
          </div>
        </div>`;
        const modalContainer = document.createElement('div');
        modalContainer.innerHTML = modalHtml;
        document.body.appendChild(modalContainer);
    }
}

document.addEventListener('DOMContentLoaded', createNotifyContainers);

function showToast(message, type = 'info') {
    createNotifyContainers();
    const container = document.getElementById('toast-container');

    const config = {
        success: { bg: 'bg-success', icon: 'bi-check-circle-fill' },
        error: { bg: 'bg-danger', icon: 'bi-x-circle-fill' },
        warning: { bg: 'bg-warning text-dark', icon: 'bi-exclamation-triangle-fill' },
        info: { bg: 'bg-info text-dark', icon: 'bi-info-circle-fill' }
    }[type] || { bg: 'bg-dark', icon: 'bi-info-circle-fill' };

    const isDarkText = config.bg.includes('text-dark');
    const textClass = isDarkText ? 'text-dark' : 'text-white';
    const closeBtnClass = isDarkText ? 'btn-close' : 'btn-close btn-close-white';

    const toastId = 'toast-' + Date.now() + Math.floor(Math.random() * 1000);
    const toastEl = document.createElement('div');
    toastEl.id = toastId;
    toastEl.className = `toast align-items-center ${textClass} ${config.bg} border-0 shadow`;
    toastEl.setAttribute('role', 'alert');
    toastEl.setAttribute('aria-live', 'assertive');
    toastEl.setAttribute('aria-atomic', 'true');

    toastEl.innerHTML = `
      <div class="d-flex align-items-center">
        <div class="toast-body fw-medium d-flex align-items-center gap-2">
          <i class="bi ${config.icon}"></i>
          <span class="toast-msg-text"></span>
        </div>
        <button type="button" class="${closeBtnClass} me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>`;
    toastEl.querySelector('.toast-msg-text').textContent = message;

    container.appendChild(toastEl);

    if (typeof bootstrap !== 'undefined') {
        const toast = new bootstrap.Toast(toastEl, { delay: 3800 });
        toast.show();
    } else {
        toastEl.classList.add('show');
        setTimeout(() => toastEl.classList.remove('show'), 3800);
    }

    toastEl.addEventListener('hidden.bs.toast', () => {
        toastEl.remove();
    });
}

function showConfirm(message, options = {}) {
    createNotifyContainers();
    const {
        title = 'Confirm Action',
        confirmText = 'Confirm',
        confirmClass = 'btn-danger',
        iconClass = 'bi-exclamation-triangle-fill text-warning'
    } = options;

    return new Promise((resolve) => {
        const modalEl = document.getElementById('confirm-modal');
        if (typeof bootstrap === 'undefined') {
            resolve(confirm(message));
            return;
        }
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        document.getElementById('confirm-title').textContent = title;
        document.getElementById('confirm-message').textContent = message;
        const iconEl = document.getElementById('confirm-icon');
        iconEl.className = `bi ${iconClass} fs-1`;

        const btnYes = document.getElementById('confirm-btn-yes');
        const btnNo = document.getElementById('confirm-btn-no');
        btnYes.textContent = confirmText;
        btnYes.className = `btn ${confirmClass} w-50`;

        let settled = false;
        const cleanup = () => {
            btnYes.removeEventListener('click', onYes);
            btnNo.removeEventListener('click', onNo);
            modalEl.removeEventListener('hidden.bs.modal', onHide);
        };

        const onYes = () => {
            if (settled) return;
            settled = true;
            cleanup();
            modal.hide();
            resolve(true);
        };
        const onNo = () => {
            if (settled) return;
            settled = true;
            cleanup();
            modal.hide();
            resolve(false);
        };
        const onHide = () => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve(false);
        };

        btnYes.addEventListener('click', onYes);
        btnNo.addEventListener('click', onNo);
        modalEl.addEventListener('hidden.bs.modal', onHide);

        modal.show();
    });
}

function setButtonLoading(btn, isLoading, loadingText = 'Processing...') {
    if (!btn) return;
    if (isLoading) {
        if (!btn.dataset.originalHtml) {
            btn.dataset.originalHtml = btn.innerHTML;
        }
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>${escapeHtml(loadingText)}`;
    } else {
        btn.disabled = false;
        if (btn.dataset.originalHtml) {
            btn.innerHTML = btn.dataset.originalHtml;
        }
    }
}

function renderLoadingRows(tbody, colSpan, message = 'Loading records...') {
    if (!tbody) return;
    tbody.innerHTML = `
        <tr>
            <td colspan="${colSpan}" class="text-center py-5 text-muted">
                <div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                <span>${escapeHtml(message)}</span>
            </td>
        </tr>`;
}

function renderEmptyState(tbody, colSpan, icon, title, subtitle = '') {
    if (!tbody) return;
    tbody.innerHTML = `
        <tr>
            <td colspan="${colSpan}" class="p-3">
                <div class="empty-table-msg">
                    <i class="bi ${escapeHtml(icon)}"></i>
                    <div class="fw-semibold text-dark">${escapeHtml(title)}</div>
                    ${subtitle ? `<div class="small text-muted mt-1">${escapeHtml(subtitle)}</div>` : ''}
                </div>
            </td>
        </tr>`;
}
