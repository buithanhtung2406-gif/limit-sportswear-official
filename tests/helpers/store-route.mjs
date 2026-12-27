import { readFile } from "node:fs/promises";
import ts from "typescript";

const defaultRoot = new URL("../../", import.meta.url);

/**
 * Runs the real app/api/store/route.ts against an in-memory store, so tests
 * check behaviour instead of matching source text.
 */
export async function loadStoreRoute({ state = null, admin = true, root = defaultRoot } = {}) {
  const source = await readFile(new URL("app/api/store/route.ts", root), "utf8");
  const store = { value: state ? JSON.stringify(state) : null };
  const background = [];

  const read = (createInitial, normalize) => {
    const data = store.value ? JSON.parse(store.value) : createInitial();
    normalize(data);
    return data;
  };
  const modules = {
    "next/server": { NextResponse: Response, after: (task) => background.push(task()) },
    "@/lib/admin-auth": {
      isAdminSession: async () => admin,
      isStaffSession: async () => false,
      isPastMonth: () => false,
      isPastMonthUnlocked: async () => true,
      buildStaffAccessRecord: async () => ({ enabled: true, sessionVersion: 1 }),
    },
    "@/lib/d1-json-store": {
      readJsonState: async (_key, createInitial, normalize) => ({
        data: read(createInitial, normalize),
        version: 1,
      }),
      mutateJsonState: async (_key, createInitial, normalize, change) => {
        const data = read(createInitial, normalize);
        change(data);
        store.value = JSON.stringify(data);
        return data;
      },
    },
  };
  for (const [, name] of source.matchAll(/from "(@\/lib\/[^"]+)"/g))
    modules[name] ??= await import(new URL(`${name.slice(2)}.ts`, root));

  const { outputText } = ts.transpileModule(
    `${source}\nexport { adjustInventoryForOrder, normalizeState, emptyState };`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  );
  const exports = {};
  new Function("exports", "require", outputText)(exports, (name) => {
    if (!modules[name]) throw new Error(`Unexpected import in route.ts: ${name}`);
    return modules[name];
  });

  const url = "https://shop.test/api/store";
  return {
    ...exports,
    state: () => JSON.parse(store.value),
    settle: () => Promise.all(background),
    async get(query = "") {
      const response = await exports.GET(new Request(`${url}${query}`));
      return { status: response.status, body: await response.json() };
    },
    async post(body) {
      const response = await exports.POST(
        new Request(url, { method: "POST", body: JSON.stringify(body) }),
      );
      return { status: response.status, body: await response.json() };
    },
  };
}

export const stockRow = (id, sku, itemType, color, sizes = {}, snapshotDate = "2026-12-01") => {
  const row = { sizeS: 0, sizeM: 0, sizeL: 0, freeSize: 0, oversize: 0, ...sizes };
  return {
    id,
    snapshotDate,
    sku,
    itemType,
    color,
    ...row,
    total: row.sizeS + row.sizeM + row.sizeL + row.freeSize + row.oversize,
    note: "",
  };
};
