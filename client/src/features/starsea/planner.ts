import { creatureById, creatures, type Creature, type CreatureKind } from '@/utils/handbookCreatures';
import { flowerTargets } from '@/utils/handbookFlowers';
import type { FlowerFamilyId } from '@/utils/flowerHybrid';
import { chestIsletIds, filterIslets, getIsletChestCard, getIsletCreatureIds, islets, regions, type Islet } from '@/utils/handbookStarsea';

export const groups = ['river', 'sea', 'insect', 'shore'] as const;
export type Group = typeof groups[number];
// 数字是物品号。指定生物与分类合并时，每个图鉴 ID 只计算一次。
export type PlanTarget = CreatureKind | Group | 'card' | number | `id:${string}` | `family:${FlowerFamilyId}` | `card:${string}`;

export interface Plan {
  targets: ReadonlySet<PlanTarget>;
  caught: ReadonlySet<string>;
  missingOnly?: boolean;
}

export const flowersByFamily = new Map<FlowerFamilyId, Set<number>>();
const catalogIds = new Set<string>();
for (const islet of islets) {
  if (!islet.region) continue;
  for (const id of getIsletCreatureIds(islet)) catalogIds.add(id);
  for (const { itemId, link } of islet.specialties) {
    const flower = link?.kind === 'flower' && flowerTargets.get(link.id);
    if (!flower) continue;
    const colors = flowersByFamily.get(flower.family) ?? new Set<number>();
    colors.add(itemId);
    flowersByFamily.set(flower.family, colors);
  }
}
export const planCreatures = creatures.filter(({ id }) => catalogIds.has(id));

// 星海图鉴的作物品质共享作物链接。保留基础物品，其他种类按物品号区分。
export function compactSpecialties(islet: Islet) {
  const unique = new Map<string, Islet['specialties'][number]>();
  for (const item of islet.specialties) {
    const key = item.kind === 'crop' && item.link ? 'crop:' + item.link.id : String(item.itemId);
    const previous = unique.get(key);
    if (!previous || item.itemId < previous.itemId) unique.set(key, item);
  }
  return [...unique.values()];
}

export function groupOf(creature: Creature): Group {
  if (creature.kind !== 'fish') return creature.kind;
  // 星海预览中的青鳉在生物图鉴归入低地湖泊，属于淡水鱼。
  return creature.habitat === 'sea' ? 'sea' : 'river';
}

function coverage(islet: Islet, { targets, caught, missingOnly = true }: Plan, opened: ReadonlySet<string>) {
  const animals: Creature[] = [];
  let missing = 0;
  for (const id of getIsletCreatureIds(islet)) {
    const item = creatureById.get(id);
    if (!item) continue;
    if (!caught.has(id)) missing++;
    else if (missingOnly) continue;
    if (!targets.size || targets.has(groupOf(item)) || targets.has(item.kind) || targets.has(`id:${id}`)) {
      animals.push(item);
    }
  }
  const items = compactSpecialties(islet);
  const flowers = items.filter(({ kind, itemId }) => kind === 'flower' && targets.has(itemId)).map(({ itemId }) => itemId);
  const specialties = items.filter(({ kind, itemId }) => kind !== 'flower' && targets.has(itemId)).map(({ itemId }) => itemId);
  const families = [...flowersByFamily].filter(([family, colors]) =>
    targets.has(`family:${family}`) && items.some(({ itemId }) => colors.has(itemId))).map(([family]) => family);
  // 固定岛也有卡片记录，但没有丰饶档。开箱状态独立于生物收集记录。
  const cardSelected = (targets.has('card') && islet.levels?.[2]) || targets.has(`card:${islet.id}`);
  const card = cardSelected && (!missingOnly || !opened.has(islet.id)) ? getIsletChestCard(islet.id) : null;
  const extras = flowers.length + specialties.length + families.length + Number(!!card);
  return {
    islet, animals, flowers, families, specialties, card,
    count: animals.length + extras,
    missing,
    // 已收集物种仍可作为定向目标；浏览整个分类时不靠已收集种数提高名次。
    score: animals.filter(({ id }) => !caught.has(id) || targets.has(`id:${id}`)).length
      + extras,
  };
}

type Coverage = ReturnType<typeof coverage>;
type PlanRow = Coverage & { hits: PlanTarget[] };

function hitTargets(row: Coverage, targets: ReadonlySet<PlanTarget>) {
  return [...targets].filter((key) => {
    if (typeof key === 'number') return row.flowers.includes(key) || row.specialties.includes(key);
    if (key.startsWith('family:')) return row.families.some((family) => key === `family:${family}`);
    if (key.startsWith('card:')) return !!row.card && key === `card:${row.islet.id}`;
    if (key === 'card') return !!row.card && !!row.islet.levels?.[2];
    if (key.startsWith('id:')) {
      return row.animals.some((item) => key === `id:${item.id}`
        && !targets.has(groupOf(item)) && !targets.has(item.kind));
    }
    return row.animals.some((item) => groupOf(item) === key || item.kind === key);
  });
}

export function rankIslets(plan: Plan, opened: ReadonlySet<string>, query = '', unopenedOnly = false) {
  return regions.flatMap(({ id }) => filterIslets(id, query))
    .filter((item) => !unopenedOnly || (chestIsletIds.has(item.id) && !opened.has(item.id)))
    .map((item) => coverage(item, plan, opened))
    .filter((row) => row.count > 0)
    .map((row) => ({ ...row, hits: hitTargets(row, plan.targets) }))
    .sort((a, b) => {
      // 分类筛选和指定条目都各占一个目标。同一分类下的多个候选不能挤掉多目标交集。
      if (plan.targets.size > 1) {
        const delta = b.hits.length - a.hits.length;
        if (delta) return delta;
      }
      return b.score - a.score || b.missing - a.missing || b.count - a.count;
    });
}

// 同一组命中只显示一次标题。组间沿用首个命中的排名，组内保留原推荐次序。
export function groupMatches(rows: PlanRow[]) {
  const buckets = new Map<string, { hits: PlanTarget[]; rows: PlanRow[] }>();
  for (const row of rows) {
    const { hits } = row;
    const key = JSON.stringify(hits);
    const bucket = buckets.get(key);
    if (bucket) bucket.rows.push(row);
    else buckets.set(key, { hits, rows: [row] });
  }
  return [...buckets.values()];
}

export function matchesPlan(
  islet: Islet,
  targets: ReadonlySet<PlanTarget>,
  caught: ReadonlySet<string>,
  opened: ReadonlySet<string>,
  missingOnly = true,
): boolean {
  return !targets.size || !islet.region || coverage(islet, { targets, caught, missingOnly }, opened).count > 0;
}
