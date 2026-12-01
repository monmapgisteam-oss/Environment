"use client";

/* eslint-disable @typescript-eslint/no-explicit-any -- Esri SDK нь CDN-ээс AMD-ээр ирдэг тул төрөлгүй */

import * as React from "react";
import { Layers, Loader2 } from "lucide-react";
import { useAccess } from "@/components/auth/access";
import { CATALOG } from "@/components/access/catalog";
import { mountTarget, type Target } from "@/components/home/data-bank";
import { placeMarks } from "@/components/wells/map";
import { reason } from "@/components/edit/esri-edit";
import { esriModules } from "@/lib/arcgis-sdk";
import { DEPARTMENTS } from "@/lib/departments";
import { editTargets } from "@/lib/edit-targets";
import { cn } from "@/lib/utils";

/*
  ХЭЛТСИЙН ДАВХАРГА — БҮХ ХЭЛТСИЙН ЗУРАГ ДЭЭР (хэрэглэгч 2026-12-01: эхлээд
  амьтан, ургамлын хэлтэст "ene shig auhh heltes deer uuriin layeruudee
  dawharlaj hardag bolgomoor bn" → "busad buh heltsuud deer layer dawhraldag
  eniigee hiigeerei"). Хуваалцсан газрын зургийн (`WellsMap`) баруун талын
  хэрэгслийн баганад, ойртуулах товчны ДЭЭР — самбар бүрд холбох шаардлагагүй.
  Хэсэг, цэс нь хажуугийн "Өгөгдлийн багц"-аас (`useActiveDataset`).

  ⚠⚠ ТЭМДЭГЛЭГЭЭ НЬ ТУХАЙН ДАВХАРГЫН ӨӨРИЙН САМБАРЫНХ (хэрэглэгч мөн өдөр:
  "edgeeriin symboliig busad map deeree ymr styletai bga ter heweer n hrgddg
  bolgooroi"). Эхний хувилбар (нэг өнгөний бүдэг дүүргэлт) БУЦААГДСАН. Одоо
  "Мэдээллийн сан"-гийн ЗАМ: `editTargets` (хэлтэс × цэсийн засварлагчийн
  давхаргууд) → `mountTarget` ({@link src/components/home/data-bank.tsx} —
  `lookFor` → `WellsMap`-ийн экспортолсон функцүүд) тухайн самбарын Esri
  зураг дээр, давхарга бүр өөрийн `GroupLayer`-т. Самбарын зураг өөрчлөгдвөл
  `looks.ts` засагдана, энд юу ч бичигдэхгүй.
  ⚠ Үнэлгээний хэлтсийн `UnelgeeLayers`, хүрээлэн буй орчны `MineralLayers`
  (нэг өнгөний давхарга) самбаруудаас АВАГДСАН — энэ товч тэднийг орлоно.
  ⚠ Жагсаалт: хэсгийн цэсүүд (`CATALOG`) бүлгээрээ (`group`), гурваас олон
  давхаргатай цэс өөрийн нэрээр тусдаа бүлэг; хаягаар давхардалгүй. ОДООГИЙН
  цэсийн давхаргууд жагсаалтад ГАРАХГҮЙ (зураг дээр аль хэдийн бий).
  ⚠ Давхарга АСААХ ҮЕДЭЭ л татагдана; унтраахад нуугдана. Зураг устахад
  (самбар солиход) бүлгүүд, DOM тэмдэглэгээ хамт устна.
  ⚠ Нэмэлт давхарга ТОВШИГДОХГҮЙ — самбарын өөрийн бүртгэлийн цонх л.
  ⚠ Тэмдгийн дээж нь зурагдсан рендерерээс (`symbolUtils.renderPreviewHTML`),
  асаахаас өмнө саарал дөрвөлжин.
  ⚠ ЭРХИЙГ ДАГАНА: хаалттай цэсийн давхарга жагсаалтад ОРОХГҮЙ (`allowsTab`,
  `tabRule.layers` — хаяг эсвэл давхаргын нэрээр).
  ⚠ Засварлагчийн давхаргад ороогүй эх сурвалж (Survey123 маягт, гадны API,
  тарвагын шилжилтийн шугам) жагсаалтад ч ОРОХГҮЙ.
*/

type Entry = Target & { tab: string };

/** Самбарын өөрийн суурь давхарга — жагсаалтын бусад мөртэй ИЖИЛ хэлбэрээр */
export type DeptExtra = {
  id: string;
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
  /** Өнгөт дөрвөлжин (дүүргэлт) — 4 хүртэл */
  swatches: string[];
  /** Төлөвийн жижиг тэмдэглэл ("Ачаалж байна…", "ойртуулна уу") */
  note?: string | null;
  error?: boolean;
  /** Асаалттай үед мөрийн доор (жишээ нь ангиллын өнгөний жагсаалт) */
  detail?: React.ReactNode;
};
type Engine = { E: any; view: any; map: any };
type Slot = { group: any; ac: AbortController };


/** Хэсгийн бүх цэсийн давхаргууд — бүлгээр, хаягаар давхардалгүй */
function sectionsOf(scope: string): { title: string; entries: Entry[] }[] {
  const dept = DEPARTMENTS.find((d) => d.slug === scope);
  const cat = CATALOG.find((c) => c.scope === scope);
  if (!dept || !cat) return [];
  const out: { title: string; entries: Entry[] }[] = [];
  const seen = new Set<string>();
  for (const tab of cat.tabs) {
    const targets = editTargets(scope, tab.id).filter((t) => {
      const k = t.url.replace(/\/\d+$/, "");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (!targets.length) continue;
    const title = targets.length > 3 || !tab.group ? tab.label : tab.group;
    let sec = out.find((x) => x.title === title);
    if (!sec) out.push((sec = { title, entries: [] }));
    sec.entries.push(...targets.map((t): Entry => ({ ...t, dept, tab: tab.id })));
  }
  return out;
}

const same = (a: string, b: string) => a.replace(/\/\d+$/, "") === b.replace(/\/\d+$/, "");

export function DeptLayers({
  scope,
  tab,
  extra,
}: {
  scope: string;
  tab: string;
  /** Самбарын өөрийн суурь давхаргын унтраалга — цонхны дээд хэсэгт */
  extra?: DeptExtra[];
}) {
  const holder = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [on, setOn] = React.useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = React.useState<ReadonlySet<string>>(() => new Set());
  const [failed, setFailed] = React.useState<ReadonlySet<string>>(() => new Set());
  const [swatches, setSwatches] = React.useState<Record<string, HTMLElement[]>>({});
  const slots = React.useRef(new Map<string, Slot>());
  const host = React.useRef<HTMLDivElement | null>(null);
  /** Тэмдэглэгээг зураг хөдлөхөд дагуулах ажиглагч */
  const follow = React.useRef<{ remove(): void } | null>(null);
  const { allowsTab, tabRule } = useAccess();

  const all = React.useMemo(() => sectionsOf(scope), [scope]);
  /* Одоогийн цэсийн давхаргууд — зураг дээр аль хэдийн бий */
  const own = React.useMemo(() => editTargets(scope, tab).map((t) => t.url), [scope, tab]);
  const groups = React.useMemo(
    () =>
      all
        .map((g) => ({
          ...g,
          entries: g.entries.filter((t) => {
            if (own.some((u) => same(u, t.url)) || !allowsTab(scope, t.tab)) return false;
            const layers = tabRule(scope, t.tab).layers;
            return !layers || layers.some((l) => same(l, t.url) || t.url.includes(`/${l}/`));
          }),
        }))
        .filter((g) => g.entries.length),
    [all, own, allowsTab, tabRule, scope],
  );

  React.useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!holder.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  /* Салахад: бүлгүүд, DOM тэмдэглэгээ устна */
  React.useEffect(() => {
    const all = slots.current;
    return () => {
      for (const s of all.values()) {
        s.ac.abort();
        if (!s.group.destroyed) s.group.destroy();
      }
      all.clear();
      follow.current?.remove();
      follow.current = null;
      host.current?.remove();
      host.current = null;
    };
  }, []);

  /** Эцэг `WellsMap`-ийн хөдөлгүүр (`__engine`, суурь зургийн галерейтай нэг арга) */
  function engineOf(): (Engine & { root: HTMLElement }) | null {
    const own = holder.current?.closest(".wells-esri") as (HTMLElement & { __engine?: Engine }) | null;
    if (own) return own.__engine && !own.__engine.view.destroyed ? { ...own.__engine, root: own } : null;
    for (let el = holder.current?.parentElement; el; el = el.parentElement) {
      const root = el.querySelector(".wells-esri") as (HTMLElement & { __engine?: Engine }) | null;
      if (root) return root.__engine && !root.__engine.view.destroyed ? { ...root.__engine, root } : null;
    }
    return null;
  }

  function flag(set: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>, url: string, v: boolean) {
    set((prev) => {
      const next = new Set(prev);
      if (v) next.add(url);
      else next.delete(url);
      return next;
    });
  }

  async function toggle(t: Entry) {
    const was = on.has(t.url);
    const slot = slots.current.get(t.url);
    if (slot) {
      slot.group.visible = !was;
      flag(setOn, t.url, !was);
      return;
    }
    const eng = engineOf();
    if (!eng) return;
    if (!host.current || !host.current.isConnected) {
      const div = document.createElement("div");
      div.className = "pointer-events-none absolute inset-0 z-[1] overflow-hidden";
      eng.root.appendChild(div);
      host.current = div;
      /* DOM тэмдэглэгээ (амьтны зураг, дохиолол) зураг хөдлөхөд дагана —
         "Мэдээллийн сан"-тай нэг арга */
      follow.current?.remove();
      follow.current = eng.E.reactive.watch(
        () => [eng.view.extent, eng.view.updating],
        () => placeMarks(eng.view, div),
        { initial: true },
      );
    }
    const ac = new AbortController();
    const group = new eng.E.GroupLayer({ title: t.title, listMode: "hide", visibilityMode: "inherited" });
    eng.map.add(group);
    const markHost = host.current;
    const ready = (async () => {
      const r = await mountTarget(eng.E, eng.view, group, t, markHost, ac.signal, () => {});
      if (!r || ac.signal.aborted) return [];
      const [symbolUtils] = await esriModules<any[]>(["esri/symbols/support/symbolUtils"]);
      const previews = await Promise.all(
        r.symbols.map(({ s, kind }) =>
          (symbolUtils.renderPreviewHTML(
            s,
            kind === "polygon" ? { size: 14, symbolConfig: { isSquareFill: true } } : kind === "polyline" ? { size: 18 } : { size: 10, maxSize: 18 },
          ) as Promise<HTMLElement>).catch(() => null),
        ),
      );
      return [...r.markSample, ...previews.filter((x): x is HTMLElement => Boolean(x))];
    })();
    slots.current.set(t.url, { group, ac });
    flag(setOn, t.url, true);
    flag(setBusy, t.url, true);
    flag(setFailed, t.url, false);
    try {
      const els = await ready;
      if (!ac.signal.aborted) setSwatches((prev) => ({ ...prev, [t.url]: els.slice(0, 4) }));
    } catch (e) {
      if (ac.signal.aborted) return;
      console.warn(`Хэлтсийн давхарга: ${t.title} — ${reason(e)}`);
      /* Дахин оролдох боломжтой — бүлгийг авна */
      slots.current.delete(t.url);
      if (!group.destroyed) group.destroy();
      flag(setOn, t.url, false);
      flag(setFailed, t.url, true);
    } finally {
      flag(setBusy, t.url, false);
    }
  }

  if (!groups.length && !extra?.length) return null;
  const count = on.size;

  return (
    <div ref={holder} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Хэлтсийн давхарга"
        aria-label="Хэлтсийн давхарга"
        aria-expanded={open}
        className={cn("map-tool pointer-events-auto", (open || count > 0) && "is-on")}
      >
        <Layers size={14} strokeWidth={1.75} />
        {count ? (
          <span className="num absolute -top-1 -right-1 rounded-full bg-data px-1 text-[9px] leading-[1.4] font-medium text-paper">
            {count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="elevated pointer-events-auto absolute top-0 right-[calc(100%+6px)] z-30 max-h-[min(70vh,560px)] w-[290px] overflow-y-auto rounded-xs border border-line-2 bg-paper-2 p-2">
          <div className="eyebrow mb-1.5">Хэлтсийн давхарга</div>
          <div className="divide-y divide-line">
            {extra?.length ? (
              <div className="py-1.5 first:pt-0 last:pb-0">
                <div className="mb-0.5 truncate px-1 text-[10px] leading-[1.4] text-ink-3">Суурь давхарга</div>
                <div className="space-y-0.5">
                  {extra.map((x) => (
                    <div key={x.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-xs px-1 py-1 transition-colors hover:bg-paper-hi">
                        <input
                          type="checkbox"
                          checked={x.on}
                          onChange={(e) => x.onChange(e.target.checked)}
                          className="size-3 shrink-0 accent-[var(--data)]"
                        />
                        <span aria-hidden className="flex h-[18px] shrink-0 items-center gap-0.5">
                          {x.swatches.slice(0, 4).map((c) => (
                            <span key={c} className="size-2.5 rounded-[1px]" style={{ background: c }} />
                          ))}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[11.5px] leading-none text-ink" title={x.label}>
                          {x.label}
                        </span>
                      </label>
                      {x.on && x.note ? (
                        <p className={cn("pl-[26px] text-[10px] leading-snug", x.error ? "text-clay" : "text-ink-3")}>{x.note}</p>
                      ) : null}
                      {x.on && x.detail ? <div className="pb-1 pl-[26px]">{x.detail}</div> : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {groups.map((g) => (
              <div key={g.title} className="py-1.5 first:pt-0 last:pb-0">
                <div className="mb-0.5 truncate px-1 text-[10px] leading-[1.4] text-ink-3">{g.title}</div>
                <div className="space-y-0.5">
                  {g.entries.map((t) => (
                    <label
                      key={t.url}
                      className="flex cursor-pointer items-center gap-2 rounded-xs px-1 py-1 transition-colors hover:bg-paper-hi"
                    >
                      <input
                        type="checkbox"
                        checked={on.has(t.url)}
                        disabled={busy.has(t.url)}
                        onChange={() => toggle(t)}
                        className="size-3 shrink-0 accent-[var(--data)]"
                      />
                      <Swatch els={swatches[t.url]} />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] leading-none text-ink" title={t.title}>
                        {t.title}
                      </span>
                      {busy.has(t.url) ? (
                        <Loader2 size={10} className="shrink-0 animate-spin text-ink-3" />
                      ) : failed.has(t.url) ? (
                        <span className="shrink-0 text-[10px] text-clay">Татагдсангүй</span>
                      ) : null}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Зураг дээрх тэмдгийн дээж — Esri-ийн HTML элементийг хуулж байрлуулна */
function Swatch({ els }: { els?: HTMLElement[] }) {
  const box = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const b = box.current;
    if (!b || !els?.length) return;
    b.replaceChildren(...els.map((e) => e.cloneNode(true) as HTMLElement));
  }, [els]);
  if (!els?.length) return <span aria-hidden className="size-2.5 shrink-0 rounded-[1px] bg-line-2" />;
  return <span ref={box} aria-hidden className="flex h-[18px] shrink-0 items-center gap-0.5 [&_*]:pointer-events-none" />;
}
