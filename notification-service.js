/**
 * OAV Mantra - Notification Service Adapter
 * Admin alerts for enrollment, payment submission, and login are dispatched
 * automatically server-side via authenticated mail transports.
 */
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.NotificationService = factory();
    }
}(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const CONFIG = {
        emailjs: {
            serviceId: "",
            templateId: "",
            publicKey: ""
        }
    };

    let sdkPromise = null;
    function loadEmailJsSdk() {
        if (typeof document === "undefined") return Promise.resolve(null);
        if (window.emailjs) return Promise.resolve(window.emailjs);
        if (sdkPromise) return sdkPromise;

        sdkPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js";
            script.async = true;
            script.onload = () => resolve(window.emailjs || null);
            script.onerror = () => {
                sdkPromise = null; // Clear failed promise so retries can work
                reject(new Error("Failed to load EmailJS SDK"));
            };
            document.head.appendChild(script);
        });
        return sdkPromise;
    }

    async function sendViaEmailJS(templateParams) {
        if (!CONFIG.emailjs.serviceId || !CONFIG.emailjs.templateId || !CONFIG.emailjs.publicKey) {
            return { success: false, reason: "EmailJS optional backup not configured" };
        }
        try {
            const emailjs = await loadEmailJsSdk();
            if (!emailjs) return { success: false };
            emailjs.init({ publicKey: CONFIG.emailjs.publicKey });
            const res = await emailjs.send(CONFIG.emailjs.serviceId, CONFIG.emailjs.templateId, templateParams);
            return { success: true, res };
        } catch (err) {
            return { success: false, error: err && err.message };
        }
    }

    async function sendEnrollmentNotification(student) {
        if (!student || !CONFIG.emailjs.serviceId) return { success: true, handledServerSide: true };
        return await sendViaEmailJS({
            event_type: "New Student Enrollment",
            student_name: String(student.name || student.full_name || "Student").slice(0, 80),
            student_class: String(student.class || student.student_class || "VI")
        });
    }

    async function sendLoginNotification(student) {
        if (!student || !CONFIG.emailjs.serviceId) return { success: true, handledServerSide: true };
        return await sendViaEmailJS({
            event_type: "Student Dashboard Login",
            student_name: String(student.full_name || student.name || "Student").slice(0, 80),
            student_class: String(student.student_class || student.class || "VI")
        });
    }

    async function sendPaymentNotification(payment) {
        if (!payment || !CONFIG.emailjs.serviceId) return { success: true, handledServerSide: true };
        return await sendViaEmailJS({
            event_type: "Student Payment Claim",
            student_name: String(payment.studentName || "Student").slice(0, 80),
            payment_amount: "Rs. 500"
        });
    }

    return {
        CONFIG,
        sendEnrollmentNotification,
        sendLoginNotification,
        sendPaymentNotification
    };
}));
