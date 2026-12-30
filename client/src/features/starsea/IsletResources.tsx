import { useEffect, useMemo, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronDown, CircleDashed, Fish, Flower2, Gift, Leaf } from 'lucide-react';
import clsx from 'clsx';
import { HandbookItemIcon } from '@/components/handbook/HandbookItemIcon';
import { getStarseaPinSrc } from '@/components/handbook/starseaMapAssets';
import { handbookName } from '@/utils/handbook';
import { getIsletChestCard, getLocalizedIsletChestCard, starItems, type Islet } from '@/utils/handbookStarsea';
import { getFamilyName } from '@/utils/flowerLabels';
import { flowerTargets } from '@/utils/handbookFlowers';
import { anchorCatalog } from './anchorCatalog';
import { IsletPlanner } from './IsletPlanner';
import { compactSpecialties, groups, groupMatches, rankIslets, type Plan, type PlanTarget } from './planner';
import { islandProgress, tierReferences, tierSeries, type PoolWeight } from './tierReferences';
import { starItemLabel } from './labels';

interface FactsProps {
  islet: Islet;
  locale: string;
  caught: ReadonlySet<string>;
  opened: boolean;
  onCreature?: (id: string) => void;
}

function Weight({ value }: { value?: PoolWeight | null }) {
  const { t } = useTranslation();
  if (!value) return <span>?</span>;
  return (
    <span className="tabular-nums" data-mp-tooltip={t('handbook.plan.pool', { id: value.pool })}>
      {value.value}/{value.total}
    </span>
  );
}

function tierNames(t: TFunction, length?: number) {
  return length === 1 ? [t('handbook.plan.fixed')] : [
    ...t('handbook.plan.tiers').split('/').map((label) => label.trim()), t('handbook.plan.fourth'),
  ];
}

function AnimalAmounts({ islet, compact = false }: { islet: Islet; compact?: boolean }) {
  const { t } = useTranslation();
  const ref = tierReferences[islet.id];
  const { categories } = islandProgress(islet, new Set());
  return (
    <div className={clsx('flex flex-wrap gap-x-3 gap-y-1 tabular-nums', compact && 'flex-col')}>
      {groups.filter((key) => categories.has(key)).map((key) => (
        <span key={key} className={clsx('inline-flex gap-1 items-center', compact && 'mp-anchor-count')}>
          <img className="size-6 rounded-full bg-slate-700/85" alt={t(`handbook.plan.${key}`)}
            data-mp-tooltip={t(`handbook.plan.${key}`)}
            src={getStarseaPinSrc(key === 'river' || key === 'sea' ? key + 'Fish' : key)} />
          <span>{t(`handbook.plan.${key}`)}</span>
          {ref && (ref.length === 1 ? (
            <button type="button" className="flex-1 min-w-10 font-semibold text-center"
              aria-label={t('handbook.plan.fixedHint') + ' ' + tierSeries([ref[0].counts[key]])}
              data-mp-tooltip={t('handbook.plan.fixedHint')}>{ref[0].counts[key] ?? '?'}</button>
          ) : <b>{tierSeries(ref.map((r) => r.counts[key]))}</b>)}
        </span>
      ))}
    </div>
  );
}

function FlowerAmounts({ islet, locale }: Pick<FactsProps, 'islet' | 'locale'>) {
  const ref = tierReferences[islet.id];
  const flowers = islet.specialties.filter((s) => s.kind === 'flower');
  if (!flowers.length) return null;
  const entries = ref?.some((r) => r.flowers.length) ? ref.flatMap((r) => r.flowers.length
    ? r.flowers.map(({ id, count }) => ({ id, count: count ?? (r.flowers.length === 1 ? r.flowerTotal : null) }))
    : [{ id: 0, count: null }]) : flowers.map(({ itemId }) => ({ id: itemId, count: null }));
  const familyOf = (id: number) => {
    const link = flowers.find((s) => s.itemId === id)?.link;
    const target = link && flowerTargets.get(link.id);
    return target ? getFamilyName(target.family) : starItemLabel(starItems[id], locale);
  };
  const names = [...new Set(entries.filter((item) => item.id).map((item) => familyOf(item.id)))];
  return (
    <div className="mp-anchor-flowers flex flex-wrap gap-x-1 items-center">
      {entries.map(({ id, count }, index) => (
        <span key={index} className="inline-flex items-center">
          {id !== 0 && <HandbookItemIcon name={starItems[id]['zh-CN']} label={starItemLabel(starItems[id], locale)}
            size={36} className="!p-0 !bg-transparent !text-inherit" fallbackIcon={<Flower2 size={16} />} />}
          {ref && (count ?? '?')}
        </span>
      ))}
      <span className="ml-auto text-right">{names.join(' · ')}</span>
    </div>
  );
}

export function TierAmounts({ islet, locale }: Pick<FactsProps, 'islet' | 'locale'>) {
  const { t } = useTranslation();
  const ref = tierReferences[islet.id];
  if (!ref) return null;
  return (
    <div className="space-y-1 text-xs">
      <p className="font-medium text-text-secondary">{tierNames(t, ref.length).slice(0, ref.length).join(' / ')}</p>
      <AnimalAmounts islet={islet} />
      <FlowerAmounts islet={islet} locale={locale} />
    </div>
  );
}

function Specialties({ islet, locale, opened }: Pick<FactsProps, 'islet' | 'locale' | 'opened'>) {
  const { t } = useTranslation();
  const card = getIsletChestCard(islet.id);
  const items = compactSpecialties(islet).filter((s) => s.kind !== 'flower');
  const status = t(opened ? 'handbook.chest.opened' : 'handbook.plan.unopened');
  return (
    <div className="flex flex-col min-w-0 gap-1">
      <FlowerAmounts islet={islet} locale={locale} />
      {[true, false].map((main) => (
        <div key={String(main)} className="flex flex-wrap items-center gap-x-1 empty:hidden">
          {items.filter((s) => (s.kind === 'crop' || s.kind === 'ore' || (s.kind === 'plant' &&
            !starItems[s.itemId]['zh-CN'].endsWith('丛'))) === main).map(({ itemId }) => (
            <span key={itemId} className="inline-flex items-center">
              <HandbookItemIcon name={starItems[itemId]['zh-CN']} size={36} className="!p-0 !bg-transparent !text-inherit"
                fallbackIcon={<Leaf size={14} />} />
              {starItemLabel(starItems[itemId], locale)}
            </span>
          ))}
        </div>
      ))}
      {card && (
        <div className="flex items-center gap-1 mt-auto">
          <HandbookItemIcon name={card} size={34} className="!p-0 !bg-transparent !text-inherit" fallbackIcon={<Gift size={15} />} />
          {getLocalizedIsletChestCard(islet.id, locale)}
          <span className="ml-auto" role="img" aria-label={status} data-mp-tooltip={status}>
            {opened ? <CheckCircle2 size={16} className="text-emerald-400" /> : <CircleDashed size={16} />}
          </span>
        </div>
      )}
    </div>
  );
}

function MissingAnimals({ islet, locale, caught, onCreature }: Omit<FactsProps, 'opened'>) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [tier, setTier] = useState(0);
  const ref = tierReferences[islet.id];
  const { missing } = islandProgress(islet, caught);
  const hasWeights = ref?.some((entry) => entry.weights && Object.keys(entry.weights).length > 0);
  const tiers = tierNames(t, ref?.length);
  return (
    <div className="min-w-0 text-sm leading-snug space-y-1">
      {missing.length > 0 && (
        <button type="button" className="flex max-w-full items-center gap-1 py-1 font-medium hover:underline"
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} />
          <span className="shrink-0 max-w-[75%]">{t('handbook.plan.missingList')}</span>
          <span className="flex flex-wrap gap-1 min-w-0 max-h-[34px] overflow-hidden" aria-hidden="true">
            {missing.slice(0, 5).map((animal) => <HandbookItemIcon key={animal.id} name={animal.names['zh-CN']}
              size={34} className="!p-0 shrink-0 !bg-transparent !text-inherit" fallbackIcon={<Fish size={14} />} />)}
          </span>
        </button>
      )}
      {expanded && missing.length > 0 && (
        <div className="space-y-1">
          {hasWeights && ref && (
            <>
              <p className="opacity-85">{t('handbook.plan.poolHint')}</p>
              <div className="flex gap-1 flex-wrap">
                {ref.map((_, i) => (
                  <button key={i} type="button" aria-pressed={tier === i} onClick={() => setTier(i)}
                    className={clsx('rounded-md px-2 py-1 border', tier === i ? 'font-bold border-current' : 'border-transparent')}>
                    {tiers[i]}
                  </button>
                ))}
              </div>
            </>
          )}
          {missing.map(({ id, names }) => {
            const pair = ref?.[tier]?.weights?.[id];
            const label = handbookName(names, locale);
            return (
              <div key={id} className="flex flex-wrap gap-x-2 items-center border-t border-current/10 py-1">
                <button type="button" className="flex items-center gap-1 hover:underline" disabled={!onCreature}
                  onClick={() => onCreature?.(id)}>
                  <HandbookItemIcon name={names['zh-CN']} size={26} className="!bg-transparent !text-inherit" />
                  {label}
                </button>
                {hasWeights && (
                  <details className="ml-auto text-caption">
                    <summary className="cursor-pointer">
                      {t('handbook.plan.day')} <Weight value={pair?.day} /> · {t('handbook.plan.night')} <Weight value={pair?.night} />
                    </summary>
                    {(['day', 'night'] as const).map((time) => (
                      <p key={time}>{t(`handbook.plan.${time}`)} {t('handbook.plan.pool', { id: pair?.[time]?.pool ?? '?' })}</p>
                    ))}
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RailProps extends Pick<FactsProps, 'locale' | 'onCreature'> {
  plan: Plan;
  query: string;
  unopenedOnly: boolean;
  selected: string | null;
  opened: ReadonlySet<string>;
  onChange: (targets: Set<PlanTarget>) => void;
  onMissing: (value: boolean) => void;
  onSelect: (item: Islet) => void;
  getRegion: (id: string) => string;
}

export function IsletRail({ query, unopenedOnly, locale, selected, plan, opened, onSelect, onCreature, getRegion, onChange, onMissing }: RailProps) {
  const { t } = useTranslation();
  const rows = rankIslets(plan, opened, query, unopenedOnly);
  const catalog = useMemo(() => anchorCatalog(locale), [locale]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = list.current;
    const current = container?.querySelector<HTMLElement>('article [aria-pressed="true"]');
    if (!container || !current) return;
    const offset = current.getBoundingClientRect().top - container.getBoundingClientRect().top;
    if (offset < 0 || offset > container.clientHeight - 120) container.scrollTop += offset - 6;
  }, [selected]);

  return (
    <div className="flex h-full flex-col gap-1 text-[var(--mp-starsea-pin-label-text)]">
      <div className="pl-11 min-h-9 flex flex-wrap items-center justify-between gap-x-1 text-sm">
        <strong>{t('handbook.plan.results', { count: rows.length })}</strong>
        {Object.keys(tierReferences).length > 0 && <span className="opacity-80">{t('handbook.plan.tiers')}</span>}
      </div>
      <IsletPlanner catalog={catalog} plan={plan} opened={opened} onChange={onChange} onMissing={onMissing} />
      <div ref={list} className="min-h-0 grow overflow-y-auto overscroll-contain pr-1">
        {!rows.length && <p className="text-sm py-3">{t('handbook.noResults')}</p>}
        {groupMatches(rows).map(({ hits, rows: members }) => (
          <section key={JSON.stringify(hits)}>
            {hits.length > 0 && (
              <h3 className="flex items-center flex-wrap gap-1 text-sm font-semibold text-[var(--mp-starsea-active-accent)]">
                {t('handbook.plan.matched', { count: hits.length })}
                {hits.map((key) => {
                  const entry = catalog.find((item) => item.key === key);
                  return entry ? <HandbookItemIcon key={key} name={entry.icon} label={entry.name} size={46}
                    className="!bg-transparent !text-inherit" fallbackIcon={<Gift size={24} />} />
                    : <span key={key}>{t(`handbook.plan.${key}`)}</span>;
                })}
              </h3>
            )}
            {members.map(({ islet, missing }) => (
              <article key={islet.id} className="mp-anchor-islet" data-active={selected === islet.id}>
                <div className="mp-anchor-columns">
                  <div className="min-w-0">
                    <button type="button" className="w-full flex flex-col items-center hover:underline"
                      aria-pressed={selected === islet.id} onClick={() => onSelect(islet)}>
                      <img className="size-10" alt="" src={getStarseaPinSrc(islet.type)} />
                      <strong className="text-base">{handbookName(islet.names, locale)}</strong>
                      <small className="opacity-75 text-sm">{getRegion(islet.region!)}</small>
                    </button>
                    <AnimalAmounts islet={islet} compact />
                  </div>
                  <Specialties islet={islet} locale={locale} opened={opened.has(islet.id)} />
                </div>
                <div className="flex justify-between gap-1">
                  <MissingAnimals islet={islet} locale={locale} caught={plan.caught} onCreature={onCreature} />
                  <span className="shrink-0 self-start mt-2 text-[var(--mp-starsea-active-accent)]">
                    {t('handbook.plan.missingShort', { count: missing })}
                  </span>
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
