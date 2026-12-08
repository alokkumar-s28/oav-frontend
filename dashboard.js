"use strict";

const API_BASE = (function () {
    if (window.location.protocol === 'file:') return 'http://localhost:3000';
    if (window.location.hostname === 'localhost' && window.location.port && window.location.port !== '3000') return 'http://localhost:3000';
    if (window.location.hostname === '127.0.0.1' && window.location.port && window.location.port !== '3000') return 'http://127.0.0.1:3000';
    return '';
})();

const escapeHtml = text => String(text || '').replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
})[char]);

const classPageMap = {
    VI: "study-VI.html",
    VII: "study-VII.html",
    VIII: "study-VIII.html",
    IX: "study-IX.html",
    X: "study-X.html"
};

function normalizeGrade(raw) {
    const s = String(raw || "").trim().toUpperCase().replace(/^CLASS\s*/i, "");
    const map = { "6": "VI", "7": "VII", "8": "VIII", "9": "IX", "10": "X", VI: "VI", VII: "VII", VIII: "VIII", IX: "IX", X: "X" };
    return map[s] || "VI";
}

function getStudentRollNo(student) {
    if (!student) return "—";
    if (student.roll_no) return String(student.roll_no).padStart(2, "0");
    const numId = Number(student.id);
    if (Number.isFinite(numId) && numId > 0) return String(numId <= 32 ? numId + 32 : numId).padStart(2, "0");
    return "01";
}

let currentStudent = null;
let currentPayments = [];
let studentCompletedIds = [];
let studentViewedIds = [];
let parentGateEventsBound = false;
let shouldOpenOptionalParentOnLoad = new URLSearchParams(window.location.search).get("add_parent") === "1";
let sessionHeartbeatTimer = null;

function stopSessionHeartbeat() {
    if (sessionHeartbeatTimer) {
        clearInterval(sessionHeartbeatTimer);
        sessionHeartbeatTimer = null;
    }
}

function startSessionHeartbeat() {
    if (sessionHeartbeatTimer) return;
    const ping = async () => {
        if (document.visibilityState === "hidden") return;
        try {
            const res = await fetch(`${API_BASE}/api/student/heartbeat`, {
                method: "POST",
                credentials: "include"
            });
            if (res.status === 401 || res.status === 403) {
                stopSessionHeartbeat();
                try {
                    localStorage.removeItem("oav_current_student");
                    localStorage.removeItem("oav_student_session");
                } catch (_) { }
                window.location.replace("login.html?status=session_ended");
            }
        } catch (_) { }
    };
    sessionHeartbeatTimer = setInterval(ping, 4 * 60 * 1000);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") ping();
    });
}

function normalizeIndianMobile(raw) {
    if (!raw) return "";
    let digits = String(raw).replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

function hasValidParentNumber(student) {
    if (!student) return false;
    const pMob = normalizeIndianMobile(student.parent_mobile);
    const sMob = normalizeIndianMobile(student.mobile);
    return Boolean(pMob && pMob !== sMob);
}

function focusParentContactForm(showInfo) {
    const banner = document.getElementById("parentGateBanner");
    if (banner) {
        banner.dataset.editing = "1";
        banner.style.display = "block";
        banner.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const feedback = document.getElementById("parentGateFeedback");
    if (showInfo && feedback) {
        feedback.style.display = "block";
        feedback.style.color = "#1d4ed8";
        feedback.textContent = "Optional: Save a 10-digit Parent/Guardian mobile number for lesson alerts, or leave blank to clear it.";
    }
    const input = document.getElementById("parentMobileInput");
    if (input) {
        setTimeout(() => input.focus(), 220);
    }
}

function syncStudentLocalStorage() {
    if (!currentStudent) return;
    const cleanId = String(currentStudent.enrollment_id || "").trim().toUpperCase();
    const pMob = normalizeIndianMobile(currentStudent.parent_mobile);
    const pName = pMob ? (currentStudent.parent_name || "") : "";
    try {
        if (cleanId) {
            if (pMob) {
                localStorage.setItem(`oav_parent_contact_${cleanId}`, JSON.stringify({
                    parent_mobile: pMob,
                    parent_name: pName,
                    updatedAt: new Date().toISOString()
                }));
            } else {
                localStorage.removeItem(`oav_parent_contact_${cleanId}`);
            }
        }
        for (const key of ["oav_current_student", "oav_student_session"]) {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            if (parsed && String(parsed.enrollment_id || "").trim().toUpperCase() === cleanId) {
                parsed.parent_mobile = pMob || null;
                parsed.parent_name = pName || null;
                localStorage.setItem(key, JSON.stringify(parsed));
            }
        }
    } catch (_) { }
}

function applyParentGateUI(shouldPrompt = false) {
    initParentGateControls();
    const validParent = hasValidParentNumber(currentStudent);
    const studyUrl = (currentStudent && classPageMap[normalizeGrade(currentStudent.student_class)]) || "study-VI.html";

    const banner = document.getElementById("parentGateBanner");
    const contactCard = document.getElementById("parentContactCard");
    const contactSummary = document.getElementById("parentContactSummary");
    const editBtn = document.getElementById("editParentContactBtn");
    const nameInput = document.getElementById("parentNameInput");
    const mobileInput = document.getElementById("parentMobileInput");

    if (banner) {
        if (banner.dataset.editing === "1") {
            banner.style.display = "block";
            if (nameInput && !nameInput.value && currentStudent?.parent_name) {
                nameInput.value = currentStudent.parent_name;
            }
            if (mobileInput && !mobileInput.value && currentStudent?.parent_mobile) {
                mobileInput.value = normalizeIndianMobile(currentStudent.parent_mobile) || currentStudent.parent_mobile;
            }
        } else {
            banner.style.display = "none";
        }
    }

    if (contactCard && contactSummary) {
        contactCard.style.display = "block";
        if (validParent) {
            const pMob = normalizeIndianMobile(currentStudent.parent_mobile);
            const pName = escapeHtml(currentStudent.parent_name || "Parent / Guardian");
            contactSummary.innerHTML = `
                <div style="display:flex; flex-direction:column; gap:4px;">
                    <div style="font-weight:700; color:#0f172a; font-size:0.98rem;">
                        <i class="fas fa-user-shield" style="color:#16a34a; margin-right:6px;"></i>${pName}
                    </div>
                    <div style="color:#334155; font-size:0.95rem; font-family:monospace; font-weight:600;">
                        +91 ${escapeHtml(pMob)}
                    </div>
                    <span style="display:inline-flex; align-items:center; gap:5px; width:fit-content; margin-top:4px; background:#dcfce7; color:#166534; padding:3px 10px; border-radius:999px; font-size:0.78rem; font-weight:700;">
                        <i class="fas fa-check-circle"></i> Parent Alerts Active (Optional)
                    </span>
                </div>
            `;
            if (editBtn) editBtn.innerHTML = `<i class="fas fa-edit"></i> Update / Remove Parent Mobile`;
        } else {
            contactSummary.innerHTML = `
                <div style="display:flex; flex-direction:column; gap:4px;">
                    <div style="font-weight:700; color:#475569; font-size:0.95rem;">
                        <i class="fas fa-info-circle" style="color:#64748b; margin-right:6px;"></i>Not Added (Optional)
                    </div>
                    <p style="margin:0; color:#64748b; font-size:0.85rem; line-height:1.45;">
                        All Study Rooms and Classes are unlocked. Add a parent mobile only if you also want lesson alerts sent to your guardian.
                    </p>
                </div>
            `;
            if (editBtn) editBtn.innerHTML = `<i class="fas fa-plus-circle"></i> Add Parent Mobile (Optional)`;
        }
    }

    const studyBtn = document.getElementById("openStudyRoomBtn");
    if (studyBtn) {
        studyBtn.classList.remove("btn-class-locked");
        studyBtn.href = studyUrl;
        const cls = currentStudent?.student_class || "VI";
        studyBtn.innerHTML = `<i class="fas fa-play-circle"></i> Open Class ${escapeHtml(cls)} Study Room`;
        studyBtn.removeAttribute("title");
    }

    document.querySelectorAll(".course-enter-btn, .pending-enter-btn").forEach((btn) => {
        const targetUrl = btn.getAttribute("data-study-url") || studyUrl;
        btn.classList.remove("btn-class-locked");
        btn.href = targetUrl;
        if (btn.classList.contains("pending-enter-btn")) {
            btn.innerHTML = `<i class="fas fa-play"></i> Open Class`;
        } else {
            btn.innerHTML = `Enter <i class="fas fa-arrow-right"></i>`;
        }
    });

    if (shouldPrompt) {
        focusParentContactForm(true);
    }
}

async function handleParentContactSubmit(e) {
    e.preventDefault();
    if (!currentStudent) return;

    const nameInput = document.getElementById("parentNameInput");
    const mobileInput = document.getElementById("parentMobileInput");
    const submitBtn = document.getElementById("parentGateSubmitBtn");
    const feedback = document.getElementById("parentGateFeedback");

    const parentName = nameInput ? nameInput.value.trim() : "";
    const rawMobile = mobileInput ? mobileInput.value.trim() : "";
    const isClearing = rawMobile === "";
    const cleanParentMobile = isClearing ? "" : normalizeIndianMobile(rawMobile);
    const cleanStudentMobile = normalizeIndianMobile(currentStudent.mobile);

    const showFeedback = (msg, isError) => {
        if (!feedback) return;
        feedback.style.display = "block";
        feedback.style.color = isError ? "#dc2626" : "#15803d";
        feedback.textContent = msg;
    };

    if (!isClearing && !cleanParentMobile) {
        showFeedback("Please enter a valid 10-digit Indian mobile number (starting with 6-9), or leave blank to clear.", true);
        if (mobileInput) mobileInput.focus();
        return;
    }

    if (!isClearing && cleanStudentMobile && cleanParentMobile === cleanStudentMobile) {
        showFeedback("Parent mobile number must be different from your own student mobile number (or leave blank to keep optional).", true);
        if (mobileInput) mobileInput.focus();
        return;
    }

    const origHtml = submitBtn ? submitBtn.innerHTML : "";
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Saving...`;
    }

    try {
        const res = await fetch(`${API_BASE}/api/student/parent-contact`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                enrollmentId: currentStudent.enrollment_id,
                mobile: currentStudent.mobile,
                parentMobile: isClearing ? "" : cleanParentMobile,
                parentName: isClearing ? "" : (parentName || "Parent / Guardian"),
                clear: isClearing
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || "Could not update parent mobile number.");
        }

        if (isClearing) {
            currentStudent.parent_mobile = null;
            currentStudent.parent_name = null;
        } else {
            currentStudent.parent_mobile = data.parent_mobile || cleanParentMobile;
            currentStudent.parent_name = data.parent_name || parentName || "Parent / Guardian";
        }
        syncStudentLocalStorage();

        if (window.location.search.includes("require_parent=") || window.location.search.includes("add_parent=")) {
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, "", cleanUrl);
        }

        const banner = document.getElementById("parentGateBanner");
        if (banner) {
            banner.dataset.editing = "1";
        }
        applyParentGateUI(false);
        showFeedback(
            isClearing
                ? "Optional parent contact cleared. Your Study Room remains unlocked."
                : "Parent contact saved! Automated alerts will also notify your guardian.",
            false
        );

        setTimeout(() => {
            if (banner) {
                delete banner.dataset.editing;
            }
            applyParentGateUI(false);
            if (feedback) feedback.style.display = "none";
        }, 1200);
    } catch (err) {
        showFeedback(err.message || "Failed to update parent contact.", true);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origHtml;
        }
    }
}

function initParentGateControls() {
    if (parentGateEventsBound) return;
    parentGateEventsBound = true;

    const form = document.getElementById("parentGateForm");
    if (form) {
        form.addEventListener("submit", handleParentContactSubmit);
    }

    const editBtn = document.getElementById("editParentContactBtn");
    if (editBtn) {
        editBtn.addEventListener("click", () => {
            const banner = document.getElementById("parentGateBanner");
            const nameInput = document.getElementById("parentNameInput");
            const mobileInput = document.getElementById("parentMobileInput");
            const feedback = document.getElementById("parentGateFeedback");
            if (banner) {
                banner.dataset.editing = "1";
                banner.style.display = "block";
                banner.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            if (nameInput) nameInput.value = currentStudent?.parent_name || "";
            if (mobileInput) {
                mobileInput.value = normalizeIndianMobile(currentStudent?.parent_mobile) || "";
                setTimeout(() => mobileInput.focus(), 200);
            }
            if (feedback) feedback.style.display = "none";
        });
    }

    const dismissBtn = document.getElementById("dismissParentGateBtn");
    if (dismissBtn) {
        dismissBtn.addEventListener("click", () => {
            const banner = document.getElementById("parentGateBanner");
            const feedback = document.getElementById("parentGateFeedback");
            if (banner) {
                delete banner.dataset.editing;
                banner.style.display = "none";
            }
            if (feedback) feedback.style.display = "none";
        });
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initParentGateControls);
} else {
    initParentGateControls();
}

async function loadPendingClassesForDashboard() {
    const card = document.getElementById("pendingClassesCard");
    const listEl = document.getElementById("pendingClassesList");
    if (!card || !listEl || !currentStudent || !currentStudent.student_class) return;

    try {
        const res = await fetch(`${API_BASE}/api/lessons?class=${encodeURIComponent(currentStudent.student_class)}`, {
            credentials: "include"
        });
        if (!res.ok) return;
        const data = await res.json();
        const lessons = Array.isArray(data.lessons) ? data.lessons : (Array.isArray(data) ? data : []);
        if (lessons.length === 0) {
            card.style.display = "none";
            return;
        }

        const completedSet = new Set(studentCompletedIds);
        const viewedSet = new Set(studentViewedIds);
        const pending = lessons.filter((l) => !completedSet.has(l.id));

        card.style.display = "block";
        if (pending.length === 0) {
            listEl.innerHTML = `
                <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:14px 16px; color:#166534; font-weight:600; display:flex; align-items:center; gap:10px;">
                    <i class="fas fa-award" style="font-size:1.2rem;"></i>
                    <span>All ${lessons.length} published Class ${escapeHtml(currentStudent.student_class)} classes are completed! Great job.</span>
                </div>
            `;
            return;
        }

        const gradeKey = normalizeGrade(currentStudent.student_class) || "VI";
        const studyRoomUrl = classPageMap[gradeKey] || "study-VI.html";
        const topPending = pending.slice(0, 5);
        listEl.innerHTML = topPending.map((l) => {
            const isViewed = viewedSet.has(l.id);
            const targetUrl = l.lesson_type === "live"
                ? `${studyRoomUrl}#live`
                : `watch.html?id=${encodeURIComponent(l.id)}&class=${encodeURIComponent(gradeKey)}`;
            const badge = isViewed
                ? `<span style="background:#fef3c7; color:#92400e; padding:3px 9px; border-radius:999px; font-size:0.75rem; font-weight:700;">Viewed · Incomplete</span>`
                : `<span style="background:#fee2e2; color:#991b1b; padding:3px 9px; border-radius:999px; font-size:0.75rem; font-weight:700;">Not Started</span>`;
            return `
                <div class="pending-class-row">
                    <div class="pending-class-meta">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <strong style="color:#0f172a; font-size:0.95rem;">${escapeHtml(l.title)}</strong>
                            ${badge}
                        </div>
                        <small style="color:#64748b;">${escapeHtml(l.subject || "General")} · Class ${escapeHtml(l.student_class || gradeKey)}</small>
                    </div>
                    <a href="${targetUrl}" class="btn-sm pending-enter-btn" data-study-url="${targetUrl}" style="text-decoration:none; white-space:nowrap;">
                        <i class="fas fa-play"></i> Open Class
                    </a>
                </div>
            `;
        }).join("") + (pending.length > 5
            ? `<div style="margin-top:10px; font-size:0.84rem; color:#64748b; text-align:right;">+ ${pending.length - 5} more pending classes in your Study Room</div>`
            : "");

        applyParentGateUI(false);
    } catch (e) {
        console.warn("Could not load pending classes:", e);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    setupEventListeners();
    try {
        await loadDashboardData();
        await Promise.all([
            loadProgressData(),
            loadAnnouncements()
        ]);
    } catch (err) {
        console.error("Dashboard initialization error:", err);
    }
});

async function loadDashboardData() {
    let data = null;
    try {
        const res = await fetch(`${API_BASE}/api/dashboard`, { credentials: "include" });
        if (res.ok) {
            data = await res.json().catch(() => null);
            if (data && data.student && data.student.status !== 'active' && data.student.status !== 'verified') {
                localStorage.removeItem('oav_current_student');
                localStorage.removeItem('oav_student_session');
                const statusParam = data.student.status === 'rejected' ? 'rejected' : (data.student.status === 'suspended' ? 'suspended' : 'review');
                window.location.replace(`login.html?status=${statusParam}`);
                return;
            }
        } else {
            localStorage.removeItem('oav_current_student');
            localStorage.removeItem('oav_student_session');
            window.location.replace("login.html");
            return;
        }
    } catch (netErr) {
        window.location.replace("login.html");
        return;
    }

    if (!data || !data.student) {
        window.location.replace("login.html");
        return;
    }

    const defaultSubjects = [
        { id: 1, title: 'Mathematics (NCERT / Odisha State Board)', description: 'Conceptual video classes, exercises, and chapter tests.' },
        { id: 2, title: 'General Science & Life Processes', description: 'Core principles, interactive experiments, and diagrams.' },
        { id: 3, title: 'English & Literature Skills', description: 'Grammar mastery, comprehension, and vocabulary.' },
        { id: 4, title: 'Social Science & History', description: 'Timelines, maps, and geographical concepts.' }
    ];
    if ((!data.courses || data.courses.length === 0) && (data.student.status === 'active' || data.student.status === 'verified')) {
        data.courses = defaultSubjects;
    }


    currentStudent = data.student;
    currentPayments = data.payments || [];
    startSessionHeartbeat();

    // Synchronize server student state to localStorage (never override authoritative server parent_mobile with stale cache)
    const enrollmentKey = String(currentStudent.enrollment_id || "").trim().toUpperCase();
    let localSaved = {};
    try {
        const parsedLocal = JSON.parse(localStorage.getItem('oav_current_student') || '{}');
        if (parsedLocal && typeof parsedLocal === 'object' && String(parsedLocal.enrollment_id || "").trim().toUpperCase() === enrollmentKey) {
            localSaved = parsedLocal;
        } else {
            localStorage.removeItem('oav_current_student');
        }
    } catch (_) {
        localSaved = {};
    }
    syncStudentLocalStorage();

    const localPhoto = (enrollmentKey ? localStorage.getItem(`oav_student_photo_${enrollmentKey}`) : "") || localSaved.photo || "";
    const effectivePhoto = currentStudent.drive_photo_url || currentStudent.photo || localPhoto;
    if (!currentStudent.photo && effectivePhoto) {
        currentStudent.photo = effectivePhoto;
    }

    if (effectivePhoto && enrollmentKey) {
        try { localStorage.setItem(`oav_student_photo_${enrollmentKey}`, effectivePhoto); } catch (_) {}
    }

    // Render Student Photo (Avatar & ID Card)
    renderStudentPhoto(effectivePhoto);

    // Title & Header
    const safeName = String(currentStudent.full_name || "Student").trim();
    document.title = `${safeName} | OAV Mantra Dashboard`;
    document.getElementById("studentNameDisplay").textContent = safeName;
    document.getElementById("studentIdDisplay").textContent = currentStudent.enrollment_id;
    const rollDisp = document.getElementById("studentRollDisplay");
    if (rollDisp) rollDisp.textContent = getStudentRollNo(currentStudent);
    document.getElementById("studentClassDisplay").textContent = `Class ${currentStudent.student_class || 'VI'} (${currentStudent.school_type || 'OAV'})`;
    document.getElementById("studentDistrictDisplay").textContent = `${currentStudent.city || ''}`;


    // Study Room CTA
    const normalizedGrade = normalizeGrade(currentStudent.student_class);
    const studyUrl = classPageMap[normalizedGrade] || "study-VI.html";
    const studyBtn = document.getElementById("openStudyRoomBtn");
    if (studyBtn) {
        studyBtn.href = studyUrl;
        studyBtn.innerHTML = `<i class="fas fa-play-circle"></i> Open Class ${escapeHtml(normalizedGrade)} Study Room`;
    }
    applyParentGateUI(false);

    // Courses List
    const courseListEl = document.getElementById("courseModulesList");
    if (data.courses && data.courses.length > 0) {
        courseListEl.innerHTML = data.courses.map(c => `
            <div class="course-item">
                <div class="course-info">
                    <h3><i class="fas fa-book-open" style="color:#2563eb; margin-right:8px;"></i>${escapeHtml(c.title)}</h3>
                    <p>${escapeHtml(c.description)}</p>
                </div>
                <a href="${studyUrl}" class="btn-sm course-enter-btn" data-study-url="${studyUrl}" style="text-decoration:none; padding:8px 16px;">
                    Enter <i class="fas fa-arrow-right"></i>
                </a>
            </div>
        `).join("");
    } else {
        courseListEl.innerHTML = `
            <div style="background:#fffbeb; padding:16px; border-radius:10px; border-left:4px solid #f59e0b; color:#92400e;">
                <strong>Payment Verification in Progress:</strong> Your Class ${escapeHtml(normalizedGrade)} subjects will appear here as soon as your payment is verified.
            </div>
        `;
    }

    // Payment Box
    const payBox = document.getElementById("paymentStatusBox");
    const isVerified = currentStudent.status === 'verified' || currentStudent.status === 'active';
    const statusClass = isVerified ? 'status-verified' : (currentStudent.status === 'rejected' ? 'status-rejected' : 'status-pending');
    const statusLabel = isVerified ? 'Verified & Active' : (currentStudent.status === 'rejected' ? 'Payment Rejected' : 'Pending Verification');

    const subjectsCountEl = document.getElementById("activeSubjectsCount");
    if (subjectsCountEl) subjectsCountEl.textContent = String((data.courses && data.courses.length) || 4);

    const paymentInfo = currentPayments[0] || {};

    payBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span style="font-weight:700; font-size:0.95rem;">Fee Status</span>
            <span class="status-pill ${escapeHtml(statusClass)}">${escapeHtml(statusLabel)}</span>
        </div>
        <div style="font-size:0.9rem; color:#64748b; line-height:1.6;">
            <strong>Amount:</strong> ₹${escapeHtml(paymentInfo.amount || 500)} (${escapeHtml(paymentInfo.payment_method || 'UPI')})<br>
            <strong>Txn ID:</strong> <span style="font-family:monospace;">${escapeHtml(paymentInfo.transaction_id || 'Submitted')}</span><br>
            <strong>Date:</strong> ${escapeHtml(paymentInfo.payment_date || 'Today')}
        </div>
    `;
}

async function loadProgressData() {
    try {
        applyParentGateUI(shouldOpenOptionalParentOnLoad);
        shouldOpenOptionalParentOnLoad = false;

        const res = await fetch(`${API_BASE}/api/progress`, { credentials: "include" });
        if (res.ok) {
            const data = await res.json();
            studentCompletedIds = Array.isArray(data.completed_lesson_ids) ? data.completed_lesson_ids : [];
            studentViewedIds = Array.isArray(data.viewed_lesson_ids) ? data.viewed_lesson_ids : [];
            const totalLessons = data.totalLessons || 18;
            const completed = studentCompletedIds.length ? studentCompletedIds.length : (data.completedLessons || 0);
            const quizzes = data.quiz_results ? data.quiz_results.length : 0;

            const percent = totalLessons > 0 ? Math.min(100, Math.round((completed / totalLessons) * 100)) : 0;

            document.getElementById("progressPercentDisplay").textContent = `${percent}%`;
            document.getElementById("progressBarFill").style.width = `${percent}%`;
            document.getElementById("lessonsCompletedCount").textContent = completed;
            document.getElementById("quizzesTakenCount").textContent = quizzes;
        }
        await loadPendingClassesForDashboard();
        applyParentGateUI(false);
    } catch (e) {
        console.warn("Could not load progress stats:", e);
    }
}

async function loadAnnouncements() {
    const listEl = document.getElementById("dashAnnouncementsList");
    try {
        const res = await fetch(`${API_BASE}/api/announcements`);
        if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (data.announcements || []);
            if (list.length > 0) {
                listEl.innerHTML = list.map(a => `
                    <div class="notice-item">
                        <strong style="color:#1e3a8a; display:block; margin-bottom:4px;">${escapeHtml(a.title)}</strong>
                        <p style="margin:0; color:#334155;">${escapeHtml(a.message)}</p>
                        <small style="color:#94a3b8; display:block; margin-top:4px;">${escapeHtml(a.created_at || 'Recent')}</small>
                    </div>
                `).join("");
                return;
            }
        }
        listEl.innerHTML = "<p style='color:#64748b; font-size:0.9rem;'>No new notices today.</p>";
    } catch (e) {
        listEl.innerHTML = "<p style='color:#64748b; font-size:0.9rem;'>Unable to load notices.</p>";
    }
}

function formatDriveImageUrl(url) {
    if (!url || typeof url !== "string") return "";
    const trimmed = url.trim();
    if (trimmed.startsWith("data:image/") && !trimmed.toLowerCase().startsWith("data:image/svg")) return trimmed;
    if (trimmed.startsWith("blob:")) return trimmed;
    const driveMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/) || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (driveMatch && driveMatch[1]) {
        return `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveMatch[1])}`;
    }
    return /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") ? trimmed : "";
}

function renderStudentPhoto(rawPhotoData) {
    const photoData = formatDriveImageUrl(rawPhotoData);
    const avatarEl = document.getElementById("profileAvatar");
    const photoImg = document.getElementById("idCardPhotoImg");
    const photoIcon = document.getElementById("idCardPhotoIcon");

    const isSafeDataImg = photoData.startsWith("data:image/") && !photoData.toLowerCase().startsWith("data:image/svg");
    if (photoData && (isSafeDataImg || /^https?:\/\//i.test(photoData) || photoData.startsWith("/"))) {
        if (avatarEl) {
            avatarEl.innerHTML = '';
            const avImg = document.createElement('img');
            avImg.src = photoData;
            avImg.alt = 'Profile';
            avImg.style.cssText = 'width:100%; height:100%; border-radius:50%; object-fit:cover; display:block;';
            avImg.onerror = () => {
                if (avImg.parentNode) avImg.parentNode.innerHTML = '<i class="fas fa-user-graduate"></i>';
            };
            avatarEl.appendChild(avImg);
        }
        if (photoImg) {
            photoImg.onerror = () => {
                photoImg.style.display = 'none';
                if (photoIcon) photoIcon.style.display = 'inline-block';
            };
            photoImg.src = photoData;
            photoImg.style.display = "block";
        }
        if (photoIcon) {
            photoIcon.style.display = "none";
        }
    } else {
        if (avatarEl) {
            avatarEl.innerHTML = `<i class="fas fa-user-graduate"></i>`;
        }
        if (photoImg) {
            photoImg.src = "";
            photoImg.style.display = "none";
        }
        if (photoIcon) {
            photoIcon.style.display = "inline-block";
        }
    }
}

// Client-side high-definition image processor (Center-crops to 720x720, 92% high quality JPEG, bicubic smoothing)
function compressImage(file, maxSize = 720, quality = 0.92) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement("canvas");
                const minSide = Math.min(img.width, img.height);
                const targetSize = Math.min(maxSize, minSide > 0 ? minSide : maxSize);

                canvas.width = targetSize;
                canvas.height = targetSize;
                const ctx = canvas.getContext("2d");

                // Enable high-fidelity bicubic image interpolation
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = "high";

                const startX = (img.width - minSide) / 2;
                const startY = (img.height - minSide) / 2;

                ctx.drawImage(img, startX, startY, minSide, minSide, 0, 0, targetSize, targetSize);
                const highClarityBase64 = canvas.toDataURL("image/jpeg", quality);
                resolve(highClarityBase64);
            };
            img.onerror = () => reject(new Error("Failed to load image file."));
            img.src = e.target.result;
        };
        reader.onerror = () => reject(new Error("Failed to read file."));
        reader.readAsDataURL(file);
    });
}

function setupEventListeners() {
    // Student Photo Upload
    const photoInput = document.getElementById("studentPhotoInput");
    const photoLabel = document.querySelector('label[for="studentPhotoInput"]');
    if (photoInput) {
        photoInput.addEventListener("change", async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;

            if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
                alert("Please select a valid image file (JPG, PNG, or WebP).");
                photoInput.value = "";
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                alert("Image exceeds maximum 5 MB limit.");
                photoInput.value = "";
                return;
            }

            const origLabelHtml = photoLabel ? photoLabel.innerHTML : "";
            if (photoLabel) {
                photoLabel.style.pointerEvents = "none";
                photoLabel.style.opacity = "0.75";
                photoLabel.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading Photo...';
            }

            try {
                // High-definition student photo (720px @ 92% quality, auto-stepped down if exceeding payload budget)
                let highQualityPhoto = await compressImage(file, 720, 0.92);
                if (highQualityPhoto.length > 3_200_000) {
                    highQualityPhoto = await compressImage(file, 540, 0.82);
                }

                const res = await fetch(`${API_BASE}/api/student/photo`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({
                        photo: highQualityPhoto,
                        highResPhoto: highQualityPhoto
                    })
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.success) {
                    throw new Error(data.error || "Could not upload photo to server.");
                }

                const savedPhoto = data.photo || highQualityPhoto;
                renderStudentPhoto(savedPhoto);

                const enrollmentKey = String((currentStudent && currentStudent.enrollment_id) || "").trim().toUpperCase();
                if (currentStudent) {
                    currentStudent.photo = savedPhoto;
                    if (data.driveFileUrl) currentStudent.drive_photo_url = data.driveFileUrl;
                    if (enrollmentKey) {
                        localStorage.setItem(`oav_student_photo_${enrollmentKey}`, savedPhoto);
                    }
                    syncStudentLocalStorage();
                }

                if (data.driveUploaded) {
                    alert("✅ Photo uploaded to your ID Card and backed up to Google Drive successfully!");
                } else {
                    alert("✅ Photo uploaded and saved to your ID Card successfully!");
                }
            } catch (err) {
                console.error("Photo upload error:", err);
                alert("Failed to upload photo: " + (err.message || "Please try another image."));
            } finally {
                photoInput.value = "";
                if (photoLabel) {
                    photoLabel.style.pointerEvents = "";
                    photoLabel.style.opacity = "";
                    photoLabel.innerHTML = origLabelHtml;
                }
            }
        });
    }

    // Logout
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
            stopSessionHeartbeat();
            const cleanId = String((currentStudent && currentStudent.enrollment_id) || "").trim().toUpperCase();
            try {
                await fetch(`${API_BASE}/api/student/logout`, { method: "POST", credentials: "include" });
            } catch (e) { }
            try {
                localStorage.removeItem('oav_current_student');
                localStorage.removeItem('oav_student_session');
                localStorage.removeItem('oav_current_enrollment');
                if (cleanId) {
                    localStorage.removeItem(`oav_student_photo_${cleanId}`);
                    localStorage.removeItem(`oav_parent_contact_${cleanId}`);
                }
            } catch (_) { }
            window.location.replace("login.html?logout=true");
        });
    }

    // Digital ID Modal
    const idModal = document.getElementById("idCardModal");
    const viewIdBtn = document.getElementById("viewIdCardBtn");
    const closeIdBtn = document.getElementById("closeIdModalBtn");

    if (viewIdBtn && idModal) {
        viewIdBtn.addEventListener("click", () => {
            if (!currentStudent) return;
            const rollNo = getStudentRollNo(currentStudent);
            const rollEl = document.getElementById("idCardRollNo");
            if (rollEl) rollEl.textContent = rollNo;
            document.getElementById("idCardName").textContent = currentStudent.full_name;
            document.getElementById("idCardClass").textContent = `Class ${currentStudent.student_class}`;
            const gradeRowEl = document.getElementById("idCardGradeRow");
            if (gradeRowEl) gradeRowEl.textContent = `Class ${currentStudent.student_class} (${currentStudent.school_type || 'OAV'})`;
            document.getElementById("idCardId").textContent = currentStudent.enrollment_id;
            document.getElementById("idCardMobile").textContent = currentStudent.mobile;
            const idCardParentEl = document.getElementById("idCardParentMobile");
            if (idCardParentEl) {
                const pMob = normalizeIndianMobile(currentStudent.parent_mobile);
                idCardParentEl.textContent = pMob ? `+91 ${pMob}` : "Not Added";
            }
            document.getElementById("idCardDistrict").textContent = currentStudent.city;
            document.getElementById("idCardSchool").textContent = currentStudent.school || "State / Private School";
            const safeCardPhoto = currentStudent.drive_photo_url || currentStudent.photo || "";
            renderStudentPhoto(safeCardPhoto);
            idModal.classList.add("active");
        });
    }

    if (closeIdBtn && idModal) {
        closeIdBtn.addEventListener("click", () => idModal.classList.remove("active"));
        idModal.addEventListener("click", (e) => {
            if (e.target === idModal) idModal.classList.remove("active");
        });
    }

    // Download / Print Receipt
    const receiptBtn = document.getElementById("downloadReceiptBtn");
    if (receiptBtn) {
        receiptBtn.addEventListener("click", printFeeReceipt);
    }
}

function printFeeReceipt() {
    if (!currentStudent) return;
    const payment = currentPayments[0] || {};
    const win = window.open("", "_blank");
    if (!win) {
        alert("Please allow pop-ups in your browser to print or download your fee receipt.");
        return;
    }
    win.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Official Fee Receipt - ${escapeHtml(currentStudent.enrollment_id)}</title>
            <style>
                body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 40px; color: #0f172a; max-width: 650px; margin: 0 auto; }
                .receipt-box { border: 2px solid #cbd5e1; border-radius: 12px; padding: 30px; }
                .header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 20px; margin-bottom: 24px; }
                .header h1 { margin: 0 0 6px; color: #1e3a8a; font-size: 24px; }
                .row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 15px; }
                .stamp { text-align: center; margin-top: 30px; font-weight: bold; color: #166534; background: #dcfce7; padding: 10px; border-radius: 8px; }
            </style>
        </head>
        <body>
            <div class="receipt-box">
                <div class="header">
                    <h1>OAV MANTRA CLASSES</h1>
                    <p style="margin:0; color:#64748b;">Quality Education for Academic Excellence · Odisha</p>
                    <h3 style="margin:12px 0 0; color:#2563eb;">OFFICIAL REGISTRATION FEE RECEIPT</h3>
                </div>
                <div class="row"><strong>Roll Number:</strong> <span style="font-weight:bold; color:#2563eb; font-family:monospace; font-size:16px;">${escapeHtml(getStudentRollNo(currentStudent))}</span></div>
                <div class="row"><strong>Enrollment ID:</strong> <span>${escapeHtml(currentStudent.enrollment_id)}</span></div>
                <div class="row"><strong>Student Name:</strong> <span>${escapeHtml(currentStudent.full_name)}</span></div>
                <div class="row"><strong>Academic Grade:</strong> <span>Class ${escapeHtml(currentStudent.student_class)}</span></div>
                <div class="row"><strong>District & School:</strong> <span>${escapeHtml(currentStudent.city)} · ${escapeHtml(currentStudent.school || 'N/A')}</span></div>
                <div class="row"><strong>Mobile Number:</strong> <span>${escapeHtml(currentStudent.mobile)}</span></div>
                <div class="row"><strong>Transaction / UTR:</strong> <span>${escapeHtml(payment.transaction_id || 'VERIFIED')}</span></div>
                <div class="row"><strong>Payment Date:</strong> <span>${escapeHtml(payment.payment_date || new Date().toISOString().slice(0, 10))}</span></div>
                <div class="row" style="font-size: 18px; font-weight: bold; color: #1e3a8a;"><strong>Amount Paid:</strong> <span>₹${escapeHtml(payment.amount || 500)}</span></div>
                <div class="stamp">✓ OFFICIAL PAYMENT CONFIRMED · ADMISSION VALID FOR 2026-2027 SESSION</div>
            </div>
            <script>window.onload = function() { window.print(); };</script>
        </body>
        </html>
    `);
    win.document.close();
}
