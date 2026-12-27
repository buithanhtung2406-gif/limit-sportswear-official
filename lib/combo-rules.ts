// Quy tắc nhận diện set và món lẻ, dùng chung cho API, trang kế toán,
// cổng nhân viên và bộ đọc tin nhắn. Chỉ sửa ở đây, không chép sang nơi khác.

export type ComboComponent = {
  name: string;
  key: string;
  deductInFullSet: boolean;
  keywords?: string[];
};

export type ComboRule = {
  id?: number | string;
  sku: string;
  name: string;
  fullSetLabel: string;
  components: ComboComponent[];
};

type ComboRuleInput = {
  sku: string;
  fullSetLabel: string;
  components: Array<{
    name: string;
    key: string;
    deductInFullSet?: boolean;
    keywords?: string[];
  }>;
};

export const DEFAULT_COMBO_RULES: ComboRule[] = [
  {
    sku: "S001",
    name: "SET ba lỗ - chân váy",
    fullSetLabel: "Set ba lỗ chân váy",
    components: [
      { name: "Ba lỗ", key: "ao", deductInFullSet: true, keywords: ["ba lo", "ao"] },
      { name: "Chân váy", key: "chan-vay", deductInFullSet: true, keywords: ["chan vay", "vay"] },
    ],
  },
  {
    sku: "S002",
    name: "SET yoga (Áo · Quần · Bra)",
    fullSetLabel: "Full set",
    components: [
      { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
      { name: "Quần", key: "quan", deductInFullSet: true, keywords: ["quan"] },
      { name: "Bra", key: "bra", deductInFullSet: false, keywords: ["bra"] },
    ],
  },
  {
    sku: "S003",
    name: "SET (Áo · Quần)",
    fullSetLabel: "Full set",
    components: [
      { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
      { name: "Quần", key: "quan", deductInFullSet: true, keywords: ["quan"] },
    ],
  },
];

/** Tên không dấu, chữ thường, chỉ còn a-z, 0-9 và khoảng trắng. */
export function nameSlug(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("vi")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function catalogIdentityKey(skuValue: unknown, nameValue: unknown) {
  return `${String(skuValue ?? "").trim().toUpperCase()}:${nameSlug(nameValue)}`;
}

export function isDefaultComboSku(sku: string) {
  return DEFAULT_COMBO_RULES.some((rule) => rule.sku === sku.trim().toUpperCase());
}

function findComboRule(sku: string, comboRules?: ComboRuleInput[]) {
  const matches = (rule: ComboRuleInput) =>
    rule.sku.trim().toUpperCase() === sku.trim().toUpperCase();
  const rules: ComboRuleInput[] = comboRules?.length
    ? comboRules
    : DEFAULT_COMBO_RULES;
  return rules.find(matches);
}

export function productPriceKey(
  skuValue: unknown,
  nameValue: unknown,
  comboRules?: ComboRuleInput[],
): string {
  const sku = String(skuValue ?? "").trim().toUpperCase();
  const name = nameSlug(nameValue);
  const rule = findComboRule(sku, comboRules);
  if (rule) {
    if (sku === "S002" && name.includes("bra")) return "S002:bra";

    const fullSetSlug = nameSlug(rule.fullSetLabel || "Full set");
    if (
      !name ||
      name === "set" ||
      name === fullSetSlug ||
      name.includes("full set")
    )
      return `${rule.sku}:full-set`;

    const matched = rule.components.filter((component) => {
      const words = component.keywords?.length
        ? component.keywords
        : [component.name];
      return words.some((word) => {
        const slug = nameSlug(word);
        return Boolean(slug) && name.includes(slug);
      });
    });
    if (matched.length === 1) return `${rule.sku}:${matched[0].key}`;
    if (matched.length > 1 || name.includes("set"))
      return `${rule.sku}:full-set`;
  }
  // Tên cũ của ba set gốc mà từ khóa trong cấu hình có thể không bắt được.
  if (sku === "S001") {
    if (
      name.includes("full set") ||
      name.includes("set ba lo") ||
      (name.includes("set") && name.includes("tennis"))
    )
      return "S001:full-set";
    if (name.includes("chan vay") || name === "vay") return "S001:chan-vay";
    if (name.includes("ba lo") || name.includes("ao")) return "S001:ao";
  }
  if (sku === "S002") {
    if (!name || name.includes("full set") || name.includes("set yoga"))
      return "S002:full-set";
    if (name.includes("quan")) return "S002:quan";
    if (name.includes("bra")) return "S002:bra";
    if (name.includes("ao")) return "S002:ao";
    if (name.includes("yoga") || name.includes("pilates"))
      return "S002:full-set";
  }
  if (sku === "S003") {
    if (!name || name.includes("full set")) return "S003:full-set";
    if (name.includes("quan")) return "S003:quan";
    if (name.includes("ao")) return "S003:ao";
    if (name.includes("set")) return "S003:full-set";
  }
  return `${sku}:${name}`;
}

/** Các món phải trừ/cộng kho khi `priceKey` là nguyên set; null nếu là món lẻ. */
export function fullSetDefinition(
  sku: string,
  priceKey: string,
  comboRules?: ComboRuleInput[],
) {
  const rule =
    findComboRule(sku, comboRules) ?? findComboRule(sku, DEFAULT_COMBO_RULES);
  if (!rule || priceKey !== `${rule.sku}:full-set`) return null;
  const components = rule.components.filter(
    (component) => component.deductInFullSet !== false,
  );
  return {
    keys: components.map((component) => `${rule.sku}:${component.key}`),
    label: components.map((component) => component.name).join(" và "),
  };
}
