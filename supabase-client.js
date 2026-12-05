/**
 * OAV Mantra - Secure Client API Adapter
 * All database mutations and student/curriculum reads route through
 * authenticated server-side /api/* endpoints using HttpOnly session cookies.
 */
(function () {
    "use strict";

    function resolveApiBase() {
        if (window.location.protocol === "file:") return "http://localhost:3000";
        if ((window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && window.location.port && window.location.port !== "3000") {
            return `http://${window.location.hostname}:3000`;
        }
        return "";
    }

    const API_BASE = resolveApiBase();

    function getStudentRollNo(student) {
        if (!student) return "—";
        if (student.roll_no) return String(student.roll_no).padStart(2, "0");
        const numId = Number(student.id);
        if (Number.isFinite(numId) && numId > 0) {
            return String(numId <= 32 ? numId + 32 : numId).padStart(2, "0");
        }
        return "—";
    }

    function formatDriveImageUrl(url) {
        if (!url || typeof url !== "string") return "";
        const trimmed = url.trim();
        if (trimmed.startsWith("data:image/") && !trimmed.toLowerCase().startsWith("data:image/svg")) {
            return trimmed;
        }
        if (trimmed.startsWith("blob:")) return trimmed;
        const driveMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/) || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (driveMatch && driveMatch[1]) {
            return `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveMatch[1])}`;
        }
        return /^https?:\/\//i.test(trimmed) ? trimmed : "";
    }
    window.formatDriveImageUrl = formatDriveImageUrl;

    async function apiJson(path, options = {}) {
        const res = await fetch(`${API_BASE}${path}`, {
            credentials: "include",
            ...options
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data.error || `Request failed with status ${res.status}`);
            err.status = res.status;
            err.code = data.code;
            throw err;
        }
        return data;
    }

    const OavClientBridge = {
        getStudentRollNo,
        formatDriveImageUrl,

        async getStats() {
            return await apiJson("/api/stats");
        },

        async getLessons(studentClass) {
            const q = studentClass ? `?class=${encodeURIComponent(studentClass)}` : "";
            const data = await apiJson(`/api/lessons${q}`);
            return Array.isArray(data) ? data : (data.lessons || []);
        },

        async getStudyNotes(studentClass) {
            const q = studentClass ? `?class=${encodeURIComponent(studentClass)}` : "";
            const data = await apiJson(`/api/notes${q}`);
            return Array.isArray(data) ? data : (data.notes || []);
        },

        async getNotes(studentClass) {
            return await this.getStudyNotes(studentClass);
        },

        async getAnnouncements() {
            const data = await apiJson("/api/announcements");
            return Array.isArray(data) ? data : (data.announcements || []);
        },

        async getProgress() {
            return await apiJson("/api/progress");
        },

        async saveProgress(lessonId, completed = true, status = "") {
            return await apiJson("/api/progress", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ lessonId, completed, status })
            });
        },

        async saveQuizResult(payload) {
            return await apiJson("/api/quiz", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload || {})
            });
        }
    };

    window.OAV_SUPABASE = OavClientBridge;
})();
