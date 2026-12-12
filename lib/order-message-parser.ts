export type ParserProduct = {
  id: number;
  sku: string;
  name: string;
  color: string;
  size: string;
  salePrice: number;
  stock: number;
};

export type ParserInventoryRow = {
  snapshotDate: string;
  sku: string;
  itemType: string;
  color: string;
  sizeS: number;
  sizeM: number;
  sizeL: number;
  freeSize: number;
  oversize: number;
  total: number;
};

export type ParserCatalogRow = {
  id: number;
  sku: string;
  name: string;
  price: number;
};

export type ParserComboRule = {
  sku: string;
  name: string;
  fullSetLabel: string;
  components: Array<{
    name: string;
    key: string;
    deductInFullSet?: boolean;
    keywords?: string[];
  }>;
};

export type ParserContext = {
  products: ParserProduct[];
  inventoryRows: ParserInventoryRow[];
  catalogRows: ParserCatalogRow[];
  comboRules?: ParserComboRule[];
  orderChannels: Array<{ id: string; name: string }>;
  shippingProviders: Array<{ id: string; name: string }>;
  defaultChannel?: string;
};

export type ParsedOrderItemDraft = {
  productId: number;
  sku: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
  priceMatched: boolean;
  priceError?: string;
  rawFragment: string;
  complete: boolean;
  missing: string[];
};

export type ParsedOrderDraft = {
  rawText: string;
  customerName: string;
  phone: string;
  address: string;
  salesChannel: string;
  shippingProvider: string;
  shippingFee: number;
  shippingNote: string;
  trackingCode: string;
  paymentMethod: "Tiền mặt" | "Chuyển khoản" | "Thẻ" | "COD";
  paymentStatus: "Chưa thanh toán" | "Đã thanh toán";
  deliveryStatus: "Chờ lấy hàng" | "Đang giao" | "Đã giao";
  items: ParsedOrderItemDraft[];
  subtotal: number;
  totalAmount: number;
  missingFields: string[];
  warnings: string[];
};

export function normalizeTextVi(value: unknown): string {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseKiloPrice(raw: string): number {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
  const kMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)k$/);
  if (kMatch) {
    return Math.round(parseFloat(kMatch[1].replace(",", ".")) * 1000);
  }
  const digits = cleaned.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("84") && digits.length >= 10 && digits.length <= 11) {
    return "0" + digits.slice(2);
  }
  return digits;
}

function extractPhone(text: string): { phone: string; matchedRaw: string } {
  const regex = /(?:\+?84|0)[\s.\-]?\d{2,3}[\s.\-]?\d{3}[\s.\-]?\d{3,4}/g;
  const matches = text.match(regex);
  if (matches) {
    for (const m of matches) {
      const normalized = normalizePhone(m);
      if (/^0\d{8,10}$/.test(normalized)) {
        return { phone: normalized, matchedRaw: m };
      }
    }
  }
  return { phone: "", matchedRaw: "" };
}

function extractShippingFee(text: string): {
  shippingFee: number;
  matchedRaw: string[];
} {
  const matchedRaw: string[] = [];
  if (
    /\b(free\s*ship|freeship|mien\s*ship|mien\s*phi\s*van\s*chuyen|fs\s*ship)\b/i.test(
      normalizeTextVi(text),
    )
  ) {
    const m = text.match(
      /free\s*ship|freeship|miễn\s*ship|miễn\s*phí\s*vận\s*chuyển|fs\s*ship/i,
    );
    if (m) matchedRaw.push(m[0]);
    return { shippingFee: 0, matchedRaw };
  }

  // "ship 30k", "phí ship: 30.000đ", "ship 25000"
  const shipPrefixRegex =
    /(?:phí\s*ship|phi\s*ship|ship|phí\s*vc|phi\s*vc|vận\s*chuyển)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?\s*k|\d{1,3}(?:[.,]\d{3})+|\d{4,6})\s*(?:đ|d|vnd)?/i;
  const match1 = text.match(shipPrefixRegex);
  if (match1) {
    matchedRaw.push(match1[0]);
    const val = parseKiloPrice(match1[1]);
    if (Number.isInteger(val) && val >= 0 && val <= 1_000_000) {
      return { shippingFee: val, matchedRaw };
    }
  }

  // "30k ship", "30.000đ ship"
  const shipSuffixRegex =
    /(\d+(?:[.,]\d+)?\s*k|\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|d|vnd)?\s*(?:phí\s*ship|phi\s*ship|ship|tiền\s*ship|tien\s*ship)\b/i;
  const match2 = text.match(shipSuffixRegex);
  if (match2) {
    matchedRaw.push(match2[0]);
    const val = parseKiloPrice(match2[1]);
    if (Number.isInteger(val) && val >= 0 && val <= 1_000_000) {
      return { shippingFee: val, matchedRaw };
    }
  }

  return { shippingFee: 0, matchedRaw };
}

function extractPaymentInfo(text: string): {
  paymentMethod: "Tiền mặt" | "Chuyển khoản" | "Thẻ" | "COD";
  paymentStatus: "Chưa thanh toán" | "Đã thanh toán";
} {
  const norm = normalizeTextVi(text);

  let paymentMethod: "Tiền mặt" | "Chuyển khoản" | "Thẻ" | "COD" = "COD";
  if (
    /\b(chuyen khoan|ck|bank|vietqr|qr|vcb|tcb|mb|tpbank|acb|bidv)\b/.test(
      norm,
    )
  ) {
    paymentMethod = "Chuyển khoản";
  } else if (/\b(tien mat|tm|tai cua hang|tai shop)\b/.test(norm)) {
    paymentMethod = "Tiền mặt";
  } else if (/\b(quet the|the|visa|mastercard)\b/.test(norm)) {
    paymentMethod = "Thẻ";
  } else if (/\b(cod|thu ho|nhan hang thanh toan)\b/.test(norm)) {
    paymentMethod = "COD";
  }

  let paymentStatus: "Chưa thanh toán" | "Đã thanh toán" = "Chưa thanh toán";
  if (
    /\b(da ck|da chuyen khoan|da thanh toan|da tt|thanh toan roi|ck roi|da tra|da nhan tien|ck du|paid)\b/.test(
      norm,
    )
  ) {
    paymentStatus = "Đã thanh toán";
    if (
      paymentMethod === "COD" &&
      /\b(da ck|ck roi|da chuyen khoan|ck du)\b/.test(norm)
    ) {
      paymentMethod = "Chuyển khoản";
    }
  } else if (/\b(chua tt|chua thanh toan|chua ck|thu cod|cod)\b/.test(norm)) {
    paymentStatus = "Chưa thanh toán";
  }

  return { paymentMethod, paymentStatus };
}

function extractShippingProvider(
  text: string,
  providers: Array<{ id: string; name: string }>,
): { provider: string; extraNote: string } {
  const norm = normalizeTextVi(text);

  for (const p of providers) {
    const pNorm = normalizeTextVi(p.name);
    if (pNorm && pNorm !== "khac" && norm.includes(pNorm)) {
      return { provider: p.name, extraNote: "" };
    }
  }

  const findByKeywords = (keywords: string[]) =>
    providers.find((p) => {
      const pn = normalizeTextVi(p.name);
      return keywords.some((kw) => pn.includes(kw));
    })?.name;

  if (/\b(ghn|giao hang nhanh)\b/.test(norm)) {
    const found = findByKeywords(["ghn", "giao hang nhanh"]);
    return {
      provider: found || providers[0]?.name || "Giao hàng nhanh",
      extraNote: found ? "" : "GHN",
    };
  }
  if (/\b(vtp|viettel|viettel post)\b/.test(norm)) {
    const found = findByKeywords(["viettel", "vtp"]);
    return {
      provider: found || providers[0]?.name || "Viettel Post",
      extraNote: found ? "" : "Viettel Post",
    };
  }
  if (/\b(spx|shopee express)\b/.test(norm)) {
    const found = findByKeywords(["spx"]);
    return {
      provider: found || providers[0]?.name || "SPX",
      extraNote: found ? "" : "SPX",
    };
  }
  if (/\b(ghtk|giao hang tiet kiem)\b/.test(norm)) {
    const found = findByKeywords(["ghtk", "tiet kiem"]);
    if (found) return { provider: found, extraNote: "" };
    const other =
      providers.find((p) => normalizeTextVi(p.name) === "khac")?.name ||
      providers[0]?.name ||
      "Khác";
    return { provider: other, extraNote: "GHTK" };
  }
  if (/\b(grab|be|xanh sm|aha|ahamove)\b/.test(norm)) {
    const found = findByKeywords(["grab", "aha"]);
    if (found) return { provider: found, extraNote: "" };
    const m = text.match(/\b(grab|xanh sm|ahamove|be)\b/i);
    const other =
      providers.find((p) => normalizeTextVi(p.name) === "khac")?.name ||
      providers[0]?.name ||
      "Khác";
    return { provider: other, extraNote: m ? `Ship ${m[0]}` : "" };
  }

  return { provider: providers[0]?.name || "SPX", extraNote: "" };
}

function extractSalesChannel(
  text: string,
  channels: Array<{ id: string; name: string }>,
  defaultChannel?: string,
): string {
  const norm = normalizeTextVi(text);
  for (const ch of channels) {
    if (ch.id === "shopee") continue;
    const cn = normalizeTextVi(ch.name);
    if (cn && norm.includes(cn)) return ch.name;
  }
  if (/\b(fb|facebook)\b/.test(norm)) {
    return (
      channels.find((c) => normalizeTextVi(c.name).includes("facebook"))?.name ||
      defaultChannel ||
      "Tại cửa hàng"
    );
  }
  if (/\b(zalo|zl)\b/.test(norm)) {
    return (
      channels.find((c) => normalizeTextVi(c.name).includes("zalo"))?.name ||
      defaultChannel ||
      channels.find((c) => c.id !== "shopee")?.name ||
      "Tại cửa hàng"
    );
  }
  if (/\b(tai cua hang|tai shop)\b/.test(norm)) {
    return (
      channels.find((c) => normalizeTextVi(c.name).includes("cua hang"))?.name ||
      "Tại cửa hàng"
    );
  }
  return (
    defaultChannel ||
    channels.find((c) => c.id !== "shopee")?.name ||
    "Tại cửa hàng"
  );
}

function getLatestInventory(
  inventoryRows: ParserInventoryRow[],
): ParserInventoryRow[] {
  const latest = inventoryRows.reduce(
    (max, r) => (r.snapshotDate > max ? r.snapshotDate : max),
    "",
  );
  if (!latest) return [];
  return inventoryRows.filter((r) => r.snapshotDate === latest);
}

function detectSizeInSegment(
  segment: string,
  knownSkus: string[],
  strictOnly = false,
): string {
  let cleaned = segment;
  for (const sku of knownSkus) {
    cleaned = cleaned.replace(new RegExp(`\\b${escapeRegex(sku)}\\b`, "gi"), " ");
  }
  cleaned = cleaned.replace(/\b0\d{8,10}\b/g, " ");

  const norm = normalizeTextVi(cleaned);

  if (/\b(free\s*size|freesize|fs)\b/.test(norm)) return "Free size";
  if (/\b(over\s*size|oversize|os)\b/.test(norm)) return "Oversize";

  const explicit = norm.match(
    /\b(?:size|sz|co)\s*[:=\-]?\s*(s|m|l|xl|xxl)\b/,
  );
  if (explicit) {
    const s = explicit[1].toUpperCase();
    if (s === "S" || s === "M" || s === "L") return s;
    if (s === "XL" || s === "XXL") return "Oversize";
  }

  if (strictOnly) {
    // Only accept if entire trimmed token is S, M, or L
    const exact = norm.match(/^(s|m|l)$/);
    return exact ? exact[1].toUpperCase() : "";
  }

  // Inside an item fragment, match standalone S / M / L (avoid "p.", "q.", etc. before)
  const standalone = norm.match(
    /(?:^|[\s,.\-/(])(s|m|l)(?:$|[\s,.\-/)/])/,
  );
  if (standalone) {
    return standalone[1].toUpperCase();
  }

  return "";
}

function detectColorInSegment(
  segment: string,
  inventoryColors: string[],
): string {
  const norm = normalizeTextVi(segment);

  // 1. Exact inventory colors (longest first)
  const sortedColors = [...new Set(inventoryColors.filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  for (const col of sortedColors) {
    const colNorm = normalizeTextVi(col);
    if (
      colNorm &&
      new RegExp(`(?:^|\\s|[.,\\-/])${escapeRegex(colNorm)}(?:$|\\s|[.,\\-/])`).test(
        norm,
      )
    ) {
      return col;
    }
  }

  // 2. Common Vietnamese clothing colors (be careful with "do", "be", "cam", "tim", "den")
  const commonColors: Array<[string, string]> = [
    ["xanh than", "Xanh than"],
    ["xanh den", "Xanh đen"],
    ["xanh reu", "Xanh rêu"],
    ["xanh la", "Xanh lá"],
    ["xanh duong", "Xanh dương"],
    ["xanh ngoc", "Xanh ngọc"],
    ["xanh mint", "Xanh mint"],
    ["hong pastel", "Hồng pastel"],
    ["hong dat", "Hồng đất"],
    ["be dam", "Be đậm"],
    ["den", "Đen"],
    ["trang", "Trắng"],
    ["xanh", "Xanh"],
    ["hong", "Hồng"],
    ["be", "Be"],
    ["kem", "Kem"],
    ["xam", "Xám"],
    ["ghi", "Ghi"],
    ["nau", "Nâu"],
    ["do", "Đỏ"],
    ["tim", "Tím"],
    ["vang", "Vàng"],
    ["cam", "Cam"],
  ];

  // Require accent-safe or color-prefix or avoid matching inside words like "ban do", "chi be", "giao den"
  const safeNorm = norm
    .replace(/\b(?:giao|gui|chuyen)\s+den\b/g, " ")
    .replace(/\b(?:chi|anh|co|em|be)\s+[a-z]+\b/g, (m) =>
      m.startsWith("be ") ? " " : m,
    );

  for (const [kw, label] of commonColors) {
    if (
      new RegExp(`(?:^|\\s|[.,\\-/])${escapeRegex(kw)}(?:$|\\s|[.,\\-/])`).test(
        safeNorm,
      )
    ) {
      const invMatch = sortedColors.find((c) => normalizeTextVi(c) === kw);
      if (invMatch) return invMatch;
      return label;
    }
  }

  return "";
}

function hasNoPadNote(value: string): boolean {
  const norm = normalizeTextVi(value);
  if (/\b(khong\s*mut|ko\s*mut|k\s*mut|kmut|komut)\b/.test(norm)) return true;
  if (/\b[a-z]\d{2,4}[_\-]?km\b/.test(norm)) return true;
  // "km" standalone when NOT followed by digits (e.g. avoid "km 5" in address)
  if (/(?:^|[\s,.\-/])km(?=$|[\s,.\-/])/.test(norm) && !/\bkm\s*\d+/.test(norm)) {
    return true;
  }
  return false;
}

function isNoPadIdentifier(value: string): boolean {
  const norm = normalizeTextVi(value);
  return (
    /\b(khong\s*mut|ko\s*mut|k\s*mut|kmut|komut|km)\b/.test(norm) ||
    /[a-z]\d{2,4}[_\-]?km\b/.test(norm)
  );
}

function stripNoPadKeywords(value: string): string {
  return value
    .replace(
      /(?:^|[\s,.\-/])(?:không\s*mút|khong\s*mut|ko\s*mút|ko\s*mut|k\s*mút|k\s*mut|kmut|komut|km)(?=$|[\s,.\-/])/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function resolveSkuForPadOption(
  baseSku: string,
  wantNoPad: boolean,
  context: ParserContext,
  knownSkus: string[],
): { sku: string; matchedNoPadVariant: boolean } {
  if (!baseSku) return { sku: baseSku, matchedNoPadVariant: false };
  const upperBase = baseSku.toUpperCase();

  // If the message already explicitly typed a no-pad SKU (e.g. S001KM), keep it
  if (isNoPadIdentifier(upperBase)) {
    return { sku: upperBase, matchedNoPadVariant: true };
  }

  if (!wantNoPad) {
    // Default rule: no special note -> exact base SKU (e.g. S001 -> S001)
    return { sku: upperBase, matchedNoPadVariant: false };
  }

  // Look for a matching "không mút" variant SKU in comboRules / catalogRows / products / knownSkus
  const candidateFromKnown = knownSkus.find((k) => {
    const ku = k.toUpperCase();
    return ku !== upperBase && ku.startsWith(upperBase) && isNoPadIdentifier(ku);
  });
  if (candidateFromKnown) {
    return { sku: candidateFromKnown.toUpperCase(), matchedNoPadVariant: true };
  }

  const candidateFromRules = (context.comboRules || []).find((r) => {
    const rSku = r.sku.toUpperCase();
    return (
      rSku !== upperBase &&
      (rSku.startsWith(upperBase) || normalizeTextVi(r.name).includes(upperBase.toLowerCase())) &&
      (isNoPadIdentifier(rSku) || isNoPadIdentifier(r.name))
    );
  });
  if (candidateFromRules) {
    return { sku: candidateFromRules.sku.toUpperCase(), matchedNoPadVariant: true };
  }

  const candidateFromCatalog = context.catalogRows.find((c) => {
    const cSku = c.sku.toUpperCase();
    return (
      cSku !== upperBase &&
      cSku.startsWith(upperBase) &&
      (isNoPadIdentifier(cSku) || isNoPadIdentifier(c.name))
    );
  });
  if (candidateFromCatalog) {
    return { sku: candidateFromCatalog.sku.toUpperCase(), matchedNoPadVariant: true };
  }

  const candidateFromProducts = context.products.find((p) => {
    const pSku = p.sku.toUpperCase();
    return (
      pSku !== upperBase &&
      pSku.startsWith(upperBase) &&
      (isNoPadIdentifier(pSku) || isNoPadIdentifier(p.name))
    );
  });
  if (candidateFromProducts) {
    return { sku: candidateFromProducts.sku.toUpperCase(), matchedNoPadVariant: true };
  }

  return { sku: upperBase, matchedNoPadVariant: false };
}

function getComponentDefinitions(
  sku: string,
  context: ParserContext,
): Array<{ name: string; keywords: string[] }> {
  const upperSku = sku.toUpperCase();
  const rules = context.comboRules || [];
  const rule = rules.find((r) => r.sku.toUpperCase() === upperSku);
  const defs: Array<{ name: string; keywords: string[] }> = [];

  if (rule) {
    for (const comp of rule.components) {
      defs.push({
        name: comp.name,
        keywords: [comp.name, ...(comp.keywords || [])]
          .map(normalizeTextVi)
          .filter(Boolean),
      });
    }
  }

  // Register exact SKU-specific catalog item names (longest first) before generic
  // fallbacks so e.g. "Áo tay dài" takes precedence over generic "Áo".
  const existingKeywords = new Set(defs.flatMap((d) => d.keywords));
  const skuCatalogRows = (context.catalogRows || [])
    .filter((c) => c.sku.toUpperCase() === upperSku)
    .sort((a, b) => b.name.length - a.name.length);
  for (const row of skuCatalogRows) {
    const normName = normalizeTextVi(row.name);
    if (!normName) continue;
    if (
      /\b(full\s*set|fullset|ca bo|nguyen bo)\b/.test(normName) ||
      parserProductPriceKey(row.sku, row.name, rules) === `${upperSku}:full-set`
    ) {
      continue;
    }
    if (!existingKeywords.has(normName)) {
      defs.push({ name: row.name, keywords: [normName] });
      existingKeywords.add(normName);
    }
  }

  const fallbacks: Array<{ name: string; keywords: string[] }> = [
    { name: "Ba lỗ", keywords: ["ao ba lo", "ba lo"] },
    { name: "Chân váy", keywords: ["chan vay", "vay"] },
    { name: "Bra", keywords: ["bra"] },
    { name: "Áo", keywords: ["ao"] },
    { name: "Quần", keywords: ["quan"] },
  ];

  for (const fb of fallbacks) {
    const unusedKws = fb.keywords.filter((kw) => !existingKeywords.has(kw));
    if (unusedKws.length > 0) {
      defs.push({ name: fb.name, keywords: unusedKws });
    }
  }

  return defs;
}

type ComponentMention = {
  canonicalName: string;
  matchedKeyword: string;
  startIndex: number;
  endIndex: number;
};

function findComponentMentions(
  normText: string,
  sku: string,
  context: ParserContext,
): ComponentMention[] {
  const defs = getComponentDefinitions(sku, context);
  const allMatches: ComponentMention[] = [];

  for (const def of defs) {
    for (const kw of def.keywords) {
      const regex = new RegExp(
        `(?:^|[\\s,.\\-/+(])(${escapeRegex(kw)})(?=$|[\\s,.\\-+/:)])`,
        "g",
      );
      let m: RegExpExecArray | null;
      while ((m = regex.exec(normText)) !== null) {
        const kwStart = m.index + m[0].indexOf(m[1]);
        allMatches.push({
          canonicalName: def.name,
          matchedKeyword: m[1],
          startIndex: kwStart,
          endIndex: kwStart + m[1].length,
        });
      }
    }
  }

  // Sort by startIndex ascending, then longest keyword first
  allMatches.sort(
    (a, b) => a.startIndex - b.startIndex || b.matchedKeyword.length - a.matchedKeyword.length,
  );

  // Deduplicate overlapping matches
  const nonOverlapping: ComponentMention[] = [];
  for (const m of allMatches) {
    const overlaps = nonOverlapping.some(
      (prev) => m.startIndex < prev.endIndex && m.endIndex > prev.startIndex,
    );
    if (!overlaps) {
      nonOverlapping.push(m);
    }
  }

  return nonOverlapping;
}

export function parserIdentityKey(skuValue: unknown, nameValue: unknown): string {
  const sku = String(skuValue ?? "").trim().toUpperCase();
  const name = normalizeTextVi(nameValue).replace(/[^a-z0-9]+/g, " ").trim();
  return `${sku}:${name}`;
}

export function parserProductPriceKey(
  skuValue: unknown,
  nameValue: unknown,
  comboRules?: ParserComboRule[],
): string {
  const [sku, name] = parserIdentityKey(skuValue, nameValue).split(":");
  const rules = comboRules || [];
  const currentRule = rules.find(
    (r) => r.sku.trim().toUpperCase() === sku,
  );
  if (currentRule) {
    if (sku === "S002" && (name.includes("bra") || name === "bra")) {
      return "S002:bra";
    }
    const fullSetSlug = normalizeTextVi(currentRule.fullSetLabel || "Full set")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (
      !name ||
      name === "set" ||
      (fullSetSlug && name === fullSetSlug) ||
      name.includes("full set")
    ) {
      return `${currentRule.sku}:full-set`;
    }
    const matchedComps = currentRule.components.filter((comp) => {
      const compNorm = normalizeTextVi(comp.name).replace(/[^a-z0-9]+/g, " ").trim();
      if (comp.keywords && comp.keywords.length > 0) {
        return comp.keywords.some((kw) => {
          const kwNorm = normalizeTextVi(kw).replace(/[^a-z0-9]+/g, " ").trim();
          return Boolean(kwNorm && name.includes(kwNorm));
        });
      }
      return Boolean(compNorm && name.includes(compNorm));
    });
    if (matchedComps.length > 1) {
      return `${currentRule.sku}:full-set`;
    }
    if (matchedComps.length === 1) {
      return `${currentRule.sku}:${matchedComps[0].key}`;
    }
    if (name.includes("set")) {
      return `${currentRule.sku}:full-set`;
    }
  }
  if (sku === "S001") {
    if (
      !name ||
      name.includes("full set") ||
      name.includes("set ba lo") ||
      (name.includes("set") && name.includes("tennis"))
    )
      return "S001:full-set";
    if (name.includes("chan vay") || name === "vay") return "S001:chan-vay";
    if (name.includes("ba lo") || name.includes("ao")) return "S001:ao";
  }
  if (sku === "S002") {
    if (!name || name.includes("full set") || name.includes("set yoga")) return "S002:full-set";
    if (name.includes("bra")) return "S002:bra";
    if (name.includes("quan")) return "S002:quan";
    if (name.includes("ao")) return "S002:ao";
  }
  if (sku === "S003") {
    if (!name || name.includes("full set") || (name.includes("set") && !name.includes("ao") && !name.includes("quan")))
      return "S003:full-set";
    if (name.includes("quan")) return "S003:quan";
    if (name.includes("ao")) return "S003:ao";
  }
  return `${sku}:${name}`;
}

function lookupProductAndPrice(
  sku: string,
  productName: string,
  context: ParserContext,
  hasExplicitRetailComponent = false,
): {
  productId: number;
  canonicalName: string;
  unitPrice: number;
  priceMatched: boolean;
  priceError?: string;
} {
  const upperSku = sku.trim().toUpperCase();
  const productObj =
    context.products.find((p) => p.sku.toUpperCase() === upperSku) ||
    context.products[0];
  const productId =
    productObj?.id ||
    context.catalogRows.find((c) => c.sku.toUpperCase() === upperSku)?.id ||
    1;

  if (!upperSku) {
    return {
      productId,
      canonicalName: productName,
      unitPrice: 0,
      priceMatched: false,
      priceError: "Thiếu mã sản phẩm (SKU) để dò giá theo tên.",
    };
  }

  const sameSkuRows = context.catalogRows.filter(
    (c) => c.sku.toUpperCase() === upperSku,
  );

  // 1. Exact identity match (SKU + exact normalized product name)
  if (productName) {
    const targetIdKey = parserIdentityKey(upperSku, productName);
    const exactMatch = sameSkuRows.find(
      (c) => parserIdentityKey(c.sku, c.name) === targetIdKey,
    );
    if (exactMatch) {
      return {
        productId,
        canonicalName: exactMatch.name,
        unitPrice: exactMatch.price,
        priceMatched: true,
      };
    }

    // 2. Semantic price key match (e.g. "Áo" -> "Áo S003" or "Áo ba lỗ" via comboRules)
    const targetPriceKey = parserProductPriceKey(
      upperSku,
      productName,
      context.comboRules,
    );
    const keyMatches = sameSkuRows.filter(
      (c) =>
        parserProductPriceKey(c.sku, c.name, context.comboRules) ===
        targetPriceKey,
    );
    if (keyMatches.length === 1) {
      return {
        productId,
        canonicalName: keyMatches[0].name,
        unitPrice: keyMatches[0].price,
        priceMatched: true,
      };
    }
    if (keyMatches.length > 1) {
      return {
        productId,
        canonicalName: productName,
        unitPrice: 0,
        priceMatched: false,
        priceError: `Mã ${upperSku} có nhiều tên trùng nhóm (${keyMatches.map((m) => m.name).join(", ")}). Hãy sửa lại đúng tên sản phẩm để lấy giá.`,
      };
    }
  }

  // 3. Single catalog row for this SKU (only valid if user didn't ask for a mismatched retail component)
  if (sameSkuRows.length === 1) {
    const onlyRow = sameSkuRows[0];
    if (!hasExplicitRetailComponent) {
      return {
        productId,
        canonicalName: onlyRow.name,
        unitPrice: onlyRow.price,
        priceMatched: true,
      };
    }
    return {
      productId,
      canonicalName: productName,
      unitPrice: 0,
      priceMatched: false,
      priceError: `Không tìm thấy giá riêng cho "${upperSku} · ${productName}" trong Bảng mã sản phẩm (hiện chỉ có "${onlyRow.name}").`,
    };
  }

  // 4. Multiple catalog rows for SKU, none matched the parsed product name
  if (sameSkuRows.length > 1) {
    return {
      productId,
      canonicalName: productName,
      unitPrice: 0,
      priceMatched: false,
      priceError: `Không khớp giá cho "${upperSku}${productName ? ` · ${productName}` : ""}" theo tên trong Bảng mã sản phẩm (đang có: ${sameSkuRows.map((r) => r.name).join(", ")}).`,
    };
  }

  // 5. Fallback to products table ONLY if SKU matches directly and no retail split was requested
  const exactProd = context.products.find(
    (p) => p.sku.toUpperCase() === upperSku,
  );
  if (exactProd && !hasExplicitRetailComponent) {
    return {
      productId: exactProd.id,
      canonicalName: productName || exactProd.name,
      unitPrice: exactProd.salePrice,
      priceMatched: true,
    };
  }

  return {
    productId,
    canonicalName: productName,
    unitPrice: 0,
    priceMatched: false,
    priceError: `Chưa có giá cho "${upperSku}${productName ? ` · ${productName}` : ""}" trong Bảng mã sản phẩm.`,
  };
}

function detectProductInSegment(
  segment: string,
  context: ParserContext,
  knownSkus: string[],
  fallbackSku = "",
  globalNoPad = false,
): {
  rawSku: string;
  sku: string;
  productName: string;
  productId: number;
  unitPrice: number;
  priceMatched: boolean;
  priceError?: string;
  matched: boolean;
  hasExplicitProductCue: boolean;
  hasExplicitComponentOrSet: boolean;
  wantNoPad: boolean;
  matchedNoPadVariant: boolean;
} {
  const norm = normalizeTextVi(segment);

  // 1. Detect SKU (longest known SKU first so S001KM matches before S001 if written literally)
  let rawSku = "";
  const sortedKnown = [...new Set(knownSkus)].sort((a, b) => b.length - a.length);
  for (const candidate of sortedKnown) {
    const cNorm = candidate.toLowerCase();
    if (
      new RegExp(
        `(?:^|\\s|[.,\\-/#])${escapeRegex(cNorm)}(?:$|\\s|[.,\\-/])`,
      ).test(norm)
    ) {
      rawSku = candidate.toUpperCase();
      break;
    }
  }
  if (!rawSku) {
    const genericSku = segment.match(/\b([A-Za-z]\d{2,4}(?:KM)?)\b/i);
    if (genericSku) {
      rawSku = genericSku[1].toUpperCase();
    }
  }

  const baseOrFallback = rawSku || fallbackSku;
  const wantNoPad = hasNoPadNote(segment) || (Boolean(rawSku) && globalNoPad);
  const { sku: resolvedSku, matchedNoPadVariant } = resolveSkuForPadOption(
    baseOrFallback,
    wantNoPad,
    context,
    knownSkus,
  );

  // 2. Detect component / item type
  const rules = context.comboRules || [];
  const rule = rules.find((r) => r.sku.toUpperCase() === resolvedSku);
  const defaultSetLabel =
    resolvedSku === "S001"
      ? rule?.fullSetLabel && rule.fullSetLabel !== "Full set"
        ? rule.fullSetLabel
        : "Set ba lỗ chân váy"
      : resolvedSku === "S002"
        ? "Full set"
        : rule?.fullSetLabel || "Full set";

  let productName = "";
  let hasExplicitKeyword = false;
  let hasExplicitComponentOrSet = false;
  let hasExplicitRetailComponent = false;

  const mentions = findComponentMentions(norm, resolvedSku, context);
  if (mentions.length > 0) {
    productName = mentions[0].canonicalName;
    hasExplicitKeyword = true;
    hasExplicitComponentOrSet = true;
    hasExplicitRetailComponent = true;
  } else if (/\b(full\s*set|fullset|ca bo|nguyen bo|bo|set)\b/.test(norm)) {
    productName = defaultSetLabel;
    hasExplicitKeyword = true;
    hasExplicitComponentOrSet = true;
  }

  // Try matching exact catalog name for that SKU (longest name first)
  if (resolvedSku && !productName) {
    const catForSku = context.catalogRows
      .filter((r) => r.sku.toUpperCase() === resolvedSku)
      .sort((a, b) => b.name.length - a.name.length);
    for (const c of catForSku) {
      if (norm.includes(normalizeTextVi(c.name))) {
        productName = c.name;
        hasExplicitKeyword = true;
        hasExplicitComponentOrSet = true;
        break;
      }
    }
    if (!productName && rawSku) {
      if (catForSku.length === 1) {
        productName = catForSku[0].name;
      } else if (catForSku.length > 1) {
        const fullSetRows = catForSku.filter(
          (c) =>
            parserProductPriceKey(c.sku, c.name, rules) ===
            `${resolvedSku}:full-set`,
        );
        const preferred =
          resolvedSku === "S001"
            ? fullSetRows.find((c) => normalizeTextVi(c.name).includes("set ba lo")) ||
              fullSetRows[0]
            : fullSetRows.find((c) => normalizeTextVi(c.name).includes("full")) ||
              fullSetRows[0] ||
              catForSku.find((c) => normalizeTextVi(c.name).includes("full"));
        if (preferred) {
          productName = preferred.name;
        } else if (rule) {
          productName = defaultSetLabel;
        }
        // If >1 catalog rows and none is :full-set / comboRule, leave productName="" so lookupProductAndPrice reports an error!
      } else if (rule) {
        productName = defaultSetLabel;
      }
    }
  }

  const finalSku =
    rawSku || hasExplicitKeyword
      ? resolvedSku ||
        ([...new Set(knownSkus)].filter((k) => !isNoPadIdentifier(k)).length === 1
          ? [...new Set(knownSkus)].filter((k) => !isNoPadIdentifier(k))[0]
          : "")
      : "";

  const { productId, canonicalName, unitPrice, priceMatched, priceError } =
    lookupProductAndPrice(
      finalSku,
      productName,
      context,
      hasExplicitRetailComponent,
    );

  return {
    rawSku,
    sku: finalSku,
    productName: canonicalName || productName,
    productId,
    unitPrice,
    priceMatched,
    priceError,
    matched: Boolean(rawSku || hasExplicitKeyword),
    hasExplicitProductCue: Boolean(rawSku || hasExplicitKeyword),
    hasExplicitComponentOrSet,
    wantNoPad,
    matchedNoPadVariant,
  };
}

function detectQuantityInSegment(segment: string, knownSkus: string[]): number {
  let cleaned = segment;
  for (const sku of knownSkus) {
    cleaned = cleaned.replace(
      new RegExp(`\\b${escapeRegex(sku)}\\b`, "gi"),
      " ",
    );
  }
  cleaned = cleaned.replace(/\d+(?:[.,]\d+)?\s*(?:k|đ|d|vnd)(?=$|\s|[,.\-)])/gi, " ");
  cleaned = cleaned.replace(/\d{1,3}(?:[.,]\d{3})+/g, " ");
  cleaned = cleaned.replace(/\b0\d{8,10}\b/g, " ");

  const m1 = cleaned.match(/\b(?:sl|so\s*luong|x)\s*[:=\-]?\s*(\d{1,2})\b/i);
  if (m1) return Math.max(1, Number(m1[1]));

  const m2 = cleaned.match(
    /\b(\d{1,2})\s*(?:x|bo|bộ|set|full\s*set|cai|cái|chiec|chiếc|ao|áo|quan|quần|vay|váy|bra)\b/i,
  );
  if (m2) return Math.max(1, Number(m2[1]));

  const mLead = cleaned.trim().match(/^(\d{1,2})\s+/);
  if (mLead) return Math.max(1, Number(mLead[1]));

  return 1;
}

function looksLikeAddress(seg: string): boolean {
  const norm = normalizeTextVi(seg);
  if (
    /\b(duong|ngo|ngach|hem|to|khu|phuong|xa|thi tran|quan|huyen|thanh pho|tp|tinh|so nha|chung cu|toa|kdt|thon|xom|ap|q\d+|p\d+|km\d+)\b/.test(
      norm,
    )
  ) {
    return true;
  }
  return /\b(ha noi|hn|ho chi minh|hcm|tphcm|sai gon|sg|da nang|hai phong|can tho|cau giay|dong da|thanh xuan|hoan kiem|ba dinh|hai ba trung|hoang mai|ha dong|long bien|binh thanh|go vap|tan binh|tan phu|phu nhuan|thu duc|binh duong|dong nai|bac ninh|hai duong|thanh hoa|nghe an|ha tinh|quang ninh|khanh hoa|lam dong|vung tau|tay ninh|long an|tien giang)\b/.test(
    norm,
  );
}

/**
 * Splits a mixed segment like "12 Cầu Giấy HN lấy 1 full set S003 đen L"
 * or "1 full set S003 đen L giao về 12 Cầu Giấy HN" into product vs non-product chunks.
 */
function splitMixedProductSegment(
  part: string,
  knownSkus: string[],
  comboRules?: ParserComboRule[],
): string[] {
  const norm = normalizeTextVi(part);
  const prodKwTerms = [
    "full\\s*set",
    "fullset",
    "ca\\s*bo",
    "nguyen\\s*bo",
    "ba\\s*lo",
    "chan\\s*vay",
    "set",
    "bo",
    "ao",
    "quan",
    "vay",
    "bra",
    ...(comboRules || []).flatMap((r) =>
      r.components.flatMap((c) => [c.name, ...(c.keywords || [])].map(normalizeTextVi)),
    ),
    ...knownSkus.map((s) => s.toLowerCase()),
  ]
    .filter(Boolean)
    .map(escapeRegex);

  const uniqueTerms = [...new Set(prodKwTerms)];
  // Look for "<qty> <productCue>" or "<sku>"
  const triggerRegex = new RegExp(
    `(?:^|\\s)(?:(?:\\d{1,2}\\s*(?:x\\s*)?)?(?:${uniqueTerms.join("|")}))\\b`,
    "i",
  );

  // Strip "lấy", "mua", "đặt", "order" connector right before product
  const connectorSplit = part.split(/\s+(?:lấy|lay|mua|đặt|dat|order|lên đơn|len don)\s+/i);
  if (connectorSplit.length === 2 && connectorSplit[0].trim() && connectorSplit[1].trim()) {
    return [connectorSplit[0].trim(), connectorSplit[1].trim()];
  }

  // Split around "gửi về", "giao về", "giao tới", "giao đến", "địa chỉ"
  const addrSplit = part.split(/\s+(?:gửi về|gui ve|giao về|giao ve|giao tới|giao toi|giao đến|giao den)\s+/i);
  if (addrSplit.length === 2 && addrSplit[0].trim() && addrSplit[1].trim()) {
    return [addrSplit[0].trim(), addrSplit[1].trim()];
  }

  // If address cues precede the product cue inside the same string (e.g. "12 Cầu Giấy HN 1 bộ S003 đen L")
  if (looksLikeAddress(part)) {
    const m = norm.match(triggerRegex);
    if (m && m.index !== undefined && m.index > 3) {
      // Find corresponding boundary in original text by counting words before m.index
      const prefixWords = norm.slice(0, m.index).trim().split(/\s+/).filter(Boolean).length;
      const origWords = part.trim().split(/\s+/);
      if (prefixWords > 0 && prefixWords < origWords.length) {
        const left = origWords.slice(0, prefixWords).join(" ");
        const right = origWords.slice(prefixWords).join(" ");
        if (looksLikeAddress(left)) {
          return [left, right];
        }
      }
    }
  }

  return [part];
}

function stripNoiseKeywords(
  s: string,
  phoneRaw: string,
  shipRaw: string[],
  stripSize = true,
): string {
  let out = s;
  if (phoneRaw) out = out.replace(phoneRaw, " ");
  for (const sr of shipRaw) out = out.replace(sr, " ");
  if (stripSize) {
    out = out.replace(
      /(?:^|[\s,.\-:/(])(?:size|sz)\s*[:=\-]?\s*(?:s|m|l|xl|xxl|free\s*size|freesize|fs|oversize|os)(?=$|[\s,.\-:/),])/gi,
      " ",
    );
  }
  out = out
    .replace(
      /(?:^|[\s,.\-:/(])(?:đã\s*ck|da\s*ck|đã\s*chuyển\s*khoản|da\s*chuyen\s*khoan|đã\s*thanh\s*toán|da\s*thanh\s*toan|đã\s*tt|da\s*tt|chưa\s*tt|chua\s*tt|chưa\s*thanh\s*toán|chua\s*thanh\s*toan|cod|thu\s*hộ|thu\s*ho|chuyển\s*khoản|chuyen\s*khoan|ck|tiền\s*mặt|tien\s*mat|ghtk|ghn|giao\s*hàng\s*nhanh|giao\s*hàng\s*tiết\s*kiệm|spx|viettel\s*post|vtp|grab|free\s*ship|freeship|miễn\s*ship)(?=$|[\s,.\-:/),])/gi,
      " ",
    )
    .replace(/(?:^|[\s,.\-:/(])\d+(?:[.,]\d+)?\s*(?:k|đ|vnd)(?=$|[\s,.\-:/),])/gi, " ")
    .replace(/^[\s,.\-:/]+|[\s,.\-:/]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}

export function parseOrderMessage(
  rawText: string,
  context: ParserContext,
): ParsedOrderDraft {
  const text = String(rawText ?? "").trim();
  const latestInv = getLatestInventory(context.inventoryRows);

  const knownSkus = [
    ...new Set([
      ...context.catalogRows.map((c) => c.sku.toUpperCase()),
      ...latestInv.map((r) => r.sku.toUpperCase()),
      ...context.products.map((p) => p.sku.toUpperCase()),
      ...(context.comboRules || []).map((r) => r.sku.toUpperCase()),
    ]),
  ].filter(Boolean);

  const inventoryColors = [
    ...new Set([
      ...latestInv.map((r) => r.color),
      ...context.products.map((p) => p.color),
    ]),
  ].filter(Boolean);

  const { phone, matchedRaw: phoneRaw } = extractPhone(text);
  const { shippingFee, matchedRaw: shipRaw } = extractShippingFee(text);
  const { paymentMethod, paymentStatus } = extractPaymentInfo(text);
  const { provider: shippingProvider, extraNote: providerNote } =
    extractShippingProvider(text, context.shippingProviders);
  const salesChannel = extractSalesChannel(
    text,
    context.orderChannels,
    context.defaultChannel,
  );

  let customerName = "";
  let address = "";
  let shippingNote = providerNote;
  const itemSegments: string[] = [];
  const remainingSegments: string[] = [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Handle explicit labeled lines
    const nameLabel = line.match(
      /^(?:tên|ten|khách|khach|kh|người nhận|nguoi nhan|họ tên|ho ten)\s*[:=\-]\s*(.+)$/i,
    );
    if (nameLabel) {
      let val = nameLabel[1].trim();
      if (phoneRaw) val = val.replace(phoneRaw, "").trim();
      val = val.replace(/(?:sđt|sdt|đt|phone)\s*[:=\-]?.*$/i, "").replace(/[\s,\-]+$/, "").trim();
      if (val) customerName = val;
      continue;
    }

    const addrLabel = line.match(
      /^(?:địa chỉ|dia chi|đc|dc|giao đến|giao tới|noi nhan|nơi nhận)\s*[:=\-]\s*(.+)$/i,
    );
    if (addrLabel) {
      address = addrLabel[1].trim();
      continue;
    }

    const noteLabel = line.match(
      /^(?:ghi chú|ghi chu|note|lưu ý|luu y)\s*[:=\-]\s*(.+)$/i,
    );
    if (noteLabel) {
      shippingNote = [shippingNote, noteLabel[1].trim()]
        .filter(Boolean)
        .join(" · ");
      continue;
    }

    const itemLabel = line.match(
      /^(?:sản phẩm|san pham|sp|đơn|don|hàng|hang|mặt hàng|mat hang|mua|lấy)\s*[:=\-]\s*(.+)$/i,
    );
    const workingLine = itemLabel ? itemLabel[1].trim() : line;

    if (
      !itemLabel &&
      /^(?:sđt|sdt|đt|dt|phone|điện thoại|dien thoai)\s*[:=\-]/i.test(line)
    ) {
      // Still check if anything else was after phone on same line
      const rest = stripNoiseKeywords(
        line.replace(/^(?:sđt|sdt|đt|dt|phone|điện thoại|dien thoai)\s*[:=\-]/i, ""),
        phoneRaw,
        shipRaw,
      );
      if (rest) remainingSegments.push(rest);
      continue;
    }

    if (
      !itemLabel &&
      /^(?:ship|phí ship|phi ship|thanh toán|thanh toan|tt|kênh|kenh|vận chuyển|van chuyen)\s*[:=\-]/i.test(
        line,
      )
    ) {
      continue;
    }

    // Split by " | ", " — ", " - ", " + "
    const parts = workingLine
      .split(/\s*(?:\||—|\s-\s|\+)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const rawPart of parts) {
      // Split around phone number if text exists before/after it on the same part
      const phoneSplitParts =
        phoneRaw && rawPart.includes(phoneRaw)
          ? rawPart
              .split(phoneRaw)
              .map((p) => p.replace(/^[\s,.\-:]+|[\s,.\-:]+$/g, "").trim())
              .filter(Boolean)
          : [rawPart];

      for (const phonePart of phoneSplitParts) {
        // Separate mixed address/name + product chunks if written without " - "
        const subChunks = splitMixedProductSegment(
          phonePart,
          knownSkus,
          context.comboRules,
        );

        for (const chunk of subChunks) {
        const commaParts = chunk
          .split(/\s*,\s*/)
          .map((s) => s.trim())
          .filter(Boolean);

        if (commaParts.length > 1) {
          // Check which comma-parts have product cues vs address/name
          const productFlags = commaParts.map(
            (sp) => detectProductInSegment(sp, context, knownSkus).matched,
          );
          const anyProduct = productFlags.some(Boolean);

          if (anyProduct) {
            // Re-group consecutive non-product parts into a single remainingSegment (preserves "12 Cầu Giấy, Hà Nội"!)
            let nonProdBuffer: string[] = [];
            const flushNonProd = () => {
              if (nonProdBuffer.length > 0) {
                remainingSegments.push(nonProdBuffer.join(", "));
                nonProdBuffer = [];
              }
            };

            for (let idx = 0; idx < commaParts.length; idx++) {
              if (productFlags[idx]) {
                flushNonProd();
                itemSegments.push(commaParts[idx]);
              } else {
                nonProdBuffer.push(commaParts[idx]);
              }
            }
            flushNonProd();
          } else {
            // Keep comma-joined string intact unless phone/name separates them
            remainingSegments.push(chunk);
          }
        } else {
          const check = detectProductInSegment(chunk, context, knownSkus);
          if (check.matched) {
            itemSegments.push(chunk);
          } else {
            remainingSegments.push(chunk);
          }
        }
      }
    }
  }
}

  // Detect global "không mút" note from shippingNote or non-address remaining segments
  const consumedRemainingIndices = new Set<number>();
  let globalNoPad = hasNoPadNote(shippingNote);
  for (let i = 0; i < remainingSegments.length; i++) {
    const rem = remainingSegments[i];
    if (!looksLikeAddress(rem) && hasNoPadNote(rem)) {
      globalNoPad = true;
      const leftover = stripNoPadKeywords(rem);
      if (!leftover || leftover.length < 2) {
        consumedRemainingIndices.add(i);
      }
    }
  }

  // Parse items from itemSegments (supporting SKU inheritance, comma headers, and multi-component splits like "áo S váy M")
  const items: ParsedOrderItemDraft[] = [];
  let lastSeenSku = "";
  let lastHeaderColor = "";
  let lastHeaderNoPad = false;

  for (let segIdx = 0; segIdx < itemSegments.length; segIdx++) {
    const seg = itemSegments[segIdx];
    const prod = detectProductInSegment(
      seg,
      context,
      knownSkus,
      lastSeenSku,
      globalNoPad || lastHeaderNoPad,
    );
    if (!prod.matched) continue;
    if (prod.rawSku) {
      lastSeenSku = prod.sku;
      lastHeaderColor = "";
      lastHeaderNoPad = prod.wantNoPad;
    } else if (prod.sku) {
      lastSeenSku = prod.sku;
    }

    if (prod.wantNoPad && !prod.matchedNoPadVariant) {
      if (!normalizeTextVi(shippingNote).includes("khong mut")) {
        shippingNote = [shippingNote, "Không mút"].filter(Boolean).join(" · ");
      }
    }

    // Strip trailing shipping/payment/no-pad noise before reading color/size/quantity
    const itemClean = stripNoPadKeywords(
      stripNoiseKeywords(seg, phoneRaw, shipRaw, false),
    );

    const skuColors = latestInv
      .filter((r) => !prod.sku || r.sku.toUpperCase() === prod.sku.toUpperCase())
      .map((r) => r.color);
    const palette = skuColors.length > 0 ? skuColors : inventoryColors;
    const detectedColor = detectColorInSegment(itemClean, palette);
    const segmentColor = detectedColor || lastHeaderColor;
    const segmentSize = detectSizeInSegment(itemClean, knownSkus, false);

    // Check comma-header pattern: e.g. "S001 đen, áo S, váy M"
    if (
      prod.rawSku &&
      !prod.hasExplicitComponentOrSet &&
      !segmentSize &&
      segIdx + 1 < itemSegments.length
    ) {
      const nextProd = detectProductInSegment(
        itemSegments[segIdx + 1],
        context,
        knownSkus,
        prod.sku,
        globalNoPad || prod.wantNoPad,
      );
      if (!nextProd.rawSku && nextProd.hasExplicitComponentOrSet) {
        lastHeaderColor = segmentColor;
        lastHeaderNoPad = prod.wantNoPad;
        continue;
      }
    }

    // Check multi-component retail split: e.g. "S001 đen áo S váy M" or "S003 trắng 2 áo M 1 quần L"
    const normClean = normalizeTextVi(itemClean);
    const mentions = findComponentMentions(normClean, prod.sku, context);

    if (mentions.length >= 2) {
      for (let k = 0; k < mentions.length; k++) {
        const mention = mentions[k];
        const prefixBefore = normClean.slice(0, mention.startIndex).trimEnd();
        const qtyBeforeMatch = prefixBefore.match(/(?:^|\s)(\d{1,2}\s*x?)$/);
        const sliceStart = qtyBeforeMatch
          ? prefixBefore.length - qtyBeforeMatch[1].length
          : mention.startIndex;

        let sliceEnd = normClean.length;
        if (k + 1 < mentions.length) {
          const nextPrefix = normClean.slice(0, mentions[k + 1].startIndex).trimEnd();
          const nextQtyMatch = nextPrefix.match(/(?:^|\s)(\d{1,2}\s*x?)$/);
          sliceEnd = nextQtyMatch
            ? nextPrefix.length - nextQtyMatch[1].length
            : mentions[k + 1].startIndex;
        }

        const subChunk = normClean.slice(sliceStart, sliceEnd).trim();
        const compName = mention.canonicalName;
        const compSize = detectSizeInSegment(subChunk, knownSkus, false);
        const compColor = detectColorInSegment(subChunk, palette) || segmentColor;
        const compQty = detectQuantityInSegment(subChunk, knownSkus);
        const {
          productId,
          canonicalName,
          unitPrice,
          priceMatched,
          priceError,
        } = lookupProductAndPrice(prod.sku, compName, context, true);

        const finalCompName = canonicalName || compName;
        const missing: string[] = [];
        if (!prod.sku) missing.push("Mã SKU");
        if (!finalCompName) missing.push("Loại SP");
        if (!compColor) missing.push("Màu");
        if (!compSize) missing.push("Size");
        if (!priceMatched && priceError) missing.push(priceError);

        items.push({
          productId,
          sku: prod.sku,
          productName: finalCompName,
          color: compColor,
          size: compSize,
          quantity: compQty,
          unitPrice,
          priceMatched,
          priceError,
          rawFragment: subChunk,
          complete: missing.length === 0,
          missing,
        });
      }
      continue;
    }

    const quantity = detectQuantityInSegment(itemClean, knownSkus);
    const missing: string[] = [];
    if (!prod.sku) missing.push("Mã SKU");
    if (!prod.productName) missing.push("Loại SP");
    if (!segmentColor) missing.push("Màu");
    if (!segmentSize) missing.push("Size");
    if (!prod.priceMatched && prod.priceError) missing.push(prod.priceError);

    items.push({
      productId: prod.productId,
      sku: prod.sku,
      productName: prod.productName,
      color: segmentColor,
      size: segmentSize,
      quantity,
      unitPrice: prod.unitPrice,
      priceMatched: prod.priceMatched,
      priceError: prod.priceError,
      rawFragment: seg,
      complete: missing.length === 0,
      missing,
    });
  }

  // Fallback for separate-line size/color (strict matching so addresses/names don't falsely trigger!)
  if (items.some((it) => !it.size || !it.color)) {
    for (let i = 0; i < remainingSegments.length; i++) {
      if (consumedRemainingIndices.has(i)) continue;
      const rem = remainingSegments[i];
      if (looksLikeAddress(rem)) continue;

      const remWordCount = rem
        .replace(/\b(?:size|sz|co|màu|mau)\b/gi, "")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      if (remWordCount > 4) continue;

      const remSize = detectSizeInSegment(rem, knownSkus, true);
      const isExplicitColorHint =
        /^(?:màu|mau)\b/i.test(rem) || remWordCount <= 2;
      const remColor = isExplicitColorHint
        ? detectColorInSegment(rem, inventoryColors)
        : "";
      let used = false;

      if (remSize) {
        for (const it of items) {
          if (!it.size) {
            it.size = remSize;
            used = true;
          }
        }
      }
      if (remColor) {
        for (const it of items) {
          if (!it.color) {
            it.color = remColor;
            used = true;
          }
        }
      }
      if (used) {
        consumedRemainingIndices.add(i);
      }
    }

    for (const it of items) {
      const missing: string[] = [];
      if (!it.sku) missing.push("Mã SKU");
      if (!it.productName) missing.push("Loại SP");
      if (!it.color) missing.push("Màu");
      if (!it.size) missing.push("Size");
      if (!it.priceMatched && it.priceError) missing.push(it.priceError);
      it.missing = missing;
      it.complete = missing.length === 0;
    }
  }

  // Infer customerName & address from remainingSegments
  const cleanedCandidates = remainingSegments
    .filter((_, idx) => !consumedRemainingIndices.has(idx))
    .map((seg) => stripNoiseKeywords(seg, phoneRaw, shipRaw))
    .filter((s) => s.length >= 2);

  const addressParts: string[] = [];
  for (const cand of cleanedCandidates) {
    // Handle case where phone appeared inline between name and address: "Chị Lan 0912345678 12 Cầu Giấy"
    if (!customerName && looksLikeAddress(cand)) {
      addressParts.push(cand);
    } else if (
      !customerName &&
      cand.split(/\s+/).length <= 6 &&
      !/\d{3,}/.test(cand)
    ) {
      customerName = cand;
    } else {
      addressParts.push(cand);
    }
  }

  if (!address && addressParts.length > 0) {
    address = addressParts.join(", ");
  }

  // If customerName still empty, inspect text right before phone
  if (!customerName && phoneRaw) {
    const beforePhone = text.split(phoneRaw)[0]?.trim() || "";
    const lastLineBefore = beforePhone.split(/\r?\n/).pop()?.trim() || "";
    const cleanedName = lastLineBefore
      .replace(/^(?:tên|ten|khách|khach|kh|người nhận)\s*[:=\-]\s*/i, "")
      .replace(/[\s,.\-:]+$/, "")
      .trim();
    if (
      cleanedName &&
      cleanedName.split(/\s+/).length <= 6 &&
      !looksLikeAddress(cleanedName)
    ) {
      customerName = cleanedName;
    }
  }

  const subtotal = items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const totalAmount = subtotal + shippingFee;

  const missingFields: string[] = [];
  if (!customerName) missingFields.push("Tên khách hàng");
  if (!phone) missingFields.push("Số điện thoại");
  if (!address) missingFields.push("Địa chỉ giao hàng");
  if (items.length === 0) {
    missingFields.push("Sản phẩm (SKU, màu, size)");
  } else {
    items.forEach((it, idx) => {
      if (it.missing.length > 0) {
        missingFields.push(
          `Dòng SP ${idx + 1} (${it.sku || "?"}) thiếu: ${it.missing.join(", ")}`,
        );
      }
    });
  }

  const warnings: string[] = [];
  if (items.some((it) => it.complete && it.unitPrice === 0)) {
    warnings.push(
      "Một số sản phẩm chưa có giá trong bảng giá (đang tạm tính 0đ).",
    );
  }

  return {
    rawText: text,
    customerName: customerName || "Khách lẻ",
    phone,
    address,
    salesChannel,
    shippingProvider,
    shippingFee,
    shippingNote,
    trackingCode: "",
    paymentMethod,
    paymentStatus,
    deliveryStatus: "Chờ lấy hàng",
    items,
    subtotal,
    totalAmount,
    missingFields,
    warnings,
  };
}
