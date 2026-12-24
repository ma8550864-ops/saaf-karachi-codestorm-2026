
// ========================================
// SAAF KARACHI - MAIN APPLICATION
// ========================================

const PORTAL_PAGES = {
    citizen: "citizen.html",
    department: "department.html",
    worker: "worker.html",
    admin: "admin.html"
};

function getCurrentPage() {
    const path = window.location.pathname;
    return path.split("/").pop() || "index.html";
}

async function initializeApp() {
    try {
        const currentPage = getCurrentPage();

        if (currentPage === "index.html") {
            console.log("Public landing page loaded.");
            return null;
        }

        // Citizen portal has its own OTP login.
        // Do not redirect citizens to staff login.
        if (currentPage === "citizen.html") {
            console.log("Citizen portal loaded.");
            return null;
        }

        const isProtectedPage = [
            "department.html",
            "worker.html",
            "admin.html"
        ].includes(currentPage);

        if (!isProtectedPage) return null;

        const session = await getLoginSession();

        if (!session) {
            window.location.replace("index.html");
            return null;
        }

        const profile = await getUserProfile();

        if (!profile || !profile.role) {
            window.location.replace("index.html");
            return null;
        }

        const correctPortal = PORTAL_PAGES[profile.role];

        if (!correctPortal) {
            window.location.replace("index.html");
            return null;
        }

        if (currentPage !== correctPortal) {
            window.location.replace(correctPortal);
            return null;
        }

        console.log("Portal access verified:", profile.role);
        return profile;

    } catch (error) {
        console.error("App initialization error:", error);
        window.location.replace("index.html");
        return null;
    }
}

async function redirectUserToPortal() {
    try {
        const session = await getLoginSession();

        if (!session) {
            window.location.replace("index.html");
            return null;
        }

        const profile = await getUserProfile();

        if (!profile || !profile.role) {
            window.location.replace("index.html");
            return null;
        }

        const correctPortal = PORTAL_PAGES[profile.role];

        if (!correctPortal) {
            window.location.replace("index.html");
            return null;
        }

        window.location.replace(correctPortal);
        return correctPortal;

    } catch (error) {
        console.error("Portal redirect error:", error);
        return null;
    }
}

function formatDate(date) {
    if (!date) return "N/A";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Invalid date";
    }

    return parsedDate.toLocaleDateString("en-PK", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function formatDateTime(date) {
    if (!date) return "N/A";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Invalid date";
    }

    return parsedDate.toLocaleString("en-PK", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatStatus(status) {
    const statusLabels = {
        submitted: "Submitted",
        under_review: "Under Review",
        verified: "Verified",
        assigned: "Assigned",
        in_progress: "In Progress",
        completed: "Completed",
        resolved: "Resolved",
        rejected: "Rejected",
        reopened: "Reopened"
    };

    return statusLabels[status] || "Unknown Status";
}

function showMessage(message, type = "info") {
    console.log(`[${type.toUpperCase()}] ${message}`);
    alert(message);
}

function checkInternetConnection() {
    return navigator.onLine;
}

async function appLogout() {
    try {
        await logoutUser();
        window.location.replace("index.html");
    } catch (error) {
        console.error("Application logout error:", error);
        alert("Logout nahi ho saka. Dobara try karein.");
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    console.log("Saaf Karachi Application Started!");
    await initializeApp();
});

window.addEventListener("online", () => {
    console.log("Internet connection restored.");
});

window.addEventListener("offline", () => {
    console.warn("Internet connection lost.");
});

console.log("Saaf Karachi Main App Loaded!");
