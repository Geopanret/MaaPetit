import { creatureById } from '@/utils/handbookCreatures';
import { getIsletCreatureIds, type Islet } from '@/utils/handbookStarsea';
import { groupOf, type Group } from './planner';

export interface PoolWeight {
  pool: number;
  value: number;
  total: number;
}

export interface TierReference {
  counts: Record<Group, number | null>;
  flowers: { id: number; count: number | null }[];
  flowerTotal: number | null;
  weights?: Record<string, Record<'day' | 'night', PoolWeight | null>>;
}

// 供维护者接入已核准的星海记录，以 islet.id 为键，数组下标对应原始档位。
// 固定岛仅一条，第四档单列。未记录的数量用 null，勿以图鉴候选数或相邻档位填补。
// flowers.id 为花朵物品号，weights 仅存有依据的昼夜池权重。整岛缺数据时省略该键。
export const tierReferences: Readonly<Record<string, TierReference[]>> = {};

export function shortRegion(name: string) {
  return name.match(/^([\u3400-\u9fff]+?)季/)?.[1] ?? name.replace(/\s*(?:Zone )?[A-Z]\d+[区區]?$/, '');
}

export function tierSeries(values: readonly (number | null)[]) {
  return values.map((value) => value ?? '?').join('/');
}

export function islandProgress(islet: Islet, caught: ReadonlySet<string>) {
  const animals = getIsletCreatureIds(islet).flatMap((id) => creatureById.get(id) ?? []);
  const categories = new Set(animals.map(groupOf));
  const missing = animals.filter(({ id }) => !caught.has(id));
  return { categories, missing };
}
