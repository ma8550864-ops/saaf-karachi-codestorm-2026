import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ========================================
// SAAF KARACHI - CREATE TEAM ACCOUNT
// ROLE-RESTRICTED ACCOUNT CREATION
// ========================================

function getCorsHeaders(_origin: string | null) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
  };
}

function sendResponse(
  data: unknown,
  status = 200,
  origin: string | null = null,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...getCorsHeaders(origin),
      "Content-Type": "application/json",
    },
  });
}

// Generate temporary password
function generatePassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);

  const randomPart = Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return "SK-" + randomPart + "Aa1!";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");

  // CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: getCorsHeaders(origin),
    });
  }

  if (req.method !== "POST") {
    return sendResponse({ error: "Method not allowed." }, 405, origin);
  }

  try {
    // 1. SERVER CONFIGURATION

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return sendResponse(
        { error: "Server configuration missing." },
        500,
        origin,
      );
    }

    // 2. VERIFY LOGIN SESSION

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return sendResponse({ error: "Login required." }, 401, origin);
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(authorization.slice(7));

    if (authError || !user) {
      return sendResponse(
        { error: "Invalid login session. Please sign in again." },
        401,
        origin,
      );
    }

    // 3. ADMIN CLIENT

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // 4. CHECK CALLER PROFILE

    const { data: caller, error: callerError } = await adminClient
      .from("profiles")
      .select("id, role, department_id")
      .eq("id", user.id)
      .maybeSingle();

    if (callerError || !caller) {
      console.error("Caller profile error:", callerError?.message);

      return sendResponse(
        { error: "Your account profile was not found." },
        403,
        origin,
      );
    }

    // 5. REQUEST DATA

    let body: Record<string, unknown>;

    try {
      body = await req.json();
    } catch {
      return sendResponse({ error: "Invalid request data." }, 400, origin);
    }

    const fullName = String(body.full_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const role = String(body.role || "").trim();

    let departmentId = body.department_id
      ? String(body.department_id).trim()
      : null;

    if (
      !fullName ||
      fullName.length > 100 ||
      !email ||
      email.length > 254 ||
      !phone ||
      phone.length > 20
    ) {
      return sendResponse(
        { error: "Valid name, email and phone are required." },
        400,
        origin,
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendResponse({ error: "Invalid email address." }, 400, origin);
    }

    if (!["department", "worker"].includes(role)) {
      return sendResponse({ error: "Invalid account role." }, 400, origin);
    }

    // 6. PERMISSION CHECK

    if (caller.role === "admin") {
      if (role !== "department" || !departmentId) {
        return sendResponse(
          { error: "Admin can only create Department accounts." },
          403,
          origin,
        );
      }

      const { data: department, error: departmentError } =
        await adminClient
          .from("departments")
          .select("id")
          .eq("id", departmentId)
          .maybeSingle();

      if (departmentError || !department) {
        return sendResponse(
          { error: "Selected department was not found." },
          404,
          origin,
        );
      }
    } else if (caller.role === "department") {
      if (role !== "worker" || !caller.department_id) {
        return sendResponse(
          { error: "You can only create Field Worker accounts." },
          403,
          origin,
        );
      }

      departmentId = caller.department_id;
    } else {
      return sendResponse(
        { error: "You are not allowed to create accounts." },
        403,
        origin,
      );
    }

    // 7. GENERATE PASSWORD

    const temporaryPassword = generatePassword();

    // 8. CREATE AUTH USER - NO EMAIL SENT

    const { data: createData, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          account_type: role,
        },
      });

    if (createError || !createData.user) {
      console.error("Auth user creation failed:", createError?.message);

      return sendResponse(
        {
          error: createError?.message ||
            "Account creation failed. This email may already exist.",
        },
        400,
        origin,
      );
    }

    const newUser = createData.user;

    // 9. CREATE DATABASE PROFILE

    const { error: profileError } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: newUser.id,
          full_name: fullName,
          phone,
          role,
          department_id: departmentId,
        },
        { onConflict: "id" },
      );

    if (profileError) {
      console.error("Profile creation failed:", profileError.message);

      await adminClient.auth.admin.deleteUser(newUser.id);

      return sendResponse(
        {
          error: "Account profile creation failed.",
          details: profileError.message,
        },
        500,
        origin,
      );
    }

    // 10. SUCCESS

    console.log("Team account created:", {
      userId: newUser.id,
      role,
      departmentId,
    });

    return sendResponse(
      {
        success: true,
        message: role + " account created successfully.",
        user_id: newUser.id,
        email: newUser.email,
        temporary_password: temporaryPassword,
      },
      200,
      origin,
    );

  } catch (error) {
    console.error("Unexpected error:", error);

    return sendResponse(
      {
        error: "Unexpected server error.",
        details: error instanceof Error ? error.message : String(error),
      },
      500,
      origin,
    );
  }
});