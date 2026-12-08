"use strict";

const API_BASE = (function () {
    if (window.location.protocol === "file:") return "http://localhost:3000";
    if (window.location.hostname === "localhost" && window.location.port && window.location.port !== "3000") return "http://localhost:3000";
    if (window.location.hostname === "127.0.0.1" && window.location.port && window.location.port !== "3000") return "http://127.0.0.1:3000";
    return "";
})();

const ALLOWED_REDIRECTS = new Set([
    "dashboard.html",
    "study-VI.html",
    "study-VII.html",
    "study-VIII.html",
    "study-IX.html",
    "study-X.html"
]);

document.addEventListener("DOMContentLoaded", () => {
    const params = new URLSearchParams(window.location.search);

    if (params.get("logout") === "true") {
        try {
            localStorage.removeItem("oav_current_student");
            localStorage.removeItem("oav_student_session");
        } catch (_) {}
    }

    const enrollmentField = document.getElementById("enrollmentId");
    const mobileField = document.getElementById("mobile");
    const errorBanner = document.getElementById("errorBanner");
    const noticeBox = document.getElementById("noticeBox");
    const noticeText = document.getElementById("noticeText");
    const loginForm = document.getElementById("loginForm");
    const loginSubmitBtn = document.getElementById("loginSubmitBtn");

    if (params.get("enrollment") && enrollmentField) {
        enrollmentField.value = params.get("enrollment").trim().toUpperCase();
    }
    if (params.get("mobile") && mobileField) {
        mobileField.value = params.get("mobile").trim().replace(/\D/g, "").slice(-10);
    }

    const statusParam = params.get("status");
    const errorParam = params.get("error");
    if (statusParam === "review" && noticeBox && noticeText) {
        noticeBox.classList.add("show");
        noticeBox.style.background = "#eff6ff";
        noticeBox.style.borderLeftColor = "#2563eb";
        noticeBox.style.color = "#1e40af";
        noticeText.innerHTML = "<strong>⏳ Payment Under Review:</strong> Your payment claim has been submitted. Our admin team will verify and approve your account shortly. Once approved, you can log in below.";
    } else if (statusParam === "rejected" && noticeBox && noticeText) {
        noticeBox.classList.add("show");
        noticeBox.style.background = "#fef2f2";
        noticeBox.style.borderLeftColor = "#dc2626";
        noticeBox.style.color = "#991b1b";
        noticeText.innerHTML = "<strong>❌ Payment Rejected:</strong> Your previous payment claim was rejected by the admin team. Please contact support at +91 89175 31123 or re-verify your payment receipt.";
    } else if (statusParam === "suspended" && noticeBox && noticeText) {
        noticeBox.classList.add("show");
        noticeBox.style.background = "#fef2f2";
        noticeBox.style.borderLeftColor = "#dc2626";
        noticeBox.style.color = "#991b1b";
        noticeText.innerHTML = "<strong>🚫 Account Suspended:</strong> Your student access is currently suspended or deactivated. Please contact support at +91 89175 31123.";
    } else if (statusParam === "session_ended" && noticeBox && noticeText) {
        noticeBox.classList.add("show");
        noticeBox.style.background = "#fffbeb";
        noticeBox.style.borderLeftColor = "#d97706";
        noticeBox.style.color = "#92400e";
        noticeText.innerHTML = "<strong>🔒 Session Ended:</strong> Your previous active session expired or was signed out. Please log in again with your Enrollment ID and registered mobile number.";
    } else if (errorParam === "payment_required" && noticeBox && noticeText) {
        noticeBox.classList.add("show");
        noticeText.textContent = "Payment verification is required before your study portal can be unlocked. If you already submitted a payment claim, please allow our admin a short time to verify it.";
    }

    let loginInFlight = false;
    if (loginForm) {
        loginForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            loginInFlight = true;

            errorBanner.style.display = "none";
            errorBanner.textContent = "";

            const rawEnrollment = enrollmentField.value.trim().toUpperCase();
            const rawMobile = mobileField.value.trim();
            const cleanMobile = rawMobile.replace(/\D/g, "").slice(-10);

            if (!rawEnrollment) {
                loginInFlight = false;
                showError("Please enter your Enrollment ID.");
                return;
            }
            if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
                loginInFlight = false;
                showError("Please enter your valid 10-digit registered mobile number.");
                return;
            }

            const origText = loginSubmitBtn.innerHTML;
            loginSubmitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Authenticating...';
            loginSubmitBtn.disabled = true;

            try {
                const response = await fetch(`${API_BASE}/api/student/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({ enrollmentId: rawEnrollment, mobile: cleanMobile })
                });

                const data = await response.json().catch(() => null);
                if (!data || typeof data !== "object") {
                    showError(`Server error (HTTP ${response.status}). Please try again.`);
                    loginSubmitBtn.innerHTML = origText;
                    loginSubmitBtn.disabled = false;
                    return;
                }

                if (response.ok && data.success) {
                    if (data.student) {
                        try {
                            localStorage.setItem("oav_current_student", JSON.stringify(data.student));
                        } catch (_) {}
                    }

                    if (typeof NotificationService !== "undefined" && NotificationService.sendLoginNotification) {
                        await NotificationService.sendLoginNotification(data.student || {
                            enrollment_id: rawEnrollment,
                            mobile: cleanMobile
                        }).catch(() => {});
                    }

                    const requestedTarget = String(data.redirect || "dashboard.html").replace(/^\/+/, "");
                    const safeTarget = ALLOWED_REDIRECTS.has(requestedTarget) ? requestedTarget : "dashboard.html";

                    loginSubmitBtn.innerHTML = '<i class="fas fa-check"></i> Success! Opening Dashboard...';
                    setTimeout(() => {
                        window.location.href = safeTarget;
                    }, 250);
                    return;
                }

                if (response.status === 409 && data.code === "SESSION_ALREADY_ACTIVE") {
                    showError(data.error || "This Student Enrollment ID is already logged in on another browser or device. Log out there first or contact Admin.");
                    loginSubmitBtn.innerHTML = origText;
                    loginSubmitBtn.disabled = false;
                    return;
                }

                showError(data.error || "Authentication failed. Please verify your credentials.");
                loginSubmitBtn.innerHTML = origText;
                loginSubmitBtn.disabled = false;
            } catch (err) {
                showError("Could not connect to server to verify your account. Please check your internet connection and try again.");
                loginSubmitBtn.innerHTML = origText;
                loginSubmitBtn.disabled = false;
            } finally {
                loginInFlight = false;
            }
        });
    }

    // Verify existing HttpOnly server session in parallel without blocking form submit attachment
    if (!params.has("status") && !params.has("logout") && !params.has("error")) {
        fetch(`${API_BASE}/api/student/me`, { credentials: "include" })
            .then(async (meRes) => {
                if (!meRes.ok || loginInFlight) return;
                const meData = await meRes.json().catch(() => null);
                if (!loginInFlight && meData && meData.authenticated && meData.student &&
                    (meData.student.status === "active" || meData.student.status === "verified")) {
                    window.location.replace("dashboard.html");
                }
            })
            .catch(() => {});
    }

    function showError(msg) {
        errorBanner.textContent = "";
        const icon = document.createElement("i");
        icon.className = "fas fa-exclamation-circle";
        icon.style.marginRight = "6px";
        errorBanner.appendChild(icon);
        errorBanner.appendChild(document.createTextNode(` ${msg}`));
        errorBanner.style.display = "block";
    }
});
