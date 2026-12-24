
// ========================================
// SAAF KARACHI - AUTHENTICATION SYSTEM
// ========================================

// Get current logged-in user
async function getCurrentUser() {
    try {
        const { data, error } = await supabaseClient.auth.getUser();

        if (error) throw error;
        return data.user || null;

    } catch (error) {
        console.error("User error:", error.message);
        return null;
    }
}

// Get current user profile and role
async function getUserProfile() {
    try {
        const user = await getCurrentUser();

        if (!user) return null;

        const { data, error } = await supabaseClient
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single();

        if (error) throw error;
        return data;

    } catch (error) {
        console.error("Profile error:", error.message);
        return null;
    }
}

// Check login and redirect according to role
async function checkUserAccess() {
    const profile = await getUserProfile();

    if (!profile) return null;

    const portalPages = {
        citizen: "citizen.html",
        department: "department.html",
        worker: "worker.html",
        admin: "admin.html"
    };

    return {
        user: await getCurrentUser(),
        profile,
        portal: portalPages[profile.role] || null
    };
}

// Logout current user
async function logoutUser() {
    try {
        const { error } = await supabaseClient.auth.signOut();

        if (error) throw error;

        window.location.replace("index.html");

    } catch (error) {
        console.error("Logout error:", error.message);
        alert("Logout failed: " + error.message);
    }
}

// Check current login session
async function getLoginSession() {
    try {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) throw error;
        return data.session || null;

    } catch (error) {
        console.error("Session error:", error.message);
        return null;
    }
}

console.log("Saaf Karachi Authentication System Loaded!");
