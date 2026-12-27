import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildStaffAccessRecord,
  verifyStaffPassword,
} from "../lib/staff-password.ts";

test("staff portal password helpers still validate cleanly when used", async () => {
  const record = await buildStaffAccessRecord("nvlimit2026", undefined, true);
  assert.equal(record.enabled, true);
  assert.equal(await verifyStaffPassword("nvlimit2026", record), true);
  assert.equal(await verifyStaffPassword("wrong-pass", record), false);
});

test("staff portal opens directly unless a password is required, hides accounting links, and isolates sensitive actions", async () => {
  const storeRoute = await readFile(
    new URL("../app/api/store/route.ts", import.meta.url),
    "utf8",
  );
  const staffPortal = await readFile(
    new URL("../components/staff-order-portal.tsx", import.meta.url),
    "utf8",
  );
  const staffPage = await readFile(
    new URL("../app/nhap-don/page.tsx", import.meta.url),
    "utf8",
  );
  const staffLoginPage = await readFile(
    new URL("../app/nhap-don/dang-nhap/page.tsx", import.meta.url),
    "utf8",
  );
  const accounting = await readFile(
    new URL("../app/ke-toan/page.tsx", import.meta.url),
    "utf8",
  );

  // Open without login by default unless explicitly disabled by owner
  assert.match(storeRoute, /data\.settings\.staffAccess\?\.enabled \?\? true/);
  assert.match(storeRoute, /current\.settings\.staffAccess\?\.enabled \?\? true/);
  assert.doesNotMatch(staffPage, /redirect\("\/nhap-don\/dang-nhap"\)/);
  assert.match(staffLoginPage, /redirect\("\/nhap-don"\)/);

  assert.match(staffPage, /staff\?\.requirePassword && !\(await isStaffSession\(staff\)\)/);
  assert.match(storeRoute, /staffLoggedIn \? order\.customerName/);
  assert.match(storeRoute, /state\.spxRows = mergeShipments\(state\.spxRows, parsed\)/);

  // No link or reference to accounting admin page on staff portal
  assert.doesNotMatch(staffPortal, /\/ke-toan/);
  assert.doesNotMatch(staffPortal, /\/api\/staff\/logout/);
  assert.doesNotMatch(staffPage, /\/ke-toan/);

  // Sensitive accounting data remains stripped and only staffCreateOrder is allowed without admin cookie
  assert.match(storeRoute, /action === "staffCreateOrder"/);
  assert.match(storeRoute, /catalogRows: data\.catalogRows\.map\(\(\{ id, sku, name, price \}\)/);
  assert.match(staffPortal, /action: "staffCreateOrder"/);
  assert.match(accounting, /StaffSettingsDialog/);
});
