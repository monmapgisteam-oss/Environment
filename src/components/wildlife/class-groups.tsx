"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import type { Datum } from "@/components/charts";
import { ANIMAL_CLASSES, OTHER_CLASS } from "@/lib/animal-class";
import { cn, num } from "@/lib/utils";
import { SheetBars } from "./sheet";

/*
  ЗҮЙЛИЙН ЖАГСААЛТ АМЬТНЫ АНГИАР — авран хамгаалсан амьтдын бүртгэл ба амьтны
  дуудлага, мониторинг судалгааны самбар хуваалцана (хэрэглэгч 2026-12-01:
  "ene amitnii zuiliig bas bulegledeg bolgooroi"). Анги нь `animalClass`
  ({@link src/lib/animal-class.ts}) — маягтын "Амьтны анги"-тай нэг.
*/

/** Ангийг тогтмол дарааллаар — Хөхтөн · Жигүүртэн · Мөлхөгчид · Шавж · Бусад */
const CLASS_ORDER = [...ANIMAL_CLASSES, OTHER_CLASS] as readonly string[];
export function classOrder(data: Datum[]): Datum[] {
  const at = (k: string) => {
    const i = CLASS_ORDER.indexOf(k);
    return i < 0 ? CLASS_ORDER.length : i;
  };
  return [...data].sort((a, b) => at(a.key) - at(b.key));
}

/*
  Зүйлийн жагсаалт АНГИАР БҮЛЭГЛЭСЭН (хэрэглэгч 2026-12-01: "Хөхтөн,
  Жигүүртэн, Мөлхөгчид, Шавж гээд бүлэглэе"), бүлэг бүр ХУРААГДДАГ
  (мөн өдөр: "bulegleleer n huraagddg bolgooroi"). Анхдагчаар бүгд
  хураагдсан — толгой нь анги · N зүйл · бүртгэлийн тоо гэсэн тойм болно;
  толгой дарахад задарна/хураагдана. Ангиар шүүх нь шүүлтүүрийн мөрийн
  "Анги" цэсээр — тэр үед тухайн бүлэг өөрөө задарна, бусад нь бүдгэрнэ;
  сонгосон зүйлийн бүлэг ч өөрөө задарна (сонголт нуугдахгүй).
  Толгойн тоо ангийн шүүлтийг алгасч тоологдоно.
*/
export function ClassGroups({
  species,
  classOf,
  klass,
  selected,
  onSpecies,
  emphasized = false,
}: {
  species: Datum[];
  classOf: Map<string, string>;
  klass: string | null;
  selected: string | null;
  onSpecies: (k: string | null) => void;
  /** `SheetBars`-ийн тод хэлбэр (дуудлагын самбар) */
  emphasized?: boolean;
}) {
  /** Гараар задалсан бүлгүүд */
  const [open, setOpen] = React.useState<ReadonlySet<string>>(() => new Set());
  /*
    Бүлгүүд ЗҮЙЛИЙН ЖАГСААЛТААС (хэрэглэгч 2026-12-01: "negiig songohod busad n alga
    bolohguishuu"). `species` нь зүйл, ангийн шүүлтийг АЛГАССАН тоо — зүйл эсвэл анги
    сонгоход бусад бүлэг, зүйл алга болохгүй, зөвхөн бүдгэрнэ.
  */
  const sums = new Map<string, number>();
  for (const d of species) {
    const c = classOf.get(d.key) ?? OTHER_CLASS;
    sums.set(c, (sums.get(c) ?? 0) + d.value);
  }
  const classes = classOrder([...sums].map(([key, value]) => ({ key, label: key, value })));
  if (!classes.length)
    return <p className="py-2 text-center text-[12px] text-ink-3">Мэдээлэл бүртгэгдээгүй байна</p>;
  const selClass = selected ? classOf.get(selected) : undefined;
  const toggle = (k: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const allOpen = classes.every((c) => open.has(c.key));
  return (
    <div className="flex flex-col">
      <div className="mb-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen(allOpen ? new Set() : new Set(classes.map((c) => c.key)))}
          className="px-1.5 text-[10.5px] text-ink-3 hover:text-ink"
        >
          {allOpen ? "Бүгдийг хураах" : "Бүгдийг задлах"}
        </button>
        <span className="text-[10.5px] text-ink-3">Бүртгэлийн тоо</span>
      </div>
      {classes.map((c, i) => {
        const members = species.filter((d) => classOf.get(d.key) === c.key);
        const kinds = members.length;
        const expanded = (open.has(c.key) || klass === c.key || selClass === c.key) && kinds > 0;
        return (
          <div key={c.key} className={cn(i > 0 && "mt-1 border-t border-line pt-1")}>
            <button
              type="button"
              onClick={() => toggle(c.key)}
              aria-expanded={expanded}
              disabled={!kinds}
              className={cn(
                "flex w-full items-center gap-1.5 rounded-xs px-1.5 py-1 text-left transition-colors enabled:hover:bg-paper-hi",
                klass != null && klass !== c.key && "opacity-55",
              )}
            >
              <ChevronDown
                size={13}
                className={cn("shrink-0 text-ink-3 transition-transform", !expanded && "-rotate-90")}
              />
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold tracking-[0.06em] text-ink uppercase">
                {c.label}
              </span>
              {kinds ? (
                <span className="num shrink-0 text-[10.5px] text-ink-3">{kinds} зүйл</span>
              ) : null}
              <span className="num shrink-0 text-[12.5px] font-semibold text-ink">
                {num(c.value)}
              </span>
            </button>
            {expanded ? (
              <SheetBars data={members} selected={selected} onSelect={onSpecies} rows={Infinity} emphasized={emphasized} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
