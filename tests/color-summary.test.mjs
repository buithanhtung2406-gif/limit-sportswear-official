import assert from "node:assert/strict";
import test from "node:test";
import { colorSummary } from "../lib/color-summary.ts";

test("đếm mỗi màu một lần dù có nhiều món và cách viết hoa khác nhau", () => {
  assert.equal(colorSummary(["Đen", "Trắng", "đen ", "Trắng"]), "2 màu: Đen, Trắng");
});

test("nhiều màu thì ghi số lượng, không có màu thì ghi gạch ngang", () => {
  assert.equal(colorSummary(["Đen", "Trắng", "Xanh", "Hồng"]), "4 màu");
  assert.equal(colorSummary(["", " "]), "—");
});
