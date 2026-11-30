/**
 * ХЯНАЛТЫН ХУУДАС — порталын item ба засварлагчийн бүлэг (нэг удаа).
 *
 * Хэрэглэгч 2026-11-27: "edit daraad zasaj boldog bhaar" — засах эрх нь
 * портал админ ба хяналтын хэлтэс (`nbog_hh`).
 *
 *  1. `src/lib/checklists.json`-ийг `Application Configuration` item болгон
 *     байршуулна (байгаа бол алгасна — порталд хийсэн засварыг ДАРЖ БИЧИХГҮЙ).
 *  2. "Хяналтын хуудас засварлагч" бүлэг (shared update — `updateitemcontrol`)
 *     үүсгэж `nbog_hh`-г нэмнэ.
 *  3. Item-ийг байгууллагад (унших) ба бүлэгт (засах) хуваалцана — нийтэд БИШ.
 *  Хэвлэсэн ID-г `src/lib/checklist-store.ts`-ийн `CHECKLIST_ITEM`-д бичнэ.
 *
 * Ажиллуулах: PORTAL_TOKEN=… node scripts/setup-checklist-item.mjs [<item id>]
 * ⚠ Токенийг хэвлэхгүй, файлд бичихгүй.
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHARING = "https://environment.ub.gov.mn/gis/sharing/rest";
const TOKEN = process.env.PORTAL_TOKEN ?? "";
const GROUP = "Хяналтын хуудас засварлагч";
const EDITORS = ["nbog_hh"];

async function call(path, fields = {}) {
  const body = new URLSearchParams({ ...fields, f: "json", token: TOKEN });
  const res = await fetch(`${SHARING}${path}`, { method: "POST", body });
  const j = await res.json().catch(() => ({ error: { message: `HTTP ${res.status}` } }));
  if (j.error) throw new Error(`${path.split("/").pop()}: ${j.error.message ?? j.error.code}`);
  return j;
}

async function main() {
  if (!TOKEN) throw new Error("PORTAL_TOKEN хоосон байна");
  const self = await call("/community/self");
  if (self.role !== "org_admin") throw new Error("Портал админы токен шаардлагатай");
  const user = self.username;

  let id = process.argv[2] ?? "";
  if (!id) {
    const text = await readFile(join(ROOT, "src", "lib", "checklists.json"), "utf8");
    JSON.parse(text);
    const made = await call(`/content/users/${user}/addItem`, {
      type: "Application Configuration",
      title: "Environment_checklists",
      snippet: "Хяналтын хэлтсийн хяналтын хуудас (асуулт, батлагдсан оноо) — платформд засварлагдана",
      tags: "Environment,data,hyanalt",
      text,
    });
    id = made.id;
    console.log(`Item үүсгэв: ${id}`);
  } else {
    console.log(`Item байгаа: ${id} (агуулгыг хөндөхгүй)`);
  }

  const found = await call("/community/groups", { q: `title:"${GROUP}" AND owner:${user}`, num: "10" });
  let gid = found.results?.find((g) => g.title === GROUP)?.id;
  if (!gid) {
    const g = await call("/community/createGroup", {
      title: GROUP,
      description: "Хяналтын хуудсыг платформ дээр засах эрх (item-ийг shared update-ээр)",
      access: "private",
      isInvitationOnly: "true",
      capabilities: "updateitemcontrol",
      sortField: "title",
      sortOrder: "asc",
    });
    gid = g.group.id;
    console.log(`Бүлэг үүсгэв: ${gid}`);
  } else {
    console.log(`Бүлэг байгаа: ${gid}`);
  }

  const added = await call(`/community/groups/${gid}/addUsers`, { users: EDITORS.join(",") });
  if (added.notAdded?.length) console.log(`Нэмэгдээгүй: ${added.notAdded.join(", ")}`);
  else console.log(`Засварлагч: ${EDITORS.join(", ")}`);

  await call(`/content/users/${user}/items/${id}/share`, { org: "true", everyone: "false", groups: gid });
  console.log(`Хуваалцав: байгууллага (унших), "${GROUP}" (засах)`);
  console.log(`→ src/lib/checklist-store.ts: CHECKLIST_ITEM = "${id}"`);
}

main().catch((e) => {
  console.error(String(e.message ?? e).replace(/token=[^&\s]+/g, "token=***"));
  process.exitCode = 1;
});
