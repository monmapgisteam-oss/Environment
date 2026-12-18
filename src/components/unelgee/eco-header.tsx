import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { ecoMeasures, ecoTotal } from "@/lib/eco-metrics";
import { fetchLayerGeometry, type LayerInfo } from "@/lib/portal-layers";
import { num } from "@/lib/utils";
import { ecoColors } from "./eco-symbols";
import styles from "./eco-header.module.css";

type Metric = {
  id: string;
  name: string;
  icon: LucideIcon;
  info?: LayerInfo;
  active: boolean;
  ids?: ReadonlySet<number>;
  error?: string;
};

function MetricButton({ item, onSelect }: { item: Metric; onSelect: (id: string) => void }) {
  const { id, name, icon: Icon, info, active, ids, error } = item;
  const [measures, setMeasures] = React.useState<ReturnType<typeof ecoMeasures>>();
  const [unavailable, setUnavailable] = React.useState(false);
  const [attempt, retry] = React.useReducer((n) => n + 1, 0);
  const point = info?.geometry === "Point";
  // A failed REST count request also returns 0. Check the geometry in that case.
  const useCount = point && info.count > 0;
  React.useEffect(() => {
    if (!info || useCount || measures) return;
    const ac = new AbortController();
    fetchLayerGeometry(info, ac.signal).then(
      (features) => {
        if (!ac.signal.aborted) setMeasures(ecoMeasures(features, info.geometry));
      },
      () => { if (!ac.signal.aborted) setUnavailable(true); },
    );
    return () => ac.abort();
  }, [info, useCount, measures, active, attempt]);

  const unit = point ? "цэг" : info?.geometry === "Polyline" ? "км" : "м²";
  const result = info && measures ? ecoTotal(measures, info.count, ids) : null;
  const value = useCount ? (ids?.size ?? info.count) : result?.value;
  const partial = result && result.measured < result.expected;
  const pending = !error && !useCount && !measures && !unavailable;
  const text = pending ? "…" : value == null ? "—" : num(value, unit === "км" ? (value < 1 ? 3 : 2) : 0);
  const detail = partial
    ? `${num(result.expected)} бүртгэлээс ${num(result.measured)} нь хэмжилттэй`
    : value == null && !pending ? "Дахин ачаалах" : "";

  return (
    <button type="button" className={styles.metric} aria-pressed={active} aria-busy={pending}
      data-geometry={info?.geometry}
      style={{ "--layer-color": ecoColors[id] } as React.CSSProperties}
      title={[name, error || detail].filter(Boolean).join(" · ")}
      onClick={() => {
        if (unavailable && !measures) {
          setUnavailable(false);
          retry();
        }
        onSelect(id);
      }}>
      <span className={styles.icon}><Icon size={18} strokeWidth={1.7} aria-hidden /></span>
      <span className={styles.name}>{name}</span>
      <span className={styles.value}>
        <strong className="num">{text}</strong>
        {value != null && <span>{unit}</span>}
        {partial && <span className={styles.partial} aria-label={detail}>*</span>}
      </span>
    </button>
  );
}

export function EcoHeader({ items, onSelect }: { items: Metric[]; onSelect: (id: string) => void }) {
  return (
    <header className={styles.header} aria-label="Эко-инфраструктурын давхаргууд">
      <div className={styles.strip}>
        {items.map((item) => <MetricButton key={item.id} item={item} onSelect={onSelect} />)}
      </div>
    </header>
  );
}
