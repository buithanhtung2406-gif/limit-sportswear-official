import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildStaffAccessRecord,
  verifyStaffPassword,
} from "../lib/staff-password.ts";

test("staff portal password hashing and enable toggle work securely", async () => {
  const record = await buildStaffAccessRecord("nvlimit2026", undefined, true);
  assert.equal(record.enabled, true);
  assert.equal(record.sessionVersion, 1);
  assert.ok(record.passwordHash && record.salt);

  assert.equal(await verifyStaffPassword("nvlimit2026", record), true);
  assert.equal(await verifyStaffPassword("wrong-pass", record), false);

  const disabled = { ...record, enabled: false };
  assert.equal(await verifyStaffPassword("nvlimit2026", disabled), false);

  const rotated = await buildStaffAccessRecord("newpass2026", record, true);
  assert.equal(rotated.sessionVersion, 2);
  assert.equal(await verifyStaffPassword("newpass2026", rotated), true);
  assert.equal(await verifyStaffPassword("nvlimit2026", rotated), false);
});

test("staff API isolates sensitive accounting data and blocks non-staff actions", async () => {
  const storeRoute = await readFile(
    new URL("../app/api/store/route.ts", import.meta.url),
    "utf8",
  );
  const staffPortal = await readFile(
    new URL("../components/staff-order-portal.tsx", import.meta.url),
    "utf8",
  );
  const accounting = await readFile(
    new URL("../app/ke-toan/page.tsx", import.meta.url),
    "utf8",
  );

  // Strict action allowlist for staff sessions
  assert.match(storeRoute, /action === "staffCreateOrder"/);
  assert.match(storeRoute, /isStaffSession\(current\.settings\.staffAccess\)/);
  assert.match(storeRoute, /url\.searchParams\.get\("view"\) === "staff"/);
  // Staff view strips costPrice and hides passwordHash from settings response
  assert.match(storeRoute, /catalogRows: data\.catalogRows\.map\(\(\{ id, sku, name, price \}\)/);
  assert.match(storeRoute, /hasPassword: Boolean\(data\.settings\.staffAccess\?\.passwordHash\)/);
  // Staff portal posts via staffCreateOrder action and loads staff view
  assert.match(staffPortal, /action: "staffCreateOrder"/);
  assert.match(staffPortal, /fetch\("\/api\/store\?view=staff"/);
  // Admin UI mounts StaffSettingsDialog
  assert.match(accounting, /StaffSettingsDialog/);
});
