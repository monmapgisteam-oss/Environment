import * as React from "react";
import {
  ArrowUpRight, ChartNoAxesColumnIncreasing, CircleAlert, ClipboardList, Clock3,
  Layers, Scale, Search, ShieldCheck, Users, Wallet, X,
} from "lucide-react";
import { CityOutline } from "@/components/ui/city-outline";
import { deadlineOf, summarizeTasks, type PlanData, type Rollup, type Task } from "@/lib/sanhuu";
import { num } from "@/lib/utils";
import "./plan-overview.css";

const icons = [Wallet, Scale, ShieldCheck, ClipboardList];
const percent = (value: number | null) => value == null ? "—" : `${num(value, 0)}%`;

function Track({ value }: { value: number | null }) {
  return (
    <span className="plan-track" aria-hidden>
      {value != null && <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />}
    </span>
  );
}

function StaffList({ staff, scope, today, selected, onSelect }: {
  staff: PlanData["staff"];
  scope: Task[];
  today: number;
  selected: string | null;
  onSelect: (name: string | null) => void;
}) {
  const [search, setSearch] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const employees = React.useMemo(() => {
    const positions = new Map(staff.map((s) => [s.name, s.position]));
    const groups = new Map<string, Task[]>();
    for (const task of scope) {
      if (!task.staff) continue;
      const jobs = groups.get(task.staff);
      if (jobs) jobs.push(task);
      else groups.set(task.staff, [task]);
    }
    return Array.from(groups, ([name, jobs]) => ({
      name, position: positions.get(name) ?? "", count: jobs.length,
      progress: summarizeTasks(jobs, today).progress,
      initials: name.split(/[.\s]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
    })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "mn"));
  }, [scope, staff, today]);
  const needle = query.trim().toLocaleLowerCase();
  const visible = employees.filter((e) => `${e.name} ${e.position}`.toLocaleLowerCase().includes(needle));
  return (
    <section className="plan-people" aria-label="Албан хаагчид">
      <header className="plan-panel-head">
        {search ? (
          <input type="search" autoFocus aria-label="Албан хаагч хайх" placeholder="Албан хаагч хайх"
            value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); setSearch(false); } }} />
        ) : (
          <h2><Users size={17} aria-hidden />Албан хаагчид <span className="num">{num(employees.length)}</span></h2>
        )}
        <button type="button" aria-label={search ? "Хаах" : "Албан хаагч хайх"}
          aria-expanded={search} onClick={() => { setQuery(""); setSearch(!search); }}>
          {search ? <X size={16} /> : <Search size={16} />}
        </button>
      </header>
      <button className="plan-all" type="button" aria-pressed={!selected} onClick={() => onSelect(null)}>
        Бүх албан хаагч <span className="num">{num(scope.length)} ажил</span>
      </button>
      <ul key={query} className="plan-staff-list">
        {visible.map((e) => (
          <li key={e.name}>
            <button type="button" aria-pressed={selected === e.name} onClick={() => onSelect(e.name === selected ? null : e.name)}>
              <span className="plan-initials" aria-hidden>{e.initials}</span>
              <span className="plan-staff-name">
                <b title={e.name}>{e.name}</b>
                <small title={e.position}>{e.position}</small>
              </span>
              <span className="num">{num(e.count)} ажил</span>
              <Track value={e.progress} />
              <strong className="num" title={e.progress == null ? "Гүйцэтгэл оруулаагүй" : "Дундаж хэрэгжилт"}>{percent(e.progress)}</strong>
            </button>
          </li>
        ))}
        {!visible.length && <li className="plan-no-staff">{needle ? "Хайлтад тохирох албан хаагч олдсонгүй" : "Ажил бүртгэгдээгүй"}</li>}
      </ul>
    </section>
  );
}

export function PlanOverview({ menu, data, tree, rootId, unit, today, employee, onUnit, onEmployee, children }: {
  menu: React.ReactNode;
  data: PlanData;
  tree: Map<string, Rollup>;
  rootId: string;
  unit: string;
  today: number;
  employee: string | null;
  onUnit: (id: string) => void;
  onEmployee: (name: string | null) => void;
  children: React.ReactNode;
}) {
  const root = tree.get(rootId);
  const branches = data.units.filter((u) => u.parent === rootId);
  const overdue = root?.tasks.filter((t) => deadlineOf(t, today) === "overdue").length ?? 0;
  const stats = [
    { label: "Нийт ажил", icon: Layers, value: num(root?.tasks.length ?? 0) },
    { label: "Хэрэгжилт", icon: ChartNoAxesColumnIncreasing, value: percent(root?.progress ?? null) },
    { label: "Хугацаа хэтэрсэн", icon: Clock3, value: num(overdue), warning: overdue > 0 },
    { label: "Мэдээлэлгүй", icon: CircleAlert, value: num(root?.missing ?? 0) },
  ];
  return (
    <div className="plan-overview">
      <header className="sanhuu-header plan-banner">
        {menu}
        <CityOutline className="plan-skyline" />
        <dl aria-label="Гүйцэтгэх ажлын тойм">
          {stats.map(({ label, icon: Icon, value, warning }) => (
            <div key={label}>
              <dt><Icon size={14} aria-hidden />{label}</dt>
              <dd className="num" data-warning={warning}>{value}</dd>
            </div>
          ))}
        </dl>
      </header>
      <div className="plan-panels">
        {branches.length > 0 && (
          <ul className="plan-branches" style={{ "--branches": branches.length } as React.CSSProperties}>
            {branches.map((branch, index) => {
              const summary = tree.get(branch.id);
              const progress = summary?.progress ?? null;
              const Icon = icons[Number(branch.no) - 1] ?? icons[index] ?? Layers;
              const selected = unit === branch.id;
              return (
                <li key={branch.id}>
                  <button type="button" aria-pressed={selected} onClick={() => onUnit(selected ? rootId : branch.id)}>
                    <span className="plan-branch-title">
                      <Icon size={22} strokeWidth={1.7} aria-hidden />{branch.label}<ArrowUpRight size={15} aria-hidden />
                    </span>
                    <span className="plan-branch-total">
                      <b className="num">{num(summary?.tasks.length ?? 0)}</b> ажил
                      <strong className="num" title={progress == null ? "Гүйцэтгэл оруулаагүй" : "Дундаж хэрэгжилт"}>{percent(progress)}</strong>
                    </span>
                    <Track value={progress} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <StaffList key={unit} staff={data.staff} scope={tree.get(unit)?.tasks ?? []} today={today}
          selected={employee} onSelect={onEmployee} />
        <div className="plan-task-view">{children}</div>
      </div>
    </div>
  );
}
