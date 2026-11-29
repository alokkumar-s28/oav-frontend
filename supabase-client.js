/**
 * OAV Mantra - Universal Supabase Cloud Engine & Transparent API Bridge
 * Supabase Project: bnlymzocydhmpuzmiwlz (https://bnlymzocydhmpuzmiwlz.supabase.co)
 * Production Vercel: https://oavmantra.vercel.app
 */

(function () {
    "use strict";

    const SUPABASE_URL = "https://bnlymzocydhmpuzmiwlz.supabase.co";
    const SUPABASE_ANON_KEY = "sb_publishable_K9N6nBr03U4ZgtX1cFdERQ_1uppv6uO";

    const ENROLLMENT_ROLL_MAP = {
        "OAV-615491-TO96": "01", "OAV-699191-TSUP": "02", "OAV-512545-LJ7A": "03", "OAV-218090-U740": "04",
        "OAV-374592-88KA": "05", "OAV-104940-GD46": "06", "OAV-243298-UH9P": "07", "OAV-171129-PS3Q": "08",
        "OAV-421505-OUVS": "09", "OAV-727490-S3SJ": "10", "OAV-783213-TZTQ": "11", "OAV-726311-2C0R": "12",
        "OAV-905222-6JKY": "13", "OAV-056313-4OWX": "14", "OAV-212980-GDFK": "15", "OAV-420919-ZQPI": "16",
        "OAV-234552-HH0C": "17", "OAV-090507-K0AM": "18", "OAV-934626-MYFU": "19", "OAV-702404-ZD73": "20",
        "OAV-820657-4HAP": "21", "OAV-397651-KLLU": "22", "OAV-404602-4JBQ": "23", "OAV-434496-6TBM": "24",
        "OAV-301029-DI5B": "25", "OAV-559111-PN6D": "26", "OAV-274684-R8T6": "27", "OAV-835588-XHML": "28",
        "OAV-416435-FFTX": "29", "OAV-413472-U76T": "30", "OAV-588563-GPKI": "31", "OAV-223455-QT71": "32"
    };

    const nativeFetch = window.fetch;

    // Direct REST helper with standard Supabase Headers
    async function sbFetch(endpoint, options = {}) {
        const cleanEndpoint = endpoint.startsWith("http") ? endpoint : `${SUPABASE_URL}/rest/v1/${endpoint.replace(/^\//, "")}`;
        const headers = {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
            "Content-Type": "application/json",
            "Prefer": options.prefer || "return=representation",
            ...(options.headers || {})
        };
        return nativeFetch(cleanEndpoint, { ...options, headers });
    }

    // Strips missing columns reported by PostgREST (PGRST204) and retries up to 4 times
    async function sbWriteSchemaSafe(endpoint, method, payload, extraOptions = {}) {
        const cleanPayload = { ...payload };
        let res = null;
        let lastErr = null;

        for (let attempt = 0; attempt < 4; attempt++) {
            res = await sbFetch(endpoint, { method, body: JSON.stringify(cleanPayload), ...extraOptions });
            if (res.ok) return { ok: true, res };

            lastErr = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
            const msg = String(lastErr && lastErr.message ? lastErr.message : "");
            const colMatch = msg.match(/Could not find the '([^']+)' column/);
            if (colMatch && colMatch[1] && Object.prototype.hasOwnProperty.call(cleanPayload, colMatch[1])) {
                delete cleanPayload[colMatch[1]];
                if (Object.keys(cleanPayload).length === 0) {
                    return { ok: true, res: null, schemaWarning: true };
                }
                continue;
            }
            break;
        }
        return { ok: false, res, error: lastErr };
    }

    function normalizeIndianMobile(raw) {
        let digits = String(raw || "").replace(/\D/g, "");
        if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
        if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
        return /^[6-9]\d{9}$/.test(digits) ? digits : "";
    }

    function getSavedParentContactLocal(enrollmentId) {
        const cleanId = String(enrollmentId || "").trim().toUpperCase();
        if (!cleanId) return null;
        try {
            const raw = localStorage.getItem(`oav_parent_contact_${cleanId}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                const mob = normalizeIndianMobile(parsed && parsed.parent_mobile);
                if (mob) return { parent_mobile: mob, parent_name: parsed.parent_name || "" };
            }
        } catch (e) {}
        for (const key of ["oav_current_student", "oav_student_session"]) {
            try {
                const s = JSON.parse(localStorage.getItem(key) || "null");
                if (s && String(s.enrollment_id || "").trim().toUpperCase() === cleanId) {
                    const mob = normalizeIndianMobile(s.parent_mobile);
                    if (mob) return { parent_mobile: mob, parent_name: s.parent_name || "" };
                }
            } catch (e) {}
        }
        return null;
    }

    function persistParentContactLocal(enrollmentId, parentMobile, parentName) {
        const cleanId = String(enrollmentId || "").trim().toUpperCase();
        const mob = normalizeIndianMobile(parentMobile);
        if (!cleanId || !mob) return;
        const cleanName = String(parentName || "").trim();
        try {
            localStorage.setItem(`oav_parent_contact_${cleanId}`, JSON.stringify({
                parent_mobile: mob,
                parent_name: cleanName,
                updatedAt: new Date().toISOString()
            }));
            for (const key of ["oav_current_student", "oav_student_session"]) {
                const raw = localStorage.getItem(key);
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                if (parsed && String(parsed.enrollment_id || "").trim().toUpperCase() === cleanId) {
                    parsed.parent_mobile = mob;
                    if (cleanName || !parsed.parent_name) parsed.parent_name = cleanName || parsed.parent_name || "";
                    localStorage.setItem(key, JSON.stringify(parsed));
                }
            }
        } catch (e) {}
    }

    function mergePreservedParentContact(student) {
        if (!student || !student.enrollment_id) return student;
        const sMob = normalizeIndianMobile(student.mobile);
        const dbPMob = normalizeIndianMobile(student.parent_mobile);
        if (dbPMob && dbPMob !== sMob) {
            persistParentContactLocal(student.enrollment_id, dbPMob, student.parent_name || "");
            return { ...student, parent_mobile: dbPMob };
        }
        const saved = getSavedParentContactLocal(student.enrollment_id);
        if (saved && saved.parent_mobile && saved.parent_mobile !== sMob) {
            return {
                ...student,
                parent_mobile: saved.parent_mobile,
                parent_name: student.parent_name || saved.parent_name || ""
            };
        }
        return student;
    }

    function generateEnrollmentId() {
        const num = Math.floor(100000 + Math.random() * 900000);
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let suffix = "";
        for (let i = 0; i < 4; i++) {
            suffix += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return `OAV-${num}-${suffix}`;
    }

    function jsonResponse(data, status = 200) {
        return new Response(JSON.stringify(data), {
            status,
            headers: { "Content-Type": "application/json" }
        });
    }

    function computeRollNo(student) {
        if (!student) return "—";
        if (student.roll_no) return String(student.roll_no).padStart(2, "0");
        const key = String(student.enrollment_id || "").trim().toUpperCase();
        if (ENROLLMENT_ROLL_MAP[key]) return ENROLLMENT_ROLL_MAP[key];
        const numericId = Number(student.id);
        if (numericId && !isNaN(numericId)) {
            return String(numericId <= 32 ? numericId + 32 : numericId).padStart(2, "0");
        }
        return "—";
    }

    // Helper: format Google Drive URLs for direct <img> display via Google CDN
    function formatDriveImageUrl(url) {
        if (!url || typeof url !== "string") return "";
        if (url.startsWith("data:image/") || url.startsWith("blob:")) return url;
        const driveMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (driveMatch && driveMatch[1]) {
            return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
        }
        return url;
    }
    window.formatDriveImageUrl = formatDriveImageUrl;

    // Ultra-reliable Google Drive upload helper (Vercel Serverless Relay + Direct text/plain CORS fallback)
    async function relayToGoogleDrive(webhookUrl, payload) {
        if (!webhookUrl || !webhookUrl.startsWith("https://script.google.com/")) return null;
        const secretKey = localStorage.getItem("oav_drive_secret_key") || window.OAV_DRIVE_SECRET_KEY || "oav_mantra_vault_secure_2026_9971";
        const securePayload = { secretKey, ...payload };

        // 1. Try Vercel Serverless Relay (Same-origin, bypasses browser CORS)
        try {
            const vRes = await nativeFetch("/api/drive-upload", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ webhookUrl, ...securePayload })
            });
            if (vRes.ok) {
                const vData = await vRes.json().catch(() => ({}));
                if (vData && (vData.fileUrl || vData.webViewLink || vData.success)) return vData;
            }
        } catch (e) { }

        // 2. Direct browser fetch with text/plain fallback
        try {
            const dRes = await nativeFetch(webhookUrl, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify(securePayload)
            });
            return await dRes.json().catch(() => ({}));
        } catch (e) {
            return null;
        }
    }

    const FALLBACK_COURSES = {
        "VI": [
            { id: 1, title: "Mathematics Mastery", subject: "Mathematics", description: "Whole numbers, basic geometry, fractions and decimals." },
            { id: 2, title: "Science Foundations", subject: "Science", description: "Concepts, experiments and practice questions." },
            { id: 3, title: "English Communication", subject: "English", description: "Grammar essentials, comprehension and vocabulary." },
            { id: 4, title: "Social Studies Explorer", subject: "Social Studies", description: "Our earth, early civilizations and civic life." }
        ],
        "VII": [
            { id: 5, title: "Mathematics Mastery", subject: "Mathematics", description: "Integers, fractions, algebraic expressions and equations." },
            { id: 6, title: "Science Mastery", subject: "Science", description: "Nutrition, heat, physical & chemical changes, respiration." },
            { id: 7, title: "English Communication", subject: "English", description: "Grammar, prose, poetry and writing skills." },
            { id: 8, title: "Social Studies Explorer", subject: "Social Studies", description: "Medieval history, environment and democratic government." }
        ],
        "VIII": [
            { id: 9, title: "Mathematics Mastery", subject: "Mathematics", description: "Rational numbers, linear equations, geometry and mensuration." },
            { id: 10, title: "Science Advanced Concepts", subject: "Science", description: "Force, pressure, cell structure, metals and reproduction." },
            { id: 11, title: "English Literature & Grammar", subject: "English", description: "Advanced grammar, essays and reading comprehension." },
            { id: 12, title: "Social Studies Explorer", subject: "Social Studies", description: "Modern Indian history, resources and constitution." }
        ],
        "IX": [
            { id: 13, title: "Mathematics Board Foundation", subject: "Mathematics", description: "Number systems, polynomials, coordinate geometry and triangles." },
            { id: 14, title: "Advanced Secondary Science", subject: "Science", description: "Matter, atoms, motion, force, gravitation and cells." },
            { id: 15, title: "English Literature & Language", subject: "English", description: "Language and literature for competitive excellence." },
            { id: 16, title: "Social Sciences Comprehensive", subject: "Social Studies", description: "Democratic politics, contemporary India and economics." }
        ],
        "X": [
            { id: 17, title: "Board Examination Mathematics", subject: "Mathematics", description: "Real numbers, quadratics, trigonometry, statistics & tests." },
            { id: 18, title: "Board Physics & Chemistry Special", subject: "Science", description: "Chemical reactions, electricity, magnetic effects & life processes." },
            { id: 19, title: "Board Examination English", subject: "English", description: "First Flight, Footprints without Feet and board composition." },
            { id: 20, title: "Board Social Sciences Mastery", subject: "Social Studies", description: "Nationalism, resources, power sharing and development." }
        ]
    };

    const SupabaseAPI = {
        url: SUPABASE_URL,
        key: SUPABASE_ANON_KEY,

        // 1. Enroll New Student (with input validation & duplicate protection)
        async enrollStudent(data) {
            const full_name = String(data.name || data.fullName || data.full_name || "").trim().replace(/\s+/g, " ");
            const mobile = String(data.mobile || "").replace(/\D/g, "").slice(-10);
            const email = String(data.email || "").trim().toLowerCase();
            const student_class = String(data.class || data.studentClass || data.student_class || "VI").trim().toUpperCase();
            const school_type = String(data.schoolType || data.school_type || "OAV").trim();
            const city = String(data.city || "").trim();
            const school = String(data.school || "").trim();

            if (!/^[A-Za-z .'-]{2,80}$/.test(full_name) ||
                !/^[6-9]\d{9}$/.test(mobile) ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
                !/^(VI|VII|VIII|IX|X)$/i.test(student_class) ||
                !city) {
                const err = new Error("Please provide valid student enrollment details.");
                err.status = 400;
                throw err;
            }

            // Prevent duplicate enrollments for the same mobile number or email
            const existingRes = await sbFetch(
                `students?or=(mobile.eq.${encodeURIComponent(mobile)},email.eq.${encodeURIComponent(email)})&order=id.desc&limit=1&select=*`
            );
            if (existingRes.ok) {
                const existingList = await existingRes.json().catch(() => []);
                const existing = existingList && existingList[0];
                if (existing) {
                    if (existing.status === "active" || existing.status === "verified") {
                        const err = new Error("An active student account is already registered with this mobile number or email. Please log in directly to your study room dashboard.");
                        err.status = 409;
                        throw err;
                    }
                    // Reuse pending enrollment instead of duplicating rows
                    await sbFetch(`students?enrollment_id=eq.${encodeURIComponent(existing.enrollment_id)}`, {
                        method: "PATCH",
                        body: JSON.stringify({ full_name, student_class, school_type, city, school })
                    }).catch(() => {});
                    const updatedStudent = { ...existing, full_name, student_class, school_type, city, school };
                    localStorage.setItem("oav_current_enrollment", existing.enrollment_id);
                    localStorage.setItem("oav_current_student", JSON.stringify(updatedStudent));
                    return { success: true, enrollmentId: existing.enrollment_id, student: updatedStudent, updated: true };
                }
            }

            const enrollment_id = data.enrollmentId || data.enrollment_id || generateEnrollmentId();
            const payload = {
                enrollment_id,
                full_name,
                mobile,
                email,
                student_class,
                school_type,
                city,
                school,
                status: "pending_payment"
            };

            const res = await sbFetch("students", {
                method: "POST",
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({ message: "Enrollment failed" }));
                const err = new Error(errData.message || "Failed to create student in Supabase.");
                err.status = res.status || 400;
                throw err;
            }

            const result = await res.json();
            const student = Array.isArray(result) ? result[0] : payload;
            localStorage.setItem("oav_current_enrollment", enrollment_id);
            localStorage.setItem("oav_current_student", JSON.stringify(student));
            return { success: true, enrollmentId: enrollment_id, student };
        },

        // 2. Submit Payment Claim (Schema-safe retries + Google Drive backup)
        async submitPayment(data) {
            const rawTx = String(data.transactionId || data.transaction_id || "").trim();
            const rawScreenshot = typeof data.paymentScreenshot === "string" ? data.paymentScreenshot : (typeof data.payment_screenshot === "string" ? data.payment_screenshot : "");
            const hasTx = rawTx.length >= 5;
            const hasScreenshot = rawScreenshot.startsWith("data:image/") || rawScreenshot.length > 50;

            if (!hasTx && !hasScreenshot) {
                throw new Error("Payment proof required: Please enter a valid Transaction / UTR ID OR upload a payment screenshot.");
            }

            const enrollment_id = String(data.enrollmentId || data.enrollment_id || "").trim();
            if (!enrollment_id) {
                throw new Error("Missing Enrollment ID. Please complete registration first.");
            }

            const payment_date = String(data.paymentDate || data.payment_date || new Date().toISOString().slice(0, 10));
            const payment_method = String(data.paymentMethod || data.payment_method || "quickupi").trim();
            const txnToSave = hasTx ? rawTx : `PROOF-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

            const payload = {
                enrollment_id,
                amount: Number(data.amount) || 500,
                transaction_id: txnToSave,
                payment_date,
                payment_method,
                status: "pending_verification"
            };

            if (hasScreenshot) {
                payload.payment_screenshot = rawScreenshot;
            }

            let driveFileUrl = null;
            const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";
            const webhookUrl = localStorage.getItem("oav_drive_webhook_url") || window.OAV_DRIVE_WEBHOOK_URL || DEFAULT_DRIVE_WEBHOOK;
            if (webhookUrl && webhookUrl.startsWith("https://script.google.com/") && hasScreenshot) {
                try {
                    const dData = await relayToGoogleDrive(webhookUrl, {
                        action: "upload_payment",
                        folderType: "payments",
                        base64Data: rawScreenshot,
                        studentName: data.studentName || data.name || enrollment_id,
                        enrollmentId: enrollment_id,
                        transactionId: txnToSave,
                        amount: 500,
                        paymentDate: payment_date
                    });
                    if (dData && (dData.fileUrl || dData.webViewLink)) {
                        driveFileUrl = dData.fileUrl || dData.webViewLink;
                        payload.drive_file_url = driveFileUrl;
                        payload.payment_screenshot = driveFileUrl;
                    }
                } catch (dErr) {
                    console.warn("[Supabase Bridge] Payment proof Drive upload warning:", dErr);
                }
            }

            // Schema-safe write: gracefully handles DBs missing drive_file_url / payment_screenshot columns
            const writeResult = await sbWriteSchemaSafe("payments", "POST", payload);
            if (!writeResult.ok) {
                const errMsg = (writeResult.error && writeResult.error.message) || "Failed to record payment in Supabase.";
                throw new Error(errMsg);
            }

            if (hasScreenshot) {
                try {
                    localStorage.setItem(`oav_payment_proof_${enrollment_id}`, driveFileUrl || rawScreenshot);
                    const localPayments = JSON.parse(localStorage.getItem("oav_payments") || "[]");
                    localPayments.unshift({
                        enrollment_id,
                        transaction_id: txnToSave,
                        payment_screenshot: driveFileUrl || rawScreenshot,
                        drive_file_url: driveFileUrl || null,
                        amount: 500,
                        payment_date,
                        payment_method,
                        status: "pending_verification"
                    });
                    localStorage.setItem("oav_payments", JSON.stringify(localPayments.slice(0, 20)));
                } catch (e) { }
            }

            await sbFetch(`students?enrollment_id=eq.${encodeURIComponent(enrollment_id)}`, {
                method: "PATCH",
                body: JSON.stringify({ status: "payment_review" })
            }).catch(console.warn);

            return {
                success: true,
                driveUploaded: Boolean(driveFileUrl),
                driveFileUrl: driveFileUrl || null,
                message: "Payment submitted for administrator verification."
            };
        },

        // 3. Student Login with Status Enforcement
        async loginStudent(enrollmentId, mobile) {
            const cleanId = String(enrollmentId || "").trim().toUpperCase();
            const cleanMobile = String(mobile || "").replace(/\D/g, "").slice(-10);

            if (!cleanId) throw new Error("Please enter your Enrollment ID.");
            if (!cleanMobile || cleanMobile.length !== 10) {
                throw new Error("Please enter your registered 10-digit mobile number.");
            }

            const altId = cleanId.startsWith("OAV-") ? cleanId : `OAV-${cleanId}`;
            const res = await sbFetch(`students?or=(enrollment_id.eq.${encodeURIComponent(cleanId)},enrollment_id.eq.${encodeURIComponent(altId)})&mobile=eq.${encodeURIComponent(cleanMobile)}&select=*`);
            if (!res.ok) throw new Error("Failed to connect to authentication server.");

            const students = await res.json();
            if (!students || students.length === 0) {
                throw new Error("No student account found with this Enrollment ID or Mobile Number. Please check your credentials or enroll on the homepage.");
            }

            const student = students[0];

            if (student.status === "payment_review" || student.status === "pending_verification") {
                const err = new Error("⏳ Verification Pending: Your payment has been received and is currently under review by our admin team. Once approved in the admin control panel, you will be able to log in. Please try again in some time (usually 15-30 minutes).");
                err.status = 403;
                err.code = "PAYMENT_UNDER_REVIEW";
                throw err;
            }
            if (student.status === "pending_payment") {
                const err = new Error("💳 Payment Required: Please complete your ₹500 enrollment fee payment and submit your transaction ID on the homepage.");
                err.status = 403;
                err.code = "PAYMENT_REQUIRED";
                throw err;
            }
            if (student.status === "rejected") {
                const err = new Error("❌ Payment Rejected: Your payment claim could not be verified by the admin team. Please contact helpline at +91 89175 31123.");
                err.status = 403;
                err.code = "PAYMENT_REJECTED";
                throw err;
            }
            if (student.status === "suspended") {
                const err = new Error("⛔ Account Suspended: Your access has been paused by the administrator. Please contact helpline at +91 89175 31123.");
                err.status = 403;
                err.code = "ACCOUNT_SUSPENDED";
                throw err;
            }

            const enriched = mergePreservedParentContact({ ...student, roll_no: computeRollNo(student) });
            localStorage.setItem("oav_student_session", JSON.stringify(enriched));
            localStorage.setItem("oav_current_student", JSON.stringify(enriched));
            localStorage.setItem("oav_current_enrollment", enriched.enrollment_id);
            return { success: true, student: enriched, redirect: "dashboard.html" };
        },

        // 4. Refresh Current Student Session Against Live Database
        async getCurrentStudent() {
            const cached = localStorage.getItem("oav_student_session") || localStorage.getItem("oav_current_student");
            if (!cached) return null;
            try {
                const local = JSON.parse(cached);
                if (!local || !local.enrollment_id) return null;
                const res = await sbFetch(`students?enrollment_id=eq.${encodeURIComponent(local.enrollment_id)}&select=*`);
                if (res.ok) {
                    const list = await res.json();
                    if (list && list.length > 0) {
                        const merged = mergePreservedParentContact({ ...list[0], roll_no: computeRollNo(list[0]) });
                        if (merged.status !== "active" && merged.status !== "verified") {
                            localStorage.removeItem("oav_student_session");
                            localStorage.removeItem("oav_current_student");
                            localStorage.removeItem("oav_current_enrollment");
                            return merged;
                        }
                        localStorage.setItem("oav_student_session", JSON.stringify(merged));
                        localStorage.setItem("oav_current_student", JSON.stringify(merged));
                        return merged;
                    } else {
                        // Student record deleted from DB
                        localStorage.removeItem("oav_student_session");
                        localStorage.removeItem("oav_current_student");
                        localStorage.removeItem("oav_current_enrollment");
                        return null;
                    }
                }
                return mergePreservedParentContact(local);
            } catch (e) {
                return null;
            }
        },

        // 4b. Complete Student Dashboard Bundle (Student + Courses + Real Payments)
        async getDashboardData() {
            const student = await this.getCurrentStudent();
            if (!student) return null;

            const isActive = student.status === "active" || student.status === "verified";
            const grade = String(student.student_class || "VI").toUpperCase();

            const [cRes, pRes] = await Promise.all([
                isActive ? sbFetch(`courses?published=eq.true&student_class=eq.${encodeURIComponent(grade)}&select=id,title,subject,description`).catch(() => null) : Promise.resolve(null),
                sbFetch(`payments?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}&order=id.desc&select=amount,transaction_id,payment_date,payment_method,status`).catch(() => null)
            ]);

            let courses = [];
            if (isActive) {
                if (cRes && cRes.ok) {
                    courses = (await cRes.json().catch(() => [])) || [];
                }
                if (!courses.length) {
                    courses = FALLBACK_COURSES[grade] || FALLBACK_COURSES["VI"];
                }
            }

            let payments = [];
            if (pRes && pRes.ok) {
                payments = (await pRes.json().catch(() => [])) || [];
            }

            return {
                authenticated: isActive,
                student,
                courses,
                payments
            };
        },

        // 5. Get Lessons for a Grade
        async getLessons(studentClass) {
            const cleanClass = String(studentClass || "VI").toUpperCase();
            const res = await sbFetch(`lessons?student_class=eq.${encodeURIComponent(cleanClass)}&order=position.asc,id.asc&select=*`);
            if (!res.ok) return [];
            return (await res.json().catch(() => [])) || [];
        },

        // 6. Get Study Notes for a Grade
        async getStudyNotes(studentClass) {
            const cleanClass = String(studentClass || "VI").toUpperCase();
            const res = await sbFetch(`study_notes?student_class=eq.${encodeURIComponent(cleanClass)}&order=id.desc&select=*`);
            if (!res.ok) return [];
            return (await res.json().catch(() => [])) || [];
        },

        async getNotes(studentClass) {
            return this.getStudyNotes(studentClass);
        },

        // 7. Get Active Announcements
        async getAnnouncements() {
            const res = await sbFetch(`announcements?is_active=eq.true&order=created_at.desc&select=*`);
            if (!res.ok) return [];
            return (await res.json().catch(() => [])) || [];
        },

        // 8. Save View Status or Mark/Unmark Lesson Progress
        async saveProgress(enrollmentId, lessonId, completed = true, status = "") {
            if (!enrollmentId || !lessonId) return { success: true };
            const cleanId = String(enrollmentId).trim();
            const numLesson = Number(lessonId);

            if (status === "viewed") {
                try {
                    const chk = await sbFetch(`lesson_progress?enrollment_id=eq.${encodeURIComponent(cleanId)}&lesson_id=eq.${numLesson}&select=lesson_id,status,completed_at`);
                    if (chk.ok) {
                        const existing = await chk.json().catch(() => []);
                        if (existing && existing[0] && (existing[0].status === "completed" || (existing[0].status !== "viewed" && existing[0].completed_at))) {
                            return { success: true, alreadyCompleted: true };
                        }
                    }
                    await sbWriteSchemaSafe("lesson_progress", "POST", {
                        enrollment_id: cleanId,
                        lesson_id: numLesson,
                        status: "viewed",
                        viewed_at: new Date().toISOString(),
                        completed_at: null
                    }, { prefer: "resolution=merge-duplicates,return=representation" });
                } catch (e) { }
                return { success: true, status: "viewed" };
            }

            if (completed === false) {
                await sbFetch(
                    `lesson_progress?enrollment_id=eq.${encodeURIComponent(cleanId)}&lesson_id=eq.${numLesson}`,
                    { method: "DELETE" }
                ).catch(console.warn);
                return { success: true, completed: false };
            }

            const nowIso = new Date().toISOString();
            const payload = {
                enrollment_id: cleanId,
                lesson_id: numLesson,
                status: "completed",
                viewed_at: nowIso,
                completed_at: nowIso
            };
            await sbWriteSchemaSafe("lesson_progress", "POST", payload, {
                prefer: "resolution=merge-duplicates,return=representation"
            }).catch(console.warn);
            return { success: true, completed: true, status: "completed" };
        },

        // 8b. Retrieve Lesson Progress + Real Quiz History
        async getProgress(enrollmentId, studentClass) {
            const studentStr = localStorage.getItem("oav_current_student");
            const studentObj = studentStr ? JSON.parse(studentStr) : {};
            const cleanId = enrollmentId || studentObj.enrollment_id;
            const targetGrade = String(studentClass || studentObj.student_class || "VI").toUpperCase();

            let completed_lesson_ids = [];
            let viewed_lesson_ids = [];
            let quiz_results = [];
            let totalLessons = 0;

            let lpRes = cleanId ? await sbFetch(`lesson_progress?enrollment_id=eq.${encodeURIComponent(cleanId)}&select=lesson_id,status,completed_at,viewed_at`).catch(() => null) : null;
            if (lpRes && !lpRes.ok && cleanId) {
                lpRes = await sbFetch(`lesson_progress?enrollment_id=eq.${encodeURIComponent(cleanId)}&select=lesson_id`).catch(() => null);
            }

            const [qRes, lRes] = await Promise.all([
                cleanId ? sbFetch(`quiz_results?enrollment_id=eq.${encodeURIComponent(cleanId)}&order=id.desc&select=id,subject,score,total,created_at`).catch(() => null) : Promise.resolve(null),
                sbFetch(`lessons?student_class=eq.${encodeURIComponent(targetGrade)}&select=id`).catch(() => null)
            ]);

            if (lpRes && lpRes.ok) {
                const rows = await lpRes.json().catch(() => []);
                viewed_lesson_ids = rows.map(r => r.lesson_id);
                completed_lesson_ids = rows
                    .filter(r => r.status === "completed" || (!Object.prototype.hasOwnProperty.call(r, "status") && r.lesson_id) || (r.status !== "viewed" && r.completed_at))
                    .map(r => r.lesson_id);
            }
            if (qRes && qRes.ok) {
                quiz_results = (await qRes.json().catch(() => [])) || [];
            }
            if (lRes && lRes.ok) {
                const lessons = await lRes.json().catch(() => []);
                totalLessons = Array.isArray(lessons) ? lessons.length : 0;
            }

            if (completed_lesson_ids.length === 0) {
                const localDone = JSON.parse(localStorage.getItem(`oav_done_${targetGrade}`) || "[]");
                if (localDone.length > 0) completed_lesson_ids = localDone;
            }
            if (totalLessons === 0) totalLessons = 18;

            const completedLessons = completed_lesson_ids.length;
            const percentage = totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

            return {
                completed_lesson_ids,
                viewed_lesson_ids,
                totalLessons,
                completedLessons,
                percentage,
                quiz_results
            };
        },

        // 8c. Save Quiz Result
        async saveQuizResult(data) {
            const studentStr = localStorage.getItem("oav_current_student");
            const studentObj = studentStr ? JSON.parse(studentStr) : {};
            const enrollment_id = data.enrollmentId || data.enrollment_id || studentObj.enrollment_id;
            const student_class = String(data.class || data.student_class || studentObj.student_class || "VI").toUpperCase();
            const subject = String(data.subject || "Comprehensive").slice(0, 100);
            const score = Number(data.score) || 0;
            const total = Number(data.total) || 1;

            if (enrollment_id) {
                await sbWriteSchemaSafe("quiz_results", "POST", {
                    enrollment_id,
                    student_class,
                    subject,
                    score,
                    total
                });
            }
            return { success: true, score, total, percentage: Math.round((score / total) * 100) };
        },

        // 9. Update Student Photo (Schema-safe)
        async updateStudentPhoto(enrollmentId, photo, drivePhotoUrl) {
            if (!enrollmentId) return { success: false, error: "No enrollment ID" };
            const cleanId = String(enrollmentId).trim().toUpperCase();

            const photoToStore = drivePhotoUrl || photo;
            const patchPayload = { photo: photoToStore };
            if (drivePhotoUrl) {
                patchPayload.drive_photo_url = drivePhotoUrl;
            }

            await sbWriteSchemaSafe(`students?enrollment_id=eq.${encodeURIComponent(cleanId)}`, "PATCH", patchPayload);

            try {
                const localStudents = JSON.parse(localStorage.getItem("oav_students") || "[]");
                const idx = localStudents.findIndex(s => String(s.enrollment_id || s.enrollmentId || "").trim().toUpperCase() === cleanId);
                if (idx !== -1) {
                    localStudents[idx].photo = photo;
                    if (drivePhotoUrl) localStudents[idx].drive_photo_url = drivePhotoUrl;
                    localStorage.setItem("oav_students", JSON.stringify(localStudents));
                }
                localStorage.setItem(`oav_student_photo_${cleanId}`, photo);
                if (drivePhotoUrl) localStorage.setItem(`oav_student_drive_photo_${cleanId}`, drivePhotoUrl);
            } catch (e) { }

            return { success: true, photo, drivePhotoUrl };
        },

        // 10. Save & Verify Parent/Guardian Mobile Number
        async saveParentContact(enrollmentId, studentMobile, parentMobile, parentName) {
            const cleanId = String(enrollmentId || "").trim().toUpperCase();
            const stuMob = normalizeIndianMobile(studentMobile);
            const parMob = normalizeIndianMobile(parentMobile);
            const cleanParentName = String(parentName || "").trim().replace(/\s+/g, " ").slice(0, 120);

            if (!cleanId) throw new Error("Enrollment ID is required.");
            if (!parMob) throw new Error("Please enter a valid 10-digit Indian Parent/Guardian mobile number.");
            if (stuMob && parMob === stuMob) {
                throw new Error("Parent/Guardian mobile number must be different from your own registered mobile number.");
            }

            const patch = { parent_mobile: parMob };
            if (cleanParentName) patch.parent_name = cleanParentName;

            const wr = await sbWriteSchemaSafe(`students?enrollment_id=eq.${encodeURIComponent(cleanId)}`, "PATCH", patch);
            if (!wr.ok) {
                throw new Error((wr.error && wr.error.message) || "Failed to save parent mobile number.");
            }

            // Persist cleanly in session/localStorage & per-enrollment fallback
            persistParentContactLocal(cleanId, parMob, cleanParentName);
            try {
                const cur = JSON.parse(localStorage.getItem("oav_current_student") || "{}");
                const merged = { ...cur, parent_mobile: parMob, parent_name: cleanParentName || cur.parent_name || "" };
                localStorage.setItem("oav_current_student", JSON.stringify(merged));
                localStorage.setItem("oav_student_session", JSON.stringify(merged));
                return { success: true, parent_mobile: parMob, parent_name: merged.parent_name, student: merged };
            } catch (e) {
                return { success: true, parent_mobile: parMob, parent_name: cleanParentName };
            }
        }
    };

    // --- Transparent Fetch Proxy for Vercel Serverless Execution ---
    window.fetch = async function (input, init = {}) {
        if (init && init.__supabase_direct) {
            return nativeFetch(input, init);
        }

        const rawUrl = typeof input === "string" ? input : (input && input.url ? input.url : "");
        const url = rawUrl.replace(/^http:\/\/[^/]+/, "").replace(/^https:\/\/[^/]+/, "");

        if (!url.startsWith("/api/")) {
            return nativeFetch(input, init);
        }

        // On localhost:3000, hit the local Node server first
        if ((window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && window.location.port === "3000") {
            try {
                const localRes = await nativeFetch(input, init);
                if (localRes.status !== 404 && localRes.status !== 502) {
                    return localRes;
                }
            } catch (e) { }
        }

        // Security: Never authenticate admin in client JS — forward all /api/admin* calls to Vercel Serverless /api/admin
        if (url === "/api/admin" || url.startsWith("/api/admin/") || url.startsWith("/api/admin?")) {
            let targetUrl = rawUrl;
            if (url.startsWith("/api/admin/")) {
                const qIndex = url.indexOf("?");
                const subPath = qIndex >= 0 ? url.slice("/api/admin/".length, qIndex) : url.slice("/api/admin/".length);
                const extraQuery = qIndex >= 0 ? `&${url.slice(qIndex + 1)}` : "";
                targetUrl = `/api/admin?route=${encodeURIComponent(subPath)}${extraQuery}`;
            }
            return nativeFetch(targetUrl, { ...init, credentials: init.credentials || "include" });
        }

        // Forward cron triggers directly to serverless endpoint
        if (url.startsWith("/api/cron/")) {
            return nativeFetch(rawUrl, init);
        }

        // Forward Parent/Guardian contact save to Vercel Serverless first (falls back to Supabase bridge if 404/502)
        if (url.startsWith("/api/student/parent-contact") && String(init.method || "GET").toUpperCase() === "POST") {
            let parsedBody = {};
            try { parsedBody = typeof init.body === "string" ? JSON.parse(init.body) : (init.body || {}); } catch (e) { }
            try {
                const srvRes = await nativeFetch("/api/student-parent-contact", { ...init, credentials: init.credentials || "include" });
                if (srvRes.status !== 404 && srvRes.status !== 502 && srvRes.status !== 503) {
                    if (srvRes.ok) {
                        const cloneData = await srvRes.clone().json().catch(() => null);
                        if (cloneData && cloneData.parent_mobile) {
                            persistParentContactLocal(
                                (cloneData.student && cloneData.student.enrollment_id) || parsedBody.enrollmentId || parsedBody.enrollment_id || (JSON.parse(localStorage.getItem("oav_current_student") || "{}").enrollment_id),
                                cloneData.parent_mobile,
                                cloneData.parent_name
                            );
                        }
                    }
                    return srvRes;
                }
            } catch (e) { }
            try {
                const saved = JSON.parse(localStorage.getItem("oav_current_student") || "{}");
                const res = await SupabaseAPI.saveParentContact(
                    parsedBody.enrollmentId || parsedBody.enrollment_id || saved.enrollment_id,
                    parsedBody.studentMobile || parsedBody.mobile || saved.mobile,
                    parsedBody.parentMobile || parsedBody.parent_mobile,
                    parsedBody.parentName || parsedBody.parent_name
                );
                return jsonResponse(res, 200);
            } catch (err) {
                return jsonResponse({ error: err.message || "Failed to save parent mobile." }, 400);
            }
        }

        const reqMethod = String(init.method || "GET").toUpperCase();
        let body = {};
        if (init.body) {
            try { body = typeof init.body === "string" ? JSON.parse(init.body) : init.body; } catch (e) { }
        }

        try {
            if (url.startsWith("/api/enroll")) {
                const res = await SupabaseAPI.enrollStudent(body);
                return jsonResponse(res, 201);
            }
            if (url.startsWith("/api/payments") || url.startsWith("/api/payment")) {
                const res = await SupabaseAPI.submitPayment(body);
                return jsonResponse(res, 200);
            }
            if (url.startsWith("/api/student/login") || url.startsWith("/api/login")) {
                const res = await SupabaseAPI.loginStudent(body.enrollmentId || body.enrollment_id, body.mobile);
                return jsonResponse(res, 200);
            }
            if (url.startsWith("/api/student/logout")) {
                localStorage.removeItem("oav_current_student");
                localStorage.removeItem("oav_student_session");
                localStorage.removeItem("oav_current_enrollment");
                return jsonResponse({ success: true }, 200);
            }
            if (url.startsWith("/api/student/me")) {
                const student = await SupabaseAPI.getCurrentStudent();
                if (!student) return jsonResponse({ authenticated: false, error: "Unauthorized" }, 401);
                if (student.status !== "active" && student.status !== "verified") {
                    return jsonResponse({ authenticated: false, status: student.status, error: "Your account is not active." }, 403);
                }
                return jsonResponse({ authenticated: true, student }, 200);
            }
            if (url.startsWith("/api/dashboard")) {
                const dash = await SupabaseAPI.getDashboardData();
                if (!dash) return jsonResponse({ error: "Unauthorized" }, 401);
                return jsonResponse(dash, 200);
            }
            if (url.startsWith("/api/student/photo") && reqMethod === "POST") {
                const saved = JSON.parse(localStorage.getItem("oav_current_student") || "{}");
                const targetId = body.enrollmentId || body.enrollment_id || saved.enrollment_id;
                const photo = body.photo || body.highResPhoto;
                let driveFileUrl = body.driveFileUrl || body.drive_photo_url || null;
                let driveUploaded = Boolean(driveFileUrl);

                const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";
                const webhookUrl = localStorage.getItem("oav_drive_webhook_url") || window.OAV_DRIVE_WEBHOOK_URL || DEFAULT_DRIVE_WEBHOOK;
                if (!driveFileUrl && webhookUrl && webhookUrl.startsWith("https://script.google.com/") && photo) {
                    try {
                        const dData = await relayToGoogleDrive(webhookUrl, {
                            action: "upload_photo",
                            folderType: "photos",
                            base64Data: photo,
                            studentName: body.studentName || saved.full_name || targetId,
                            enrollmentId: targetId,
                            studentClass: body.studentClass || saved.student_class || "VI"
                        });
                        if (dData && (dData.fileUrl || dData.webViewLink)) {
                            driveUploaded = true;
                            driveFileUrl = dData.fileUrl || dData.webViewLink;
                        }
                    } catch (dErr) {
                        console.warn("[Supabase Bridge] Drive webhook error:", dErr);
                    }
                }

                if (targetId && photo) {
                    await SupabaseAPI.updateStudentPhoto(targetId, photo, driveFileUrl);
                }
                return jsonResponse({ success: true, photo: driveFileUrl || photo, driveUploaded, driveFileUrl }, 200);
            }
            if (url.startsWith("/api/lessons")) {
                const params = new URLSearchParams(url.includes("?") ? url.slice(url.indexOf("?")) : "");
                const studentClass = params.get("class") || "VI";
                const lessons = await SupabaseAPI.getLessons(studentClass);
                return jsonResponse({ lessons, studentClass }, 200);
            }
            if (url.startsWith("/api/notes")) {
                const params = new URLSearchParams(url.includes("?") ? url.slice(url.indexOf("?")) : "");
                const studentClass = params.get("class") || "VI";
                const notes = await SupabaseAPI.getStudyNotes(studentClass);
                return jsonResponse({ notes, studentClass }, 200);
            }
            if (url.startsWith("/api/announcements")) {
                const announcements = await SupabaseAPI.getAnnouncements();
                return jsonResponse({ announcements }, 200);
            }
            if (url.startsWith("/api/progress")) {
                const studentObj = JSON.parse(localStorage.getItem("oav_current_student") || "{}");
                if (reqMethod === "GET") {
                    const progressData = await SupabaseAPI.getProgress(studentObj.enrollment_id, studentObj.student_class);
                    return jsonResponse(progressData, 200);
                } else {
                    const eId = body.enrollmentId || body.enrollment_id || studentObj.enrollment_id;
                    const lId = body.lessonId || body.lesson_id;
                    const status = body.status || "";
                    const completed = body.completed !== false;
                    const saveRes = await SupabaseAPI.saveProgress(eId, lId, completed, status);
                    return jsonResponse({ success: true, completed: saveRes.completed, status: saveRes.status || (completed ? "completed" : "removed") }, 200);
                }
            }
            if (url.startsWith("/api/quiz") && reqMethod === "POST") {
                const res = await SupabaseAPI.saveQuizResult(body);
                return jsonResponse(res, 200);
            }
        } catch (apiErr) {
            console.warn("Supabase API Bridge fallback error:", apiErr);
            const status = apiErr.status || (["PAYMENT_UNDER_REVIEW", "PAYMENT_REQUIRED", "PAYMENT_REJECTED", "ACCOUNT_SUSPENDED"].includes(apiErr.code) ? 403 : 400);
            return jsonResponse({ error: apiErr.message || "Operation failed", code: apiErr.code }, status);
        }

        return nativeFetch(input, init);
    };

    window.OAV_SUPABASE = SupabaseAPI;
    console.log("⚡ OAV Mantra Universal Supabase API Bridge Ready.");
})();
