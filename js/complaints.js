
// ========================================
// SAAF KARACHI - COMPLAINT MANAGEMENT
// ========================================


// 1. SUBMIT NEW COMPLAINT
async function submitComplaint(complaintData) {

    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        throw new Error("Pehle login karein.");
    }

    if (!complaintData.category) {
        throw new Error("Complaint category select karein.");
    }

    const { data, error } = await supabaseClient
        .from("complaints")
        .insert({
            citizen_id: user.id,
            citizen_name: (await getUserProfile())?.full_name || null,
            citizen_phone: user.phone || null,
            category: complaintData.category,
            description: complaintData.description || "",
            latitude: complaintData.latitude ?? null,
            longitude: complaintData.longitude ?? null,
            address: complaintData.address || null,
            image_path: complaintData.image_path || null
        })
        .select("id, complaint_number, status, created_at")
        .single();

    if (error) {
        console.error("Complaint submission error:", error.message);
        throw error;
    }

    return data;
}


// 2. GET CITIZEN'S OWN COMPLAINTS
async function getMyComplaints() {

    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        throw new Error("Pehle login karein.");
    }

    const { data, error } = await supabaseClient
        .from("complaints")
        .select("*")
        .eq("citizen_id", user.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Fetch complaints error:", error.message);
        throw error;
    }

    return data || [];
}


// 3. GET SINGLE COMPLAINT
async function getComplaintById(complaintId) {

    if (!complaintId) {
        throw new Error("Complaint ID required hai.");
    }

    const { data, error } = await supabaseClient
        .from("complaints")
        .select("*")
        .eq("id", complaintId)
        .maybeSingle();

    if (error) {
        console.error("Complaint details error:", error.message);
        throw error;
    }

    if (!data) {
        throw new Error("Complaint nahi mili.");
    }

    return data;
}


// 4. GET COMPLAINT HISTORY
async function getComplaintHistory(complaintId) {

    if (!complaintId) {
        throw new Error("Complaint ID required hai.");
    }

    const { data, error } = await supabaseClient
        .from("complaint_updates")
        .select("*")
        .eq("complaint_id", complaintId)
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Complaint history error:", error.message);
        throw error;
    }

    return data || [];
}


console.log("Saaf Karachi Complaint System Loaded!");
