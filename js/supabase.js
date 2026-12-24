
// ========================================
// SAAF KARACHI - SUPABASE CONFIGURATION
// ========================================

const SUPABASE_URL = "https://cnxmvzcisnqfihqxwjqq.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_PNHaqawSJ6Us-Gxfc369xw_c1fUcBkg";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

console.log("Saaf Karachi Supabase Connected!");
