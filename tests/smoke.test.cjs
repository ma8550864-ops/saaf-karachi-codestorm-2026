const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const calls = [];
const supabaseClient = {
  auth: {
    signInWithOtp: async payload => { calls.push(["send", payload]); return { data: { user: null }, error: null }; },
    verifyOtp: async payload => { calls.push(["verify", payload]); return { data: { user: { id: "test-user" } }, error: null }; }
  }
};
const document = { readyState: "loading", addEventListener() {} };
const context = vm.createContext({ supabaseClient, console, document, String, Number, Date, Promise, Error });
function load(file) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
}

(async () => {
  load("js/citizen.js");
  await context.sendCitizenOTP("+923001234567", "Test Citizen", "sms");
  await context.sendCitizenOTP("citizen@example.com", "Test Citizen", "email");
  await context.verifyCitizenOTP("+923001234567", "123456", "sms");
  await context.verifyCitizenOTP("citizen@example.com", "654321", "email");
  assert.equal(calls.length, 4);
  assert.equal(calls[0][1].phone, "+923001234567");
  assert.equal(calls[0][1].options.shouldCreateUser, true);
  assert.equal(calls[1][1].email, "citizen@example.com");
  assert.equal(calls[2][1].type, "sms");
  assert.equal(calls[2][1].token, "123456");
  assert.equal(calls[3][1].type, "email");
  assert.equal(calls[3][1].token, "654321");

  const queryCalls = [];
  const query = {
    select(v) { queryCalls.push(["select", v]); return this; },
    eq(k, v) { queryCalls.push(["eq", k, v]); return this; },
    order(k, v) { queryCalls.push(["order", k, v]); return this; },
    limit(v) { queryCalls.push(["limit", v]); return this; },
    async maybeSingle() { return { data: { id: "feedback-1" }, error: null }; }
  };
  context.supabaseClient.from = table => { assert.equal(table, "feedback"); return query; };
  load("js/feedback.js");
  const result = await context.getComplaintFeedback("complaint-1");
  assert.equal(result.success, true);
  assert.equal(result.feedback.id, "feedback-1");
  assert(queryCalls.some(c => c[0] === "order" && c[1] === "created_at"));
  assert(queryCalls.some(c => c[0] === "limit" && c[1] === 1));
  console.log("PASS: SMS/email OTP payloads and verification payloads");
  console.log("PASS: latest feedback lookup supports feedback history");
})().catch(error => { console.error(error); process.exitCode = 1; });
