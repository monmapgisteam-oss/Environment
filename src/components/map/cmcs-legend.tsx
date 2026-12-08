"use client";

import * as React from "react";

import { LegendShell } from "@/components/unelgee/ui";
import { CMCS_LOCAL, CMCS_LOCAL_X, CMCS_NATIONAL, CMCS_NATIONAL_X, CMCS_PETITION, CMCS_STYLES, cmcsKind } from "@/lib/cmcs-symbols";

/*
  ТУСГАЙ ЗӨВШӨӨРЛИЙН ТАНИХ ТЭМДЭГ — зүүн доод буланд, масштабын дээр (хэрэглэгч 2026-12-08:
  "mapiin zuun dood buland mashtabiin deer tanih temdeg oruul"). Хэлбэр нь БАЙГАЛЬ ОРЧНЫ
  НӨЛӨӨЛЛИЙН ЕРӨНХИЙ ҮНЭЛГЭЭНИЙ зургийнхтай ижил (мөн өдөр: "ерөнхий үнэлгээний db-ийн webmap
  дээрх таних тэмдэг шиг"): нүдний тэмдэгтэй нууж/гаргадаг толгой (`LegendShell`), тунгалаг
  дэвсгэр (`.is-glass`), гарчиг · мөр. Тэмдэг нь зурагтай ЯГ ИЖИЛ ({@link CMCS_STYLES}).

  ⚠ Зөвхөн ӨГӨГДӨЛД БАЙГАА төрөл гарна (нүүрс, алтны самбарт нийслэлийн зөвшөөрөл байхгүй).
*/

const GROUPS: { key: string; title: string; items: [string, string][] }[] = [
  { key: "local", title: "Нийслэлийн тусгай зөвшөөрөл", items: [[CMCS_LOCAL, "Ашиглалтын"], [CMCS_LOCAL_X, "Хайгуулын"]] },
  { key: "national", title: "Улсын тусгай зөвшөөрөл", items: [[CMCS_NATIONAL, "Ашиглалтын"], [CMCS_NATIONAL_X, "Хайгуулын"]] },
];

function Swatch({ kind }: { kind: string }) {
  const st = CMCS_STYLES[kind];
  return (
    <span
      aria-hidden
      className="block h-[9px] w-[11px] shrink-0 rounded-[1px]"
      style={{
        background: st.hatch
          ? `repeating-linear-gradient(to bottom, transparent 0 1px, ${st.hatch} 1px 2px, transparent 2px 4px)`
          : st.fill,
        border: st.dash ? `1px dashed color-mix(in srgb, ${st.dash} 60%, transparent)` : `1px solid ${st.line}`,
        boxShadow: st.dash ? `0 0 0 1px ${st.line}` : undefined,
      }}
    />
  );
}

/**
 * `codes` — тусгай зөвшөөрлийн дугаарууд; `petitions` — өргөдлийн самбар (CMCS-ийн
 * "Шинээр хайгуулын ТЗ хүссэн өргөдөл" тэмдэг).
 */
export function CmcsLegend({ codes = [], petitions }: { codes?: (string | null | undefined)[]; petitions?: boolean }) {
  const kinds = React.useMemo(() => new Set(codes.map(cmcsKind)), [codes]);
  const groups = [
    ...(petitions
      ? [{ key: "petition", title: "Тусгай зөвшөөрөл хүссэн өргөдөл", items: [[CMCS_PETITION, "Шинээр хүссэн өргөдөл"]] as [string, string][] }]
      : []),
    ...GROUPS.map((g) => ({ ...g, items: g.items.filter(([k]) => kinds.has(k)) })),
  ].filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <LegendShell className="is-glass">
      <div className="ue-map-legend-body">
        {groups.map((g) => (
          <section key={g.key}>
            <h3>{g.title}</h3>
            {g.items.map(([k, label]) => (
              <div key={k} className="ue-legend-row" title={`${g.title} · ${label}`}>
                <Swatch kind={k} />
                <span>{label}</span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </LegendShell>
  );
}

/**
 * Энгийн талбайн таних тэмдэг — CmcsLegend-тэй ИЖИЛ хэлбэр (нөхөн сэргээлтийн санхүүжилт).
 * Дүүргэлт ба хүрээ нь зурагтай ижил өнгөөр.
 */
export function AreaLegend({ title, items }: { title: string; items: { key: string; label: string; color: string }[] }) {
  if (!items.length) return null;
  return (
    <LegendShell className="is-glass">
      <div className="ue-map-legend-body">
        <section>
          <h3>{title}</h3>
          {items.map((it) => (
            <div key={it.key} className="ue-legend-row" title={it.label}>
              <span aria-hidden className="ue-map-symbol" style={{ color: it.color }} />
              <span>{it.label}</span>
            </div>
          ))}
        </section>
      </div>
    </LegendShell>
  );
}
