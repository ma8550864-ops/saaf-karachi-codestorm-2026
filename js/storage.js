
// ==========================================
// SAAF KARACHI - STORAGE MANAGEMENT
// ==========================================


// ALLOWED STORAGE BUCKETS
const ALLOWED_STORAGE_BUCKETS = [
    "complaint-photos",
    "work-evidence"
];


// ALLOWED IMAGE TYPES
const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];


// 1. UPLOAD PRIVATE IMAGE
async function uploadPrivateImage(bucketName, filePath, file) {

    try {

        if (!ALLOWED_STORAGE_BUCKETS.includes(bucketName)) {
            throw new Error("Invalid storage bucket.");
        }

        if (!filePath || filePath.startsWith("/")) {
            throw new Error("Valid file path required.");
        }

        if (!file || !ALLOWED_IMAGE_TYPES.includes(file.type)) {
            throw new Error("Only JPG, PNG and WEBP images are allowed.");
        }

        const maxSize = 5 * 1024 * 1024;

        if (file.size > maxSize) {
            throw new Error("Image size must not exceed 5 MB.");
        }

        const { data, error } = await supabaseClient
            .storage
            .from(bucketName)
            .upload(filePath, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (error) {
            throw error;
        }

        return {
            success: true,
            path: data.path
        };

    } catch (error) {

        console.error("Image Upload Error:", error.message);

        return {
            success: false,
            message: error.message
        };
    }
}


// 2. GENERATE TEMPORARY PRIVATE IMAGE URL
async function getPrivateImageUrl(bucketName, filePath) {

    try {

        // Legacy complaints may still reference an existing absolute photo URL.
        if (typeof filePath === "string" && /^https:\/\//i.test(filePath)) {
            return { success: true, url: filePath };
        }

        if (!ALLOWED_STORAGE_BUCKETS.includes(bucketName)) {
            throw new Error("Invalid storage bucket.");
        }

        if (!filePath || filePath.startsWith("/")) {
            throw new Error("Valid file path required.");
        }

        const { data, error } = await supabaseClient
            .storage
            .from(bucketName)
            .createSignedUrl(filePath, 300);

        if (error) {
            throw error;
        }

        return {
            success: true,
            url: data.signedUrl
        };

    } catch (error) {

        console.error("Image URL Error:", error.message);

        return {
            success: false,
            message: error.message
        };
    }
}


console.log("Saaf Karachi Storage Module Loaded!");
