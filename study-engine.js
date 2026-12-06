/**
 * OAV Mantra Classes - Universal Study Portal Engine
 * Powers interactive video learning, lesson progress syncing,
 * interactive MCQ quizzes, and printable notes for Classes VI - X.
 */

"use strict";

const API_BASE = (function () {
    if (window.location.protocol === 'file:') return 'http://localhost:3000';
    if (window.location.hostname === 'localhost' && window.location.port && window.location.port !== '3000') return 'http://localhost:3000';
    if (window.location.hostname === '127.0.0.1' && window.location.port && window.location.port !== '3000') return 'http://127.0.0.1:3000';
    return '';
})();

window.studyEngine = (function () {
    let currentGrade = 'VI';
    let currentStudent = null;
    let completedLessonIds = new Set();
    let classLessons = [];
    let searchQuery = '';

    function renderSkeletonLoaders() {
        const vGrid = document.querySelector('.video-grid');
        const mGrid = document.querySelector('.materials-grid');
        const skeletonHtml = (count) => Array(count).fill(0).map(() => `
            <div class="skeleton-card">
                <div class="skeleton-thumb"></div>
                <div class="skeleton-body">
                    <div class="skeleton-line pill"></div>
                    <div class="skeleton-line title"></div>
                    <div class="skeleton-line" style="width:90%;"></div>
                    <div class="skeleton-line btn"></div>
                </div>
            </div>
        `).join('');

        if (vGrid && (!classLessons || classLessons.length === 0)) {
            vGrid.innerHTML = skeletonHtml(3);
        }
        if (mGrid && (!classNotes || classNotes.length === 0)) {
            mGrid.innerHTML = skeletonHtml(3);
        }
    }

    const escapeHtml = text => String(text || '').replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    })[char]);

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


    // Question banks for Grade Quizzes
    const quizBanks = {
        'VI': [
            {
                q: "What is the smallest natural number?",
                options: ["0", "1", "2", "-1"],
                ans: 1,
                exp: "Natural numbers are counting numbers beginning from 1 (1, 2, 3, ...). Zero is a whole number."
            },
            {
                q: "Which of the following is rich in Vitamin C?",
                options: ["Rice", "Lemon / Citrus Fruits", "Butter", "Egg Yolk"],
                ans: 1,
                exp: "Citrus fruits like lemons, oranges, and amla are rich sources of Vitamin C."
            },
            {
                q: "What is the capital of Odisha?",
                options: ["Cuttack", "Bhubaneswar", "Puri", "Sambalpur"],
                ans: 1,
                exp: "Bhubaneswar is the capital city of Odisha, known as the Temple City of India."
            }
        ],
        'VII': [
            {
                q: "What is the product of (-5) and (-4)?",
                options: ["-20", "20", "-9", "1"],
                ans: 1,
                exp: "The product of two negative numbers is always positive: (-5) × (-4) = +20."
            },
            {
                q: "Which organelle is known as the kitchen of the plant cell?",
                options: ["Mitochondria", "Chloroplast", "Nucleus", "Ribosome"],
                ans: 1,
                exp: "Chloroplasts contain chlorophyll where photosynthesis occurs, synthesizing food for plants."
            },
            {
                q: "Who was the founder of the Mughal Empire in India?",
                options: ["Akbar", "Babur", "Humayun", "Shah Jahan"],
                ans: 1,
                exp: "Babur founded the Mughal Empire in 1526 after winning the First Battle of Panipat."
            }
        ],
        'VIII': [
            {
                q: "Which property is shown by: a + b = b + a?",
                options: ["Associative", "Commutative", "Distributive", "Closure"],
                ans: 1,
                exp: "Commutative property of addition states that the order of addends does not affect the sum."
            },
            {
                q: "Which crop is sown in the rainy season (Kharif)?",
                options: ["Wheat", "Paddy (Rice)", "Gram", "Mustard"],
                ans: 1,
                exp: "Paddy, maize, and soyabean are Kharif crops sown during the monsoon season."
            },
            {
                q: "What is the minimum age to vote in elections in India?",
                options: ["16", "18", "21", "25"],
                ans: 1,
                exp: "Universal adult suffrage in India grants voting rights to all citizens aged 18 and above."
            }
        ],
        'IX': [
            {
                q: "What is the SI unit of acceleration?",
                options: ["m/s", "m/s²", "km/h", "Newton"],
                ans: 1,
                exp: "Acceleration is rate of change of velocity with time: (m/s) / s = m/s²."
            },
            {
                q: "Which state of matter has a fixed volume but no fixed shape?",
                options: ["Solid", "Liquid", "Gas", "Plasma"],
                ans: 1,
                exp: "Liquids take the shape of the container they are in while maintaining a definite volume."
            },
            {
                q: "When did the French Revolution begin with the storming of the Bastille?",
                options: ["1776", "1789", "1799", "1815"],
                ans: 1,
                exp: "The storming of the Bastille took place on 14 July 1789, sparking the French Revolution."
            }
        ],
        'X': [
            {
                q: "According to Euclid's division lemma, a = bq + r, what is the range of r?",
                options: ["0 ≤ r < b", "0 < r ≤ b", "r > b", "r = 0 only"],
                ans: 0,
                exp: "The remainder r must satisfy 0 ≤ r < b."
            },
            {
                q: "What type of reaction is: 2H₂ + O₂ → 2H₂O?",
                options: ["Decomposition", "Combination", "Displacement", "Double Displacement"],
                ans: 1,
                exp: "Two reactants combine to form a single product, so it is a Combination reaction."
            },
            {
                q: "Who was proclaimed the first King of united Italy in 1861?",
                options: ["Giuseppe Garibaldi", "Victor Emmanuel II", "Count Cavour", "Mazzini"],
                ans: 1,
                exp: "Victor Emmanuel II was proclaimed King of unified Italy in 1861."
            }
        ]
    };

    let classNotes = [];

    async function init(grade) {
        currentGrade = grade;
        try { renderSkeletonLoaders(); } catch (e) { }

        let isAuthorized = false;
        try {
            isAuthorized = await verifyAuth();
        } catch (e) {
            console.warn("verifyAuth notice:", e);
            isAuthorized = false;
        }

        if (!isAuthorized) {
            const sGrid = document.querySelector('.subjects-grid');
            if (sGrid) sGrid.innerHTML = '<p style="color:#64748b; text-align:center; grid-column:1 / -1;">Log in with your verified student ID to explore subject filters.</p>';
            const liveSection = document.getElementById('live');
            if (liveSection) {
                const schedGrid = liveSection.querySelector('.schedule-grid');
                if (schedGrid) schedGrid.innerHTML = '<p style="opacity:0.9; text-align:center; grid-column:1 / -1;">Sign in to view scheduled live classes.</p>';
            }
            try { setupMobileMenu(); } catch (e) { console.error("setupMobileMenu err:", e); }
            try { setupMobileBottomNav(); } catch (e) { console.error("setupMobileBottomNav err:", e); }
            return;
        }

        try {
            await Promise.all([loadLessons(), loadProgress(), loadNotes()]);
        } catch (e) {
            console.warn("loadData notice:", e);
        }

        try { renderLessons(); } catch (e) { console.error("renderLessons err:", e); }
        try { renderNotes(); } catch (e) { console.error("renderNotes err:", e); }
        try { renderSubjects(); } catch (e) { console.error("renderSubjects err:", e); }
        try { renderSubjectCapsules(); } catch (e) { console.error("renderSubjectCapsules err:", e); }
        try { renderContentSwitcher(); } catch (e) { console.error("renderContentSwitcher err:", e); }
        try { renderLiveSchedule(); } catch (e) { console.error("renderLiveSchedule err:", e); }
        try { setupModals(); } catch (e) { console.error("setupModals err:", e); }
        try { setupQuiz(); } catch (e) { console.error("setupQuiz err:", e); }
        try { setupNotesDownloader(); } catch (e) { console.error("setupNotesDownloader err:", e); }
        try { setupMobileMenu(); } catch (e) { console.error("setupMobileMenu err:", e); }
        try { setupMobileBottomNav(); } catch (e) { console.error("setupMobileBottomNav err:", e); }
        try { enhanceHeroSection(); } catch (e) { console.error("enhanceHeroSection err:", e); }
        try { setupAdminPreviewBanner(); } catch (e) { console.error("setupAdminPreviewBanner err:", e); }
    }

    let cachedAdminSession = null;

    function safeHttpUrl(rawUrl) {
        const val = String(rawUrl || "").trim();
        if (!val) return "";
        if (/^(https?:\/\/|\/)/i.test(val)) return val;
        return "";
    }

    async function checkAdminSession() {
        if (cachedAdminSession !== null) return cachedAdminSession;
        try {
            const res = await fetch(`${API_BASE}/api/admin/session`, {
                credentials: "include"
            });
            if (res.ok) {
                const data = await res.json().catch(() => ({}));
                cachedAdminSession = Boolean(data && data.authenticated);
                return cachedAdminSession;
            }
        } catch (e) {
            console.warn("Admin session check failed:", e);
        }
        cachedAdminSession = false;
        return false;
    }

    function isDeviceAdminUnlocked() {
        return cachedAdminSession === true;
    }

    function setupAdminPreviewBanner() {
        // STRICT DEVICE CHECK: ONLY show on the specific device where the admin panel has been unlocked!
        if (!isDeviceAdminUnlocked() || document.getElementById('adminFloatingPreviewBar')) return;

        const banner = document.createElement('div');
        banner.id = 'adminFloatingPreviewBar';
        banner.style.cssText = 'position:sticky; top:0; left:0; right:0; width:100%; z-index:99999; background:#091a38; color:#ffffff; padding:8px 16px; font-size:0.82rem; font-weight:700; display:flex; align-items:center; justify-content:space-between; border-bottom:2px solid #3b82f6; box-shadow:0 4px 14px rgba(0,0,0,0.35); flex-wrap:wrap; gap:8px; box-sizing:border-box;';
        banner.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span style="background:#dc2626; color:#fff; font-size:0.72rem; padding:3px 8px; border-radius:4px; font-weight:800; letter-spacing:0.5px;">
                    <i class="fas fa-shield-alt"></i> ADMIN INSPECTOR
                </span>
                <span style="color:#ffffff;">Inspecting Class ${escapeHtml(currentGrade)} Study Page</span>
                <span style="color:#94a3b8; font-size:0.76rem;">(Visible only on this device because Admin Panel is unlocked)</span>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span style="color:#93c5fd; font-size:0.78rem;">Inspect Other Class:</span>
                <a href="study-VI.html" style="color:${currentGrade === 'VI' ? '#ffffff' : '#94a3b8'}; text-decoration:none; padding:3px 8px; border-radius:4px; font-weight:700; background:${currentGrade === 'VI' ? '#2563eb' : 'rgba(255,255,255,0.1)'};">VI</a>
                <a href="study-VII.html" style="color:${currentGrade === 'VII' ? '#ffffff' : '#94a3b8'}; text-decoration:none; padding:3px 8px; border-radius:4px; font-weight:700; background:${currentGrade === 'VII' ? '#059669' : 'rgba(255,255,255,0.1)'};">VII</a>
                <a href="study-VIII.html" style="color:${currentGrade === 'VIII' ? '#ffffff' : '#94a3b8'}; text-decoration:none; padding:3px 8px; border-radius:4px; font-weight:700; background:${currentGrade === 'VIII' ? '#7c3aed' : 'rgba(255,255,255,0.1)'};">VIII</a>
                <a href="study-IX.html" style="color:${currentGrade === 'IX' ? '#ffffff' : '#94a3b8'}; text-decoration:none; padding:3px 8px; border-radius:4px; font-weight:700; background:${currentGrade === 'IX' ? '#ea580c' : 'rgba(255,255,255,0.1)'};">IX</a>
                <a href="study-X.html" style="color:${currentGrade === 'X' ? '#ffffff' : '#94a3b8'}; text-decoration:none; padding:3px 8px; border-radius:4px; font-weight:700; background:${currentGrade === 'X' ? '#dc2626' : 'rgba(255,255,255,0.1)'};">X</a>
                <a href="admin.html" style="margin-left:8px; background:#f8fafc; color:#0f172a; text-decoration:none; padding:4px 12px; border-radius:6px; font-size:0.78rem; font-weight:700; display:inline-flex; align-items:center; gap:5px; border:1px solid #cbd5e1;">
                    <i class="fas fa-arrow-left"></i> Return to Admin Panel
                </a>
            </div>
        `;
        document.body.prepend(banner);
    }

    function setupMobileMenu() {
        const menuBtn = document.getElementById('mobileMenuBtn');
        const navLinks = document.getElementById('navLinks');
        if (menuBtn && navLinks) {
            menuBtn.addEventListener('click', () => {
                const isActive = navLinks.classList.toggle('active');
                const icon = menuBtn.querySelector('i');
                if (icon) {
                    icon.className = isActive ? 'fas fa-times' : 'fas fa-bars';
                }
            });
            navLinks.querySelectorAll('a').forEach(l => {
                l.addEventListener('click', () => {
                    navLinks.classList.remove('active');
                    const icon = menuBtn.querySelector('i');
                    if (icon) icon.className = 'fas fa-bars';
                });
            });
        }
    }

    function setupMobileBottomNav() {
        if (document.querySelector('.study-mobile-nav')) return;
        const nav = document.createElement('nav');
        nav.className = 'study-mobile-nav';
        nav.setAttribute('aria-label', 'Mobile Quick Navigation');
        nav.innerHTML = `
            <a href="#videos" class="study-mobile-nav-item" id="mobile-nav-videos">
                <i class="fas fa-play-circle"></i>
                <span>Videos</span>
            </a>
            <a href="#materials" class="study-mobile-nav-item" id="mobile-nav-notes">
                <i class="fas fa-file-alt"></i>
                <span>Notes</span>
            </a>
            <a href="#quiz" class="study-mobile-nav-item" id="mobile-nav-quiz">
                <i class="fas fa-award"></i>
                <span>Quiz</span>
            </a>
            <a href="#subjects" class="study-mobile-nav-item" id="mobile-nav-subjects">
                <i class="fas fa-shapes"></i>
                <span>Subjects</span>
            </a>
            <a href="dashboard.html" class="study-mobile-nav-item">
                <i class="fas fa-user-graduate"></i>
                <span>Dashboard</span>
            </a>
        `;
        document.body.appendChild(nav);

        // Highlight active section on scroll
        const sections = [
            { el: document.getElementById('videos'), nav: nav.querySelector('#mobile-nav-videos') },
            { el: document.getElementById('materials'), nav: nav.querySelector('#mobile-nav-notes') },
            { el: document.getElementById('quiz'), nav: nav.querySelector('#mobile-nav-quiz') },
            { el: document.getElementById('subjects'), nav: nav.querySelector('#mobile-nav-subjects') }
        ];

        window.addEventListener('scroll', () => {
            const scrollPos = window.scrollY + 180;
            sections.forEach(s => {
                if (s.el && s.nav) {
                    const top = s.el.offsetTop;
                    const height = s.el.offsetHeight;
                    if (scrollPos >= top && scrollPos < top + height) {
                        s.nav.classList.add('active');
                    } else {
                        s.nav.classList.remove('active');
                    }
                }
            });
        }, { passive: true });
    }

    function enhanceHeroSection() {
        const heroContainer = document.querySelector('.hero .container');
        if (!heroContainer) return;

        // Ensure any class switcher is completely removed (students access only their enrolled class)
        const existingSwitcher = heroContainer.querySelector('.hero-class-switcher');
        if (existingSwitcher) existingSwitcher.remove();

        // 2. Interactive Search Bar (Add after Hero p if not exists)
        if (!heroContainer.querySelector('.hero-search-wrapper')) {
            const searchWrap = document.createElement('div');
            searchWrap.className = 'hero-search-wrapper';
            searchWrap.innerHTML = `
                <div class="hero-search-inner">
                    <i class="fas fa-search hero-search-icon"></i>
                    <input type="text" id="studySearchInput" class="hero-search-input" placeholder="Search chapters, topics, formulas, or subjects..." aria-label="Search study materials and videos" autocomplete="off" value="${escapeHtml(searchQuery)}">
                    <button type="button" id="studySearchClear" class="hero-search-clear" title="Clear Search" aria-label="Clear Search">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `;

            const pElem = heroContainer.querySelector('p');
            if (pElem) {
                pElem.parentNode.insertBefore(searchWrap, pElem.nextSibling);
            } else {
                heroContainer.appendChild(searchWrap);
            }

            const input = searchWrap.querySelector('#studySearchInput');
            const clearBtn = searchWrap.querySelector('#studySearchClear');

            if (input && clearBtn) {
                input.addEventListener('input', (e) => {
                    searchQuery = (e.target.value || '').trim().toLowerCase();
                    clearBtn.style.display = searchQuery ? 'inline-flex' : 'none';
                    renderLessons();
                    renderNotes();
                });

                clearBtn.addEventListener('click', () => {
                    input.value = '';
                    searchQuery = '';
                    clearBtn.style.display = 'none';
                    renderLessons();
                    renderNotes();
                    input.focus();
                });
            }
        }

        // 3. Dynamic Student Learning Progress Card
        const existingProgress = heroContainer.querySelector('.hero-progress-card');
        if (existingProgress) existingProgress.remove();

        const totalRecorded = classLessons.filter(l => l.lesson_type !== 'live').length;
        const doneCount = classLessons.filter(l => l.lesson_type !== 'live' && completedLessonIds.has(l.id)).length;
        const progressPct = totalRecorded > 0 ? Math.min(100, Math.round((doneCount / totalRecorded) * 100)) : 0;

        const progressCard = document.createElement('div');
        progressCard.className = 'hero-progress-card';
        progressCard.innerHTML = `
            <div class="hero-progress-header">
                <span class="hero-progress-label">
                    <i class="fas fa-chart-line" style="color:#34d399;"></i> Class ${currentGrade} Syllabus Tracker
                </span>
                <span class="hero-progress-pct">${progressPct}% Completed</span>
            </div>
            <div class="hero-progress-track">
                <div class="hero-progress-fill" style="width: ${progressPct}%;"></div>
            </div>
            <div class="hero-progress-subtext">
                <span><i class="fas fa-check-circle" style="color:#34d399;"></i> ${doneCount} of ${totalRecorded} Lessons Mastered</span>
                <span>${totalRecorded - doneCount > 0 ? `${totalRecorded - doneCount} remaining` : 'All lessons complete! 🌟'}</span>
            </div>
        `;
        heroContainer.appendChild(progressCard);

        // 4. Quick Action Chips
        const existingChips = heroContainer.querySelector('.hero-quick-chips');
        if (existingChips) existingChips.remove();

        const vCount = totalRecorded;
        const nCount = classNotes.length;
        const liveCount = classLessons.filter(l => l.lesson_type === 'live').length;

        const chipsDiv = document.createElement('div');
        chipsDiv.className = 'hero-quick-chips';
        chipsDiv.innerHTML = `
            <a href="dashboard.html" class="hero-chip" style="background:rgba(37,99,235,0.85) !important; border-color:#60a5fa !important;">
                <i class="fas fa-user-graduate"></i> Student Dashboard
            </a>
            <a href="#videos" class="hero-chip">
                <i class="fas fa-play-circle"></i> ${vCount} Video Lessons
            </a>
            <a href="#materials" class="hero-chip">
                <i class="fas fa-file-alt"></i> ${nCount} Study Notes
            </a>
            <a href="#quiz" class="hero-chip">
                <i class="fas fa-award"></i> Chapter Quiz
            </a>
            <a href="#subjects" class="hero-chip">
                <i class="fas fa-shapes"></i> 8 Subjects
            </a>
            ${liveCount > 0 ? `
                <a href="#live" class="hero-chip" style="background:#dc2626 !important; border-color:#ef4444 !important;">
                    <i class="fas fa-broadcast-tower"></i> Live Now
                </a>
            ` : ''}
        `;
        heroContainer.appendChild(chipsDiv);
    }

    function clearSearch() {
        searchQuery = '';
        const input = document.getElementById('studySearchInput');
        const clearBtn = document.getElementById('studySearchClear');
        if (input) input.value = '';
        if (clearBtn) clearBtn.style.display = 'none';
        renderLessons();
        renderNotes();
    }

    async function verifyAuth() {
        // STRICT DEVICE CHECK: Inspection / preview is ONLY active on the device where Admin Panel is unlocked
        const isAdminUnlocked = await checkAdminSession();

        try {
            const res = await fetch(`${API_BASE}/api/student/me`, { credentials: "include" });
            if (res.ok) {
                const data = await res.json().catch(() => null);
                if (data && data.authenticated && data.student && (data.student.status === 'active' || data.student.status === 'verified')) {
                    currentStudent = data.student;
                }
            } else {
                try {
                    localStorage.removeItem('oav_current_student');
                    localStorage.removeItem('oav_student_session');
                } catch (_) { }
            }
        } catch (e) { }

        const authSlot = document.getElementById('authNavSlot');
        const userPill = document.getElementById('userPill');

        if (currentStudent) {
            if (!isAdminUnlocked) {
                const sMob = String(currentStudent.mobile || "").replace(/\D/g, "").slice(-10);
                const cleanEnrId = String(currentStudent.enrollment_id || "").trim().toUpperCase();
                const normMob = (val) => {
                    let d = String(val || "").replace(/\D/g, "");
                    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
                    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
                    return /^[6-9]\d{9}$/.test(d) ? d : "";
                };
                let cleanParentMob = normMob(currentStudent.parent_mobile);
                if (!cleanParentMob || cleanParentMob === sMob) {
                    try {
                        const savedParent = cleanEnrId ? JSON.parse(localStorage.getItem(`oav_parent_contact_${cleanEnrId}`) || "null") : null;
                        const localCur = JSON.parse(localStorage.getItem("oav_current_student") || "null");
                        const fromCur = localCur && String(localCur.enrollment_id || "").trim().toUpperCase() === cleanEnrId ? localCur.parent_mobile : "";
                        const fallbackMob = normMob(savedParent && savedParent.parent_mobile) || normMob(fromCur);
                        if (fallbackMob && fallbackMob !== sMob) {
                            cleanParentMob = fallbackMob;
                            currentStudent.parent_mobile = fallbackMob;
                        }
                    } catch (_) { }
                }
                const validParent = Boolean(cleanParentMob && cleanParentMob !== sMob);
                if (!validParent) {
                    if (!document.getElementById("studyParentGateLock")) {
                        const safeGrade = String(currentStudent.student_class || currentGrade || "")
                            .replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[m]));
                        const lockOverlay = document.createElement("div");
                        lockOverlay.id = "studyParentGateLock";
                        lockOverlay.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.92);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;";
                        lockOverlay.innerHTML = `
                            <div style="width:100%;max-width:460px;background:#ffffff;border-radius:18px;padding:28px 22px;text-align:center;box-shadow:0 24px 50px rgba(0,0,0,0.35);font-family:inherit;box-sizing:border-box;">
                                <div style="width:62px;height:62px;margin:0 auto 14px;border-radius:50%;background:#fef3c7;color:#d97706;display:flex;align-items:center;justify-content:center;font-size:1.75rem;">
                                    <i class="fas fa-user-shield"></i>
                                </div>
                                <h2 style="margin:0 0 8px;color:#0f172a;font-size:1.3rem;">Parent Number Required</h2>
                                <p style="margin:0 0 20px;color:#475569;font-size:0.95rem;line-height:1.55;">
                                    To unlock Class ${safeGrade} classes and automated attendance alerts, please add your parent/guardian mobile number on your Student Dashboard.
                                </p>
                                <a href="dashboard.html?require_parent=1" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:46px;padding:12px 18px;background:#1d4ed8;color:#ffffff;font-weight:700;border-radius:12px;text-decoration:none;font-size:0.98rem;box-sizing:border-box;">
                                    <i class="fas fa-arrow-right"></i> Go to Dashboard &amp; Add Parent No.
                                </a>
                            </div>
                        `;
                        document.body.appendChild(lockOverlay);
                    }
                    setTimeout(() => { window.location.replace("dashboard.html?require_parent=1"); }, 1200);
                    return false;
                }
            }
            // Enforce single-class access: paid student only accesses their registered class unless device is unlocked by administrator
            if (currentStudent.student_class && !isAdminUnlocked) {
                const enrolledClass = String(currentStudent.student_class).toUpperCase().replace(/CLASS/i, '').trim();
                const classNormalMap = { "6": "VI", "7": "VII", "8": "VIII", "9": "IX", "10": "X", "VI": "VI", "VII": "VII", "VIII": "VIII", "IX": "IX", "X": "X" };
                const myClass = classNormalMap[enrolledClass] || enrolledClass;
                const targetClass = classNormalMap[currentGrade] || currentGrade;

                if (myClass && targetClass && myClass !== targetClass) {
                    const classPageMap = {
                        "VI": "study-VI.html",
                        "VII": "study-VII.html",
                        "VIII": "study-VIII.html",
                        "IX": "study-IX.html",
                        "X": "study-X.html"
                    };
                    const targetPage = classPageMap[myClass] || `study-${myClass}.html`;
                    alert(`Access Restricted: Your registered enrollment is for Class ${myClass}. Redirecting to your Class ${myClass} study portal.`);
                    window.location.replace(targetPage);
                    return false;
                }
            }

            const studentHtml = `
                <div style="display:flex; align-items:center; gap:8px;">
                    <a href="dashboard.html" style="color:#2563eb; font-weight:700; font-size:0.85rem; text-decoration:none; display:inline-flex; align-items:center; gap:6px; background:#eff6ff; padding:6px 12px; border-radius:20px; border:1px solid #bfdbfe;">
                        <i class="fas fa-user-graduate"></i> My Dashboard (${escapeHtml(currentStudent.full_name.split(' ')[0])})
                    </a>
                </div>
            `;
            if (authSlot) authSlot.innerHTML = studentHtml;
            if (userPill) userPill.innerHTML = "";
        } else if (isAdminUnlocked) {
            const previewHtml = `
                <span style="background:#fef3c7; color:#92400e; font-size:0.8rem; font-weight:700; padding:4px 10px; border-radius:12px; display:inline-flex; align-items:center; gap:5px; border:1px solid #fcd34d;">
                    <i class="fas fa-shield-alt"></i> Admin Inspector
                </span>
            `;
            if (authSlot) authSlot.innerHTML = previewHtml;
            if (userPill) userPill.innerHTML = "";
        } else {
            const guestHtml = `
                <div style="display:flex; align-items:center; gap:8px;">
                    <a href="login.html" style="color:#2563eb; font-weight:700; font-size:0.85rem; text-decoration:none; display:inline-flex; align-items:center; gap:6px; background:#eff6ff; padding:6px 12px; border-radius:20px; border:1px solid #bfdbfe;">
                        <i class="fas fa-sign-in-alt"></i> Student Login
                    </a>
                </div>
            `;
            if (authSlot) authSlot.innerHTML = guestHtml;
            if (userPill) userPill.innerHTML = "";

            const lockCardHtml = `
                <div style="grid-column: 1 / -1; width: 100%; box-sizing: border-box;">
                    <div class="empty-state-box" style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; padding:36px 24px; text-align:center; max-width:640px; margin:12px auto;">
                        <div class="empty-state-icon" style="background:#fef2f2; color:#dc2626; margin:0 auto 14px;">
                            <i class="fas fa-lock"></i>
                        </div>
                        <h3 style="margin:0 0 8px; color:#0f172a; font-size:1.25rem;">Class ${escapeHtml(currentGrade)} Study Portal Locked</h3>
                        <p style="margin:0 0 20px; color:#475569; font-size:0.95rem; line-height:1.5;">
                            Video lectures, chapter notes, live classes, and quizzes are reserved for verified students. Please sign in with your verified Enrollment ID or enroll to unlock Class ${escapeHtml(currentGrade)}.
                        </p>
                        <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap;">
                            <a href="login.html" class="watch-btn" style="text-decoration:none; padding:10px 22px; display:inline-flex; align-items:center; gap:8px;">
                                <i class="fas fa-sign-in-alt"></i> Student Login
                            </a>
                            <a href="index.html#enrollmentSection" class="watch-btn watch-btn-enroll" style="background:linear-gradient(135deg, #10b981, #059669) !important; text-decoration:none; padding:10px 22px; display:inline-flex; align-items:center; gap:8px;">
                                <i class="fas fa-user-plus"></i> Enroll Now
                            </a>
                        </div>
                    </div>
                </div>
            `;
            const vGrid = document.querySelector('.video-grid');
            const mGrid = document.querySelector('.materials-grid');
            if (vGrid) vGrid.innerHTML = lockCardHtml;
            if (mGrid) mGrid.innerHTML = '';
            return false;
        }

        return true;
    }

    async function loadLessons() {
        try {
            if (window.OAV_SUPABASE) {
                classLessons = await window.OAV_SUPABASE.getLessons(currentGrade);
            } else {
                const res = await fetch(`${API_BASE}/api/lessons?class=${encodeURIComponent(currentGrade)}`, { credentials: "include" });
                if (res.ok) {
                    const data = await res.json();
                    classLessons = Array.isArray(data) ? data : (data.lessons || []);
                }
            }
        } catch (e) {
            console.warn('Could not load lessons from server:', e.message);
            classLessons = [];
        }
    }

    async function loadNotes() {
        try {
            if (window.OAV_SUPABASE) {
                classNotes = await window.OAV_SUPABASE.getStudyNotes(currentGrade);
            } else {
                const res = await fetch(`${API_BASE}/api/notes?class=${encodeURIComponent(currentGrade)}`, { credentials: "include" });
                if (res.ok) {
                    const data = await res.json();
                    classNotes = Array.isArray(data) ? data : (data.notes || []);
                }
            }
        } catch (e) {
            console.warn('Could not load notes from server:', e.message);
            classNotes = [];
        }
    }

    async function loadProgress() {
        try {
            const res = await fetch(`${API_BASE}/api/progress`, { credentials: "include" });
            if (res.ok) {
                const data = await res.json();
                completedLessonIds = new Set(data.completed_lesson_ids || []);
            }
        } catch (e) {
            completedLessonIds = new Set();
        }
    }

    let activeSubject = 'All';

    const allSubjectList = [
        {
            name: "Mathematics",
            icon: "fa-calculator",
            color: "#2563eb",
            bgGradient: "linear-gradient(135deg, #dbeafe 0%, #eff6ff 100%)",
            borderTint: "#bfdbfe"
        },
        {
            name: "Science",
            icon: "fa-flask",
            color: "#059669",
            bgGradient: "linear-gradient(135deg, #d1fae5 0%, #ecfdf5 100%)",
            borderTint: "#a7f3d0"
        },
        {
            name: "English",
            icon: "fa-book-open",
            color: "#7c3aed",
            bgGradient: "linear-gradient(135deg, #ede9fe 0%, #f5f3ff 100%)",
            borderTint: "#ddd6fe"
        },
        {
            name: "Social Studies",
            icon: "fa-globe-americas",
            color: "#d97706",
            bgGradient: "linear-gradient(135deg, #fef3c7 0%, #fffbeb 100%)",
            borderTint: "#fde68a"
        },
        {
            name: "Odia",
            icon: "fa-feather-alt",
            color: "#e11d48",
            bgGradient: "linear-gradient(135deg, #ffe4e6 0%, #fff1f2 100%)",
            borderTint: "#fecdd3"
        },
        {
            name: "Hindi",
            iconText: "अ",
            color: "#ea580c",
            bgGradient: "linear-gradient(135deg, #ffedd5 0%, #fff7ed 100%)",
            borderTint: "#fed7aa"
        },
        {
            name: "Sanskrit",
            icon: "fa-om",
            color: "#4f46e5",
            bgGradient: "linear-gradient(135deg, #e0e7ff 0%, #eef2ff 100%)",
            borderTint: "#c7d2fe"
        },
        {
            name: "ICT",
            icon: "fa-laptop-code",
            color: "#0891b2",
            bgGradient: "linear-gradient(135deg, #cffafe 0%, #ecfeff 100%)",
            borderTint: "#a5f3fc"
        }
    ];

    let activeContentTab = 'all'; // 'all' | 'videos' | 'materials' | 'quiz' | 'live'

    function setContentTab(tab, shouldScroll = false) {
        activeContentTab = tab;
        const sections = {
            videos: document.getElementById('videos'),
            materials: document.getElementById('materials'),
            quiz: document.getElementById('quiz'),
            subjects: document.getElementById('subjects'),
            live: document.getElementById('live')
        };

        if (tab === 'all') {
            Object.values(sections).forEach(s => { if (s) s.classList.remove('is-tab-hidden'); });
        } else {
            Object.keys(sections).forEach(key => {
                const s = sections[key];
                if (!s) return;
                if (key === tab) {
                    s.classList.remove('is-tab-hidden');
                } else {
                    s.classList.add('is-tab-hidden');
                }
            });
        }

        // Update active tab buttons
        document.querySelectorAll('.content-switcher-tab').forEach(btn => {
            const btnTab = btn.getAttribute('data-tab');
            if (btnTab === tab) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        if (shouldScroll) {
            const switcher = document.getElementById('studyContentSwitcher');
            if (switcher) {
                switcher.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    }

    function renderSubjectCapsules() {
        let container = document.getElementById('studySubjectCapsules');
        const mainContent = document.querySelector('.main-content');
        if (!mainContent) return;

        if (!container) {
            container = document.createElement('div');
            container.id = 'studySubjectCapsules';
            container.className = 'subject-capsules-wrapper';
            mainContent.prepend(container);
        }

        const totalItems = classLessons.filter(l => l.lesson_type !== 'live').length + classNotes.length;

        container.innerHTML = `
            <div class="subject-capsules-header">
                <span class="subject-capsules-title">
                    <i class="fas fa-shapes" style="color:var(--class-color, #2563eb);"></i> Filter by Academic Subject
                </span>
                ${activeSubject !== 'All' ? `
                    <button onclick="studyEngine.setSubjectFilter('All')" style="background:transparent; border:none; color:var(--class-color, #2563eb); font-size:0.8rem; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                        <i class="fas fa-undo"></i> Show All (${totalItems})
                    </button>
                ` : ''}
            </div>
            <div class="subject-capsules-track">
                <button class="subject-capsule-item ${activeSubject.toLowerCase() === 'all' ? 'active' : ''}" 
                        style="--capsule-color:var(--class-color, #2563eb); --capsule-glow:rgba(37,99,235,0.4);" 
                        onclick="studyEngine.setSubjectFilter('All')">
                    <div class="subject-capsule-icon"><i class="fas fa-star" style="color:#f59e0b;"></i></div>
                    <span class="subject-capsule-name">All Subjects</span>
                    <span class="subject-capsule-count">${totalItems}</span>
                </button>
                ${allSubjectList.map(sub => {
            const count = classLessons.filter(l => (l.subject || '').toLowerCase() === sub.name.toLowerCase()).length +
                classNotes.filter(n => (n.subject || '').toLowerCase() === sub.name.toLowerCase()).length;
            const isSel = activeSubject.toLowerCase() === sub.name.toLowerCase();
            return `
                        <button class="subject-capsule-item ${isSel ? 'active' : ''}" 
                                style="--capsule-color:${sub.color}; --capsule-bg:${sub.bgGradient}; --capsule-glow:${sub.color}66;" 
                                onclick="studyEngine.setSubjectFilter('${escapeHtml(sub.name)}')">
                            <div class="subject-capsule-icon">
                                ${sub.iconText ? `<span style="font-family:'Noto Sans Devanagari', 'Kohinoor Devanagari', 'Nirmala UI', sans-serif; font-weight:800; font-size:0.95rem;">${sub.iconText}</span>` : `<i class="fas ${sub.icon}"></i>`}
                            </div>
                            <span class="subject-capsule-name">${escapeHtml(sub.name)}</span>
                            <span class="subject-capsule-count">${count}</span>
                        </button>
                    `;
        }).join('')}
            </div>
        `;
    }

    function renderContentSwitcher() {
        let container = document.getElementById('studyContentSwitcher');
        const mainContent = document.querySelector('.main-content');
        if (!mainContent) return;

        if (!container) {
            container = document.createElement('div');
            container.id = 'studyContentSwitcher';
            container.className = 'study-content-switcher-bar';

            const capsules = document.getElementById('studySubjectCapsules');
            if (capsules && capsules.nextSibling) {
                mainContent.insertBefore(container, capsules.nextSibling);
            } else {
                mainContent.prepend(container);
            }
        }

        let filteredLessons = classLessons;
        let filteredNotes = classNotes;
        if (activeSubject !== 'All') {
            filteredLessons = filteredLessons.filter(l => (l.subject || '').toLowerCase() === activeSubject.toLowerCase());
            filteredNotes = filteredNotes.filter(n => (n.subject || '').toLowerCase() === activeSubject.toLowerCase());
        }

        const vCount = filteredLessons.filter(l => l.lesson_type !== 'live').length;
        const nCount = filteredNotes.length;
        const liveCount = classLessons.filter(l => l.lesson_type === 'live').length;

        container.innerHTML = `
            <button type="button" class="content-switcher-tab ${activeContentTab === 'all' ? 'active' : ''}" data-tab="all" onclick="studyEngine.setContentTab('all')">
                <i class="fas fa-layer-group"></i> <span>All Content</span>
            </button>
            <button type="button" class="content-switcher-tab ${activeContentTab === 'videos' ? 'active' : ''}" data-tab="videos" onclick="studyEngine.setContentTab('videos', true)">
                <i class="fas fa-play-circle"></i> <span>Videos</span>
                <span class="content-switcher-badge">${vCount}</span>
            </button>
            <button type="button" class="content-switcher-tab ${activeContentTab === 'materials' ? 'active' : ''}" data-tab="materials" onclick="studyEngine.setContentTab('materials', true)">
                <i class="fas fa-file-alt"></i> <span>Notes & PDFs</span>
                <span class="content-switcher-badge">${nCount}</span>
            </button>
            <button type="button" class="content-switcher-tab ${activeContentTab === 'quiz' ? 'active' : ''}" data-tab="quiz" onclick="studyEngine.setContentTab('quiz', true)">
                <i class="fas fa-award"></i> <span>Quiz</span>
            </button>
            ${liveCount > 0 ? `
                <button type="button" class="content-switcher-tab ${activeContentTab === 'live' ? 'active' : ''}" data-tab="live" onclick="studyEngine.setContentTab('live', true)" style="color:#dc2626;">
                    <i class="fas fa-broadcast-tower"></i> <span>Live</span>
                    <span class="content-switcher-badge" style="background:#fee2e2; color:#dc2626;">${liveCount}</span>
                </button>
            ` : ''}
        `;
    }

    function setSubjectFilter(subj) {
        activeSubject = subj;
        renderLessons();
        renderNotes();
        renderSubjects();
        renderSubjectCapsules();
        renderContentSwitcher();
    }

    function renderSubjectFilterBar(containerId) {
        const subjects = ['All', 'Science', 'Mathematics', 'English', 'Social Studies', 'Odia', 'Hindi', 'Sanskrit', 'ICT'];
        return `
            <div class="subject-filter-bar">
                ${subjects.map(s => `
                    <button class="subject-filter-btn ${activeSubject.toLowerCase() === s.toLowerCase() ? 'active' : ''}" onclick="studyEngine.setSubjectFilter('${s}')">
                        ${s === 'All' ? '<i class="fas fa-star" style="color:#f59e0b;"></i> All Subjects' : s}
                    </button>
                `).join('')}
            </div>
        `;
    }

    function renderSubjects() {
        const grid = document.querySelector('.subjects-grid');
        if (!grid) return;

        grid.innerHTML = allSubjectList.map(sub => {
            const vCount = classLessons.filter(l => (l.subject || '').toLowerCase() === sub.name.toLowerCase()).length;
            const nCount = classNotes.filter(n => (n.subject || '').toLowerCase() === sub.name.toLowerCase()).length;
            const isSelected = activeSubject.toLowerCase() === sub.name.toLowerCase();

            return `
                <div class="subject-card ${isSelected ? 'subject-active' : ''}" onclick="studyEngine.setSubjectFilter('${sub.name}')" role="button" tabindex="0" aria-label="${escapeHtml(sub.name)} - ${vCount} Videos, ${nCount} Notes">
                    <div class="subject-card-glow" style="background:${sub.color};"></div>
                    <div class="subject-icon-wrapper" style="background:${sub.bgGradient}; border-color:${sub.borderTint};">
                        ${sub.iconText
                    ? `<span class="subject-lang-glyph" style="color:${sub.color}; font-family:'Noto Sans Devanagari', 'Kohinoor Devanagari', 'Nirmala UI', 'Segoe UI', sans-serif; font-weight:800; font-size:1.85rem; line-height:1; display:inline-block;">${sub.iconText}</span>`
                    : `<i class="fas ${sub.icon}" style="color:${sub.color};"></i>`}
                    </div>
                    <div class="subject-details">
                        <h3 class="subject-title">${escapeHtml(sub.name)}</h3>
                        <div class="subject-count-pill">
                            <span><i class="fas fa-play-circle"></i> ${vCount} Videos</span>
                            <span class="dot-sep">•</span>
                            <span><i class="fas fa-file-alt"></i> ${nCount} Notes</span>
                        </div>
                        <div class="subject-action-btn ${isSelected ? 'active-badge' : ''}">
                            <span>${isSelected ? '✓ Filter Active' : 'Explore Subject →'}</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderLiveSchedule() {
        const liveSection = document.getElementById('live');
        if (!liveSection) return;

        const liveLessons = classLessons.filter(l => l.lesson_type === 'live');

        if (liveLessons.length > 0) {
            liveSection.innerHTML = `
                <h2 class="live-title"><i class="fas fa-broadcast-tower" style="color:#ef4444;"></i> Active Live Classes</h2>
                <p class="live-subtitle" style="opacity:0.88; margin-bottom:20px;">Join live interactive video sessions with your teachers.</p>
                <div class="schedule-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:16px;">
                    ${liveLessons.map(l => `
                        <div class="schedule-item" style="background:#ffffff; border:1.5px solid #fecdd3; border-radius:12px; padding:20px; text-align:left; box-shadow:0 4px 14px rgba(0,0,0,0.05);">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                                <span style="background:#dc2626; color:#fff; font-size:0.75rem; font-weight:800; padding:3px 8px; border-radius:4px;"><i class="fas fa-circle" style="font-size:0.5rem;"></i> LIVE NOW</span>
                                <strong style="color:#2563eb; font-size:0.9rem;">${escapeHtml(l.subject)}</strong>
                            </div>
                            <h3 style="margin:0 0 8px; font-size:1.1rem; color:#0f172a;">${escapeHtml(l.title)}</h3>
                            ${l.description ? `<p style="font-size:0.88rem; color:#64748b; margin-bottom:14px;">${escapeHtml(l.description)}</p>` : ''}
                            <button onclick="studyEngine.playLesson(${l.id})" style="background:#dc2626; color:#fff; border:none; padding:12px 20px; border-radius:8px; font-weight:700; cursor:pointer; font-size:0.95rem; width:100%; display:inline-flex; align-items:center; justify-content:center; gap:8px; box-shadow:0 4px 12px rgba(220,38,38,0.3);">
                                <i class="fas fa-video"></i> Enter Live Class Room
                            </button>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            liveSection.innerHTML = `
                <h2 class="live-title"><i class="fas fa-broadcast-tower"></i> Live Classes</h2>
                <div style="background:#ffffff; border:1.5px dashed #cbd5e1; border-radius:14px; padding:32px 20px; text-align:center; margin-top:16px;">
                    <div style="width:50px; height:50px; background:#eff6ff; color:#2563eb; border-radius:50%; display:flex; align-items:center; justify-content:center; margin:0 auto 12px; font-size:1.4rem;">
                        <i class="fas fa-video-slash"></i>
                    </div>
                    <h3 style="margin:0 0 6px; color:#1e3a8a; font-size:1.1rem;">No Live Class Currently Scheduled</h3>
                    <p style="margin:0 auto; color:#64748b; font-size:0.9rem; max-width:440px;">When a teacher starts a live class session, the link to join will appear right here with instant notification.</p>
                </div>
            `;
        }
    }

    function renderLessons() {
        const grid = document.querySelector('.video-grid');
        if (!grid) return;

        // Ensure filter container exists immediately before .video-grid
        let filterContainer = document.getElementById('videoFilterContainer');
        if (!filterContainer) {
            filterContainer = document.createElement('div');
            filterContainer.id = 'videoFilterContainer';
            filterContainer.className = 'subject-filter-wrapper';
            grid.parentNode.insertBefore(filterContainer, grid);
        }
        filterContainer.innerHTML = renderSubjectFilterBar('videoFilterBar');

        let filteredLessons = classLessons;
        if (activeSubject !== 'All') {
            filteredLessons = filteredLessons.filter(l => (l.subject || '').toLowerCase() === activeSubject.toLowerCase());
        }

        if (searchQuery) {
            filteredLessons = filteredLessons.filter(l =>
                (l.title || '').toLowerCase().includes(searchQuery) ||
                (l.description || '').toLowerCase().includes(searchQuery) ||
                (l.subject || '').toLowerCase().includes(searchQuery)
            );
        }

        const recordedLessons = filteredLessons.filter(l => l.lesson_type !== 'live');

        // Update count badge in section header
        const countSpan = document.querySelector('#videos .video-count');
        if (countSpan) {
            if (searchQuery) {
                countSpan.textContent = `${recordedLessons.length} Found for "${searchQuery}"`;
            } else if (activeSubject !== 'All') {
                countSpan.textContent = `${recordedLessons.length} ${activeSubject} Videos`;
            } else {
                countSpan.textContent = `${recordedLessons.length} Syllabus Video Classes`;
            }
        }

        // Render Recorded Video Lessons
        if (!recordedLessons.length) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; width: 100%; box-sizing: border-box;">
                    <div class="empty-state-box">
                        <div class="empty-state-icon">
                            <i class="fas ${searchQuery ? 'fa-search' : 'fa-video'}"></i>
                        </div>
                        <h3 class="empty-state-title">${searchQuery ? `No Videos Found for "${escapeHtml(searchQuery)}"` : `No Video Lessons in ${escapeHtml(activeSubject)}`}</h3>
                        <p class="empty-state-desc">${searchQuery ? 'Try searching for a different keyword or topic name.' : 'Syllabus video classes added by teachers in the admin panel will appear here.'}</p>
                        ${searchQuery ? `
                            <button onclick="studyEngine.clearSearch()" class="cta-button" style="margin-top:14px; padding:8px 18px; font-size:0.88rem; border-radius:20px; cursor:pointer;">
                                <i class="fas fa-times-circle"></i> Clear Search Filter
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
            return;
        }


        grid.innerHTML = recordedLessons.map(lesson => {
            const isDone = completedLessonIds.has(lesson.id);
            const isPlaying = currentActiveLesson && currentActiveLesson.id === lesson.id;
            const ytId = extractYouTubeId(lesson.video_url || '');
            const thumbUrl = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '';

            // Get subject styling for badge
            const subObj = allSubjectList.find(s => s.name.toLowerCase() === (lesson.subject || '').toLowerCase());
            const badgeColor = subObj ? subObj.color : 'var(--class-color, #2563eb)';

            return `
                <div class="video-card ${isDone ? 'lesson-completed' : ''} ${isPlaying ? 'is-active-playing' : ''}" id="lesson-card-${lesson.id}" style="--card-accent:${badgeColor};">
                    <div class="video-thumbnail" onclick="studyEngine.playLesson(${lesson.id}, true)">
                        ${thumbUrl ? `
                            <img src="${thumbUrl}" alt="${escapeHtml(lesson.title)}" class="video-thumb-img" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                            <div class="video-thumb-fallback" style="display:none; padding:10px;">
                                <img src="OAV LOGO.png?v=5.1" alt="OAV Mantra" style="height:36px; width:auto; opacity:0.9;">
                            </div>
                        ` : `
                            <div class="video-thumb-fallback" style="padding:10px;">
                                <img src="OAV LOGO.png?v=5.1" alt="OAV Mantra" style="height:36px; width:auto; opacity:0.9;">
                            </div>
                        `}
                        <div class="thumb-overlay"></div>
                        <span class="thumb-badge-subject" style="border-color:${badgeColor}; color:#ffffff; background:rgba(15,23,42,0.88);">${escapeHtml(lesson.subject)}</span>
                        <div class="thumb-play-btn">
                            <i class="fas fa-play"></i>
                        </div>
                        <span class="thumb-badge-duration"><i class="far fa-clock"></i> ${escapeHtml(lesson.duration_minutes ? `${lesson.duration_minutes} Mins` : '15 Mins')}</span>
                        ${isPlaying ? '<span class="thumb-badge-active-now"><i class="fas fa-play"></i> Playing</span>' : ''}
                        ${isDone ? '<span class="thumb-badge-done"><i class="fas fa-check-circle"></i> Mastered</span>' : ''}
                    </div>
                    <div class="video-info">
                        <span class="video-subject-pill" style="color:${badgeColor};">${escapeHtml(lesson.subject)}</span>
                        <h3 class="video-title" title="${escapeHtml(lesson.title)}">${escapeHtml(lesson.title)}</h3>
                        <p class="video-description">${escapeHtml(lesson.description || 'Comprehensive conceptual video class.')}</p>
                        <div class="video-card-actions">
                            <button class="watch-btn" onclick="studyEngine.playLesson(${lesson.id}, true)">
                                <i class="fas fa-play"></i> ${isPlaying ? 'Watching Now' : 'Watch Lesson'}
                            </button>
                            <button class="btn-complete-toggle ${isDone ? 'is-completed' : ''}" id="btn-complete-${lesson.id}" onclick="studyEngine.toggleComplete(${lesson.id})">
                                <i class="fas fa-${isDone ? 'check-circle' : 'check'}"></i> ${isDone ? 'Done' : 'Mark Done'}
                            </button>
                        </div>
                    </div>
                    <div class="video-card-progress-bar"></div>
                </div>
            `;
        }).join('');
    }

    function renderNotes() {
        const materialsGrid = document.querySelector('.materials-grid');
        if (!materialsGrid) return;

        // Ensure filter container exists immediately before .materials-grid
        let filterContainer = document.getElementById('notesFilterContainer');
        if (!filterContainer) {
            filterContainer = document.createElement('div');
            filterContainer.id = 'notesFilterContainer';
            filterContainer.className = 'subject-filter-wrapper';
            materialsGrid.parentNode.insertBefore(filterContainer, materialsGrid);
        }
        filterContainer.innerHTML = renderSubjectFilterBar('notesFilterBar');

        let filteredNotes = classNotes;
        if (activeSubject !== 'All') {
            filteredNotes = filteredNotes.filter(n => (n.subject || '').toLowerCase() === activeSubject.toLowerCase());
        }

        if (searchQuery) {
            filteredNotes = filteredNotes.filter(n =>
                (n.title || '').toLowerCase().includes(searchQuery) ||
                (n.content || '').toLowerCase().includes(searchQuery) ||
                (n.subject || '').toLowerCase().includes(searchQuery)
            );
        }

        // Update count badge in section header
        const countSpan = document.querySelector('#materials .video-count');
        if (countSpan) {
            if (searchQuery) {
                countSpan.textContent = `${filteredNotes.length} Found for "${searchQuery}"`;
            } else if (activeSubject !== 'All') {
                countSpan.textContent = `${filteredNotes.length} ${activeSubject} Notes`;
            } else {
                countSpan.textContent = `${filteredNotes.length} Class ${currentGrade} Revision Notes`;
            }
        }

        if (filteredNotes && filteredNotes.length > 0) {
            materialsGrid.innerHTML = filteredNotes.map(note => {
                const subObj = allSubjectList.find(s => s.name.toLowerCase() === (note.subject || '').toLowerCase());
                const accentColor = subObj ? subObj.color : 'var(--class-color, #2563eb)';
                const safeFileUrl = safeHttpUrl(note.file_url);

                return `
                    <div class="material-card" style="border-left: 4px solid ${accentColor} !important;">
                        <div>
                            <div class="material-icon" style="background:${accentColor}15; color:${accentColor};">
                                <i class="fas fa-file-pdf"></i>
                            </div>
                            <span style="font-size:0.78rem; font-weight:800; color:${accentColor}; text-transform:uppercase; letter-spacing:0.4px;">${escapeHtml(note.subject)}</span>
                            <h3 class="material-title">${escapeHtml(note.title)}</h3>
                            ${note.content ? `<p class="material-desc">${escapeHtml(note.content.slice(0, 110))}${note.content.length > 110 ? '...' : ''}</p>` : ''}
                        </div>
                        <div class="material-card-actions">
                            ${safeFileUrl ? `
                                <a href="${escapeHtml(safeFileUrl)}" target="_blank" rel="noopener" class="watch-btn" style="text-decoration:none; display:inline-flex; align-items:center; justify-content:center; gap:8px; width:100%; box-sizing:border-box;">
                                    <i class="fas fa-file-download"></i> Download / View PDF
                                </a>
                            ` : `
                                <button class="watch-btn" onclick="studyEngine.viewCustomNote(${note.id})" style="width:100%; display:inline-flex; align-items:center; justify-content:center; gap:8px;">
                                    <i class="fas fa-book-open"></i> Read Study Notes
                                </button>
                            `}
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            materialsGrid.innerHTML = `
                <div style="grid-column: 1 / -1; width: 100%; box-sizing: border-box;">
                    <div class="empty-state-box">
                        <div class="empty-state-icon" style="background:#fef2f2; color:#ef4444;">
                            <i class="fas ${searchQuery ? 'fa-search' : 'fa-file-pdf'}"></i>
                        </div>
                        <h3 class="empty-state-title">${searchQuery ? `No Study Notes Found for "${escapeHtml(searchQuery)}"` : `No Study Notes Published for ${escapeHtml(activeSubject)}`}</h3>
                        <p class="empty-state-desc">${searchQuery ? 'Try searching with another keyword.' : 'Chapter formulas, revision notes, and PDF download links will appear here once uploaded.'}</p>
                        ${searchQuery ? `
                            <button onclick="studyEngine.clearSearch()" class="cta-button" style="margin-top:14px; padding:8px 18px; font-size:0.88rem; border-radius:20px; cursor:pointer;">
                                <i class="fas fa-times-circle"></i> Clear Search Filter
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
        }
    }

    function viewCustomNote(id) {
        const note = classNotes.find(n => n.id === id);
        if (!note) return;

        let modal = document.getElementById('notesReaderModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'notesReaderModal';
            modal.className = 'notes-reader-modal';
            modal.innerHTML = `
                <div class="notes-reader-card">
                    <div class="notes-reader-header">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span id="noteReaderBadge" style="background:#eff6ff; color:#2563eb; font-size:0.75rem; font-weight:800; padding:3px 10px; border-radius:6px; text-transform:uppercase;">Class Notes</span>
                            <h3 id="noteReaderTitle" style="margin:0; font-size:1.15rem; color:#0f172a; font-weight:700;">Note Title</h3>
                        </div>
                        <button onclick="studyEngine.closeNoteModal()" style="background:transparent; border:none; font-size:1.6rem; color:#64748b; cursor:pointer; line-height:1;" aria-label="Close notes">&times;</button>
                    </div>
                    <div class="notes-reader-body" id="noteReaderBody"></div>
                    <div class="notes-reader-footer">
                        <span style="font-size:0.8rem; color:#64748b;"><i class="fas fa-graduation-cap"></i> OAV Mantra Smart Study Notes</span>
                        <div style="display:flex; gap:10px;">
                            <button onclick="window.print()" style="background:#f1f5f9; color:#334155; border:1px solid #cbd5e1; padding:8px 16px; border-radius:8px; font-weight:700; cursor:pointer; font-size:0.85rem; display:inline-flex; align-items:center; gap:6px;">
                                <i class="fas fa-print"></i> Print Notes
                            </button>
                            <button onclick="studyEngine.closeNoteModal()" style="background:#2563eb; color:#ffffff; border:none; padding:8px 18px; border-radius:8px; font-weight:700; cursor:pointer; font-size:0.85rem;">
                                Done Reading
                            </button>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeNoteModal();
            });
        }

        const titleElem = document.getElementById('noteReaderTitle');
        const badgeElem = document.getElementById('noteReaderBadge');
        const bodyElem = document.getElementById('noteReaderBody');

        if (titleElem) titleElem.textContent = note.title;
        if (badgeElem) badgeElem.textContent = `${note.subject} • Class ${currentGrade}`;
        if (bodyElem) bodyElem.textContent = note.content || 'No text content available for this revision note.';

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeNoteModal() {
        const modal = document.getElementById('notesReaderModal');
        if (modal) modal.classList.remove('active');
        document.body.style.overflow = 'auto';
    }

    let currentActiveLesson = null;
    let nextLessonId = null;

    function syncPlayerMasteredBtn(isDone) {
        const pairs = [
            { btn: document.getElementById('playerMasteredBtn'), lbl: document.getElementById('playerMasteredLabel') },
            { btn: document.getElementById('topMasteredBtn'), lbl: document.getElementById('topMasteredLabel') }
        ];
        pairs.forEach(p => {
            if (!p.btn) return;
            if (isDone) {
                p.btn.classList.add('is-done');
                p.btn.setAttribute('title', 'Lesson Mastered! Click to unmark');
                if (p.lbl) p.lbl.textContent = 'Mastered ✓';
                const icon = p.btn.querySelector('i');
                if (icon) icon.className = 'fas fa-check-circle';
            } else {
                p.btn.classList.remove('is-done');
                p.btn.setAttribute('title', 'Mark this lesson as mastered');
                if (p.lbl) p.lbl.textContent = 'Mark Mastered';
                const icon = p.btn.querySelector('i');
                if (icon) icon.className = 'far fa-circle';
            }
        });
    }

    async function togglePlayerMastered() {
        if (!currentActiveLesson) return;
        await toggleComplete(currentActiveLesson.id);
        const isDone = completedLessonIds.has(currentActiveLesson.id);
        syncPlayerMasteredBtn(isDone);
    }

    function playNextLesson() {
        if (nextLessonId) {
            playLesson(nextLessonId);
        }
    }

    function ensureTopPlayerStage() {
        let stage = document.getElementById('topVideoPlayerStage');
        if (!stage) {
            const videosSection = document.getElementById('videos');
            if (videosSection) {
                stage = document.createElement('div');
                stage.id = 'topVideoPlayerStage';
                stage.className = 'top-video-stage';
                stage.style.display = 'none';

                stage.innerHTML = `
                    <div class="top-video-stage-inner">
                        <div class="top-video-header">
                            <div class="top-video-header-left">
                                <div class="top-video-badges">
                                    <span class="top-video-grade-pill" id="topGradeBadge">Class ${escapeHtml(currentGrade)}</span>
                                    <span class="top-video-subject-pill" id="topSubjectBadge">Subject</span>
                                    <span class="top-video-status-pill"><i class="fas fa-play"></i> Now Playing</span>
                                </div>
                                <h3 class="top-video-title" id="topVideoTitle">Topic Title</h3>
                            </div>
                            <button type="button" class="top-video-close-btn" onclick="studyEngine.closeTopPlayer()" title="Close Player" aria-label="Close Video Player">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                        <div class="top-video-viewport" id="topVideoViewport"></div>
                        <div class="top-video-toolbar">
                            <div class="top-video-actions-left">
                                <button type="button" id="topMasteredBtn" class="top-dock-btn top-btn-mastered" onclick="studyEngine.togglePlayerMastered()" title="Mark this lesson as mastered">
                                    <i class="far fa-circle"></i> <span id="topMasteredLabel">Mark Mastered</span>
                                </button>
                                <button type="button" class="top-dock-btn top-btn-secondary" onclick="studyEngine.reloadPlayer()" title="Restart video from beginning">
                                    <i class="fas fa-redo"></i> <span>Replay</span>
                                </button>
                                <button type="button" class="top-dock-btn top-btn-secondary" onclick="studyEngine.switchPlayerStream()" title="Switch CDN stream mode">
                                    <i class="fas fa-satellite-dish"></i> <span>Stream Mode</span>
                                </button>
                            </div>
                            <div class="top-video-actions-right" id="topUpNextContainer" style="display:none;">
                                <span class="top-up-next-label"><i class="fas fa-step-forward"></i> Next:</span>
                                <span class="top-up-next-title" id="topUpNextTitle">Next Topic</span>
                                <button type="button" class="top-up-next-btn" onclick="studyEngine.playNextLesson()">
                                    <span>Play</span> <i class="fas fa-arrow-right"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                `;

                const filterContainer = document.getElementById('videoFilterContainer');
                const grid = videosSection.querySelector('.video-grid');
                if (filterContainer) {
                    videosSection.insertBefore(stage, filterContainer);
                } else if (grid) {
                    videosSection.insertBefore(stage, grid);
                } else {
                    videosSection.appendChild(stage);
                }
            }
        }
        return stage;
    }

    function closeTopPlayer() {
        const stage = document.getElementById('topVideoPlayerStage');
        if (stage) {
            stage.style.display = 'none';
            const viewport = document.getElementById('topVideoViewport');
            if (viewport) viewport.innerHTML = '';
        }
        currentActiveLesson = null;
    }

    function playLesson(id) {
        try {
            const base = typeof API_BASE !== "undefined" ? API_BASE : "";
            fetch(`${base}/api/progress`, {
                method: "POST",
                credentials: "include",
                keepalive: true,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ lessonId: Number(id) || id, status: "viewed" })
            }).catch(() => { });
        } catch (_) { }
        // Open dedicated YouTube-style watch page for this lesson
        window.location.href = `watch.html?id=${encodeURIComponent(id)}&class=${encodeURIComponent(currentGrade)}`;
    }

    let streamAltIndex = 0;
    function switchPlayerStream() {
        if (!currentActiveLesson) return;
        const ytId = extractYouTubeId(currentActiveLesson.video_url || '');
        if (!ytId) return;

        const frame = document.getElementById('videoFrame');
        if (!frame) return;

        streamAltIndex = (streamAltIndex + 1) % 3;
        if (streamAltIndex === 0) {
            frame.src = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1&fs=1&enablejsapi=1`;
        } else if (streamAltIndex === 1) {
            frame.src = `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1&fs=1`;
        } else {
            frame.src = `https://www.youtube.com/embed/${ytId}?feature=oembed&autoplay=1&fs=1`;
        }
    }

    function isElementFullscreen() {
        return !!(
            document.fullscreenElement ||
            document.webkitFullscreenElement ||
            document.mozFullScreenElement ||
            document.msFullscreenElement
        );
    }

    // Auto-rotate mobile screen to landscape on YouTube native fullscreen
    function handleFullscreenMobileRotation() {
        const isFs = isElementFullscreen();
        const isMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent) || window.innerWidth <= 768;

        if (isFs) {
            if (isMobile && screen.orientation && typeof screen.orientation.lock === 'function') {
                screen.orientation.lock('landscape').catch(function (err) {
                    console.log('Mobile landscape orientation lock notice:', err);
                });
            }
        } else {
            if (screen.orientation && typeof screen.orientation.unlock === 'function') {
                try {
                    screen.orientation.unlock();
                } catch (e) { }
            }
        }
    }

    function exitElemFullscreen() {
        try {
            if (document.exitFullscreen) {
                document.exitFullscreen().catch(function () { });
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            } else if (document.mozCancelFullScreen) {
                document.mozCancelFullScreen();
            } else if (document.msExitFullscreen) {
                document.msExitFullscreen();
            }
        } catch (e) {
            console.warn('Exit fullscreen error:', e);
        }
    }

    function togglePlayerFullscreen() {
        const target = document.getElementById('videoFrame') || document.getElementById('activePlayerVideo') || document.getElementById('topVideoViewport');
        if (!target) return;
        if (isElementFullscreen()) {
            exitElemFullscreen();
        } else {
            try {
                if (target.requestFullscreen) {
                    target.requestFullscreen().catch(function () { });
                } else if (target.webkitRequestFullscreen) {
                    target.webkitRequestFullscreen();
                }
            } catch (e) { }
        }
    }

    function reloadPlayer() {
        if (currentActiveLesson) {
            playLesson(currentActiveLesson.id);
        }
    }

    function closeVideoModal() {
        closeTopPlayer();
        exitElemFullscreen();
        const modal = document.getElementById('videoModal');
        const container = document.getElementById('videoContainerBox');
        if (container) {
            container.innerHTML = '';
        }
        if (modal) modal.classList.remove('active');
        document.body.style.overflow = 'auto';
    }

    async function toggleComplete(id) {
        const isDone = completedLessonIds.has(id);
        const newStatus = !isDone;

        try {
            const res = await fetch(`${API_BASE}/api/progress`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ lessonId: id, completed: newStatus })
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || 'Failed to update lesson progress.');
            }

            if (newStatus) completedLessonIds.add(id);
            else completedLessonIds.delete(id);

            try {
                localStorage.setItem(`oav_done_${currentGrade}`, JSON.stringify(Array.from(completedLessonIds)));
            } catch (e) { }

            if (currentActiveLesson && currentActiveLesson.id === id) {
                syncPlayerMasteredBtn(newStatus);
            }

            renderLessons();
            try { enhanceHeroSection(); } catch (e) { }
        } catch (e) {
            alert(e.message || 'Failed to update lesson progress.');
        }
    }

    function setupModals() {
        const modal = document.getElementById('videoModal');
        const closeBtn = document.getElementById('closeModalBtn');

        if (closeBtn) closeBtn.addEventListener('click', closeVideoModal);
        if (modal) {
            modal.addEventListener('click', e => {
                if (e.target === modal) closeVideoModal();
            });
        }
        document.addEventListener('keydown', e => {
            const noteModal = document.getElementById('notesReaderModal');
            if (modal && modal.classList.contains('active')) {
                if (e.key === 'Escape') {
                    closeVideoModal();
                }
            } else if (noteModal && noteModal.classList.contains('active')) {
                if (e.key === 'Escape') {
                    closeNoteModal();
                }
            } else if (e.key === 'Escape') {
                closeTopPlayer();
            } else if (e.key === '/' && !['input', 'textarea'].includes((document.activeElement || {}).tagName?.toLowerCase())) {
                const searchInput = document.getElementById('studySearchInput');
                if (searchInput) {
                    e.preventDefault();
                    searchInput.focus();
                    searchInput.select();
                }
            }
        });

        // Listen for YouTube native fullscreen and auto-rotate mobile to landscape
        ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(function (evt) {
            document.addEventListener(evt, handleFullscreenMobileRotation);
        });
    }

    function setupQuiz() {
        const container = document.getElementById('interactiveQuizContainer');
        if (!container) return;

        const questions = quizBanks[currentGrade] || [
            { q: `What is the key objective of Class ${currentGrade} conceptual foundations?`, options: ['Memorization only', 'Conceptual mastery and problem solving', 'Skipping practice', 'Random guessing'], ans: 1, exp: 'Understanding core concepts gives durable long-term retention.' },
            { q: 'Which method guarantees highest retention in academic board prep?', options: ['Regular revision and chapter tests', 'Studying once a year', 'Skipping formulas', 'No note taking'], ans: 0, exp: 'Spaced repetition and chapter quizzes solidify memory.' },
            { q: 'What is the standard pass criteria for Odisha Adarsha Vidyalaya examinations?', options: ['10%', '33% and above', '0%', '20%'], ans: 1, exp: '33% marks in each subject is required to pass.' }
        ];

        container.innerHTML = `
            <div class="quiz-card-wrapper">
                <div class="quiz-header-bar">
                    <div>
                        <h3 class="quiz-header-title"><i class="fas fa-award" style="color:#2563eb;"></i> Class ${currentGrade} Chapter Mastery Quiz</h3>
                        <p class="quiz-header-desc">Test your chapter knowledge with instant explanations.</p>
                    </div>
                    <span class="quiz-badge"><i class="fas fa-clipboard-check"></i> ${questions.length} Questions</span>
                </div>
                <form id="studyQuizForm">
                    ${questions.map((q, idx) => `
                        <div class="quiz-question-card">
                            <p class="quiz-question-text"><span style="color:#2563eb; font-weight:800;">Q${idx + 1}.</span> ${escapeHtml(q.q)}</p>
                            <div class="quiz-options-grid">
                                ${q.options.map((opt, oIdx) => `
                                    <label class="quiz-option-label">
                                        <input type="radio" name="q_${idx}" value="${oIdx}" required>
                                        <span>${escapeHtml(opt)}</span>
                                    </label>
                                `).join('')}
                            </div>
                            <div id="q_exp_${idx}" style="display:none; margin-top:12px; padding:12px; border-radius:8px; font-size:0.9rem; line-height:1.5;"></div>
                        </div>
                    `).join('')}
                    <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
                        <button type="submit" class="cta-button" style="padding:12px 24px; font-size:0.95rem; border-radius:8px; cursor:pointer;">
                            <i class="fas fa-check-circle"></i> Submit Quiz Answers
                        </button>
                        <button type="button" onclick="studyEngine.setupQuiz()" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; padding:12px 18px; border-radius:8px; font-weight:700; cursor:pointer;">
                            <i class="fas fa-redo"></i> Reset
                        </button>
                    </div>
                    <div id="quizResultMsg" style="margin-top:16px;"></div>
                </form>
            </div>
        `;

        const form = document.getElementById('studyQuizForm');
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            let score = 0;

            questions.forEach((q, idx) => {
                const selected = form.querySelector(`input[name="q_${idx}"]:checked`);
                const expBox = document.getElementById(`q_exp_${idx}`);
                const isCorrect = selected && Number(selected.value) === q.ans;

                if (isCorrect) {
                    score++;
                    if (expBox) {
                        expBox.style.display = 'block';
                        expBox.style.background = '#ecfdf5';
                        expBox.style.color = '#065f46';
                        expBox.innerHTML = `<strong>✓ Correct!</strong> ${escapeHtml(q.exp || '')}`;
                    }
                } else {
                    if (expBox) {
                        expBox.style.display = 'block';
                        expBox.style.background = '#fef2f2';
                        expBox.style.color = '#991b1b';
                        expBox.innerHTML = `<strong>✗ Incorrect. Correct answer is: ${escapeHtml(q.options[q.ans])}</strong><br>${escapeHtml(q.exp || '')}`;
                    }
                }
            });

            const percent = Math.round((score / questions.length) * 100);
            const resultMsg = document.getElementById('quizResultMsg');
            resultMsg.innerHTML = `
                <div style="background:${percent >= 70 ? '#ecfdf5' : '#eff6ff'}; border:1.5px solid ${percent >= 70 ? '#10b981' : '#3b82f6'}; border-radius:12px; padding:18px; text-align:center;">
                    <h3 style="margin:0 0 6px; color:${percent >= 70 ? '#065f46' : '#1e40af'};">Your Score: ${score} / ${questions.length} (${percent}%)</h3>
                    <p style="margin:0; font-size:0.92rem; color:${percent >= 70 ? '#047857' : '#1e3a8a'};">${percent === 100 ? '🌟 Outstanding! Full Marks!' : (percent >= 70 ? '🎉 Great Job! Keep up the momentum!' : '📚 Good practice! Review the explanations above.')}</p>
                </div>
            `;

            try {
                await fetch(`${API_BASE}/api/quiz`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        class: currentGrade,
                        subject: 'Comprehensive',
                        score,
                        total: questions.length
                    })
                });
            } catch (err) { }
        });
    }

    function setupNotesDownloader() {
        document.querySelectorAll('.download-btn').forEach(btn => {
            btn.addEventListener('click', function (e) {
                if (!this.getAttribute('onclick') && !this.getAttribute('href')) {
                    e.preventDefault();
                    openPrintableNotes();
                }
            });
        });
    }

    function openPrintableNotes() {
        const win = window.open('', '_blank');
        if (!win) {
            alert('Please allow pop-ups in your browser to open printable notes.');
            return;
        }
        win.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>OAV Mantra - Class ${currentGrade} Chapter Study Notes</title>
                <style>
                    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 40px; color: #0f172a; line-height: 1.6; max-width: 800px; margin: 0 auto; }
                    .header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 24px; }
                    .header h1 { margin: 0; color: #1e3a8a; }
                    .module { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin-bottom: 16px; }
                    .module h3 { color: #2563eb; margin-top: 0; }
                    ul { padding-left: 20px; }
                </style>
            </head>
            <body>
                <div class="header">
                    <h1>OAV MANTRA CLASSES</h1>
                    <p>Class ${currentGrade} Academic Revision Notes & Formula Guide</p>
                </div>

                <div class="module">
                    <h3>1. Mathematics: Conceptual Cheat Sheet</h3>
                    <ul>
                        <li><strong>Definitions:</strong> Fundamental properties, identities, and number system hierarchies.</li>
                        <li><strong>Step-by-step Algorithms:</strong> Solved examples aligning with Odisha Board & CBSE criteria.</li>
                        <li><strong>Formula Review:</strong> Essential formulas for quick board examination recall.</li>
                    </ul>
                </div>

                <div class="module">
                    <h3>2. Science: Core Theories & Experiments</h3>
                    <ul>
                        <li><strong>Key Definitions:</strong> Clear, concise terminology explanations.</li>
                        <li><strong>Labeled Diagrams:</strong> High-yield examination diagram notes.</li>
                        <li><strong>Activity Questions:</strong> Common reasoning questions frequently asked in final exams.</li>
                    </ul>
                </div>

                <div class="module">
                    <h3>3. Social Science, Odia, English & ICT</h3>
                    <ul>
                        <li><strong>Timeline & Map Work:</strong> Historical dates and geographical features.</li>
                        <li><strong>Grammar Rules:</strong> Byakarana and English syntax rules with examples.</li>
                    </ul>
                </div>

                <p style="text-align:center; font-size:13px; color:#64748b; margin-top:30px;">
                    © 2026 OAV Mantra Classes · Quality Education for Academic Excellence in Odisha
                </p>
                <script>window.onload = function() { window.print(); };</script>
            </body>
            </html>
        `);
        win.document.close();
    }

    return {
        init,
        playLesson,
        togglePlayerMastered,
        playNextLesson,
        toggleComplete,
        viewCustomNote,
        closeNoteModal,
        setContentTab,
        renderContentSwitcher,
        renderSubjectCapsules,
        setSubjectFilter,
        clearSearch,
        setupQuiz,
        togglePlayerFullscreen,
        exitPlayerFullscreen: exitElemFullscreen,
        reloadPlayer,
        switchPlayerStream,
        closeTopPlayer,
        closeVideoModal,
        closeModal: closeVideoModal
    };
})();
var studyEngine = window.studyEngine;
