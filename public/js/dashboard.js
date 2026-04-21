/**
 * Smart Parking - Dashboard Logic
 * Loads files from Google Drive, displays stats, handles search
 */
(function () {
    'use strict';

    const fileList = document.getElementById('fileList');
    const searchInput = document.getElementById('searchInput');
    const loadingOverlay = document.getElementById('loadingOverlay');
    const toastContainer = document.getElementById('toastContainer');

    // Stats elements
    const statTotal = document.getElementById('statTotal');
    const statStudents = document.getElementById('statStudents');
    const statFaculty = document.getElementById('statFaculty');
    const statOther = document.getElementById('statOther');

    // User elements
    const sidebarUserName = document.getElementById('sidebarUserName');
    const sidebarUserEmail = document.getElementById('sidebarUserEmail');
    const sidebarAvatar = document.getElementById('sidebarAvatar');
    const topbarAvatar = document.getElementById('topbarAvatar');
    const footerLoginInfo = document.getElementById('footerLoginInfo');

    // Mobile sidebar
    const menuBtn = document.getElementById('menuBtn');
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');

    if (menuBtn) {
        menuBtn.addEventListener('click', () => {
            sidebar.classList.toggle('open');
            sidebarOverlay.classList.toggle('active');
        });
    }
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', () => {
            sidebar.classList.remove('open');
            sidebarOverlay.classList.remove('active');
        });
    }

    // ── Check Auth ──
    async function checkAuth() {
        try {
            const res = await fetch('/auth/status');
            const data = await res.json();
            if (!data.authenticated) {
                window.location.href = '/admin';
                return false;
            }
            updateUserInfo(data.user);
            return true;
        } catch {
            window.location.href = '/admin';
            return false;
        }
    }

    function updateUserInfo(user) {
        if (!user) return;
        const initials = (user.name || 'AU').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        if (sidebarUserName) sidebarUserName.textContent = user.name || 'Admin User';
        if (sidebarUserEmail) sidebarUserEmail.textContent = user.email || '';
        if (sidebarAvatar) {
            if (user.picture) {
                sidebarAvatar.innerHTML = `<img src="${user.picture}" alt="Avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
            } else {
                sidebarAvatar.textContent = initials;
            }
        }
        if (topbarAvatar) {
            if (user.picture) {
                topbarAvatar.innerHTML = `<img src="${user.picture}" alt="Avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
            } else {
                topbarAvatar.textContent = initials;
            }
        }
        if (footerLoginInfo) {
            const now = new Date();
            footerLoginInfo.textContent = `Session active since ${now.toLocaleString()}`;
        }
    }

    // ── Load Stats ──
    async function loadStats() {
        try {
            const res = await fetch('/api/drive/stats');
            if (!res.ok) throw new Error('Failed to load stats');
            const stats = await res.json();

            animateNumber(statTotal, stats.totalSubmissions);
            animateNumber(statStudents, stats.students);
            animateNumber(statFaculty, stats.faculty);
            animateNumber(statOther, stats.visitors + stats.staff);
        } catch (err) {
            console.error('Stats error:', err);
        }
    }

    function animateNumber(el, target) {
        if (!el) return;
        let current = 0;
        const step = Math.max(1, Math.floor(target / 20));
        const interval = setInterval(() => {
            current += step;
            if (current >= target) {
                current = target;
                clearInterval(interval);
            }
            el.textContent = current.toLocaleString();
        }, 30);
    }

    // ── Load Files ──
    async function loadFiles(search = '') {
        try {
            const url = '/api/drive/files' + (search ? `?search=${encodeURIComponent(search)}` : '');
            const res = await fetch(url);

            if (res.status === 401) {
                const data = await res.json();
                if (data.expired) {
                    showToast('Session expired. Redirecting to login...', 'error');
                    setTimeout(() => window.location.href = '/admin', 2000);
                    return;
                }
                window.location.href = '/admin';
                return;
            }

            if (!res.ok) throw new Error('Failed to load files');
            const data = await res.json();

            renderFiles(data.files);
        } catch (err) {
            console.error('Files error:', err);
            fileList.innerHTML = renderEmpty();
        }
    }

    function renderFiles(files) {
        if (!files || files.length === 0) {
            fileList.innerHTML = renderEmpty();
            return;
        }

        fileList.innerHTML = files.map(file => {
            const role = file.role.toLowerCase();
            const roleClass = role.includes('staff') || role.includes('university') ? 'staff' : role;
            const date = new Date(file.createdTime).toLocaleDateString('en-US', {
                year: 'numeric', month: 'short', day: 'numeric'
            });
            const iconColors = {
                student: 'background:rgba(250,116,111,0.1);color:var(--error);',
                faculty: 'background:rgba(228,206,255,0.2);color:var(--tertiary);',
                visitor: 'background:rgba(62,118,254,0.1);color:var(--primary-fixed);',
                staff: 'background:rgba(219,226,249,0.3);color:var(--secondary);'
            };

            return `
                <div class="file-row">
                    <div class="file-info">
                        <div class="file-icon" style="${iconColors[roleClass] || iconColors.staff}">
                            <span class="material-symbols-outlined">picture_as_pdf</span>
                        </div>
                        <div>
                            <h4 class="file-name">${escapeHtml(file.name)}</h4>
                            <div class="file-meta">
                                <span class="role-badge ${roleClass}">${escapeHtml(file.role)}</span>
                                <span>• Uploaded ${date}</span>
                            </div>
                        </div>
                    </div>
                    <div class="file-actions">
                        <a href="${file.viewLink || '#'}" target="_blank" class="btn btn-ghost" title="View PDF">
                            <span class="material-symbols-outlined" style="font-size:1.125rem;">visibility</span>
                            View
                        </a>
                        <a href="/api/drive/download/${file.id}" class="btn btn-download" title="Download PDF">
                            <span class="material-symbols-outlined" style="font-size:1.125rem;">download</span>
                            Download
                        </a>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderEmpty() {
        return `
            <div class="empty-state">
                <span class="material-symbols-outlined">folder_off</span>
                <h3 class="text-headline">No submissions yet</h3>
                <p>When users submit requirements, their PDFs will appear here.</p>
            </div>
        `;
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ── Search ──
    let searchTimeout;
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                loadFiles(searchInput.value.trim());
            }, 400);
        });
    }

    // ── Toast ──
    function showToast(message, type = 'info') {
        const icons = { success: 'check_circle', error: 'error', info: 'info' };
        const colors = { success: '#10b981', error: 'var(--error)', info: 'var(--primary)' };
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <span class="material-symbols-outlined toast-icon" style="color:${colors[type]};">${icons[type]}</span>
            <span class="toast-message">${message}</span>
            <button class="toast-close" onclick="this.parentElement.classList.add('toast-exit');setTimeout(()=>this.parentElement.remove(),300);">
                <span class="material-symbols-outlined" style="font-size:1.125rem;">close</span>
            </button>
        `;
        toastContainer.appendChild(toast);
        setTimeout(() => { if (toast.parentElement) { toast.classList.add('toast-exit'); setTimeout(() => toast.remove(), 300); } }, 5000);
    }

    // ── Initialize ──
    async function init() {
        loadingOverlay.classList.add('active');
        const authed = await checkAuth();
        if (!authed) return;

        await Promise.all([loadStats(), loadFiles()]);
        loadingOverlay.classList.remove('active');
    }

    init();
})();
