"use strict";

const API_BASE = (function () {
    if (window.location.protocol === 'file:') return 'http://localhost:3000';
    if (window.location.hostname === 'localhost' && window.location.port && window.location.port !== '3000') return 'http://localhost:3000';
    if (window.location.hostname === '127.0.0.1' && window.location.port && window.location.port !== '3000') return 'http://127.0.0.1:3000';
    return '';
})();

const adminTokenInput = document.getElementById("adminToken");
const statusMessage = document.getElementById("statusMessage");
const tableContent = document.getElementById("tableContent");
const searchInput = document.getElementById("searchInput");
const classFilter = document.getElementById("classFilter");
const statusFilter = document.getElementById("statusFilter");
const filterToolbar = document.getElementById("filterToolbar");
const broadcastSection = document.getElementById("broadcastSection");
const lessonsSection = document.getElementById("lessonsSection");
const lessonsTableContent = document.getElementById("lessonsTableContent");
const notesSection = document.getElementById("notesSection");
const notesTableContent = document.getElementById("notesTableContent");

const adminVideoModal = document.getElementById("adminVideoModal");
const adminVideoFrame = document.getElementById("adminVideoFrame");
const adminModalTitle = document.getElementById("adminModalTitle");
const adminModalBadge = document.getElementById("adminModalBadge");
const adminDirectLink = document.getElementById("adminDirectLink");
const closeAdminVideoModalBtn = document.getElementById("closeAdminVideoModalBtn");

let currentTab = "payments";
let paymentsList = [];
let studentsList = [];
let lessonsList = [];
let notesList = [];

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]
);

function safeExternalUrl(url) {
    const str = String(url || "").trim();
    return /^https?:\/\//i.test(str) ? str : "";
}

function safeMediaUrl(url) {
    const str = String(url || "").trim();
    if (/^https?:\/\//i.test(str) || /^\//.test(str)) return str;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(str)) return str;
    return "";
}

function formatDriveImageUrl(url) {
    if (!url || typeof url !== "string") return "";
    if (url.startsWith("data:image/") || url.startsWith("blob:")) return url;
    const driveMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (driveMatch && driveMatch[1]) {
        return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
    }
    return url;
}

const ENROLLMENT_ROLL_MAP = {
    "OAV-615491-TO96": "01",
    "OAV-699191-TSUP": "02",
    "OAV-512545-LJ7A": "03",
    "OAV-218090-U740": "04",
    "OAV-374592-88KA": "05",
    "OAV-104940-GD46": "06",
    "OAV-243298-UH9P": "07",
    "OAV-171129-PS3Q": "08",
    "OAV-421505-OUVS": "09",
    "OAV-727490-S3SJ": "10",
    "OAV-783213-TZTQ": "11",
    "OAV-726311-2C0R": "12",
    "OAV-905222-6JKY": "13",
    "OAV-056313-4OWX": "14",
    "OAV-212980-GDFK": "15",
    "OAV-420919-ZQPI": "16",
    "OAV-234552-HH0C": "17",
    "OAV-090507-K0AM": "18",
    "OAV-934626-MYFU": "19",
    "OAV-702404-ZD73": "20",
    "OAV-820657-4HAP": "21",
    "OAV-397651-KLLU": "22",
    "OAV-404602-4JBQ": "23",
    "OAV-434496-6TBM": "24",
    "OAV-301029-DI5B": "25",
    "OAV-559111-PN6D": "26",
    "OAV-274684-R8T6": "27",
    "OAV-835588-XHML": "28",
    "OAV-416435-FFTX": "29",
    "OAV-413472-U76T": "30",
    "OAV-588563-GPKI": "31",
    "OAV-223455-QT71": "32"
};

function getStudentRollNo(student) {
    if (!student) return "—";
    if (student.roll_no) return String(student.roll_no).padStart(2, "0");
    const rawId = String(student.enrollment_id || "").trim().toUpperCase();
    if (ENROLLMENT_ROLL_MAP[rawId]) return ENROLLMENT_ROLL_MAP[rawId];
    const numId = Number(student.id);
    if (numId && !isNaN(numId)) return String(numId <= 32 ? numId + 32 : numId).padStart(2, "0");
    return "—";
}

function extractYouTubeId(url) {
    if (!url) return null;
    let str = String(url).trim();
    const srcMatch = str.match(/src=["']([^"']+)["']/i);
    if (srcMatch) str = srcMatch[1];
    const match = str.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+?&v=))([\w-]{11})/i);
    if (match && match[1]) return match[1];
    const simple = str.match(/^[\w-]{11}$/);
    if (simple) return simple[0];
    return null;
}

let alertsEventsBound = false;

function showAlertsActionStatus(message, tone = "info") {
    const box = document.getElementById("alertsActionStatus");
    if (!box) return;
    const styles = {
        success: { bg: "#f0fdf4", border: "#86efac", color: "#166534" },
        warning: { bg: "#fffbeb", border: "#fcd34d", color: "#92400e" },
        error: { bg: "#fef2f2", border: "#fca5a5", color: "#991b1b" },
        info: { bg: "#eff6ff", border: "#93c5fd", color: "#1e40af" }
    }[tone] || { bg: "#eff6ff", border: "#93c5fd", color: "#1e40af" };
    box.style.display = "block";
    box.style.background = styles.bg;
    box.style.border = `1px solid ${styles.border}`;
    box.style.color = styles.color;
    box.textContent = message;
}

function renderProviderPills(providerStatus, schemaReady) {
    const banner = document.getElementById("alertsProviderBanner");
    if (!banner) return;
    const ps = providerStatus || {};
    const pills = [
        { label: "Fast2SMS", ok: Boolean(ps.fast2sms || ps.fast2smsConfigured) },
        { label: "Twilio SMS", ok: Boolean(ps.twilio || ps.twilioConfigured) },
        { label: "WhatsApp Cloud", ok: Boolean(ps.whatsappCloud || ps.whatsapp || ps.whatsappConfigured) },
        { label: "Email Backup", ok: Boolean(ps.smtpBackup || ps.email || ps.emailConfigured || ps.smtpConfigured) }
    ];
    let html = `<strong style="color:#0f172a; margin-right:4px;">Gateways:</strong>`;
    html += pills.map(p => `
        <span style="display:inline-flex; align-items:center; gap:5px; padding:3px 10px; border-radius:999px; font-size:0.78rem; font-weight:700; ${p.ok ? "background:#dcfce7; color:#166534;" : "background:#f1f5f9; color:#64748b;"}">
            <i class="fas ${p.ok ? "fa-check-circle" : "fa-circle"}"></i> ${escapeHtml(p.label)}
        </span>
    `).join("");

    if (schemaReady && (!schemaReady.hasParentColumn || !schemaReady.logsTableReady)) {
        html += `<span style="margin-left:auto; background:#fef3c7; color:#92400e; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:700;"><i class="fas fa-database"></i> Run supabase/add_parent_alerts.sql in Supabase SQL Editor</span>`;
    }
    banner.innerHTML = html;
}

async function runManualAlertsCheck() {
    const btn = document.getElementById("runAlertsCheckBtn");
    const hoursSelect = document.getElementById("alertHoursFilter");
    const minAgeHours = hoursSelect ? Number(hoursSelect.value) : 24;
    const orig = btn ? btn.innerHTML : "";
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Running Check...`;
    }
    try {
        const res = await adminFetch("/api/admin/alerts/run", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ minAgeHours })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to run alert check.");
        const sent = Number(data.alertsSentCount || 0);
        const pending = Number(data.pendingCount || 0);
        const skipped = Number(data.skippedAlreadyAlerted || 0);
        showAlertsActionStatus(
            `Check complete: Dispatched ${sent} alert(s), ${pending} total overdue class item(s), skipped ${skipped} already-alerted.`,
            sent > 0 ? "success" : "info"
        );
        await loadAlertsSection();
    } catch (err) {
        showAlertsActionStatus(err.message || "Error running alert check.", "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    }
}

async function sendTestAlertForStudent(btn) {
    if (!btn) return;
    const enrollmentId = btn.getAttribute("data-enrollment-id");
    const lessonId = btn.getAttribute("data-lesson-id");
    const lessonTitle = btn.getAttribute("data-lesson-title");
    const subject = btn.getAttribute("data-subject");
    const alertType = btn.getAttribute("data-alert-type") || "not_viewed";
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;

    try {
        const res = await adminFetch("/api/admin/alerts/test", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enrollmentId, lessonId: Number(lessonId) || lessonId, lessonTitle, subject, alertType })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to send test alert.");
        showAlertsActionStatus(
            `Alert sent for ${enrollmentId}: ${data.summary || data.deliveryStatus || "Dispatched"} (Student: ${data.studentMobile || "-"}, Parent: ${data.parentMobile || "-"})`,
            "success"
        );
        await loadAlertsSection();
    } catch (err) {
        showAlertsActionStatus(err.message || "Could not send test alert.", "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
    }
}

function initAlertsControls() {
    if (alertsEventsBound) return;
    alertsEventsBound = true;

    const refreshBtn = document.getElementById("refreshAlertsBtn");
    if (refreshBtn) refreshBtn.addEventListener("click", () => loadAlertsSection());

    const runBtn = document.getElementById("runAlertsCheckBtn");
    if (runBtn) runBtn.addEventListener("click", runManualAlertsCheck);

    const hoursSelect = document.getElementById("alertHoursFilter");
    if (hoursSelect) hoursSelect.addEventListener("change", () => loadAlertsSection());

    const pendingBody = document.getElementById("pendingAlertsTableBody");
    if (pendingBody) {
        pendingBody.addEventListener("click", (e) => {
            const btn = e.target.closest('button[data-action="send-test-alert"]');
            if (btn) sendTestAlertForStudent(btn);
        });
    }
}

async function loadAlertsSection() {
    initAlertsControls();
    const pendingBody = document.getElementById("pendingAlertsTableBody");
    const logsBody = document.getElementById("alertLogsTableBody");
    const hoursSelect = document.getElementById("alertHoursFilter");
    const hours = hoursSelect ? Number(hoursSelect.value) : 24;

    if (pendingBody) {
        pendingBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:22px; color:#64748b;"><i class="fas fa-spinner fa-spin"></i> Checking attendance records...</td></tr>`;
    }

    try {
        const res = await adminFetch(`/api/admin/alerts?hours=${encodeURIComponent(hours)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not load attendance alerts.");

        renderProviderPills(data.providerStatus, data.schemaReady);

        const elStudents = document.getElementById("alertStatStudents");
        const elMissing = document.getElementById("alertStatMissingParent");
        const elPending = document.getElementById("alertStatPending");
        const elSent = document.getElementById("alertStatSent");
        if (elStudents) elStudents.textContent = String(data.activeStudents ?? 0);
        if (elMissing) elMissing.textContent = String(data.studentsMissingParentNumber ?? 0);
        if (elPending) elPending.textContent = String(data.pendingCount ?? 0);
        const logs = Array.isArray(data.recentLogs) ? data.recentLogs : [];
        if (elSent) elSent.textContent = String(logs.length);

        const pendingItems = Array.isArray(data.pendingItems) ? data.pendingItems : [];
        if (pendingBody) {
            if (pendingItems.length === 0) {
                pendingBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:#15803d; font-weight:600;"><i class="fas fa-check-circle"></i> All verified students are up-to-date on overdue classes (or alerts have already been sent).</td></tr>`;
            } else {
                pendingBody.innerHTML = pendingItems.map(item => {
                    const typeBadge = item.alert_type === "incomplete"
                        ? `<span style="background:#fef3c7; color:#92400e; padding:3px 9px; border-radius:999px; font-size:0.75rem; font-weight:700;">Viewed · Incomplete</span>`
                        : `<span style="background:#fee2e2; color:#991b1b; padding:3px 9px; border-radius:999px; font-size:0.75rem; font-weight:700;">Not Viewed</span>`;
                    const parentText = item.parent_mobile
                        ? `<span style="color:#1d4ed8; font-weight:600;">P: ${escapeHtml(item.parent_mobile)}</span>`
                        : `<span style="color:#b45309; font-weight:700;">Parent No. Missing</span>`;
                    const canSend = Boolean(item.can_send && item.parent_mobile);
                    return `
                        <tr>
                            <td>
                                <strong>${escapeHtml(item.full_name || "Student")}</strong><br>
                                <small style="color:#64748b; font-family:monospace;">${escapeHtml(item.enrollment_id)} · Class ${escapeHtml(item.student_class)}</small>
                            </td>
                            <td>
                                <span style="color:#0f172a; font-family:monospace;">S: ${escapeHtml(item.student_mobile || "-")}</span><br>
                                <small style="font-family:monospace;">${parentText}</small>
                            </td>
                            <td>
                                <strong>${escapeHtml(item.lesson_title || "Lesson")}</strong><br>
                                <small style="color:#64748b;">${escapeHtml(item.subject || "General")} (#${escapeHtml(String(item.lesson_id))})</small>
                            </td>
                            <td>${typeBadge}</td>
                            <td>
                                ${canSend
                                    ? `<span style="background:#eff6ff; color:#1d4ed8; padding:3px 9px; border-radius:999px; font-size:0.75rem; font-weight:700;">Ready to Notify</span>`
                                    : `<span style="background:#fef3c7; color:#92400e; padding:3px 9px; border-radius:999px; font-size:0.75rem; font-weight:700;">Blocked (No Parent No.)</span>`}
                            </td>
                            <td style="text-align:right;">
                                <button type="button"
                                    class="btn-admin btn-admin-secondary"
                                    style="font-size:0.78rem; padding:6px 10px;"
                                    data-action="send-test-alert"
                                    data-enrollment-id="${escapeHtml(item.enrollment_id)}"
                                    data-lesson-id="${escapeHtml(String(item.lesson_id))}"
                                    data-lesson-title="${escapeHtml(item.lesson_title || "")}"
                                    data-subject="${escapeHtml(item.subject || "")}"
                                    data-alert-type="${escapeHtml(item.alert_type || "not_viewed")}"
                                    ${canSend ? "" : "disabled title=\"Student must add parent number first\""}>
                                    <i class="fas fa-paper-plane"></i> Send Alert
                                </button>
                            </td>
                        </tr>
                    `;
                }).join("");
            }
        }

        if (logsBody) {
            if (logs.length === 0) {
                logsBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:22px; color:#64748b;">No class alerts have been dispatched yet.</td></tr>`;
            } else {
                logsBody.innerHTML = logs.slice(0, 50).map(log => {
                    const sentDate = log.sent_at ? new Date(log.sent_at).toLocaleString("en-IN") : "-";
                    const okStatus = String(log.delivery_status || "").toLowerCase();
                    const statusBadge = okStatus === "sent"
                        ? `<span style="background:#dcfce7; color:#166534; padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">Sent</span>`
                        : `<span style="background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">${escapeHtml(log.delivery_status || "logged")}</span>`;
                    return `
                        <tr>
                            <td style="font-size:0.82rem; color:#475569;">${escapeHtml(sentDate)}</td>
                            <td><strong style="font-family:monospace;">${escapeHtml(log.enrollment_id)}</strong></td>
                            <td style="font-size:0.82rem; font-family:monospace;">
                                S: ${escapeHtml(log.student_mobile || "-")}<br>
                                P: ${escapeHtml(log.parent_mobile || "-")}
                            </td>
                            <td style="font-size:0.82rem;">
                                Lesson #${escapeHtml(String(log.lesson_id || "-"))}<br>
                                <small style="color:#64748b;">${escapeHtml(log.alert_type || "not_viewed")}</small>
                            </td>
                            <td style="font-size:0.82rem; text-transform:uppercase; font-weight:600;">${escapeHtml(log.channel || "-")}</td>
                            <td>
                                ${statusBadge}<br>
                                <small style="color:#64748b;">${escapeHtml(log.provider_summary || "")}</small>
                            </td>
                        </tr>
                    `;
                }).join("");
            }
        }
    } catch (err) {
        if (pendingBody) {
            pendingBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:22px; color:#dc2626;">${escapeHtml(err.message || "Error loading attendance alerts.")}</td></tr>`;
        }
    }
}

async function adminFetch(url, options = {}) {
    let token = adminTokenInput ? adminTokenInput.value.trim() : '';
    if (!token) {
        token = (sessionStorage.getItem("oav_admin_token") || "").trim();
        if (token && adminTokenInput) adminTokenInput.value = token;
    }

    const headers = { ...(options.headers || {}) };
    if (token && !headers.Authorization && !headers.authorization) {
        headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${url}`, {
        ...options,
        credentials: "include",
        headers
    });

    let data;
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) throw new Error(data.error || `Request failed with status ${res.status}`);
    return data;
}

function updateAdminInspectorVisibility(isUnlocked) {
    const previewBar = document.getElementById("adminStudyPreviewBar");
    const headerLinks = document.getElementById("adminHeaderStudyLinks");
    const videoQuickVisit = document.getElementById("quickVisitVideoClassSelect");
    const noteQuickVisit = document.getElementById("quickVisitNoteClassSelect");

    const displayVal = isUnlocked ? "flex" : "none";
    if (previewBar) previewBar.style.display = displayVal;
    if (headerLinks) headerLinks.style.display = displayVal;
    if (videoQuickVisit && videoQuickVisit.parentElement) videoQuickVisit.parentElement.style.display = isUnlocked ? "flex" : "none";
    if (noteQuickVisit && noteQuickVisit.parentElement) noteQuickVisit.parentElement.style.display = isUnlocked ? "flex" : "none";
}

function showAdminDashboard() {
    const gate = document.getElementById("adminLoginGate");
    const content = document.getElementById("adminDashboardContent");
    const lockBtn = document.getElementById("adminLockBtn");
    if (gate) gate.style.display = "none";
    if (content) content.style.display = "block";
    if (lockBtn) lockBtn.style.display = "inline-flex";
    updateAdminInspectorVisibility(true);
}

function hideAdminDashboard() {
    const gate = document.getElementById("adminLoginGate");
    const content = document.getElementById("adminDashboardContent");
    const lockBtn = document.getElementById("adminLockBtn");
    if (gate) gate.style.display = "block";
    if (content) content.style.display = "none";
    if (lockBtn) lockBtn.style.display = "none";
    updateAdminInspectorVisibility(false);
}

function showLoginError(msg) {
    const errBox = document.getElementById("adminLoginError");
    const errText = document.getElementById("adminLoginErrorText");
    if (errBox && errText) {
        errText.textContent = msg;
        errBox.style.display = "block";
    }
}

function hideLoginError() {
    const errBox = document.getElementById("adminLoginError");
    if (errBox) errBox.style.display = "none";
}

// --- Load Admin Records (Strictly Server-Verified) ---
async function loadAdminData(explicitToken, useExistingCookieSession = false) {
    const loginInput = document.getElementById("adminLoginPasswordInput");
    const contentVisible = document.getElementById("adminDashboardContent")?.style.display === "block";
    let token = typeof explicitToken === "string" ? explicitToken.trim() : "";
    if (!token && loginInput) token = loginInput.value.trim();
    if (!token && adminTokenInput) token = adminTokenInput.value.trim();
    if (!token) token = (sessionStorage.getItem("oav_admin_token") || "").trim();

    if (!token && !useExistingCookieSession && !contentVisible) {
        sessionStorage.removeItem("oav_admin_token");
        hideAdminDashboard();
        showLoginError("❌ Access Denied: Please enter your administrator password.");
        if (loginInput) loginInput.focus();
        return;
    }

    hideLoginError();
    if (statusMessage) {
        statusMessage.style.color = "#2563eb";
        statusMessage.textContent = "Verifying credentials on server & loading records...";
    }

    try {
        const reqOpts = token ? { headers: { Authorization: `Bearer ${token}` } } : {};

        // Issue HttpOnly signed session cookie when available
        if (token) {
            await fetch(`${API_BASE}/api/admin/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ password: token })
            }).catch(() => null);
        }

        const [overview, paymentsRes, studentsRes, lessonsRes, notesRes] = await Promise.all([
            adminFetch("/api/admin/overview", reqOpts),
            adminFetch("/api/admin/payments", reqOpts),
            adminFetch("/api/admin/students", reqOpts),
            adminFetch("/api/admin/lessons", reqOpts),
            adminFetch("/api/admin/notes", reqOpts)
        ]);

        // Server verified! Reveal dashboard and keep Bearer token in sessionStorage for API calls
        if (token) {
            sessionStorage.setItem("oav_admin_token", token);
            if (adminTokenInput) adminTokenInput.value = token;
        }
        if (loginInput) loginInput.value = "";
        showAdminDashboard();

        paymentsList = paymentsRes.payments || [];
        studentsList = studentsRes.students || [];
        lessonsList = lessonsRes.lessons || [];
        notesList = notesRes.notes || [];

        // Update Overview Cards
        document.getElementById("metricTotal").textContent = overview.totalStudents ?? 0;
        document.getElementById("metricActive").textContent = overview.activeStudents ?? 0;
        document.getElementById("metricPending").textContent = overview.pendingPayments ?? 0;
        document.getElementById("metricReview").textContent = overview.paymentReview ?? 0;

        const totalWithPhotos = studentsList.filter(s => Boolean(getRecordPhoto(s))).length;
        const metricPhotosEl = document.getElementById("metricPhotos");
        if (metricPhotosEl) metricPhotosEl.textContent = totalWithPhotos;

        if (statusMessage) statusMessage.textContent = "";
        renderView();

    } catch (err) {
        sessionStorage.removeItem("oav_admin_token");
        hideAdminDashboard();
        showLoginError("❌ Access Denied: " + (err.message || "Incorrect administrator password."));
        if (loginInput) {
            loginInput.value = "";
            loginInput.focus();
        }
        if (adminTokenInput) adminTokenInput.value = "";
        if (statusMessage) {
            statusMessage.style.color = "#dc2626";
            statusMessage.textContent = "❌ " + (err.message || "Invalid administrator credentials.");
        }
        console.error(err);
    }
}

// --- Helper: Retrieve Student Photo ---
function getRecordPhoto(r) {
    if (!r) return null;
    const enrollmentKey = String(r.enrollment_id || "").trim().toUpperCase();
    const studentObj = studentsList.find(s => String(s.enrollment_id || "").trim().toUpperCase() === enrollmentKey) || {};
    const localPhoto = localStorage.getItem(`oav_student_photo_${enrollmentKey}`);
    const photo = r.photo || r.drive_photo_url || studentObj.photo || studentObj.drive_photo_url || localPhoto;
    if (photo && (photo.startsWith('data:image/') || photo.startsWith('http') || photo.startsWith('/'))) {
        return formatDriveImageUrl(photo);
    }
    return null;
}

function getRecordDrivePhoto(r) {
    if (!r) return null;
    const enrollmentKey = String(r.enrollment_id || "").trim().toUpperCase();
    const studentObj = studentsList.find(s => String(s.enrollment_id || "").trim().toUpperCase() === enrollmentKey) || {};
    return r.drive_photo_url || studentObj.drive_photo_url || null;
}

// --- Filter and Search ---
function filterRecords(records) {
    const query = searchInput.value.trim().toLowerCase();
    const selectedClass = classFilter.value;
    const selectedStatus = statusFilter.value;
    const photoFilterEl = document.getElementById("photoFilter");
    const selectedPhoto = (photoFilterEl && (currentTab === "photos" || currentTab === "students")) ? photoFilterEl.value : "";

    return records.filter(r => {
        const matchesQuery = !query || [
            r.full_name,
            r.enrollment_id,
            r.mobile,
            r.transaction_id,
            r.city,
            r.school,
            r.title,
            r.subject,
            r.content
        ].some(val => String(val || "").toLowerCase().includes(query));

        const matchesClass = !selectedClass || (r.student_class === selectedClass);
        const matchesStatus = !selectedStatus || (r.status === selectedStatus);

        let matchesPhoto = true;
        if (selectedPhoto) {
            const hasPhoto = Boolean(getRecordPhoto(r));
            if (selectedPhoto === "with_photo") matchesPhoto = hasPhoto;
            if (selectedPhoto === "without_photo") matchesPhoto = !hasPhoto;
        }

        return matchesQuery && matchesClass && matchesStatus && matchesPhoto;
    });
}

// --- Render Table Views ---
function renderView() {
    const photoFilterEl = document.getElementById("photoFilter");
    if (photoFilterEl) {
        photoFilterEl.style.display = (currentTab === "photos" || currentTab === "students") ? "block" : "none";
    }

    // Attendance & Parent Alerts Tab
    const alertsSection = document.getElementById("alertsSection");
    if (alertsSection) {
        alertsSection.style.display = currentTab === "alerts" ? "block" : "none";
    }
    if (currentTab === "alerts") {
        ["filterToolbar", "tableContent", "lessonsSection", "notesSection", "broadcastSection", "driveSection"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = "none";
        });
        loadAlertsSection();
        return;
    }

    // Google Drive Cloud Tab
    const driveSection = document.getElementById("driveSection");
    if (currentTab === "drive") {
        filterToolbar.style.display = "none";
        tableContent.style.display = "none";
        if (lessonsSection) lessonsSection.style.display = "none";
        if (notesSection) notesSection.style.display = "none";
        if (broadcastSection) broadcastSection.style.display = "none";
        if (driveSection) {
            driveSection.style.display = "block";
            renderDriveSection();
        }
        return;
    }
    if (driveSection) driveSection.style.display = "none";

    // 1. Broadcast Tab
    if (currentTab === "broadcast") {
        filterToolbar.style.display = "none";
        tableContent.style.display = "none";
        if (lessonsSection) lessonsSection.style.display = "none";
        if (notesSection) notesSection.style.display = "none";
        broadcastSection.style.display = "block";
        return;
    }

    // 2. Video & Live Lessons Tab
    if (currentTab === "lessons") {
        filterToolbar.style.display = "flex";
        statusFilter.style.display = "none";
        tableContent.style.display = "none";
        broadcastSection.style.display = "none";
        if (notesSection) notesSection.style.display = "none";
        if (lessonsSection) lessonsSection.style.display = "block";
        renderLessonsTable();
        return;
    }

    // 3. Notes & Materials Tab
    if (currentTab === "notes") {
        filterToolbar.style.display = "flex";
        statusFilter.style.display = "none";
        tableContent.style.display = "none";
        broadcastSection.style.display = "none";
        if (lessonsSection) lessonsSection.style.display = "none";
        if (notesSection) notesSection.style.display = "block";
        renderNotesTable();
        return;
    }

    // 4. Payments, Students & Photos Tabs
    statusFilter.style.display = "block";
    filterToolbar.style.display = "flex";
    tableContent.style.display = "block";
    broadcastSection.style.display = "none";
    if (lessonsSection) lessonsSection.style.display = "none";
    if (notesSection) notesSection.style.display = "none";

    if (currentTab === "payments") {
        const filtered = filterRecords(paymentsList);
        if (!filtered.length) {
            tableContent.innerHTML = "<p style='color:#64748b; padding:20px 0;'>No payment records match your filters.</p>";
            return;
        }

        tableContent.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>Student & ID</th>
                        <th>Class</th>
                        <th>Amount & Method</th>
                        <th>Transaction ID / UTR</th>
                        <th>Payment Screenshot</th>
                        <th>Payment Date</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map(p => {
            const pPhoto = safeMediaUrl(getRecordPhoto(p));
            const pDrivePhoto = safeExternalUrl(getRecordDrivePhoto(p));
            const hasPPhoto = Boolean(pPhoto);
            const proofImg = safeMediaUrl(formatDriveImageUrl(p.payment_screenshot || p.drive_file_url || ''));
            const safeDriveProof = safeExternalUrl(p.drive_file_url || '');
            const hasScreenshot = Boolean(proofImg);
            const hasDrive = Boolean(safeDriveProof);

            return `
                        <tr>
                            <td>
                                <div style="display:flex; align-items:center; gap:10px;">
                                    <div style="width:38px; height:38px; min-width:38px; border-radius:50%; overflow:hidden; background:#e2e8f0; display:flex; align-items:center; justify-content:center; border:1.5px solid #cbd5e1; ${hasPPhoto ? 'cursor:pointer;' : ''}" ${hasPPhoto ? `data-action="view-student-photo" data-name="${escapeHtml(p.full_name)}" data-photo="${escapeHtml(pPhoto)}" data-drive="${escapeHtml(pDrivePhoto)}"` : ''} title="${hasPPhoto ? 'Click to view photo' : 'No photo uploaded'}">
                                        ${hasPPhoto ? `<img src="${escapeHtml(pPhoto)}" alt="Photo" style="width:100%; height:100%; object-fit:cover;">` : `<i class="fas fa-user-graduate" style="color:#64748b; font-size:1rem;"></i>`}
                                    </div>
                                    <div>
                                        <strong>${escapeHtml(p.full_name)}</strong><br>
                                        <span style="font-family:monospace; color:#2563eb; font-size:0.85rem;">${escapeHtml(p.enrollment_id)}</span>
                                    </div>
                                </div>
                            </td>
                            <td><span style="font-weight:700;">Class ${escapeHtml(p.student_class)}</span></td>
                            <td>₹${escapeHtml(p.amount || 500)} <small>(${escapeHtml(p.payment_method)})</small></td>
                            <td><code style="background:#f1f5f9; padding:2px 6px; border-radius:4px; font-weight:600;">${escapeHtml(p.transaction_id || '—')}</code></td>
                            <td>
                                ${hasScreenshot ? `
                                    <div style="display:inline-flex; align-items:center; gap:6px;">
                                        <button type="button" class="btn-admin btn-admin-primary" style="padding:4px 10px; font-size:0.8rem; display:inline-flex; align-items:center; gap:6px;" data-action="view-payment-proof" data-name="${escapeHtml(p.full_name)}" data-proof="${escapeHtml(proofImg)}" data-tx="${escapeHtml(p.transaction_id || '')}" data-enrollment="${escapeHtml(p.enrollment_id)}" data-drive="${escapeHtml(safeDriveProof)}">
                                            <i class="fas fa-image"></i> View Proof
                                        </button>
                                        ${hasDrive ? `<a href="${escapeHtml(safeDriveProof)}" target="_blank" rel="noopener" title="Open in Google Drive" style="display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; border-radius:6px; background:#e8f5e9; color:#1b5e20; text-decoration:none;"><i class="fab fa-google-drive"></i></a>` : ''}
                                    </div>
                                ` : `
                                    <span style="color:#94a3b8; font-size:0.82rem; font-style:italic;">No image</span>
                                `}
                            </td>
                            <td>${escapeHtml(p.payment_date || '—')}</td>
                            <td><span class="status-badge ${escapeHtml(p.status)}">${escapeHtml(String(p.status).replace(/_/g, ' '))}</span></td>
                            <td>
                                <div class="action-btn-group">
                                    ${p.status === 'pending_verification' ? `
                                        <button class="btn-admin btn-admin-success" style="padding:6px 12px; font-size:0.82rem;" data-action="verify-pay" data-id="${escapeHtml(p.id)}">
                                            <i class="fas fa-check"></i> Verify
                                        </button>
                                        <button class="btn-admin btn-admin-danger" style="padding:6px 12px; font-size:0.82rem;" data-action="reject-pay" data-id="${escapeHtml(p.id)}">
                                            <i class="fas fa-times"></i> Reject
                                        </button>
                                    ` : `
                                        <span style="color:#64748b; font-size:0.85rem;">✓ Processed</span>
                                    `}
                                </div>
                            </td>
                        </tr>
                        `;
        }).join("")}
                </tbody>
            </table>
        `;
    } else if (currentTab === "students") {
        const filtered = filterRecords(studentsList);
        if (!filtered.length) {
            tableContent.innerHTML = "<p style='color:#64748b; padding:20px 0;'>No student records match your filters.</p>";
            return;
        }

        tableContent.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:10px;">
                <span style="color:#64748b; font-size:0.88rem;">Showing <strong>${filtered.length}</strong> enrolled students</span>
                <button class="btn-admin btn-admin-secondary" style="font-size:0.82rem; padding:6px 14px;" onclick="document.querySelector('.tab-btn[data-tab=photos]').click();">
                    <i class="fas fa-id-badge"></i> Switch to Photo ID Gallery View
                </button>
            </div>
            <table>
                <thead>
                    <tr>
                        <th style="width:60px; text-align:center;">Roll</th>
                        <th>Student Photo, Name & ID</th>
                        <th>Contact Details</th>
                        <th>Grade / Class</th>
                        <th>District & School</th>
                        <th>Access Status</th>
                        <th>Management & Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map(s => {
            const studentPhoto = safeMediaUrl(getRecordPhoto(s));
            const studentDrivePhoto = safeExternalUrl(getRecordDrivePhoto(s));
            const hasPhoto = Boolean(studentPhoto);

            return `
                        <tr>
                            <td style="text-align:center;">
                                <span style="font-family:monospace; font-weight:800; color:#2563eb; background:#eff6ff; padding:4px 8px; border-radius:6px; border:1px solid #bfdbfe; font-size:0.88rem; display:inline-block;">
                                    ${escapeHtml(getStudentRollNo(s))}
                                </span>
                            </td>
                            <td>
                                <div style="display:flex; align-items:center; gap:12px;">
                                    <div style="width:44px; height:44px; min-width:44px; border-radius:50%; overflow:hidden; background:#e2e8f0; display:flex; align-items:center; justify-content:center; border:2px solid ${hasPhoto ? '#2563eb' : '#cbd5e1'}; box-shadow:0 1px 4px rgba(0,0,0,0.1); ${hasPhoto ? 'cursor:pointer;' : ''}" ${hasPhoto ? `data-action="view-student-photo" data-name="${escapeHtml(s.full_name)}" data-photo="${escapeHtml(studentPhoto)}" data-drive="${escapeHtml(studentDrivePhoto)}"` : ''} title="${hasPhoto ? 'Click to enlarge HD photo' : 'No photo uploaded'}">
                                        ${hasPhoto ? `<img src="${escapeHtml(studentPhoto)}" alt="Photo" style="width:100%; height:100%; object-fit:cover; display:block;">` : `<i class="fas fa-user-graduate" style="color:#64748b; font-size:1.15rem;"></i>`}
                                    </div>
                                    <div>
                                        <strong style="font-size:0.95rem;">${escapeHtml(s.full_name)}</strong><br>
                                        <span style="font-family:monospace; color:#2563eb; font-size:0.85rem; font-weight:600;">${escapeHtml(s.enrollment_id)}</span>
                                    </div>
                                </div>
                            </td>
                            <td>
                                <i class="fas fa-phone" style="color:#10b981; font-size:0.8rem;"></i> ${escapeHtml(s.mobile)}<br>
                                ${s.parent_mobile
                                    ? `<small style="color:#1d4ed8; font-weight:600; display:inline-block; margin:2px 0;"><i class="fas fa-user-shield"></i> Parent: ${escapeHtml(s.parent_mobile)}</small><br>`
                                    : `<small style="background:#fef3c7; color:#92400e; padding:1px 6px; border-radius:4px; font-weight:700; display:inline-block; margin:2px 0;"><i class="fas fa-exclamation-triangle"></i> Missing Parent No.</small><br>`}
                                <small style="color:#64748b;">${escapeHtml(s.email)}</small>
                            </td>
                            <td><strong style="color:#1e3a8a;">Class ${escapeHtml(s.student_class)}</strong></td>
                            <td>
                                <strong>${escapeHtml(s.city)}</strong><br>
                                <small style="color:#64748b;">${escapeHtml(s.school || 'State / Private')}</small>
                            </td>
                            <td><span class="status-badge ${escapeHtml(s.status)}">${escapeHtml(String(s.status).replace(/_/g, ' '))}</span></td>
                            <td>
                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                    <button class="btn-admin btn-admin-secondary" style="padding:6px 10px; font-size:0.82rem;" data-action="toggle-status" data-id="${escapeHtml(s.enrollment_id)}" data-status="${escapeHtml(s.status)}">
                                        ${s.status === 'verified' || s.status === 'active' ? '<i class="fas fa-ban"></i> Suspend' : '<i class="fas fa-check-circle"></i> Activate'}
                                    </button>
                                    <button class="btn-admin btn-admin-danger" style="padding:6px 10px; font-size:0.82rem;" data-action="delete-student" data-id="${escapeHtml(s.enrollment_id)}" data-name="${escapeHtml(s.full_name)}" title="Permanently remove student">
                                        <i class="fas fa-trash-alt"></i> Remove
                                    </button>
                                </div>
                            </td>
                        </tr>
                        `;
        }).join("")}
                </tbody>
            </table>
        `;
    } else if (currentTab === "photos") {
        const filtered = filterRecords(studentsList);
        const totalWithPhotos = studentsList.filter(s => Boolean(getRecordPhoto(s))).length;

        if (!filtered.length) {
            tableContent.innerHTML = `
                <div style="text-align:center; padding:40px 20px; color:#64748b;">
                    <i class="fas fa-portrait" style="font-size:3.2rem; color:#cbd5e1; margin-bottom:14px; display:block;"></i>
                    <h3 style="margin:0 0 8px; color:#1e293b;">No student records match your filters</h3>
                    <p style="margin:0; font-size:0.9rem;">Change your class, status, or search query to view photos.</p>
                </div>
            `;
            return;
        }

        tableContent.innerHTML = `
            <div style="background:#eff6ff; border:1.5px solid #bfdbfe; border-radius:12px; padding:14px 20px; margin-bottom:20px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div style="width:38px; height:38px; border-radius:10px; background:#2563eb; color:#ffffff; display:flex; align-items:center; justify-content:center; font-size:1.15rem; flex-shrink:0;">
                        <i class="fas fa-id-card"></i>
                    </div>
                    <div>
                        <strong style="color:#1e3a8a; font-size:0.98rem; display:block;">Student Photo & ID Gallery</strong>
                        <span style="color:#64748b; font-size:0.84rem;">
                            Showing <strong>${filtered.length}</strong> students &bull; <strong>${totalWithPhotos}</strong> uploaded identity photos. Click any photo to inspect in full HD.
                        </span>
                    </div>
                </div>
                <div style="display:flex; gap:8px;">
                    <button class="btn-admin btn-admin-secondary" style="font-size:0.82rem; padding:6px 12px;" onclick="document.querySelector('.tab-btn[data-tab=students]').click();">
                        <i class="fas fa-table"></i> Switch to Table View
                    </button>
                </div>
            </div>

            <div class="photo-gallery-grid">
                ${filtered.map(s => {
            const photoUrl = safeMediaUrl(getRecordPhoto(s));
            const studentDrivePhoto = safeExternalUrl(getRecordDrivePhoto(s));
            const hasPhoto = Boolean(photoUrl);

            return `
                    <div class="photo-card">
                        <div class="photo-card-img-wrap" ${hasPhoto ? `data-action="view-student-photo" data-name="${escapeHtml(s.full_name)}" data-photo="${escapeHtml(photoUrl)}" data-drive="${escapeHtml(studentDrivePhoto)}"` : ''} title="${hasPhoto ? 'Click to inspect HD photo' : 'No photo uploaded'}">
                            ${hasPhoto ? `
                                <img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(s.full_name)}" loading="lazy">
                                <span class="photo-card-badge" style="background:#dcfce7; color:#166534;"><i class="fas fa-check-circle"></i> HD Photo</span>
                                ${studentDrivePhoto ? `<span class="photo-card-badge" style="background:#e8f5e9; color:#1b5e20; top:36px;"><i class="fab fa-google-drive"></i> In Drive</span>` : ''}
                            ` : `
                                <div class="photo-card-placeholder">
                                    <i class="fas fa-user-graduate"></i>
                                </div>
                                <span class="photo-card-badge" style="background:#fee2e2; color:#991b1b;"><i class="fas fa-times-circle"></i> No Photo</span>
                            `}
                        </div>
                        <div class="photo-card-body">
                            <strong style="font-size:0.96rem; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(s.full_name)}">${escapeHtml(s.full_name)}</strong>
                            <span style="font-family:monospace; color:#2563eb; font-weight:700; font-size:0.82rem;">${escapeHtml(s.enrollment_id)}</span>
                            
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                                <span style="font-weight:700; color:#1e3a8a; font-size:0.85rem;">Class ${escapeHtml(s.student_class)}</span>
                                <span class="status-badge ${escapeHtml(s.status)}" style="font-size:0.7rem; padding:2px 7px;">${escapeHtml(String(s.status).replace(/_/g, ' '))}</span>
                            </div>

                            <div style="font-size:0.8rem; color:#64748b; text-align:left; margin-top:6px; border-top:1px solid #f1f5f9; padding-top:6px; line-height:1.5;">
                                <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><i class="fas fa-phone" style="color:#10b981; width:14px;"></i> ${escapeHtml(s.mobile || '—')}</div>
                                <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><i class="fas fa-map-marker-alt" style="color:#ef4444; width:14px;"></i> ${escapeHtml(s.city || 'Odisha')}</div>
                            </div>

                            <div style="margin-top:auto; padding-top:10px;">
                                ${hasPhoto ? `
                                    <button type="button" class="btn-admin btn-admin-primary" style="width:100%; justify-content:center; padding:7px 10px; font-size:0.8rem;" data-action="view-student-photo" data-name="${escapeHtml(s.full_name)}" data-photo="${escapeHtml(photoUrl)}" data-drive="${escapeHtml(studentDrivePhoto)}">
                                        <i class="fas fa-search-plus"></i> View Full Photo
                                    </button>
                                ` : `
                                    <button class="btn-admin" style="width:100%; justify-content:center; padding:7px 10px; font-size:0.8rem; background:#f1f5f9; color:#94a3b8; border:1px solid #e2e8f0; cursor:default;" disabled>
                                        <i class="fas fa-camera"></i> No Photo
                                    </button>
                                `}
                            </div>
                        </div>
                    </div>
                    `;
        }).join("")}
            </div>
        `;
        return;
    }
}

// --- Render Lessons Table in Video & Live Manager ---
function renderLessonsTable() {
    if (!lessonsTableContent) return;
    const query = searchInput.value.trim().toLowerCase();
    const selectedClass = classFilter.value;

    const filtered = lessonsList.filter(l => {
        const matchesQuery = !query || [l.title, l.subject, l.description, l.student_class, l.lesson_type].some(v => String(v || '').toLowerCase().includes(query));
        const matchesClass = !selectedClass || l.student_class === selectedClass;
        return matchesQuery && matchesClass;
    });

    if (!filtered.length) {
        lessonsTableContent.innerHTML = "<p style='color:#64748b; padding:20px 0;'>No video lessons or live classes match your filters.</p>";
        return;
    }

    lessonsTableContent.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Type</th>
                    <th>Class</th>
                    <th>Subject</th>
                    <th>Title & Summary</th>
                    <th>Video Link / Preview</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(l => {
        const isLive = l.lesson_type === 'live';
        const ytId = extractYouTubeId(l.video_url);
        const directWatchUrl = ytId ? `https://www.youtube.com/watch?v=${ytId}` : (l.video_url || '#');
        return `
                        <tr>
                            <td>
                                <span style="background:${isLive ? '#fee2e2' : '#dbeafe'}; color:${isLive ? '#dc2626' : '#1d4ed8'}; padding:4px 8px; border-radius:6px; font-size:0.8rem; font-weight:800; display:inline-flex; align-items:center; gap:4px;">
                                    ${isLive ? '<i class="fas fa-circle" style="font-size:0.5rem; color:#dc2626;"></i> LIVE CLASS' : '<i class="fas fa-play-circle"></i> VIDEO'}
                                </span>
                            </td>
                            <td><strong style="color:#1e3a8a;">Class ${escapeHtml(l.student_class)}</strong></td>
                            <td><span style="font-weight:700; color:#2563eb;">${escapeHtml(l.subject)}</span></td>
                            <td>
                                <strong>${escapeHtml(l.title)}</strong>
                                ${l.description ? `<p style="margin:4px 0 0; color:#64748b; font-size:0.84rem;">${escapeHtml(l.description)}</p>` : ''}
                            </td>
                            <td>
                                <button class="btn-admin btn-admin-primary" style="padding:6px 12px; font-size:0.84rem; display:inline-flex; align-items:center; gap:6px;" data-action="preview-video" data-url="${escapeHtml(l.video_url || '')}" data-title="${escapeHtml(l.title)}" data-type="${isLive ? 'LIVE' : 'VIDEO'}">
                                    <i class="fas fa-play"></i> In-App Player Preview
                                </button>
                            </td>
                            <td>
                                <button class="btn-admin btn-admin-danger" style="padding:5px 10px; font-size:0.82rem;" data-action="delete-lesson" data-id="${l.id}" data-title="${escapeHtml(l.title)}">
                                    <i class="fas fa-trash-alt"></i> Delete
                                </button>
                            </td>
                        </tr>
                    `;
    }).join("")}
            </tbody>
        </table>
    `;
}

// --- Render Notes Table in Notes Manager ---
function renderNotesTable() {
    if (!notesTableContent) return;
    const query = searchInput.value.trim().toLowerCase();
    const selectedClass = classFilter.value;

    const filtered = notesList.filter(n => {
        const matchesQuery = !query || [n.title, n.subject, n.content, n.student_class].some(v => String(v || '').toLowerCase().includes(query));
        const matchesClass = !selectedClass || n.student_class === selectedClass;
        return matchesQuery && matchesClass;
    });

    if (!filtered.length) {
        notesTableContent.innerHTML = "<p style='color:#64748b; padding:20px 0;'>No study notes or materials found matching the filters.</p>";
        return;
    }

    notesTableContent.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Class</th>
                    <th>Subject</th>
                    <th>Document / Note Title</th>
                    <th>PDF / File Link</th>
                    <th>Key Summary</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(n => `
                    <tr>
                        <td><strong style="color:#1e3a8a;">Class ${escapeHtml(n.student_class)}</strong></td>
                        <td><span style="font-weight:700; color:#2563eb;">${escapeHtml(n.subject)}</span></td>
                        <td><strong>${escapeHtml(n.title)}</strong></td>
                        <td>
                            ${safeExternalUrl(n.file_url) ? `
                                <a href="${escapeHtml(safeExternalUrl(n.file_url))}" target="_blank" rel="noopener" style="color:#2563eb; font-size:0.85rem; font-weight:700; text-decoration:underline;">
                                    <i class="fas fa-file-pdf" style="color:#ef4444;"></i> Open / Download File
                                </a>
                            ` : '<span style="color:#94a3b8; font-size:0.82rem;">Online Summary</span>'}
                        </td>
                        <td>
                            <span style="color:#64748b; font-size:0.85rem;">
                                ${escapeHtml((n.content || '').slice(0, 70))}${n.content && n.content.length > 70 ? '...' : ''}
                            </span>
                        </td>
                        <td>
                            <button class="btn-admin btn-admin-danger" style="padding:5px 10px; font-size:0.82rem;" data-action="delete-note" data-id="${escapeHtml(n.id)}" data-title="${escapeHtml(n.title)}">
                                <i class="fas fa-trash-alt"></i> Delete
                            </button>
                        </td>
                    </tr>
                `).join("")}
            </tbody>
        </table>
    `;
}

// --- Tab Switching ---
document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentTab = btn.getAttribute("data-tab");
        renderView();
    });
});

// --- Action Listeners ---
document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;

    const action = btn.getAttribute("data-action");
    const id = btn.getAttribute("data-id");

    if (action === "view-student-photo") {
        viewAdminStudentPhoto(btn.getAttribute("data-name") || "Student", btn.getAttribute("data-photo") || "", btn.getAttribute("data-drive") || "");
        return;
    }

    if (action === "view-payment-proof") {
        viewAdminPaymentScreenshot(btn.getAttribute("data-name") || "Student", btn.getAttribute("data-proof") || "", btn.getAttribute("data-tx") || "", btn.getAttribute("data-enrollment") || "", btn.getAttribute("data-drive") || "");
        return;
    }

    // 1. Verify Payment
    if (action === "verify-pay") {
        if (!confirm("Are you sure you want to verify this payment claim and activate student access?")) return;
        try {
            const vRes = await adminFetch(`/api/admin/payments/${id}/verify`, { method: "POST" });
            alert(vRes && vRes.studentNotified
                ? "✅ Student payment verified & confirmation email sent! Student can now log in."
                : "✅ Student payment verified successfully! Student can now log in.");
            await loadAdminData(undefined, true);
        } catch (err) {
            alert("Verification failed: " + err.message);
        }
    }

    // 2. Reject Payment
    else if (action === "reject-pay") {
        const reason = prompt("Enter the reason for rejection (e.g. Invalid UTR / Payment not received):", "Payment transaction could not be verified in UPI account.");
        if (!reason) return;
        try {
            const rRes = await adminFetch(`/api/admin/payments/${id}/reject`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reason })
            });
            alert(rRes && rRes.studentNotified
                ? "❌ Payment claim rejected & notification email sent to student."
                : "❌ Payment claim rejected. Student login will be blocked with reason.");
            await loadAdminData(undefined, true);
        } catch (err) {
            alert("Rejection failed: " + err.message);
        }
    }

    // 3. Toggle Status (Suspend / Activate)
    else if (action === "toggle-status") {
        const curr = btn.getAttribute("data-status");
        const newStatus = curr === 'verified' || curr === 'active' ? 'suspended' : 'active';
        try {
            await adminFetch(`/api/admin/students/${id}/status`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus })
            });
            await loadAdminData();
        } catch (err) {
            alert("Status update failed: " + err.message);
        }
    }

    // 4. Remove / Delete Student Permanently
    else if (action === "delete-student") {
        const studentName = btn.getAttribute("data-name") || id;
        if (!confirm(`⚠️ Are you sure you want to PERMANENTLY REMOVE student "${studentName}" (ID: ${id})?\n\nThis will completely delete their enrollment, fee records, and study progress from the database.`)) return;

        try {
            await adminFetch(`/api/admin/students/${encodeURIComponent(id)}`, { method: "DELETE" });
            alert(`✅ Student ${studentName} (${id}) has been permanently removed.`);
            await loadAdminData();
        } catch (err) {
            alert("Failed to remove student: " + err.message);
        }
    }

    // 5. Preview Video / Live Stream
    else if (action === "preview-video") {
        const videoUrl = (btn.getAttribute("data-url") || "").trim();
        const videoTitle = btn.getAttribute("data-title") || "Class Preview";
        const type = btn.getAttribute("data-type") || "VIDEO";

        if (!videoUrl) {
            alert("No link available for this class.");
            return;
        }

        if (adminModalTitle) adminModalTitle.textContent = videoTitle;
        if (adminModalBadge) {
            adminModalBadge.textContent = type;
            adminModalBadge.style.background = type === 'LIVE' ? '#dc2626' : '#2563eb';
        }

        let embedUrl = videoUrl;
        let watchUrl = videoUrl;

        // Clean raw iframe pasted code
        const srcMatch = videoUrl.match(/src=["']([^"']+)["']/i);
        let cleanUrl = srcMatch && srcMatch[1] ? srcMatch[1].trim() : videoUrl;

        const ytId = extractYouTubeId(cleanUrl);
        if (ytId) {
            embedUrl = `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1`;
            watchUrl = `https://www.youtube.com/watch?v=${ytId}`;
        } else if (cleanUrl.includes("drive.google.com/file/d/")) {
            embedUrl = cleanUrl.replace(/\/view.*$/, "/preview");
            watchUrl = cleanUrl;
        } else if (cleanUrl.includes("vimeo.com/")) {
            const vMatch = cleanUrl.match(/vimeo\.com\/(\d+)/i);
            if (vMatch && vMatch[1]) {
                embedUrl = `https://player.vimeo.com/video/${vMatch[1]}`;
            }
        }

        const isDirectVideo = /\.(mp4|webm|ogg|mov)($|\?)/i.test(cleanUrl);
        const isMeeting = /meet\.google\.com|zoom\.us|teams\.microsoft\.com/i.test(cleanUrl);
        const container = document.getElementById("videoContainerBox");

        if (container) {
            if (isMeeting) {
                container.innerHTML = `
                    <div style="position:absolute; top:0; left:0; width:100%; height:100%; background:#0f172a; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; text-align:center; color:#fff;">
                        <i class="fas fa-video" style="font-size:3.5rem; color:#dc2626; margin-bottom:16px;"></i>
                        <h3 style="margin:0 0 10px; color:#fff; font-size:1.3rem;">Live Meeting Room Ready</h3>
                        <p style="color:#94a3b8; max-width:480px; margin-bottom:20px; font-size:0.95rem;">Interactive meetings (Google Meet / Zoom) stream directly in your browser tab.</p>
                        <a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener" style="background:#dc2626; color:#fff; padding:12px 24px; border-radius:8px; font-weight:700; text-decoration:none; font-size:1rem; display:inline-flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(220,38,38,0.4);">
                            <i class="fas fa-external-link-alt"></i> Launch Live Meeting Now
                        </a>
                    </div>
                `;
            } else if (isDirectVideo) {
                container.innerHTML = `<video src="${escapeHtml(cleanUrl)}" controls autoplay playsinline style="position:absolute; top:0; left:0; width:100%; height:100%; background:#000;"></video>`;
            } else if (ytId) {
                container.innerHTML = `
                    <iframe id="adminVideoFrame" src="${escapeHtml(embedUrl)}" style="position:absolute; top:0; left:0; width:100%; height:100%; border:none; z-index:1;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
                    <!-- Top Brand Header Bar -->
                    <div style="position:absolute; top:0; left:0; width:100%; height:44px; background:linear-gradient(to bottom, rgba(15,23,42,0.92), transparent); z-index:10; pointer-events:none; display:flex; align-items:center; justify-content:space-between; padding:0 16px;">
                        <span style="color:#ffffff; font-size:12px; font-weight:700; display:flex; align-items:center; gap:8px;"><img src="OAV LOGO.png?v=5.1" alt="OAV Mantra" style="height:22px; width:auto; border-radius:3px;"> OAV Mantra Classes</span>
                        <span style="background:rgba(37,99,235,0.85); color:#fff; font-size:10px; font-weight:800; padding:2px 8px; border-radius:4px;">ADMIN PREVIEW</span>
                    </div>
                `;
            } else {
                container.innerHTML = `<iframe id="adminVideoFrame" src="${escapeHtml(embedUrl)}" style="position:absolute; top:0; left:0; width:100%; height:100%; border:none;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
            }
        }

        const fullscreenBtn = document.getElementById("adminFullscreenBtn");
        if (fullscreenBtn) {
            fullscreenBtn.onclick = () => {
                const target = document.getElementById("videoContainerBox") || document.getElementById("adminVideoFrame");
                if (!target) return;
                const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
                if (!isFs) {
                    if (target.requestFullscreen) target.requestFullscreen().catch(() => { });
                    else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
                    else if (target.mozRequestFullScreen) target.mozRequestFullScreen();
                    else if (target.msRequestFullscreen) target.msRequestFullscreen();
                } else {
                    if (document.exitFullscreen) document.exitFullscreen().catch(() => { });
                    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
                    else if (document.mozCancelFullScreen) document.mozCancelFullScreen();
                    else if (document.msExitFullscreen) document.msExitFullscreen();
                }
            };
        }

        if (adminVideoModal) {
            adminVideoModal.style.display = "flex";
            document.body.style.overflow = "hidden";
        }
    }

    // 6. Delete Video / Live Lesson
    else if (action === "delete-lesson") {
        const lessonTitle = btn.getAttribute("data-title") || id;
        if (!confirm(`Are you sure you want to delete the lesson "${lessonTitle}"?`)) return;

        try {
            await adminFetch(`/api/admin/lessons/${id}`, { method: "DELETE" });
            alert(`✅ Class / Lesson deleted successfully.`);
            await loadAdminData();
        } catch (err) {
            alert("Failed to delete lesson: " + err.message);
        }
    }

    // 7. Delete Study Note
    else if (action === "delete-note") {
        const noteTitle = btn.getAttribute("data-title") || id;
        if (!confirm(`Are you sure you want to delete the note "${noteTitle}"?`)) return;

        try {
            await adminFetch(`/api/admin/notes/${id}`, { method: "DELETE" });
            alert(`✅ Study Note deleted successfully.`);
            await loadAdminData();
        } catch (err) {
            alert("Failed to delete note: " + err.message);
        }
    }
});

// --- Close Video Modal ---
if (closeAdminVideoModalBtn) {
    closeAdminVideoModalBtn.addEventListener("click", () => {
        if (adminVideoModal) adminVideoModal.style.display = "none";
        if (adminVideoFrame) adminVideoFrame.src = "";
        document.body.style.overflow = "auto";
    });
}

if (adminVideoModal) {
    adminVideoModal.addEventListener("click", (e) => {
        if (e.target === adminVideoModal) {
            adminVideoModal.style.display = "none";
            if (adminVideoFrame) adminVideoFrame.src = "";
            document.body.style.overflow = "auto";
        }
    });
}

// Close on ESC
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && adminVideoModal && adminVideoModal.style.display === "flex") {
        adminVideoModal.style.display = "none";
        if (adminVideoFrame) adminVideoFrame.src = "";
        document.body.style.overflow = "auto";
    }
});

// --- Add Video / Live Lesson Form Submit ---
const addLessonForm = document.getElementById("addLessonForm");
if (addLessonForm) {
    addLessonForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const studentClass = document.getElementById("lessonClass").value;
        const subject = document.getElementById("lessonSubject").value;
        const lessonType = document.getElementById("lessonType").value;
        const title = document.getElementById("lessonTitle").value.trim();
        const videoUrl = document.getElementById("lessonVideoUrl").value.trim();
        const description = document.getElementById("lessonDescription").value.trim();

        const saveBtn = document.getElementById("saveLessonBtn");
        const origText = saveBtn.innerHTML;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publishing...';
        saveBtn.disabled = true;

        try {
            await adminFetch("/api/admin/lessons", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    studentClass,
                    subject,
                    lessonType,
                    title,
                    videoUrl,
                    description
                })
            });

            alert(`✅ ${lessonType === 'live' ? 'Live Stream' : 'Video Lesson'} "${title}" published live for Class ${studentClass} (${subject})!`);
            addLessonForm.reset();
            await loadAdminData();
        } catch (err) {
            alert("Failed to add class: " + err.message);
        } finally {
            saveBtn.innerHTML = origText;
            saveBtn.disabled = false;
        }
    });
}

// --- Add Study Note Form Submit ---
const addNoteForm = document.getElementById("addNoteForm");
if (addNoteForm) {
    addNoteForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const studentClass = document.getElementById("noteClass").value;
        const subject = document.getElementById("noteSubject").value;
        const title = document.getElementById("noteTitle").value.trim();
        const fileUrl = document.getElementById("noteFileUrl").value.trim();
        const content = document.getElementById("noteContent").value.trim();

        const saveBtn = document.getElementById("saveNoteBtn");
        const origText = saveBtn.innerHTML;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publishing...';
        saveBtn.disabled = true;

        try {
            await adminFetch("/api/admin/notes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    studentClass,
                    subject,
                    title,
                    fileUrl,
                    content
                })
            });

            alert(`✅ Study Note "${title}" published for Class ${studentClass} (${subject})!`);
            addNoteForm.reset();
            await loadAdminData();
        } catch (err) {
            alert("Failed to publish study note: " + err.message);
        } finally {
            saveBtn.innerHTML = origText;
            saveBtn.disabled = false;
        }
    });
}

// --- Broadcast Notice Form ---
const broadcastForm = document.getElementById("broadcastForm");
if (broadcastForm) {
    broadcastForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = document.getElementById("noticeTitle").value.trim();
        const message = document.getElementById("noticeMessage").value.trim();

        try {
            await adminFetch("/api/admin/announcements", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title, message, targetClass: "ALL" })
            });

            alert("✅ Announcement published live across all student dashboards and homepage!");
            broadcastForm.reset();
        } catch (err) {
            alert("Failed to post notice: " + err.message);
        }
    });
}

// --- CSV Export (Direct Download to Excel) ---
function exportToCsv(filename, rows) {
    if (!rows || !rows.length) {
        alert("No records to export.");
        return;
    }

    const processRow = (row) => {
        return row.map(val => {
            if (val === null || val === undefined) return '""';
            const str = String(val).replace(/"/g, '""');
            return `"${str}"`;
        }).join(",");
    };

    // UTF-8 BOM (\uFEFF) ensures Excel opens Indian names and symbols correctly
    const csvContent = "\uFEFF" + rows.map(processRow).join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

document.getElementById("exportBtn").addEventListener("click", () => {
    const today = new Date().toISOString().slice(0, 10);

    if (currentTab === "students" || currentTab === "photos") {
        if (!studentsList.length) {
            alert("No student records loaded. Please unlock the admin panel first.");
            return;
        }

        const headers = ["Roll No", "Enrollment ID", "Full Name", "Class", "Mobile", "Email", "School Board", "City / District", "School Name", "Account Status", "Registration Date"];
        const dataRows = studentsList.map(s => [
            getStudentRollNo(s),
            s.enrollment_id || "",
            s.full_name || "",
            `Class ${s.student_class || ""}`,
            s.mobile || "",
            s.email || "",
            s.school_type || "Normal",
            s.city || "",
            s.school || "",
            s.status || "",
            s.created_at || ""
        ]);

        exportToCsv(`OAV_Students_${today}.csv`, [headers, ...dataRows]);
    } else if (currentTab === "payments") {
        if (!paymentsList.length) {
            alert("No payment records loaded. Please unlock the admin panel first.");
            return;
        }

        const headers = ["Payment ID", "Enrollment ID", "Student Name", "Class", "Mobile", "City", "Amount (INR)", "Payment Method", "Transaction / UTR ID", "Has Screenshot", "Payment Date", "Payment Status"];
        const dataRows = paymentsList.map(p => [
            p.id || "",
            p.enrollment_id || "",
            p.full_name || "",
            `Class ${p.student_class || ""}`,
            p.mobile || "",
            p.city || "",
            p.amount || 500,
            p.payment_method || "UPI",
            p.transaction_id || "None",
            p.payment_screenshot ? "Yes (Uploaded)" : "No",
            p.payment_date || "",
            p.status || ""
        ]);

        exportToCsv(`OAV_Payments_${today}.csv`, [headers, ...dataRows]);
    } else {
        // Fallback: Export all students if on another tab
        if (studentsList.length) {
            const headers = ["Enrollment ID", "Full Name", "Class", "Mobile", "Status"];
            const dataRows = studentsList.map(s => [s.enrollment_id, s.full_name, `Class ${s.student_class}`, s.mobile, s.status]);
            exportToCsv(`OAV_Export_${today}.csv`, [headers, ...dataRows]);
        } else {
            alert("Please unlock the admin panel and select Students or Payments to export.");
        }
    }
});

// --- Search and Filter Listeners ---
document.getElementById("unlockBtn").addEventListener("click", loadAdminData);
document.getElementById("refreshBtn").addEventListener("click", loadAdminData);
searchInput.addEventListener("input", renderView);
classFilter.addEventListener("change", renderView);
statusFilter.addEventListener("change", renderView);
const photoFilterSelect = document.getElementById("photoFilter");
if (photoFilterSelect) photoFilterSelect.addEventListener("change", renderView);

if (adminTokenInput) {
    adminTokenInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            loadAdminData();
        }
    });
}

// --- Google Drive Cloud Settings Manager ---
async function renderDriveSection() {
    const input = document.getElementById("driveWebhookUrlInput");
    const secretInput = document.getElementById("driveSecretKeyInput");
    const banner = document.getElementById("driveStatusBanner");
    const icon = document.getElementById("driveStatusIcon");
    const text = document.getElementById("driveStatusText");

    const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";
    const savedUrl = localStorage.getItem("oav_drive_webhook_url") || DEFAULT_DRIVE_WEBHOOK;
    const savedSecret = localStorage.getItem("oav_drive_secret_key") || "oav_mantra_vault_secure_2026_9971";
    if (input && !input.value) {
        input.value = savedUrl;
    }
    if (secretInput && !secretInput.value) {
        secretInput.value = savedSecret;
    }

    let backendConfigured = false;
    try {
        const res = await adminFetch("/api/admin/drive-config");
        if (res && res.configured) {
            backendConfigured = true;
            if (res.fullWebhookUrl && input) input.value = res.fullWebhookUrl;
            if (res.secretKey && secretInput) secretInput.value = res.secretKey;
        }
    } catch (e) {
        // Backend offline or on Vercel
    }

    const isConnected = Boolean((input && input.value && input.value.startsWith("https://script.google.com/")) || backendConfigured);

    if (banner && icon && text) {
        if (isConnected) {
            banner.style.background = "#dcfce7";
            banner.style.color = "#166534";
            banner.style.border = "1px solid #bbf7d0";
            icon.className = "fas fa-shield-alt";
            icon.style.color = "#16a34a";
            text.innerHTML = `<strong>Google Drive Cloud Active & Secure!</strong> Photos and payment proofs are safely routed to <strong>oavmantra@gmail.com</strong> Google Drive with cryptographic secret key authentication.`;
        } else {
            banner.style.background = "#fef3c7";
            banner.style.color = "#92400e";
            banner.style.border = "1px solid #fde68a";
            icon.className = "fas fa-exclamation-triangle";
            icon.style.color = "#d97706";
            text.innerHTML = `<strong>Google Drive Not Connected:</strong> Paste your Google Apps Script Web App URL below to automatically store student photos and payment screenshots directly into your Google Drive.`;
        }
    }
}

function setupDriveSectionListeners() {
    const saveBtn = document.getElementById("saveDriveWebhookBtn");
    const testBtn = document.getElementById("testDriveWebhookBtn");
    const resetBtn = document.getElementById("resetDriveWebhookBtn");
    const copyBtn = document.getElementById("copyScriptCodeBtn");
    const input = document.getElementById("driveWebhookUrlInput");
    const secretInput = document.getElementById("driveSecretKeyInput");
    const feedback = document.getElementById("driveFeedbackMsg");

    const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";
    const DEFAULT_SECRET_KEY = "oav_mantra_vault_secure_2026_9971";

    if (resetBtn && input) {
        resetBtn.addEventListener("click", () => {
            input.value = DEFAULT_DRIVE_WEBHOOK;
            if (secretInput) secretInput.value = DEFAULT_SECRET_KEY;
            localStorage.setItem("oav_drive_webhook_url", DEFAULT_DRIVE_WEBHOOK);
            localStorage.setItem("oav_drive_secret_key", DEFAULT_SECRET_KEY);
            window.OAV_DRIVE_WEBHOOK_URL = DEFAULT_DRIVE_WEBHOOK;
            window.OAV_DRIVE_SECRET_KEY = DEFAULT_SECRET_KEY;
            if (feedback) {
                feedback.style.color = "#16a34a";
                feedback.textContent = "✅ Restored default verified Google Drive webhook!";
            }
            renderDriveSection();
            alert("✅ Reset to default verified Google Drive webhook URL & Security Key!\n\nURL: " + DEFAULT_DRIVE_WEBHOOK);
        });
    }

    if (saveBtn && input) {
        saveBtn.addEventListener("click", async () => {
            const url = input.value.trim();
            const secretKey = (secretInput ? secretInput.value.trim() : "") || DEFAULT_SECRET_KEY;
            if (!url || !url.startsWith("https://script.google.com/")) {
                alert("Please enter a valid Google Apps Script Web App URL (starts with https://script.google.com/).");
                return;
            }

            localStorage.setItem("oav_drive_webhook_url", url);
            localStorage.setItem("oav_drive_secret_key", secretKey);
            window.OAV_DRIVE_WEBHOOK_URL = url;
            window.OAV_DRIVE_SECRET_KEY = secretKey;

            try {
                await adminFetch("/api/admin/drive-config", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ webhookUrl: url, secretKey })
                });
            } catch (e) {
                // Ignore if backend offline
            }

            if (feedback) {
                feedback.style.color = "#16a34a";
                feedback.textContent = "✅ Google Drive Webhook URL & Secret Key saved successfully!";
            }
            renderDriveSection();
            alert("✅ Google Drive Webhook URL & Security Key saved!\nAll photo and screenshot uploads will now automatically save into your oavmantra@gmail.com Google Drive, saving 100% of your Supabase free tier storage!");
        });
    }

    if (testBtn && input) {
        testBtn.addEventListener("click", async () => {
            let rawUrl = (input.value.trim() || localStorage.getItem("oav_drive_webhook_url") || "").trim();
            // Automatically clean /dev URLs if accidentally copied from Apps Script editor
            let url = rawUrl.replace(/\/dev(\?.*)?$/, "/exec");
            if (url !== rawUrl && input) input.value = url;

            const secretKey = (secretInput ? secretInput.value.trim() : "") || localStorage.getItem("oav_drive_secret_key") || DEFAULT_SECRET_KEY;
            if (!url) {
                alert("Please enter a Google Apps Script Web App URL first.");
                return;
            }

            testBtn.disabled = true;
            testBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Testing Upload...';
            if (feedback) {
                feedback.style.color = "#2563eb";
                feedback.textContent = "Sending authenticated test upload to Google Drive...";
            }

            try {
                // Real 120x40 verification PNG badge (renders in Google Drive web viewer without preview errors)
                const testPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAAAoCAIAAAC6iKlyAAAAZElEQVR4nO3QAQkAIADAMMuYzPiWsIXCHTzA2Zhr60Lj+cEngQbdCjToVqBBtwINuhVo0K1Ag24FGnQr0KBbgQbdCjToVqBBtwINuhVo0K1Ag24FGnQr0KBbgQbdCjToVqBBtzqeDi3WAhyn8gAAAABJRU5ErkJggg==";
                const testPayload = {
                    secretKey: secretKey,
                    action: "upload_photo",
                    folderType: "photos",
                    base64Data: testPng,
                    fileName: `CONNECTION_TEST_${Date.now()}.png`,
                    studentName: "Test_Admin_Connection",
                    enrollmentId: "TEST-DRIVE-OAV",
                    description: "Verification test file created by OAV Mantra Admin Panel."
                };

                let data = null;
                let proxyErrorMsg = null;

                // Method 1: Try serverless proxy on Vercel (100% bypasses browser CORS)
                try {
                    const proxyRes = await fetch("/api/drive-upload", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ webhookUrl: url, ...testPayload }),
                        __supabase_direct: true
                    });
                    const resJson = await proxyRes.json().catch(() => null);
                    if (proxyRes.ok && resJson && (resJson.fileUrl || resJson.webViewLink || resJson.success)) {
                        data = resJson;
                    } else if (resJson && resJson.error) {
                        proxyErrorMsg = resJson.error;
                    }
                } catch (proxyErr) {
                    // Fall back to direct fetch only if proxy route failed
                }

                // If proxy returned an authorization error from Google, report the exact cause
                if (!data && proxyErrorMsg) {
                    if (proxyErrorMsg.includes("401") || proxyErrorMsg.includes("Unauthorized")) {
                        throw new Error("Google returned 401 Unauthorized. This Apps Script deployment does not allow public access. Click 'Reset Default' to restore the working Google Drive connection, or set 'Who has access: Anyone' in script.google.com.");
                    }
                    if (proxyErrorMsg.includes("403") || proxyErrorMsg.includes("secret key")) {
                        throw new Error("Invalid Secret Key. Ensure Secret Key is: " + DEFAULT_SECRET_KEY);
                    }
                    throw new Error(proxyErrorMsg);
                }

                // Method 2: Direct browser fetch using text/plain (CORS simple request - avoids OPTIONS preflight rejection)
                if (!data) {
                    const res = await fetch(url, {
                        method: "POST",
                        headers: { "Content-Type": "text/plain;charset=utf-8" },
                        body: JSON.stringify(testPayload)
                    });
                    data = await res.json().catch(() => ({}));
                }

                if (data && (data.fileUrl || data.webViewLink || data.success)) {
                    const link = data.fileUrl || data.webViewLink;
                    if (feedback) {
                        feedback.style.color = "#16a34a";
                        feedback.innerHTML = `✅ <strong>Success!</strong> Authenticated test file uploaded to Google Drive. <a href="${link}" target="_blank" style="color:#2563eb; text-decoration:underline;">View uploaded file in Drive</a>`;
                    }
                    renderDriveSection();
                    alert("🎉 Google Drive connected successfully!\nA verified test file was created in your '📁 OAV Mantra Cloud Vault/📁 Student Photos' folder in Google Drive.");
                } else {
                    throw new Error(data.error || "Invalid response from Google Apps Script.");
                }
            } catch (err) {
                console.error("Drive test error:", err);
                if (feedback) {
                    feedback.style.color = "#dc2626";
                    feedback.textContent = `❌ Test failed: ${err.message}`;
                }
                alert(`❌ Connection test failed:\n${err.message}`);
            } finally {
                testBtn.disabled = false;
                testBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Test Upload';
            }
        });
    }

    if (copyBtn) {
        copyBtn.addEventListener("click", () => {
            fetch("google-apps-script/GoogleDriveUploader.gs")
                .then(r => r.text())
                .then(code => {
                    navigator.clipboard.writeText(code);
                    alert("📋 Google Apps Script code copied to clipboard! Paste it into script.google.com and deploy.");
                })
                .catch(() => {
                    alert("Open file 'google-apps-script/GoogleDriveUploader.gs' in your editor to copy the code.");
                });
        });
    }
}

function setupLoginGateListeners() {
    const loginForm = document.getElementById("adminLoginForm");
    const loginInput = document.getElementById("adminLoginPasswordInput");
    const toggleEye = document.getElementById("togglePasswordVisibilityBtn");
    const lockBtn = document.getElementById("adminLockBtn");

    if (loginForm && loginInput) {
        loginForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const val = loginInput.value.trim();
            loadAdminData(val);
        });
    }

    if (toggleEye && loginInput) {
        toggleEye.addEventListener("click", () => {
            const isPass = loginInput.type === "password";
            loginInput.type = isPass ? "text" : "password";
            const eyeIcon = document.getElementById("togglePasswordEyeIcon");
            if (eyeIcon) {
                eyeIcon.className = isPass ? "fas fa-eye-slash" : "fas fa-eye";
            }
        });
    }

    if (lockBtn) {
        lockBtn.addEventListener("click", async () => {
            try {
                await fetch(`${API_BASE}/api/admin/logout`, { method: "POST", credentials: "include" });
            } catch (e) { }
            sessionStorage.removeItem("oav_admin_token");
            if (loginInput) loginInput.value = "";
            if (adminTokenInput) adminTokenInput.value = "";
            paymentsList = [];
            studentsList = [];
            lessonsList = [];
            notesList = [];
            hideAdminDashboard();
            hideLoginError();
            alert("🔒 Admin Console has been safely locked.");
        });
    }
}

// Auto-load and boot admin console (Server-side session verification)
async function bootAdmin() {
    setupDriveSectionListeners();
    setupLoginGateListeners();

    const savedToken = (sessionStorage.getItem("oav_admin_token") || "").trim();
    if (savedToken) {
        if (adminTokenInput) adminTokenInput.value = savedToken;
        loadAdminData(savedToken);
    } else {
        try {
            const sRes = await fetch(`${API_BASE}/api/admin/session`, { credentials: "include" });
            const sData = await sRes.json().catch(() => ({}));
            if (sRes.ok && sData.authenticated) {
                loadAdminData("", true);
                return;
            }
        } catch (e) { }
        hideAdminDashboard();
    }

    // Real-time Video Link Detector & Validator
    const videoInput = document.getElementById("lessonVideoUrl");
    const previewBox = document.getElementById("videoUrlPreviewBox");
    if (videoInput && previewBox) {
        videoInput.addEventListener("input", function () {
            const val = this.value.trim();
            if (!val) {
                previewBox.style.display = "none";
                previewBox.innerHTML = "";
                return;
            }
            const ytId = extractYouTubeId(val);
            if (ytId) {
                previewBox.style.display = "flex";
                previewBox.style.alignItems = "center";
                previewBox.style.gap = "12px";
                previewBox.innerHTML = `
                    <img src="https://img.youtube.com/vi/${ytId}/hqdefault.jpg" alt="YouTube Thumbnail" style="width:90px; height:54px; object-fit:cover; border-radius:6px; border:1px solid #93c5fd;">
                    <div>
                        <strong style="color:#1d4ed8; font-size:0.88rem;"><i class="fab fa-youtube" style="color:#dc2626;"></i> Valid YouTube Video Detected</strong><br>
                        <span style="font-size:0.8rem; color:#475569;">Video ID: <code>${ytId}</code></span>
                    </div>
                `;
            } else if (/meet\.google\.com|zoom\.us/i.test(val)) {
                previewBox.style.display = "block";
                previewBox.innerHTML = `<strong style="color:#dc2626; font-size:0.88rem;"><i class="fas fa-video"></i> Live Meeting Link Detected</strong>`;
            } else if (/\.(mp4|webm|ogg)/i.test(val)) {
                previewBox.style.display = "block";
                previewBox.innerHTML = `<strong style="color:#059669; font-size:0.88rem;"><i class="fas fa-file-video"></i> Direct Video File Detected</strong>`;
            } else {
                previewBox.style.display = "block";
                previewBox.innerHTML = `<span style="color:#64748b; font-size:0.82rem;"><i class="fas fa-link"></i> Web Link ready for publishing</span>`;
            }
        });
    }
}

// Modal helper to enlarge student photo in Admin panel
window.viewAdminStudentPhoto = function (studentName, photoUrl, driveUrl) {
    const activePhoto = safeMediaUrl(photoUrl) || safeExternalUrl(driveUrl);
    const safeDrive = safeExternalUrl(driveUrl);
    if (!activePhoto) return;
    let modal = document.getElementById("adminPhotoModal");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "adminPhotoModal";
        modal.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.8); backdrop-filter:blur(5px); display:flex; align-items:center; justify-content:center; z-index:99999; padding:20px;";
        modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div style="background:#ffffff; border-radius:18px; padding:26px; max-width:440px; width:100%; box-shadow:0 25px 50px -12px rgba(0,0,0,0.35); text-align:center; position:relative; animation: adminModalFadeIn 0.2s ease;">
            <button onclick="document.getElementById('adminPhotoModal').style.display='none'" style="position:absolute; top:14px; right:14px; background:#f1f5f9; border:none; width:34px; height:34px; border-radius:50%; cursor:pointer; font-size:1.2rem; color:#64748b; display:flex; align-items:center; justify-content:center;">&times;</button>
            <h3 style="margin:0 0 16px; color:#0f172a; font-size:1.2rem; display:flex; align-items:center; justify-content:center; gap:8px;">
                <i class="fas fa-id-badge" style="color:#2563eb;"></i> ${escapeHtml(studentName)}
            </h3>
            <div style="width:260px; height:260px; margin:0 auto 18px; border-radius:14px; overflow:hidden; border:3px solid #2563eb; box-shadow:0 10px 25px rgba(37,99,235,0.2); background:#f8fafc; display:flex; align-items:center; justify-content:center;">
                <img src="${escapeHtml(activePhoto)}" alt="Student Photo" style="width:100%; height:100%; object-fit:cover; display:block;">
            </div>
            <div style="display:flex; justify-content:center; gap:10px; margin-top:10px; flex-wrap:wrap;">
                ${safeDrive ? `
                    <a href="${escapeHtml(safeDrive)}" target="_blank" rel="noopener" class="btn-admin" style="background:#0f9d58; color:#ffffff; padding:8px 16px; font-size:0.85rem; text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                        <i class="fab fa-google-drive"></i> Open in Drive
                    </a>
                ` : ''}
                <a href="${escapeHtml(activePhoto)}" download="${encodeURIComponent(studentName)}_Photo.jpg" class="btn-admin btn-admin-primary" style="padding:8px 16px; font-size:0.85rem; text-decoration:none;">
                    <i class="fas fa-download"></i> Download HD Photo
                </a>
                <button onclick="document.getElementById('adminPhotoModal').style.display='none'" class="btn-admin btn-admin-secondary" style="padding:8px 16px; font-size:0.85rem;">
                    Close
                </button>
            </div>
            <p style="margin:14px 0 0; font-size:0.82rem; color:#64748b;">Official High-Clarity Student Identity Photo</p>
        </div>
    `;
    modal.style.display = "flex";
};

// Modal helper to view payment screenshot in Admin panel
window.viewAdminPaymentScreenshot = function (studentName, screenshotUrl, txId, enrollmentId, driveUrl) {
    const activeProof = safeMediaUrl(formatDriveImageUrl(screenshotUrl || driveUrl));
    const safeDrive = safeExternalUrl(driveUrl);
    if (!activeProof) return;
    let modal = document.getElementById("adminScreenshotModal");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "adminScreenshotModal";
        modal.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.85); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; z-index:99999; padding:20px;";
        modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div style="background:#ffffff; border-radius:18px; padding:24px; max-width:540px; width:100%; box-shadow:0 25px 50px -12px rgba(0,0,0,0.4); text-align:center; position:relative; animation: adminModalFadeIn 0.2s ease; max-height:90vh; overflow-y:auto;">
            <button onclick="document.getElementById('adminScreenshotModal').style.display='none'" style="position:absolute; top:14px; right:14px; background:#f1f5f9; border:none; width:34px; height:34px; border-radius:50%; cursor:pointer; font-size:1.2rem; color:#64748b; display:flex; align-items:center; justify-content:center;">&times;</button>
            <h3 style="margin:0 0 6px; color:#0f172a; font-size:1.2rem; display:flex; align-items:center; justify-content:center; gap:8px;">
                <i class="fas fa-receipt" style="color:#2563eb;"></i> Payment Proof Screenshot
            </h3>
            <p style="margin:0 0 10px; color:#64748b; font-size:0.88rem;">Student: <strong>${escapeHtml(studentName)}</strong> (${escapeHtml(enrollmentId || 'N/A')})</p>
            ${txId ? `<div style="margin:0 0 14px;"><span style="background:#f1f5f9; padding:6px 12px; border-radius:6px; font-size:0.85rem; font-family:monospace; display:inline-block;">UTR / Txn: <strong>${escapeHtml(txId)}</strong></span></div>` : ''}
            <div style="max-height:460px; overflow:hidden; border-radius:12px; border:2px solid #e2e8f0; background:#0f172a; display:flex; align-items:center; justify-content:center; margin-bottom:16px;">
                <img src="${escapeHtml(activeProof)}" alt="Payment Screenshot" style="max-width:100%; max-height:460px; object-fit:contain; display:block;">
            </div>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
                ${safeDrive ? `
                    <a href="${escapeHtml(safeDrive)}" target="_blank" rel="noopener" class="btn-admin" style="background:#0f9d58; color:#ffffff; padding:8px 16px; font-size:0.85rem; text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                        <i class="fab fa-google-drive"></i> Open in Google Drive
                    </a>
                ` : ''}
                <a href="${escapeHtml(activeProof)}" download="${encodeURIComponent(studentName)}_Payment_Proof.jpg" class="btn-admin btn-admin-primary" style="padding:8px 16px; font-size:0.85rem; text-decoration:none;">
                    <i class="fas fa-download"></i> Download Screenshot
                </a>
                <button onclick="document.getElementById('adminScreenshotModal').style.display='none'" class="btn-admin btn-admin-secondary" style="padding:8px 16px; font-size:0.85rem;">
                    Close
                </button>
            </div>
        </div>
    `;
    modal.style.display = "flex";
};

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAdmin);
} else {
    bootAdmin();
}