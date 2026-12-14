let statusChartInstance = null;
let categoryChartInstance = null;

document.addEventListener('DOMContentLoaded', async function () {
    const user = await authReadyPromise;
    if (!user) return;
    loadDashboardStats();
});

async function loadDashboardStats() {
    try {
        const res = await apiFetch('/api/dashboard/summary');
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to fetch dashboard summary');
        }
        const data = await res.json();

        // Update KPI cards
        document.getElementById('statTotalUnits').textContent = data.totalEquipmentUnits ?? 0;
        document.getElementById('statTotalMeta').textContent = `${data.totalEquipmentItems ?? 0} distinct equipment items`;

        document.getElementById('statAvailableUnits').textContent = data.availableEquipmentUnits ?? 0;
        const availPct = Number(data.availabilityPercentage ?? 0);
        document.getElementById('statAvailableMeta').textContent = `${availPct}% of total units ready`;

        document.getElementById('statIssuedUnits').textContent = data.currentlyIssuedUnits ?? 0;
        document.getElementById('statIssuedMeta').textContent =
            `${data.activeIssueRecords ?? 0} active issue record${data.activeIssueRecords === 1 ? '' : 's'}`;

        document.getElementById('statMaintenanceItems').textContent = data.equipmentInMaintenance ?? 0;
        document.getElementById('statMaintenanceMeta').textContent =
            `${data.unitsInMaintenance ?? 0} unit${data.unitsInMaintenance === 1 ? '' : 's'} offline • ${data.pendingMaintenance ?? 0} pending`;

        // Health & sub-metrics
        document.getElementById('statPendingMaint').textContent = data.pendingMaintenance ?? 0;
        document.getElementById('statOverdueIssues').textContent = data.overdueIssues ?? 0;
        const usersEl = document.getElementById('statTotalUsers');
        if (usersEl) {
            usersEl.textContent = data.totalUsers !== null && data.totalUsers !== undefined ? data.totalUsers : '-';
        }

        const badge = document.getElementById('availabilityBadge');
        const bar = document.getElementById('availabilityBar');
        const text = document.getElementById('availabilityText');
        text.textContent = `${availPct}%`;
        badge.textContent = `${availPct}% Ready`;
        bar.style.width = `${Math.min(100, Math.max(0, availPct))}%`;

        bar.className = 'progress-bar ' + (availPct >= 70 ? 'bg-success' : (availPct >= 40 ? 'bg-warning' : 'bg-danger'));
        badge.className = 'badge ' + (availPct >= 70 ? 'badge-soft-success' : (availPct >= 40 ? 'badge-soft-warning' : 'badge-soft-danger'));

        renderCharts(data);
        renderRecentActivities(data.recentActivities || []);
    } catch (error) {
        console.error(error);
        showToast('Error loading dashboard: ' + error.message, 'error');
        const feed = document.getElementById('recentActivityFeed');
        if (feed) {
            feed.innerHTML = `<div class="empty-table-msg"><i class="bi bi-exclamation-circle"></i><div>Unable to load dashboard data</div></div>`;
        }
    }
}

function renderCharts(data) {
    if (typeof Chart === 'undefined') {
        renderCategoryFallback(data.categoryBreakdown || []);
        return;
    }

    const available = Number(data.availableEquipmentUnits ?? 0);
    const issued = Number(data.currentlyIssuedUnits ?? 0);
    const maint = Number(data.unitsInMaintenance ?? 0);
    const other = Math.max(0, Number(data.totalEquipmentUnits ?? 0) - available - issued - maint);

    const doughnutCtx = document.getElementById('statusDoughnutChart');
    if (doughnutCtx) {
        if (statusChartInstance) statusChartInstance.destroy();
        statusChartInstance = new Chart(doughnutCtx, {
            type: 'doughnut',
            data: {
                labels: ['Available', 'Issued', 'In Maintenance', 'Other / Reserved'],
                datasets: [{
                    data: [available, issued, maint, other],
                    backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#94a3b8'],
                    borderWidth: 2,
                    borderColor: '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '66%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 12, padding: 14, font: { size: 12 } }
                    }
                }
            }
        });
    }

    const categories = data.categoryBreakdown || [];
    const barCtx = document.getElementById('categoryBarChart');
    if (barCtx) {
        if (categoryChartInstance) categoryChartInstance.destroy();
        categoryChartInstance = new Chart(barCtx, {
            type: 'bar',
            data: {
                labels: categories.length ? categories.map(c => c.category) : ['No Equipment'],
                datasets: [
                    {
                        label: 'Available Units',
                        data: categories.length ? categories.map(c => c.availableUnits) : [0],
                        backgroundColor: '#0aa2c0',
                        borderRadius: 6
                    },
                    {
                        label: 'Total Units',
                        data: categories.length ? categories.map(c => c.totalUnits) : [0],
                        backgroundColor: '#cbd5e1',
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'top', align: 'end', labels: { boxWidth: 12 } }
                },
                scales: {
                    y: { beginAtZero: true, ticks: { precision: 0 } },
                    x: { grid: { display: false } }
                }
            }
        });
    }
}

function renderCategoryFallback(categories) {
    const fallback = document.getElementById('categoryFallback');
    if (!fallback) return;
    fallback.classList.remove('d-none');
    if (!categories.length) {
        fallback.innerHTML = '<p class="text-muted small mb-0">No categories recorded yet.</p>';
        return;
    }
    fallback.innerHTML = categories.map(c => {
        const pct = c.totalUnits > 0 ? Math.round((c.availableUnits * 100) / c.totalUnits) : 0;
        return `
            <div class="mb-2">
                <div class="d-flex justify-content-between small mb-1">
                    <span class="fw-medium">${escapeHtml(c.category)}</span>
                    <span class="text-muted">${c.availableUnits}/${c.totalUnits} available</span>
                </div>
                <div class="progress" style="height: 8px;">
                    <div class="progress-bar bg-primary" style="width: ${pct}%"></div>
                </div>
            </div>`;
    }).join('');
}

function renderRecentActivities(activities) {
    const feed = document.getElementById('recentActivityFeed');
    if (!feed) return;

    if (!activities.length) {
        feed.innerHTML = `
            <div class="empty-table-msg">
                <i class="bi bi-activity"></i>
                <div class="fw-semibold text-dark">No recent activity yet</div>
                <div class="small text-muted mt-1">Equipment issues, returns, and maintenance updates will appear here.</div>
            </div>`;
        return;
    }

    const iconMap = {
        ISSUE: { icon: 'bi-arrow-up-right-circle', bg: 'bg-warning bg-opacity-15 text-warning', badge: 'badge-soft-warning', label: 'ISSUED' },
        RETURN: { icon: 'bi-arrow-down-left-circle', bg: 'bg-success bg-opacity-15 text-success', badge: 'badge-soft-success', label: 'RETURNED' },
        OVERDUE: { icon: 'bi-exclamation-octagon', bg: 'bg-danger bg-opacity-15 text-danger', badge: 'badge-soft-danger', label: 'OVERDUE' },
        MAINTENANCE: { icon: 'bi-tools', bg: 'bg-danger bg-opacity-15 text-danger', badge: 'badge-soft-danger', label: 'IN MAINTENANCE' },
        MAINT_DONE: { icon: 'bi-check2-all', bg: 'bg-info bg-opacity-15 text-info', badge: 'badge-soft-info', label: 'COMPLETED' }
    };

    feed.innerHTML = activities.map(act => {
        const meta = iconMap[act.type] || iconMap.ISSUE;
        return `
            <div class="activity-item">
                <div class="d-flex align-items-center gap-3 min-width-0">
                    <div class="activity-icon ${meta.bg}">
                        <i class="bi ${meta.icon}"></i>
                    </div>
                    <div class="min-width-0">
                        <div class="fw-semibold text-dark text-truncate">${escapeHtml(act.title)}</div>
                        <div class="small text-muted text-truncate">${escapeHtml(act.subtitle)}</div>
                    </div>
                </div>
                <div class="text-end flex-shrink-0">
                    <span class="badge ${meta.badge}">${escapeHtml(meta.label)}</span>
                    <div class="small text-muted mt-1">${escapeHtml(act.date || '-')}</div>
                </div>
            </div>`;
    }).join('');
}
