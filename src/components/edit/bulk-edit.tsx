"use client";

import * as React from "react";
import { Check, Loader2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Field } from "./data-editor";

/*
  ОЛНООР ЗАСАХ (хэрэглэгч 2026-12-09: "Нэг дор хэд хэдэн бүртгэл засах … hiij bolno").
  Хүснэгтээс чагтласан бүртгэлүүдэд СОНГОСОН талбаруудад НЭГ утга бичнэ: талбар бүрийн
  өмнө "өөрчлөх" чагт — чагтлаагүй талбар хөндөгдөхгүй (хоосон утга = хоосон болгоно, "хэвээр"
  биш — тиймээс чагт заавал). Хадгалахын өмнө "N бүртгэлийн M талбар өөрчлөгдөнө" баталгаажуулалт.
  Геометр, байршил олноор засагдахгүй. Хадгалалт, лог нь эцэг (`DataEditor`) дээр.
*/
export function BulkEdit({
  fields,
  count,
  parse,
  busy,
  onSave,
  onClose,
}: {
  fields: Field[];
  count: number;
  parse: (f: Field, s: string) => { value: unknown; error?: string };
  busy: boolean;
  onSave: (attrs: Record<string, unknown>, shown: Record<string, string>) => Promise<void>;
  onClose: () => void;
}) {
  const [on, setOn] = React.useState<Set<string>>(() => new Set());
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirm, setConfirm] = React.useState(false);

  const toggle = (name: string) =>
    setOn((s) => {
      const n = new Set(s);
      if (n.has(name)) n.delete(name);
      else n.add(name);
      return n;
    });

  const submit = async () => {
    const attrs: Record<string, unknown> = {};
    const shown: Record<string, string> = {};
    const errs: Record<string, string> = {};
    for (const f of fields) {
      if (!on.has(f.name)) continue;
      const { value, error } = parse(f, values[f.name] ?? "");
      if (error) errs[f.name] = error;
      else {
        attrs[f.name] = value;
        shown[f.name] = values[f.name] ?? "";
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      setConfirm(false);
      return;
    }
    if (!confirm) {
      setConfirm(true);
      return;
    }
    await onSave(attrs, shown);
  };

  return (
    <>
      <header className="pe-form-head">
        <span className="dataset-eyebrow">ОЛНООР ЗАСАХ</span>
        <h3 className="truncate">{count} бүртгэл</h3>
        <p className="pe-last">Чагтласан талбар бүрд нэг утга бичигдэнэ; чагтлаагүй талбар хөндөгдөхгүй.</p>
      </header>
      <fieldset className="pe-form-scroll" disabled={busy}>
        <div className="pe-fields">
          {fields.map((f) => {
            const active = on.has(f.name);
            return (
              <label key={f.name} className={cn("pe-field pe-bulk-field", f.wide && "is-wide", !active && "is-off", errors[f.name] && "is-bad")}>
                <span>
                  <input type="checkbox" checked={active} onChange={() => toggle(f.name)} aria-label={`${f.label} — өөрчлөх`} />
                  {f.label}
                </span>
                {f.kind === "select" ? (
                  <select value={values[f.name] ?? ""} disabled={!active} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}>
                    <option value="">—</option>
                    {f.options?.map((o) => (
                      <option key={String(o.code)} value={String(o.code)}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={f.kind === "date" ? "date" : "text"}
                    inputMode={f.kind === "number" ? "decimal" : f.kind === "integer" ? "numeric" : undefined}
                    className={cn(f.kind !== "string" && "num")}
                    value={values[f.name] ?? ""}
                    maxLength={f.kind === "string" ? f.length : undefined}
                    disabled={!active}
                    onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                    aria-invalid={Boolean(errors[f.name])}
                  />
                )}
                {errors[f.name] && <em className="pe-err">{errors[f.name]}</em>}
              </label>
            );
          })}
        </div>
      </fieldset>
      <footer className="pe-form-foot">
        {confirm ? (
          <div className="pe-warn" role="alertdialog" aria-label="Олноор засах сануулга">
            <p>
              <TriangleAlert size={15} />
              <span>
                <strong>
                  {count} бүртгэлийн {on.size} талбар өөрчлөгдөнө.
                </strong>{" "}
                Хадгалсны дараа өмнөх утгууд солигдоно.
              </span>
            </p>
            <div className="pe-actions">
              <button type="button" className="pe-ghost" onClick={() => setConfirm(false)}>
                Үгүй
              </button>
              <button type="button" className="pe-primary" disabled={busy} onClick={() => void submit()}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Хадгалах
              </button>
            </div>
          </div>
        ) : (
          <div className="pe-actions">
            <button type="button" className="pe-ghost" onClick={onClose}>
              Цуцлах
            </button>
            <button type="button" className="pe-primary" disabled={busy || on.size === 0} onClick={() => void submit()}>
              <Check size={14} /> Хадгалах
            </button>
          </div>
        )}
      </footer>
    </>
  );
}
