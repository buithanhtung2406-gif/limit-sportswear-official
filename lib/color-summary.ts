/** Ví dụ: "2 màu: Đen, Trắng". Nhiều hơn 3 màu thì chỉ ghi số lượng. */
export function colorSummary(colors: string[]) {
  const unique = new Map<string, string>();
  for (const color of colors) {
    const name = color.trim();
    const key = name.toLocaleLowerCase("vi");
    if (name && !unique.has(key)) unique.set(key, name);
  }
  if (!unique.size) return "—";
  return unique.size <= 3
    ? `${unique.size} màu: ${[...unique.values()].join(", ")}`
    : `${unique.size} màu`;
}
