
// ==========================================
// SAAF KARACHI - FEEDBACK MANAGEMENT
// ==========================================


// 1. SUBMIT CITIZEN FEEDBACK
async function submitCitizenFeedback(
    complaintId,
    rating,
    resolutionStatus,
    comment = ""
) {

    try {

        if (!complaintId) {
            throw new Error("Complaint ID is required.");
        }

        const numericRating = Number(rating);

        if (
            !Number.isInteger(numericRating) ||
            numericRating < 1 ||
            numericRating > 5
        ) {
            throw new Error("Rating must be between 1 and 5.");
        }

        const allowedStatuses = [
            "resolved",
            "partial",
            "not_resolved"
        ];

        if (!allowedStatuses.includes(resolutionStatus)) {
            throw new Error("Invalid resolution status.");
        }

        const { data: { user }, error: authError } =
            await supabaseClient.auth.getUser();

        if (authError || !user) {
            throw new Error("Please login first.");
        }

        const cleanComment = String(comment ?? "").trim();

        const { data, error } = await supabaseClient
            .from("feedback")
            .insert({
                complaint_id: complaintId,
                citizen_id: user.id,
                rating: numericRating,
                resolution_status: resolutionStatus,
                comment: cleanComment
            })
            .select()
            .single();

        if (error) {
            throw error;
        }

        return {
            success: true,
            feedback: data
        };

    } catch (error) {

        console.error("Feedback Error:", error.message);

        return {
            success: false,
            message: error.message
        };

    }

}


// 2. GET FEEDBACK FOR A COMPLAINT
async function getComplaintFeedback(complaintId) {

    try {

        if (!complaintId) {
            throw new Error("Complaint ID is required.");
        }

        const { data, error } = await supabaseClient
            .from("feedback")
            .select("*")
            .eq("complaint_id", complaintId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (error) {
            throw error;
        }

        return {
            success: true,
            feedback: data
        };

    } catch (error) {

        console.error("Get Feedback Error:", error.message);

        return {
            success: false,
            message: error.message
        };

    }

}


console.log("Saaf Karachi Feedback Module Loaded!");
