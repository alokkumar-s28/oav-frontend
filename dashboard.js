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

// Official Student Roll Number Registry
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
    return "01";
}

let currentStudent = null;
let currentPayments = [];

document.addEventListener("DOMContentLoaded", async () => {
    try {
        await loadDashboardData();
        await loadProgressData();
        await loadAnnouncements();
    } catch (err) {
        console.error("Dashboard initialization error:", err);
    }

    setupEventListeners();
});

async function loadDashboardData() {
    let data = null;
    try {
        const res = await fetch(`${API_BASE}/api/dashboard`, { credentials: "include" });
        if (res.ok) {
            data = await res.json();
            if (data.student && data.student.status !== 'active' && data.student.status !== 'verified') {
                localStorage.removeItem('oav_current_student');
                localStorage.removeItem('oav_student_session');
                const statusParam = data.student.status === 'rejected' ? 'rejected' : (data.student.status === 'suspended' ? 'suspended' : 'review');
                window.location.replace(`login.html?status=${statusParam}`);
                return;
            }
        } else if (res.status === 401 || res.status === 403) {
            localStorage.removeItem('oav_current_student');
            localStorage.removeItem('oav_student_session');
            window.location.replace("login.html");
            return;
        }
    } catch (netErr) {
        console.info("Checking local student session...", netErr.message);
    }

    if (!data || !data.student) {
        const localStudent = JSON.parse(localStorage.getItem('oav_current_student') || 'null');
        if (!localStudent || (localStudent.status !== 'active' && localStudent.status !== 'verified')) {
            window.location.replace("login.html");
            return;
        }
        data = {
            student: localStudent,
            payments: JSON.parse(localStorage.getItem('oav_payments') || '[]'),
            courses: []
        };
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

    // Ensure persistent photo restoration across refreshes and offline sessions
    const enrollmentKey = String(currentStudent.enrollment_id || "").trim().toUpperCase();
    const localSaved = JSON.parse(localStorage.getItem('oav_current_student') || '{}');
    const localPhoto = localStorage.getItem(`oav_student_photo_${enrollmentKey}`) || localSaved.photo;

    if (!currentStudent.photo && localPhoto) {
        currentStudent.photo = localPhoto;
    }

    if (currentStudent.photo) {
        if (enrollmentKey) localStorage.setItem(`oav_student_photo_${enrollmentKey}`, currentStudent.photo);
        localSaved.photo = currentStudent.photo;
        localStorage.setItem('oav_current_student', JSON.stringify({ ...localSaved, ...currentStudent }));
    }

    // Render Student Photo (Avatar & ID Card)
    renderStudentPhoto(currentStudent.photo);

    // Title & Header
    document.title = `${currentStudent.full_name} | OAV Mantra Dashboard`;
    document.getElementById("studentNameDisplay").textContent = currentStudent.full_name;
    document.getElementById("studentIdDisplay").textContent = currentStudent.enrollment_id;
    const rollDisp = document.getElementById("studentRollDisplay");
    if (rollDisp) rollDisp.textContent = getStudentRollNo(currentStudent);
    document.getElementById("studentClassDisplay").textContent = `Class ${currentStudent.student_class} (${currentStudent.school_type || 'OAV'})`;
    document.getElementById("studentDistrictDisplay").textContent = `${currentStudent.city}`;


    // Study Room CTA
    const studyUrl = classPageMap[currentStudent.student_class] || "study-VI.html";
    const studyBtn = document.getElementById("openStudyRoomBtn");
    if (studyBtn) {
        studyBtn.href = studyUrl;
        studyBtn.innerHTML = `<i class="fas fa-play-circle"></i> Open Class ${currentStudent.student_class} Study Room`;
    }

    // Courses List
    const courseListEl = document.getElementById("courseModulesList");
    if (data.courses && data.courses.length > 0) {
        courseListEl.innerHTML = data.courses.map(c => `
            <div class="course-item">
                <div class="course-info">
                    <h3><i class="fas fa-book-open" style="color:#2563eb; margin-right:8px;"></i>${escapeHtml(c.title)}</h3>
                    <p>${escapeHtml(c.description)}</p>
                </div>
                <a href="${studyUrl}" class="btn-sm" style="text-decoration:none; padding:8px 16px;">
                    Enter <i class="fas fa-arrow-right"></i>
                </a>
            </div>
        `).join("");
    } else {
        courseListEl.innerHTML = `
            <div style="background:#fffbeb; padding:16px; border-radius:10px; border-left:4px solid #f59e0b; color:#92400e;">
                <strong>Payment Verification in Progress:</strong> Your Class ${currentStudent.student_class} subjects will appear here as soon as your payment is verified.
            </div>
        `;
    }

    // Payment Box
    const payBox = document.getElementById("paymentStatusBox");
    const isVerified = currentStudent.status === 'verified' || currentStudent.status === 'active';
    const statusClass = isVerified ? 'status-verified' : (currentStudent.status === 'rejected' ? 'status-rejected' : 'status-pending');
    const statusLabel = isVerified ? 'Verified & Active' : (currentStudent.status === 'rejected' ? 'Payment Rejected' : 'Pending Verification');

    const subjectsCountEl = document.getElementById("activeSubjectsCount");
    if (subjectsCountEl) subjectsCountEl.textContent = "8";

    const paymentInfo = currentPayments[0] || {};

    payBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span style="font-weight:700; font-size:0.95rem;">Fee Status</span>
            <span class="status-pill ${statusClass}">${statusLabel}</span>
        </div>
        <div style="font-size:0.9rem; color:#64748b; line-height:1.6;">
            <strong>Amount:</strong> ₹${paymentInfo.amount || 500} (${paymentInfo.payment_method || 'UPI'})<br>
            <strong>Txn ID:</strong> <span style="font-family:monospace;">${escapeHtml(paymentInfo.transaction_id || 'Submitted')}</span><br>
            <strong>Date:</strong> ${escapeHtml(paymentInfo.payment_date || 'Today')}
        </div>
    `;
}

async function loadProgressData() {
    try {
        const res = await fetch(`${API_BASE}/api/progress`, { credentials: "include" });
        if (res.ok) {
            const data = await res.json();
            const totalLessons = data.totalLessons || 18;
            const completed = data.completed_lesson_ids ? data.completed_lesson_ids.length : (data.completedLessons || 0);
            const quizzes = data.quiz_results ? data.quiz_results.length : 0;

            const percent = totalLessons > 0 ? Math.min(100, Math.round((completed / totalLessons) * 100)) : 0;

            document.getElementById("progressPercentDisplay").textContent = `${percent}%`;
            document.getElementById("progressBarFill").style.width = `${percent}%`;
            document.getElementById("lessonsCompletedCount").textContent = completed;
            document.getElementById("quizzesTakenCount").textContent = quizzes;
        }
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
    if (url.startsWith("data:image/") || url.startsWith("blob:")) return url;
    const driveMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (driveMatch && driveMatch[1]) {
        return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
    }
    return url;
}

function renderStudentPhoto(rawPhotoData) {
    const photoData = formatDriveImageUrl(rawPhotoData);
    const avatarEl = document.getElementById("profileAvatar");
    const photoImg = document.getElementById("idCardPhotoImg");
    const photoIcon = document.getElementById("idCardPhotoIcon");

    if (photoData && (photoData.startsWith("data:image/") || photoData.startsWith("http") || photoData.startsWith("/"))) {
        if (avatarEl) {
            avatarEl.innerHTML = `<img src="${photoData}" alt="Profile" style="width:100%; height:100%; border-radius:50%; object-fit:cover; display:block;">`;
        }
        if (photoImg) {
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
    if (photoInput) {
        photoInput.addEventListener("change", async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;

            if (!file.type.startsWith("image/")) {
                alert("Please select a valid image file (JPG, PNG, or WebP).");
                return;
            }

            try {
                // High-definition, crystal-clear student photo (720px @ 92% quality)
                const highQualityPhoto = await compressImage(file, 720, 0.92);

                // Update UI preview immediately with ultra-crisp photo
                renderStudentPhoto(highQualityPhoto);

                // Immediately cache in localStorage so refresh never removes it
                const enrollmentKey = String((currentStudent && currentStudent.enrollment_id) || "").trim().toUpperCase();
                if (currentStudent) {
                    currentStudent.photo = highQualityPhoto;
                    if (enrollmentKey) {
                        localStorage.setItem(`oav_student_photo_${enrollmentKey}`, highQualityPhoto);
                    }
                    localStorage.setItem("oav_current_student", JSON.stringify(currentStudent));
                }

                // Save to server and backup to Google Drive
                let driveUploaded = false;
                let uploadedDriveUrl = null;
                const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";
                const directWebhookUrl = localStorage.getItem("oav_drive_webhook_url") || window.OAV_DRIVE_WEBHOOK_URL || DEFAULT_DRIVE_WEBHOOK;
                if (directWebhookUrl && directWebhookUrl.startsWith("https://script.google.com/")) {
                    try {
                        const secretKey = localStorage.getItem("oav_drive_secret_key") || window.OAV_DRIVE_SECRET_KEY || "oav_mantra_vault_secure_2026_9971";
                        const drivePayload = {
                            secretKey,
                            action: "upload_photo",
                            folderType: "photos",
                            base64Data: highQualityPhoto,
                            studentName: (currentStudent && currentStudent.full_name) || "Student",
                            enrollmentId: enrollmentKey || "STUDENT",
                            studentClass: (currentStudent && currentStudent.student_class) || "VI"
                        };

                        let driveData = null;
                        // Try same-origin Vercel serverless relay first
                        try {
                            const vRes = await fetch("/api/drive-upload", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ webhookUrl: directWebhookUrl, ...drivePayload })
                            });
                            if (vRes.ok) driveData = await vRes.json().catch(() => null);
                        } catch (e) { }

                        // Fallback to direct fetch with text/plain (CORS simple request)
                        if (!driveData || (!driveData.fileUrl && !driveData.webViewLink)) {
                            const driveRes = await fetch(directWebhookUrl, {
                                method: "POST",
                                headers: { "Content-Type": "text/plain;charset=utf-8" },
                                body: JSON.stringify(drivePayload)
                            });
                            driveData = await driveRes.json().catch(() => ({}));
                        }

                        if (driveData && (driveData.fileUrl || driveData.webViewLink)) {
                            driveUploaded = true;
                            uploadedDriveUrl = driveData.fileUrl || driveData.webViewLink;
                            console.log("[Dashboard] Photo uploaded directly to Google Drive:", uploadedDriveUrl);
                        }
                    } catch (driveErr) {
                        console.warn("[Dashboard] Direct Drive upload warning:", driveErr);
                    }
                }

                const res = await fetch(`${API_BASE}/api/student/photo`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({
                        photo: highQualityPhoto,
                        highResPhoto: highQualityPhoto,
                        driveFileUrl: uploadedDriveUrl || undefined,
                        enrollmentId: enrollmentKey || (currentStudent ? currentStudent.enrollment_id : "")
                    })
                });

                const data = await res.json().catch(() => ({}));
                if (data.driveUploaded || driveUploaded) {
                    alert("✅ Photo uploaded to your ID Card and backed up to Google Drive successfully!");
                } else if (res.ok && data.success) {
                    alert("✅ Photo uploaded and saved to ID Card successfully!\n(Note: Connect Google Drive in Admin Panel to enable auto-backup)");
                } else {
                    console.info("Photo saved to local browser cache:", data.error);
                    alert("✅ Photo uploaded and saved to ID Card successfully!\n(Note: Connect Google Drive in Admin Panel to enable auto-backup)");
                }
            } catch (err) {
                console.error("Photo upload error:", err);
                alert("Failed to process photo. Please try another image.");
            }
        });
    }

    // Logout
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
            try {
                await fetch(`${API_BASE}/api/student/logout`, { method: "POST", credentials: "include" });
            } catch (e) { }
            localStorage.removeItem('oav_current_student');
            localStorage.removeItem('oav_student_session');
            localStorage.removeItem('oav_current_enrollment');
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
            document.getElementById("idCardDistrict").textContent = currentStudent.city;
            document.getElementById("idCardSchool").textContent = currentStudent.school || "State / Private School";
            renderStudentPhoto(currentStudent.photo);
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
