import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  getStudentAccountStatusBadge,
  isStudentAccountStatus,
} from "../src/lib/auth/profileTypes.ts";

const root = process.cwd();
const cleanFiles = [
  "src/lib/auth/profileTypes.ts",
  "src/lib/auth/profile.ts",
  "src/lib/auth/loadServerIdentity.ts",
  "src/components/dashboard/OverviewModule.tsx",
  "src/components/dashboard/ServerOverview.tsx",
  "src/components/dashboard/ServerWorkspaceContent.tsx",
];

for (const rel of cleanFiles) {
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  assert.equal(/[\u2013\u2014]/.test(src), false, `${rel} must not contain en or em dashes`);
  const stripped = src.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, `${rel} must not contain code comments`);
}

for (const rel of [
  "src/components/dashboard/OverviewModule.tsx",
  "src/components/dashboard/ServerOverview.tsx",
]) {
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  assert.equal(src.includes("getStudentAccountStatusBadge"), true, `${rel} must use getStudentAccountStatusBadge`);
  assert.equal(src.includes(">Active Student<"), false, `${rel} must not hardcode Active Student badge`);
  assert.equal(src.includes('"Active Student"'), false, `${rel} must not hardcode Active Student string`);
}

assert.equal(isStudentAccountStatus("active"), true);
assert.equal(isStudentAccountStatus("inactive"), true);
assert.equal(isStudentAccountStatus("on-leave"), true);
assert.equal(isStudentAccountStatus("suspended"), false);
assert.equal(isStudentAccountStatus(""), false);
assert.equal(isStudentAccountStatus(undefined), false);

assert.deepEqual(getStudentAccountStatusBadge("active", "student"), { label: "Active Student", variant: "success" });
assert.deepEqual(getStudentAccountStatusBadge("inactive", "student"), { label: "Inactive Student", variant: "danger" });
assert.deepEqual(getStudentAccountStatusBadge("on-leave", "student"), { label: "On Leave Student", variant: "warning" });
assert.deepEqual(getStudentAccountStatusBadge("graduated", "student"), { label: "Graduated Student", variant: "neutral" });
assert.deepEqual(getStudentAccountStatusBadge(undefined, "student"), { label: "Status Unavailable", variant: "neutral" });
assert.deepEqual(getStudentAccountStatusBadge(null, "student"), { label: "Status Unavailable", variant: "neutral" });
assert.deepEqual(getStudentAccountStatusBadge("   ", "student"), { label: "Status Unavailable", variant: "neutral" });

assert.deepEqual(getStudentAccountStatusBadge("active", "ward"), { label: "Ward: Active", variant: "success" });
assert.deepEqual(getStudentAccountStatusBadge("inactive", "ward"), { label: "Ward: Inactive", variant: "danger" });
assert.deepEqual(getStudentAccountStatusBadge("on-leave", "ward"), { label: "Ward: On Leave", variant: "warning" });
assert.deepEqual(getStudentAccountStatusBadge("graduated", "ward"), { label: "Ward: Graduated", variant: "neutral" });
assert.deepEqual(getStudentAccountStatusBadge(undefined, "ward"), { label: "Ward: Status Unavailable", variant: "neutral" });

const swc = fs.readFileSync(path.join(root, "src/components/dashboard/ServerWorkspaceContent.tsx"), "utf8");
assert.equal(swc.includes("status: child.status"), true, "ServerWorkspaceContent must forward child.status");
assert.equal(swc.includes("status: user.profile.status"), true, "ServerWorkspaceContent must forward user.profile.status");

const ddc = fs.readFileSync(path.join(root, "src/components/dashboard/DemoDashboardContent.tsx"), "utf8");
assert.equal(ddc.includes("status: currentStudent.studentStatus"), true, "DemoDashboardContent must pass currentStudent.studentStatus to OverviewModule");
assert.equal(ddc.includes("status: parentStudent.studentStatus"), true, "DemoDashboardContent must pass parentStudent.studentStatus to OverviewModule");

const srvOverview = fs.readFileSync(path.join(root, "src/components/dashboard/ServerOverview.tsx"), "utf8");
assert.equal(srvOverview.includes("Ward: Unlinked"), true, "ServerOverview must show Ward: Unlinked when parent profile is null");
assert.equal(srvOverview.includes("Status Unavailable"), true, "ServerOverview must show Status Unavailable when student profile is null");

console.log("PASS: Phase 2F.1 overview student status helpers, hygiene, wiring, and badge removal checks verified");
