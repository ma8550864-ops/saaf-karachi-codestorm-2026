
// ========================================
// SAAF KARACHI - SUPER ADMIN PORTAL
// ========================================


// ---------- COMMON HELPERS ----------

function adminElement(...ids) {
    for (const id of ids) {
        const element = document.getElementById(id);
        if (element) return element;
    }
    return null;
}

function adminMessage(message, type = "info") {
    if (typeof showMessage === "function") {
        showMessage(message, type);
    } else {
        alert(message);
    }
}

function adminEscape(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

async function requireAdmin() {
    const { data: { user }, error } =
        await supabaseClient.auth.getUser();

    if (error || !user) {
        throw new Error("Please login first.");
    }

    const { data: profile, error: profileError } =
        await supabaseClient
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single();

    if (profileError || !profile || profile.role !== "admin") {
        throw new Error("Super Admin access required.");
    }

    return { user, profile };
}


// ---------- ADMIN ACCESS ----------

async function verifyAdminAccess() {
    const { profile } = await requireAdmin();
    return profile;
}


// ---------- DASHBOARD STATISTICS ----------

async function getAdminDashboardStats() {
    await requireAdmin();

    const [
        complaints,
        departments,
        users,
        assignments,
        feedback
    ] = await Promise.all([
        supabaseClient.from("complaints").select("id,status"),
        supabaseClient.from("departments").select("id"),
        supabaseClient.from("profiles").select("id,role"),
        supabaseClient.from("assignments").select("id,status"),
        supabaseClient.from("feedback").select("id,rating")
    ]);

    const results = [
        complaints, departments, users, assignments, feedback
    ];

    const failed = results.find(result => result.error);

    if (failed) throw failed.error;

    const complaintData = complaints.data || [];

    return {
        totalComplaints: complaintData.length,

        pendingComplaints: complaintData.filter(c =>
            ["submitted", "under_review"].includes(c.status)
        ).length,

        verifiedComplaints: complaintData.filter(c =>
            c.status === "verified"
        ).length,

        resolvedComplaints: complaintData.filter(c =>
            c.status === "resolved"
        ).length,

        totalDepartments: departments.data.length,
        totalUsers: users.data.length,

        totalWorkers: users.data.filter(u =>
            u.role === "worker"
        ).length,

        totalAssignments: assignments.data.length,

        averageRating: feedback.data.length
            ? (
                feedback.data.reduce((sum, item) =>
                    sum + (item.rating || 0), 0
                ) / feedback.data.length
            ).toFixed(1)
            : "0"
    };
}


// ---------- DATA FETCHING ----------

async function getAllDepartments() {
    const { error, data } = await supabaseClient
        .from("departments")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    return data || [];
}

async function getAllComplaints() {
    const { error, data } = await supabaseClient
        .from("complaints")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    return data || [];
}

async function getAllUsers() {
    const { error, data } = await supabaseClient
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    return data || [];
}

async function getAllAssignments() {
    const { error, data } = await supabaseClient
        .from("assignments")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    return data || [];
}

async function getAllFeedback() {
    const { error, data } = await supabaseClient
        .from("feedback")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    return data || [];
}


// ---------- COMPLAINT VERIFICATION ----------

async function verifyComplaint(
    complaintId,
    decision,
    severity,
    departmentId,
    notes = ""
) {
    await requireAdmin();

    const { data, error } = await supabaseClient.rpc(
        "verify_complaint",
        {
            p_complaint_id: complaintId,
            p_decision: decision,
            p_severity: severity,
            p_department_id: departmentId || null,
            p_notes: notes
        }
    );

    if (error) throw error;

    return data;
}


// ---------- CREATE DEPARTMENT ----------

async function createDepartment(name, description, categories = []) {
    await requireAdmin();

    name = String(name || "").trim();

    if (!name) {
        throw new Error("Department name is required.");
    }

    const { data, error } = await supabaseClient
        .from("departments")
        .insert({
            name,
            description: String(description || "").trim(),
            categories
        })
        .select()
        .single();

    if (error) throw error;

    return data;
}


// ---------- CREATE DEPARTMENT AREA ----------

async function createDepartmentArea(
    departmentId,
    areaName,
    areaDetails = ""
) {
    await requireAdmin();

    if (!departmentId || !String(areaName || "").trim()) {
        throw new Error("Department and area name are required.");
    }

    const { data, error } = await supabaseClient
        .from("department_areas")
        .insert({
            department_id: departmentId,
            area_name: String(areaName).trim(),
            area_details: String(areaDetails || "").trim()
        })
        .select()
        .single();

    if (error) throw error;

    return data;
}


// ---------- CREATE SUPERVISOR ACCOUNT ----------

async function createSupervisorAccount(accountData) {
    await requireAdmin();

    const fullName = String(accountData.full_name || "").trim();
    const email = String(accountData.email || "").trim().toLowerCase();
    const phone = String(accountData.phone || "").trim();
    const departmentId = accountData.department_id;

    if (!fullName || !email || !phone || !departmentId) {
        throw new Error("All supervisor account fields are required.");
    }

    let result;

    try {
        result = await supabaseClient.functions.invoke(
            "create-team-account",
            {
                body: {
                    full_name: fullName,
                    email: email,
                    phone: phone,
                    role: "department",
                    department_id: departmentId
                }
            }
        );
    } catch (error) {
        console.error("Edge Function request failed:", error);

        throw new Error(
            "Could not connect to account creation service: " +
            (error.message || "Unknown network error.")
        );
    }

    const { data, error } = result;

    if (error) {
        console.error("Supervisor Edge Function Error:", error);

        let details = error.message || "Account creation failed.";

        if (error.context instanceof Response) {
            try {
                const responseData = await error.context.clone().json();

                details = [
                    responseData.error,
                    responseData.details,
                    responseData.message
                ].filter(Boolean).join("\n") || details;

            } catch {
                try {
                    const responseText = await error.context.clone().text();

                    if (responseText) {
                        details = responseText;
                    }
                } catch {
                    // Keep original error.
                }
            }
        }

        console.error("Actual server response:", details);

        throw new Error(details);
    }

    if (!data) {
        throw new Error("Server returned an empty response.");
    }

    if (data.error || data.success === false) {
        const details = [
            data.error,
            data.details
        ].filter(Boolean).join("\n");

        throw new Error(details || "Account creation failed.");
    }

    if (data.success !== true) {
        throw new Error(
            "Unexpected server response: " + JSON.stringify(data)
        );
    }

    return data;
}


// ---------- PRIVATE COMPLAINT PHOTO ----------

async function getAdminComplaintPhoto(path) {
    if (!path) return null;
    const result = await getPrivateImageUrl("complaint-photos", path);
    if (!result.success) throw new Error(result.message || "Complaint photo could not be loaded.");
    return result.url;
}

// Load the selected complaint's details, private photo and map location.
async function selectAdminComplaint(complaintId) {
    const complaint = (window.adminData?.complaints || [])
        .find(item => item.id === complaintId);

    if (!complaint) {
        throw new Error("Selected complaint could not be found.");
    }

    const selected = adminElement("adminSelectedComplaint");
    if (selected) {
        selected.dataset.id = complaint.id;
        selected.innerHTML = `
            <h3>Complaint #${adminEscape(complaint.complaint_number || "Pending reference")}</h3>
            <p><strong>Category:</strong> ${adminEscape(complaint.category)}</p>
            <p><strong>Status:</strong> ${adminEscape(complaint.status)}</p>
            <p><strong>Severity:</strong> ${adminEscape(complaint.severity)}</p>
            <p><strong>Description:</strong> ${adminEscape(complaint.description)}</p>
            <p><strong>Submitted:</strong> ${adminEscape(formatDateTime(complaint.created_at))}</p>
        `;
    }

    const location = adminElement("adminComplaintLocation");
    if (location) {
        const address = complaint.address || "Address not provided";
        const hasCoordinates = complaint.latitude !== null && complaint.latitude !== undefined &&
            complaint.longitude !== null && complaint.longitude !== undefined &&
            complaint.latitude !== "" && complaint.longitude !== "" &&
            Number.isFinite(Number(complaint.latitude)) && Number.isFinite(Number(complaint.longitude));
        const coords = hasCoordinates
            ? `${complaint.latitude}, ${complaint.longitude}`
            : "GPS coordinates unavailable";
        location.textContent = `Complaint location: ${address} · ${coords}`;
    }

    const photo = adminElement("adminComplaintPhoto");
    if (photo) {
        photo.textContent = "Loading submitted photo…";
        try {
            const url = await getAdminComplaintPhoto(complaint.image_path);
            photo.innerHTML = url
                ? `<h3>Submitted Photo</h3><img src="${adminEscape(url)}" alt="Citizen complaint photo" loading="lazy" style="max-width:100%;height:auto">`
                : "<h3>Submitted Photo</h3><p>No photo was attached.</p>";
        } catch (error) {
            photo.innerHTML = `<h3>Submitted Photo</h3><p>${adminEscape(error.message || "Photo unavailable.")}</p>`;
        }
    }

    const map = adminElement("adminComplaintMap");
    if (map) {
        const valid = complaint.latitude !== null && complaint.latitude !== undefined &&
            complaint.longitude !== null && complaint.longitude !== undefined &&
            complaint.latitude !== "" && complaint.longitude !== "" &&
            Number.isFinite(Number(complaint.latitude)) &&
            Number.isFinite(Number(complaint.longitude)) &&
            Number(complaint.latitude) >= -90 && Number(complaint.latitude) <= 90 &&
            Number(complaint.longitude) >= -180 && Number(complaint.longitude) <= 180;
        if (valid && typeof initializeMap === "function" && typeof addComplaintMarker === "function") {
            initializeMap("adminComplaintMap", Number(complaint.latitude), Number(complaint.longitude));
            addComplaintMarker(Number(complaint.latitude), Number(complaint.longitude), complaint.complaint_number, complaint.category);
        } else {
            map.textContent = "Map location is not available for this complaint.";
        }
    }
}


// ---------- ADMIN NOTIFICATIONS ----------

async function getAllAdminNotifications() {
    const { error, data } = await supabaseClient
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    return data || [];
}


// ---------- LOGOUT ----------

async function adminLogout() {
    if (typeof logoutUser === "function") {
        await logoutUser();
        return;
    }

    await supabaseClient.auth.signOut();
    window.location.href = "index.html";
}


// ---------- LOAD ADMIN DATA ----------

async function loadAdminPortal() {
    try {
        await verifyAdminAccess();

        const [
            stats,
            departments,
            complaints,
            users,
            assignments,
            feedback,
            notifications
        ] = await Promise.all([
            getAdminDashboardStats(),
            getAllDepartments(),
            getAllComplaints(),
            getAllUsers(),
            getAllAssignments(),
            getAllFeedback(),
            getAllAdminNotifications()
        ]);

        window.adminData = {
            stats,
            departments,
            complaints,
            users,
            assignments,
            feedback,
            notifications
        };

        console.log("Admin portal data loaded:", window.adminData);

        document.dispatchEvent(
            new CustomEvent("adminDataLoaded", {
                detail: window.adminData
            })
        );

        return window.adminData;

    } catch (error) {
        console.error("Admin portal error:", error);
        adminMessage(error.message, "error");
        throw error;
    }
}


// ---------- VERIFICATION FORM ----------

function setupAdminVerificationForm() {
    const form = adminElement("adminVerificationForm");

    if (!form) return;

    form.addEventListener("submit", async event => {
        event.preventDefault();

        try {
            const complaintId =
                adminElement("adminSelectedComplaint")?.dataset?.id;

            const decision =
                adminElement("adminVerificationDecision")?.value;

            const severity =
                adminElement("adminSeverity")?.value || "medium";

            const departmentId =
                adminElement("adminDepartmentSelect")?.value || null;

            const notes =
                adminElement("adminVerificationNotes")?.value || "";

            if (!complaintId || !decision) {
                throw new Error("Select a complaint and decision first.");
            }

            await verifyComplaint(
                complaintId,
                decision,
                severity,
                departmentId,
                notes
            );

            adminMessage("Complaint verification updated.", "success");

            form.reset();
            await loadAdminPortal();

        } catch (error) {
            console.error(error);
            adminMessage(error.message, "error");
        }
    });
}


// ---------- POPULATE DEPARTMENT DROPDOWNS ----------

function populateAdminDepartmentSelects() {
    const departments = window.adminData?.departments || [];

    const selectIds = [
        "adminDepartmentSelect",
        "areaDepartmentSelect",
        "supervisorDepartment"
    ];

    selectIds.forEach(id => {
        const select = document.getElementById(id);

        if (!select) return;

        const previousValue = select.value;

        select.innerHTML =
            '<option value="">Select Department</option>';

        departments.forEach(department => {
            const option = document.createElement("option");

            option.value = department.id;
            option.textContent = department.name;

            select.appendChild(option);
        });

        if (departments.some(d => d.id === previousValue)) {
            select.value = previousValue;
        }
    });
}


// ---------- DISPLAY ADMIN LISTS ----------

function renderAdminList(container, items, renderer, emptyMessage) {
    if (!container) return;

    if (!items || items.length === 0) {
        container.innerHTML = `<p>${adminEscape(emptyMessage)}</p>`;
        return;
    }

    container.innerHTML = items.map(renderer).join("");
}

function renderAdminLists() {
    const data = window.adminData;

    if (!data) return;

    renderAdminList(
        document.querySelector(".complaint-list"),
        data.complaints,
        complaint => `
            <div class="complaint-card" data-id="${adminEscape(complaint.id)}">
                <h4>Complaint #${adminEscape(complaint.complaint_number)}</h4>
                <p>${adminEscape(complaint.category)}</p>
                <p>Status: ${adminEscape(complaint.status)}</p>
                <p>Severity: ${adminEscape(complaint.severity)}</p>
                <p>${adminEscape(complaint.address || "Location not available")}</p>
            </div>
        `,
        "No complaints found."
    );

    renderAdminList(
        document.querySelector(".department-list"),
        data.departments,
        department => `
            <div class="department-card">
                <h4>${adminEscape(department.name)}</h4>
                <p>${adminEscape(department.description || "No description")}</p>
            </div>
        `,
        "No departments created yet."
    );

    renderAdminList(
        adminElement("adminUsersList"),
        data.users,
        user => `
            <div class="admin-list-item">
                <strong>${adminEscape(user.full_name)}</strong>
                <p>Role: ${adminEscape(user.role)}</p>
                <p>Phone: ${adminEscape(user.phone || "Not provided")}</p>
            </div>
        `,
        "No users found."
    );

    renderAdminList(
        adminElement("adminAssignmentsList"),
        data.assignments,
        assignment => `
            <div class="admin-list-item">
                <strong>Assignment</strong>
                <p>Status: ${adminEscape(assignment.status)}</p>
                <p>Complaint: ${adminEscape(assignment.complaint_id)}</p>
            </div>
        `,
        "No assignments found."
    );

    renderAdminList(
        adminElement("adminFeedbackList"),
        data.feedback,
        item => `
            <div class="admin-list-item">
                <strong>Rating: ${adminEscape(item.rating)}/5</strong>
                <p>${adminEscape(item.resolution_status)}</p>
                <p>${adminEscape(item.comment || "No comment")}</p>
            </div>
        `,
        "No feedback received yet."
    );

    renderAdminList(
        adminElement("adminNotificationsList"),
        data.notifications,
        notification => `
            <div class="admin-list-item">
                <strong>${adminEscape(notification.title)}</strong>
                <p>${adminEscape(notification.message)}</p>
            </div>
        `,
        "No notifications found."
    );
}


// ========================================
// FORM INTEGRATION
// ========================================

function setupAdminForms() {

    // CREATE DEPARTMENT

    const departmentForm =
        adminElement("createDepartmentForm");

    if (departmentForm) {
        departmentForm.addEventListener("submit", async event => {
            event.preventDefault();

            try {
                const name =
                    adminElement("newDepartmentName").value;

                const description =
                    adminElement("newDepartmentDescription").value;

                const categories = Array.from(
                    adminElement("newDepartmentCategories").selectedOptions
                ).map(option => option.value);

                await createDepartment(name, description, categories);

                adminMessage(
                    "Department created successfully!",
                    "success"
                );

                departmentForm.reset();

                await loadAdminPortal();

            } catch (error) {
                console.error("Department creation error:", error);
                adminMessage(error.message, "error");
            }
        });
    }


    // CREATE DEPARTMENT AREA

    const areaForm =
        adminElement("departmentAreaForm");

    if (areaForm) {
        areaForm.addEventListener("submit", async event => {
            event.preventDefault();

            try {
                const departmentId =
                    adminElement("areaDepartmentSelect").value;

                const areaName =
                    adminElement("areaName").value;

                const areaDetails =
                    adminElement("areaDetails").value;

                await createDepartmentArea(
                    departmentId,
                    areaName,
                    areaDetails
                );

                adminMessage(
                    "Department area added successfully!",
                    "success"
                );

                areaForm.reset();

                await loadAdminPortal();

            } catch (error) {
                console.error("Area creation error:", error);
                adminMessage(error.message, "error");
            }
        });
    }


    // CREATE SUPERVISOR ACCOUNT

    const supervisorForm =
        adminElement("createSupervisorForm");

    if (supervisorForm) {
        supervisorForm.addEventListener("submit", async event => {
            event.preventDefault();

            const submitButton =
                supervisorForm.querySelector('[type="submit"]');

            try {
                if (submitButton) {
                    submitButton.disabled = true;
                    submitButton.textContent = "Creating...";
                }

                const accountData = {
                    full_name: adminElement("supervisorName").value,
                    phone: adminElement("supervisorPhone").value,
                    email: adminElement("supervisorEmail").value,
                    department_id: adminElement("supervisorDepartment").value
                };

                const result =
                    await createSupervisorAccount(accountData);

                adminMessage(
                    `${result.message || "Supervisor account created successfully!"}\nEmail: ${result.email}\nTemporary password: ${result.temporary_password}\nPlease copy these credentials and share them securely.`,
                    "success"
                );

                supervisorForm.reset();

                await loadAdminPortal();

            } catch (error) {
                console.error("Supervisor creation error:", error);

                adminMessage(
                    error.message || "Supervisor account creation failed.",
                    "error"
                );

            } finally {
                if (submitButton) {
                    submitButton.disabled = false;
                    submitButton.textContent = "Create Supervisor";
                }
            }
        });
    }
}


// ========================================
// INITIALIZATION
// ========================================

document.addEventListener("DOMContentLoaded", () => {
    const currentPage = window.location.pathname
        .split("/")
        .pop()
        .toLowerCase();

    if (currentPage !== "admin.html") return;

    setupAdminVerificationForm();
    setupAdminForms();

    loadAdminPortal().catch(error => {
        console.error("Admin initialization failed:", error);
    });
});


// ========================================
// REFRESH ADMIN UI AFTER DATA LOAD
// ========================================

document.addEventListener("adminDataLoaded", event => {
    populateAdminDepartmentSelects();
    renderAdminLists();
    const data = event.detail || window.adminData;
    const stats = data?.stats || {};
    const set = (id, value) => { if (adminElement(id)) adminElement(id).textContent = value ?? 0; };
    set("adminTotalComplaints", stats.totalComplaints);
    set("adminPendingVerification", stats.pendingComplaints);
    set("adminResolvedComplaints", stats.resolvedComplaints);
    set("adminTotalDepartments", stats.totalDepartments);
    set("adminTotalCitizens", (data?.users || []).filter(u => u.role === "citizen").length);
    set("adminTotalWorkers", stats.totalWorkers);
});

document.addEventListener("DOMContentLoaded", () => {
    if (!window.location.pathname.endsWith("admin.html")) return;
    adminElement("adminLogoutBtn")?.addEventListener("click", adminLogout);
    adminElement("refreshAdminComplaintsBtn")?.addEventListener("click", () => loadAdminPortal().catch(() => {}));
    adminElement("adminComplaintsList")?.addEventListener("click", event => {
        const card = event.target.closest("[data-id]");
        if (!card) return;
        selectAdminComplaint(card.dataset.id).catch(error => {
            console.error("Could not load selected complaint:", error);
            adminMessage(error.message || "Complaint details could not be loaded.", "error");
        });
    });
});

console.log("Saaf Karachi Admin Portal Loaded.");
