
// ==========================================
// SAAF KARACHI - NOTIFICATION SYSTEM
// ==========================================


// 1. GET USER NOTIFICATIONS
async function getMyNotifications() {

    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        throw new Error("Please login first.");
    }

    const { data, error } = await supabaseClient
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Notifications error:", error.message);
        throw error;
    }

    return data || [];
}


// 2. MARK NOTIFICATION AS READ
async function markNotificationAsRead(notificationId) {

    if (!notificationId) {
        throw new Error("Notification ID is required.");
    }

    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        throw new Error("Please login first.");
    }

    const { data, error } = await supabaseClient
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId)
        .eq("user_id", user.id)
        .select()
        .maybeSingle();

    if (error) {
        console.error("Mark as read error:", error.message);
        throw error;
    }

    if (!data) {
        throw new Error("Notification not found or access denied.");
    }

    return data;
}


// 3. COUNT UNREAD NOTIFICATIONS
async function getUnreadNotificationCount() {

    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        throw new Error("Please login first.");
    }

    const { count, error } = await supabaseClient
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false);

    if (error) {
        console.error("Unread count error:", error.message);
        throw error;
    }

    return count || 0;
}


console.log("Saaf Karachi Notification System Loaded!");
