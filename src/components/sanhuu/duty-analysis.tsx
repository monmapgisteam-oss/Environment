"use client";

import * as React from "react";
import {
  ArrowLeft, ArrowRight, ArrowRightLeft, BookOpen, CheckCheck,
  ChevronDown, ChevronLeft, ChevronRight, CircleDashed, CircleCheckBig,
  Copy, Database, FileMinus, FileText, Funnel, Info, Lightbulb, Link2, List, ListChecks,
  Loader2, RotateCcw, Search, SearchCheck, TriangleAlert, Users, X,
} from "lucide-react";
import { fetchPlan, type PlanData, type Task } from "@/lib/sanhuu";
import {
  DUTY_STATUSES, EMPTY_DUTY_FILTERS, dutyReviewChanged, fetchDutyAnalysis,
  filterDutyFindings, findingPeople, type DutyAnalysis, type DutyFilters, type DutyFinding, type DutySource, type DutyStatus,
} from "@/lib/sanhuu-duty-analysis";

type View = "issues" | "aligned" | "sources";
const ISSUE_STATUSES: DutyStatus[] = ["gap", "partial", "overlap", "review"];
const ALIGNED_STATUSES: DutyStatus[] = ["matched", "linked"];
const LABELS = Object.fromEntries(DUTY_STATUSES.map(({ id, label }) => [id, label]));
const EXPLANATIONS: Record<DutyStatus, string> = {
  overlap: "Хариуцагч болон гүйцэтгэх чиг үүргийн заагийг тодорхой болгох шаардлагатай.",
  gap: "Эх баримтад заасан чиг үүрэг системд тодорхой тусгагдаагүй байна. Энэхүү дүгнэлт нь ажлын гүйцэтгэлийг үнэлээгүй болно.",
  partial: "Ажил бүртгэгдсэн боловч агуулга, хугацаа эсвэл шалгуур үзүүлэлт бүрэн тусгагдаагүй, эсхүл эх баримттай зөрүүтэй байна.",
  review: "Эх баримтын хүчинтэй хувилбар, хариуцагч эсвэл харьяаллыг нягтлан баталгаажуулах шаардлагатай.",
  linked: "Холбогдох албан хаагчдын гүйцэтгэх, хянах, дэмжлэг үзүүлэх чиг үүрэг харилцан уялдаатай байна.",
  matched: "Тулгалтад хамруулсан ажлын агуулга эх баримтын холбогдох заалттай нийцэж байна.",
};
function isIssue(f: DutyFinding) { return ISSUE_STATUSES.includes(f.status); }
const STATUS_ICONS = {
  gap: FileMinus, partial: CircleDashed, overlap: Copy, review: SearchCheck, matched: CircleCheckBig, linked: Link2,
};

export function DutyAnalysisDashboard({ menu }: { menu: React.ReactNode }) {
  const [result, setResult] = React.useState<{ review: DutyAnalysis; plan: PlanData } | null>(null);
  const [error, setError] = React.useState("");
  const [attempt, retry] = React.useReducer((v: number) => v + 1, 0);
  React.useEffect(() => {
    const ac = new AbortController();
    Promise.all([fetchDutyAnalysis(ac.signal), fetchPlan(ac.signal)])
      .then(([review, plan]) => { if (!ac.signal.aborted) setResult({ review, plan }); })
      .catch((e: Error) => { if (!ac.signal.aborted) setError(e.message); });
    return () => ac.abort();
  }, [attempt]);
  if (error || !result) return (
    <div className="duty-analysis">
      {menu}
      {error ? (
        <div className="duty-load-state" role="alert">
          <FileText size={24} /><h2>Шинжилгээний мэдээллийг ачаалах боломжгүй байна</h2><p>{error}</p>
          <button type="button" onClick={() => { setError(""); retry(); }}><RotateCcw size={14} />Дахин оролдох</button>
        </div>
      ) : (
        <div className="sanhuu-loading" role="status"><Loader2 size={16} className="animate-spin" />Шинжилгээний мэдээллийг ачаалж байна…</div>
      )}
    </div>
  );
  return <Review menu={menu} review={result.review} plan={result.plan} />;
}

function PageNav({ start, size, total, onPage }: {
  start: number; size: number; total: number; onPage: (index: number) => void;
}) {
  if (total <= size) return null;
  const end = Math.min(start + size, total);
  return (
    <footer className="duty-nav duty-pages">
      <button type="button" aria-label="Өмнөх хуудас" disabled={start === 0} onClick={() => onPage(start - size)}><ChevronLeft size={15} /></button>
      <span className="num" aria-live="polite">{start + 1}–{end} / {total}</span>
      <button type="button" aria-label="Дараах хуудас" disabled={end === total} onClick={() => onPage(end)}><ChevronRight size={15} /></button>
    </footer>
  );
}

function Review({ review, plan, menu }: { review: DutyAnalysis; plan: PlanData; menu: React.ReactNode }) {
  const [filters, setFilters] = React.useState<DutyFilters>(EMPTY_DUTY_FILTERS);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [view, setView] = React.useState<View>("issues");
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [sourceIndex, setSourceIndex] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(4);
  const rootRef = React.useRef<HTMLElement>(null);
  const introRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLOListElement>(null);
  const detailRef = React.useRef<HTMLElement>(null);
  const filterId = React.useId();
  const stale = React.useMemo(() => dutyReviewChanged(review, plan), [review, plan]);
  const searched = React.useMemo(() => filterDutyFindings(review, plan.tasks, { ...filters, status: "all" }), [review, plan.tasks, filters]);
  const group = searched.filter((f) => view === "aligned" ? !isIssue(f) : isIssue(f));
  const list = group.filter((f) => filters.status === "all" || f.status === filters.status);
  const currentIndex = Math.max(0, list.findIndex((f) => f.id === selected));
  const current = list[currentIndex];
  const pageIndex = view === "sources" ? sourceIndex : currentIndex;
  const start = Math.floor(pageIndex / pageSize) * pageSize;
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const bounds = root.getBoundingClientRect();
      const sources = view === "sources";
      const top = sources ? introRef.current?.getBoundingClientRect().bottom : listRef.current?.getBoundingClientRect().top;
      if (top == null) return;
      // Reserve the footer and panel padding. Expanded details must not change the page size.
      const available = bounds.bottom - top - (sources ? 36 : 8);
      const rowHeight = sources ? (bounds.width < 1100 ? 160 : 138) : (bounds.width < 1100 ? 88 : 76);
      const total = sources ? review.sources.length : list.length;
      const footer = total * rowHeight > available ? 40 : 0;
      const mobile = window.matchMedia("(max-width: 850px)").matches;
      setPageSize(mobile ? (sources ? 2 : 3) : Math.max(1, Math.floor((available - footer) / rowHeight)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [view, filterOpen, list.length, review.sources.length]);
  const sourceMap = React.useMemo(() => new Map(review.sources.map((s) => [s.id, s])), [review.sources]);
  const people = React.useMemo(() => [...new Set(review.findings.flatMap((f) => findingPeople(f, plan.tasks)))].sort((a, b) => a.localeCompare(b, "mn")), [review, plan.tasks]);
  const filtered = filters.status !== "all" || filters.person || filters.source || filters.query;
  const issueCount = review.findings.filter(isIssue).length;
  const tabs = [
    { id: "issues", label: "Залруулах, тодруулах", icon: ListChecks, count: issueCount },
    { id: "aligned", label: "Нийцэл, уялдаа", icon: CheckCheck, count: review.findings.length - issueCount },
    { id: "sources", label: "Эх баримт", icon: BookOpen, count: review.sources.length },
  ] as const;

  function patch(value: Partial<DutyFilters>) {
    setFilters((f) => ({ ...f, ...value }));
    setSelected(null);
  }
  function changeView(next: View, source = "") {
    setView(next);
    setSourceIndex(0);
    setFilterOpen(!!source);
    patch({ ...EMPTY_DUTY_FILTERS, source });
  }
  function selectFinding(index: number, fromList = false) {
    setSelected(list[index].id);
    if (fromList && window.matchMedia("(max-width: 850px)").matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start" }));
    }
  }

  return (
    <section ref={rootRef} className="duty-analysis" aria-label="Чиг үүргийн шинжилгээ">
      <header className="sanhuu-header duty-header">
        {menu}
        <div className="duty-views" role="group" aria-label="Шинжилгээний харагдац">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button type="button" key={id} data-view={id} aria-pressed={view === id} onClick={() => changeView(id)}>
              <Icon size={16} aria-hidden /><span>{label}</span><b className="num">{count}</b>
            </button>
          ))}
        </div>
      </header>
      {stale && (
        <div className="duty-stale" role="alert">
          <Info size={16} />
          <div>
            <strong>Системийн мэдээлэл өөрчлөгдсөн тул тулгалтыг шинэчлэх шаардлагатай.</strong>
            <p>Дүгнэлтийг {review.reviewedAt}-ны өдрийн мэдээлэлд үндэслэн боловсруулсан. Холбогдох ажлын хэсэгт системийн одоогийн мэдээллийг харуулав.</p>
          </div>
        </div>
      )}
      {view === "sources" ? (
        <div className="duty-sources">
          <div className="duty-source-intro" ref={introRef}>
            <h2>Шинжилгээнд ашигласан эх баримт</h2>
            <p>{review.sourceFolder} · {review.reviewedAt}</p>
          </div>
          {review.sources.slice(start, start + pageSize).map((s) => {
            const related = review.findings.filter((f) => f.evidence.some((e) => e.source === s.id));
            const issues = related.filter(isIssue).length;
            return (
              <article className="duty-source" key={s.id}>
                <FileText size={20} aria-hidden />
                <div>
                  <span className="duty-source-kind">{s.kind}</span>
                  <h3>{s.title}</h3><p className="duty-source-file">{s.file}</p>
                  <p><b>Тулгалтад хамруулсан хэсэг</b> · {s.reviewed}</p><p>{s.note}</p>
                </div>
                <div className="duty-source-actions">
                  {(["issues", "aligned"] as const).map((target) => {
                    const count = target === "issues" ? issues : related.length - issues;
                    return (
                      <button type="button" key={target} disabled={!count} onClick={() => changeView(target, s.id)}>
                        {target === "issues" ? "Залруулах, тодруулах" : "Нийцэл, уялдаа"}
                        <span className="num">{count}</span><ArrowRight size={14} />
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
          <PageNav start={start} size={pageSize} total={review.sources.length} onPage={setSourceIndex} />
        </div>
      ) : (
        <>
          <div className="duty-status-filters" role="group" aria-label="Шинжилгээний ангиллаар шүүх">
            {(view === "issues" ? ISSUE_STATUSES : ALIGNED_STATUSES).map((id) => {
              const Icon = STATUS_ICONS[id];
              const active = filters.status === id;
              return (
                <button type="button" key={id} data-status={id} aria-pressed={active}
                  title={EXPLANATIONS[id]} onClick={() => patch({ status: active ? "all" : id })}>
                  <span><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
                  {LABELS[id]}<b className="num">{group.filter((f) => f.status === id).length}</b>
                </button>
              );
            })}
          </div>
          <div className="duty-panels">
            <section className="duty-list" aria-label="Тулгалтын үр дүн">
              <header className="duty-panel-title">
                <h2><List size={17} aria-hidden />{view === "issues" ? "Илэрсэн асуудал" : "Нийцэл, уялдаа"}
                  <span className="num" aria-live="polite">{list.length}</span>
                </h2>
                {filtered && <button type="button" className="duty-reset" onClick={() => patch(EMPTY_DUTY_FILTERS)}>
                  Шүүлт цэвэрлэх <X size={13} />
                </button>}
              </header>
              <div className="duty-filters">
                <label className="duty-search">
                  <Search size={15} aria-hidden />
                  <input type="search" aria-label="Шинжилгээнээс хайх" placeholder={view === "issues" ? "Асуудал хайх…" : "Тулгалт хайх…"}
                    value={filters.query} onChange={(e) => patch({ query: e.target.value })} />
                </label>
                <button type="button" aria-label="Шүүлтүүр" title="Шүүлтүүр" aria-controls={filterId} aria-expanded={filterOpen}
                  data-filtered={!!(filters.source || filters.person)} onClick={() => setFilterOpen(!filterOpen)}>
                  <Funnel size={16} />
                </button>
              </div>
              <div id={filterId} className="duty-advanced" hidden={!filterOpen}>
                <select aria-label="Холбогдох ажилтнаар шүүх" value={filters.person} onChange={(e) => patch({ person: e.target.value })}>
                  <option value="">Бүх ажилтан</option>
                  {people.map((p) => <option key={p}>{p}</option>)}
                </select>
                <select aria-label="Эх баримтаар шүүх" value={filters.source} onChange={(e) => patch({ source: e.target.value })}>
                  <option value="">Бүх эх баримт</option>
                  {review.sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </div>
              <ol ref={listRef} start={start + 1}>
                {list.slice(start, start + pageSize).map((f, i) => (
                  <li key={f.id}>
                    <button type="button" data-finding={f.id} data-status={f.status} className="duty-row"
                      aria-pressed={current?.id === f.id} onClick={() => selectFinding(start + i, true)}>
                      <span className="duty-dot" title={LABELS[f.status]}><span className="sr-only">{LABELS[f.status]}</span></span>
                      <span><strong>{f.title}</strong><small>{f.area}</small></span>
                      <ChevronRight size={15} aria-hidden />
                    </button>
                  </li>
                ))}
              </ol>
              <PageNav start={start} size={pageSize} total={list.length} onPage={selectFinding} />
            </section>
            {current ? (
              <section className="duty-detail" ref={detailRef} aria-labelledby="duty-detail-title">
                <header className="duty-panel-title">
                  <h2><ArrowRightLeft size={17} aria-hidden />Харьцуулсан шинжилгээ</h2>
                  <span className="duty-status" data-status={current.status} title={EXPLANATIONS[current.status]}>
                    <span className="duty-dot" />{LABELS[current.status]}
                  </span>
                </header>
                <div className="duty-detail-body" key={current.id}>
                  <FindingDetail finding={current} sourceMap={sourceMap} tasks={plan.tasks} />
                </div>
                <footer className="duty-nav">
                  <button className="duty-back" type="button" onClick={() => {
                    listRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
                    listRef.current?.closest(".duty-list")?.scrollIntoView({ block: "start" });
                  }}><ArrowLeft size={14} />Жагсаалт руу буцах</button>
                  <button type="button" aria-label="Өмнөх тулгалт" disabled={!currentIndex} onClick={() => selectFinding(currentIndex - 1)}><ChevronLeft size={15} /></button>
                  <span className="num">{currentIndex + 1} / {list.length}</span>
                  <button type="button" aria-label="Дараах тулгалт" disabled={currentIndex === list.length - 1} onClick={() => selectFinding(currentIndex + 1)}><ChevronRight size={15} /></button>
                </footer>
              </section>
            ) : (
              <div className="duty-empty" role="status">
                <Search size={24} /><h2>Шүүлтийн нөхцөлд тохирох үр дүн олдсонгүй</h2>
                <button type="button" onClick={() => patch(EMPTY_DUTY_FILTERS)}>Шүүлт цэвэрлэх</button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function FindingDetail({ finding, sourceMap, tasks }: {
  finding: DutyFinding;
  sourceMap: Map<string, DutySource>;
  tasks: Task[];
}) {
  const issue = isIssue(finding);
  const sources = [...new Set(finding.evidence.map((e) => e.source))];
  return (
    <>
      <h3 id="duty-detail-title" aria-live="polite">{finding.title}</h3>
      <div className="duty-people">
        <Users size={16} aria-hidden />
        {finding.people.length ? finding.people.map((name) => (
          <span key={name}><b aria-hidden>{name[0]}</b>{name}</span>
        )) : "Хэлтсийн түвшинд"}
      </div>
      <div className="duty-comparison">
        <section className="duty-compare-side">
          <h4><FileText size={16} aria-hidden />Эх баримтын агуулга<span className="num">{finding.evidence.length}</span></h4>
          {finding.evidence.map((e, index) => (
            <details className="duty-evidence" key={index}>
              <summary><span>{e.text}</span><ChevronDown size={14} /></summary>
              <p>{sourceMap.get(e.source)?.title ?? e.source} · {e.ref}</p>
            </details>
          ))}
        </section>
        <section className="duty-compare-side">
          <h4><Database size={16} aria-hidden />Системд бүртгэсэн ажил<span className="num">{finding.tasks.length}</span></h4>
          <TaskMatches finding={finding} tasks={tasks} />
        </section>
      </div>
      <section className={issue ? "duty-observation" : "duty-observation is-aligned"}>
        <h4>{issue ? <TriangleAlert size={18} /> : <CheckCheck size={18} />}{issue ? "Илэрсэн зөрүү" : "Тулгалтын дүгнэлт"}</h4>
        <p>{finding.observation}</p>
      </section>
      <section className="duty-action">
        <h4><Lightbulb size={18} />Санал, зөвлөмж</h4>
        <p>{finding.action}</p>
      </section>
      <details className="duty-related">
        <summary><BookOpen size={16} />Эх баримт үзэх<ChevronRight size={15} /></summary>
        {sources.map((id) => {
          const source = sourceMap.get(id);
          return (
            <article key={id}>
              <strong>{source?.title ?? id}</strong>
              <p>{finding.evidence.filter((e) => e.source === id).map((e) => e.ref).join(" · ")}</p>
              <p className="duty-source-file">{source?.file}</p>
              {source?.note && <p>{source.note}</p>}
            </article>
          );
        })}
      </details>
    </>
  );
}

// Зөвхөн нэг ажилтны тасралтгүй дараалсан дугаарыг нэгтгэнэ.
function TaskMatches({ finding, tasks }: { finding: DutyFinding; tasks: Task[] }) {
  if (!finding.tasks.length) {
    return <p className="duty-no-task">Энэхүү тулгалт нь баримтын бүрдэл, хамрах хүрээнд хамаарах тул тодорхой ажлын дугаартай холбоогүй болно.</p>;
  }
  const byNo = new Map(tasks.map((task) => [task.no, task]));
  const ranges: { first: number; last: number; staff: string; rows: Task[] }[] = [];
  for (const no of [...finding.tasks].sort((a, b) => a - b)) {
    const task = byNo.get(no);
    const previous = ranges.at(-1);
    if (task?.staff && previous && previous.staff === task.staff && previous.last + 1 === no) {
      previous.last = no;
      previous.rows.push(task);
    } else {
      ranges.push({ first: no, last: no, staff: task?.staff || "", rows: task ? [task] : [] });
    }
  }
  return ranges.map(({ first, last, staff, rows }) => rows.length === 0 ? (
    <p key={first} className="duty-no-task">№{first} · Одоогийн бүртгэлд байхгүй</p>
  ) : (
    <details key={first} className="duty-task-group">
      <summary>
        <b className="num">№{first}{last !== first && `–${last}`}</b>
        {staff || "Хэлтсийн түвшинд"}
        <ChevronDown size={14} />
      </summary>
      {rows.map((t) => (
        <article key={t.no} className="duty-task">
          <p><b className="num">№{t.no}</b> {t.text}</p>
          <details>
            <summary>Хугацаа, шалгуур үзүүлэлт <ChevronDown size={12} /></summary>
            <dl>
              <div><dt>Хугацаа</dt><dd className="num">{t.start || "—"} → {t.end || "—"}</dd></div>
              <div><dt>Шалгуур</dt><dd>{t.measure || "Бүртгэгдээгүй"}</dd></div>
              <div><dt>Зорилт</dt><dd className="num">{t.target ?? "Бүртгэгдээгүй"}</dd></div>
            </dl>
          </details>
        </article>
      ))}
    </details>
  ));
}
