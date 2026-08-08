import { listConfigByPrefix, upsertGlobalConfig, type EnumOption } from "./systemConfig";

export interface EnumOptionList {
  name: string;
  key: string;
  options: EnumOption[];
}

const PREFIX = "enum_options.";

export async function listEnumOptionLists(): Promise<EnumOptionList[]> {
  const rows = await listConfigByPrefix(PREFIX);
  // Defensive dedupe: if duplicate rows exist for the same key (legacy data),
  // keep the most recently updated one so the editor doesn't render twice.
  const byKey = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const prev = byKey.get(r.key);
    if (!prev || new Date(r.updated_at) > new Date(prev.updated_at)) {
      byKey.set(r.key, r);
    }
  }
  return Array.from(byKey.values())
    .map((r) => {
      const raw = Array.isArray(r.value) ? (r.value as EnumOption[]) : [];
      const options = raw
        .filter((o) => o && typeof o.value === "string")
        .map((o) => ({ value: o.value, label: o.label ?? o.value, sort: o.sort ?? 0 }))
        .sort((a, b) => (a.sort! - b.sort!) || a.label.localeCompare(b.label));
      return { name: r.key.slice(PREFIX.length), key: r.key, options };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveEnumOptions(name: string, options: EnumOption[]): Promise<void> {
  await upsertGlobalConfig(`${PREFIX}${name}`, options);
}
