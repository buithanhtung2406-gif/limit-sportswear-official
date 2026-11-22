import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("numberToVietnameseWords algorithm converts monetary numbers correctly", () => {
  const src = fs.readFileSync("components/cash-book-printer.tsx", "utf8");
  const funcStart = src.indexOf("export function numberToVietnameseWords(");
  const funcEnd = src.indexOf("function formatVND(", funcStart);
  let funcCode = src.slice(funcStart, funcEnd)
    .replace("export function numberToVietnameseWords(n: number): string", "function numberToVietnameseWords(n)")
    .replace("(triple: number, showZeroHundred: boolean): string", "(triple, showZeroHundred)")
    .replace("const triples: number[] =", "const triples =");

  const convert = new Function(`${funcCode}; return numberToVietnameseWords;`)();

  assert.equal(convert(0), "Không đồng");
  assert.equal(convert(1000), "Một nghìn đồng chẵn.");
  assert.equal(convert(15000), "Mười lăm nghìn đồng chẵn.");
  assert.equal(convert(21000), "Hai mươi mốt nghìn đồng chẵn.");
  assert.equal(convert(105000), "Một trăm lẻ năm nghìn đồng chẵn.");
  assert.equal(convert(500000), "Năm trăm nghìn đồng chẵn.");
  assert.equal(convert(1500000), "Một triệu năm trăm nghìn đồng chẵn.");
  assert.equal(convert(102500000), "Một trăm lẻ hai triệu năm trăm nghìn đồng chẵn.");
  assert.equal(convert(1500000000), "Một tỷ năm trăm triệu đồng chẵn.");
});
