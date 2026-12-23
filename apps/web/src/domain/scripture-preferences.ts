import type { JsonValue } from './entities';

export const MAX_SCRIPTURE_SHORTCUTS = 8;
export const DEFAULT_COMMON_SCRIPTURES = ['心經', '金剛經', '壇經', '法華經', '華嚴經', '大智度論', '維摩詰經'];

export interface ScripturePreferences {
  common: string[];
  recent: string[];
  aliases: string[];
  keepSource: boolean;
}

export function normalizeScriptureName(name: string): string {
  return name.trim().normalize('NFKC').toLocaleLowerCase('zh-TW');
}

export function uniqueScriptureNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.map((name) => name.trim()).filter((name) => {
    const key = normalizeScriptureName(name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function readScriptureNames(value: JsonValue | undefined, fallback: readonly string[] = []): string[] {
  return uniqueScriptureNames(Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : fallback)
    .slice(0, MAX_SCRIPTURE_SHORTCUTS);
}
