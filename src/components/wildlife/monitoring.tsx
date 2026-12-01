"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import type { SurveyId } from "./monitoring-surveys";

/* --------------------------------------------------------------------------
   МОНИТОРИНГ СУДАЛГААНЫ САН
   --------------------------------------------------------------------------

   ⚠⚠ ЭНЭ НЬ НЭГ САМБАР БИШ, ХЭД ХЭДЭН СУДАЛГААНЫ САН (хэрэглэгчийн
   шийдвэр, 2026-09-17: "Минжний судалгааг бас ийш нь нэмээд").

   Судалгаа бүр ӨӨРИЙН самбартай бөгөөд тэдгээр нь ижил БИШ:

     · Сонгинохайрхан уул — бүтцээ эх сурвалжаас уншдаг ерөнхий
       давхаргын самбар (200 цэг, дөрвөн задаргаа).
     · Минж — гурван давхаргыг нэг зурагт давхарлуулдаг ЗОРИУЛАЛТЫН
       самбар (2 олон өнцөгт + 424 км маршрут + 120 ажиглалт).

   ⚠ Тиймээс энэ сан нь давхаргын жагсаалт БИШ, САМБАРУУДЫН жагсаалт:
   минжний зориулалтын харагдацыг ерөнхий самбараар сольвол маршрут,
   талбайн хүрээ, судалгааны үе хоёулаа алдагдана (тэр самбарыг яг
   энэ шалтгаанаар 2026-09-16-нд тусад нь бичсэн).

   ⚠ СУДАЛГААГ СОНГОСНЫ ДАРАА давхарга нь ШУУД асна (`openAll`):
   сонголт нь энэ мөрөнд аль хэдийн хийгдсэн тул дотор нь дахин
   жагсаалт гаргах нь хоёр дахин товшилт шаардана.
-------------------------------------------------------------------------- */

const spinner = () => (
  <div className="flex h-full items-center justify-center rounded-xs border border-line bg-paper-2">
    <Loader2 size={16} className="animate-spin text-ink-3" />
  </div>
);

const SonginoDashboard = dynamic(
  () =>
    import("@/components/wildlife/songino-dashboard").then(
      (m) => m.SonginoDashboard,
    ),
  { ssr: false, loading: spinner },
);

const AnimalCallsDashboard = dynamic(
  () =>
    import("@/components/wildlife/animal-calls-dashboard").then(
      (m) => m.AnimalCallsDashboard,
    ),
  { ssr: false, loading: spinner },
);

const BeaverDashboard = dynamic(
  () =>
    import("@/components/wildlife/beaver-dashboard").then(
      (m) => m.BeaverDashboard,
    ),
  { ssr: false, loading: spinner },
);


/** Сонголт нь хажуугийн "Өгөгдлийн багц"-аас (`workspace.tsx`) */
export function MonitoringWorkspace({ survey }: { survey: SurveyId }) {
  return (
    /*
      ⚠ ҮНДЭС нь `h-full`, `flex-1` БИШ (2026-09-22, хэрэглэгч: "дэлгэцэнд нь
      тааруул"). Эцэг `.department-workspace-content` нь grid-ийн нүд,
      flex биш — тэнд `flex-1` ЮУ Ч ХИЙХГҮЙ, өндөр нь агуулгаараа
      хэмжигдэж, доторх самбарын `h-full` таарах зүйлгүй болж минжний
      самбар дэлгэцийн доод талыг хоосон үлдээдэг байв. Бусад бүх самбарын
      үндэс `h-full` — энэ сан тэдний оронд суудаг тул ижил байх ёстой.
    */
    <div className="flex h-full min-h-0 flex-col gap-2.5">

      {/*
        ⚠ `key` нь ЗААВАЛ: хоёр салаа нь өөр бүрэлдэхүүн ч React нь
        байрлалаараа тааруулдаг тул түлхүүргүй бол өмнөх судалгааны
        төлөв (шүүлтүүр, татагдсан бичлэг) үлдэж болзошгүй.
      */}
      <div className="flex min-h-0 flex-1 flex-col">
        {survey === "minj" ? (
          <BeaverDashboard key="minj" />
        ) : survey === "songino" ? (
          /* Өөрийн самбар (2026-10-23) — бусад амьтны цэс шиг NBAHH-ын
             хуудас хэлбэр ({@link SonginoDashboard}) */
          <SonginoDashboard key="songino" />
        ) : survey === "duudlaga" ? (
          <AnimalCallsDashboard key="duudlaga" />
        ) : (
          /*
            ЭХ СУРВАЛЖ ИРЭЭГҮЙ. Хоосон төлөв нь дизайны нэг хэсэг:
            `.hatch` зураастай, тасархай хүрээтэй блок — "хоосон" биш
            "хүлээгдэж буй".

            ⚠ Энд ямар ч үзүүлэлт, жишээ тоо ГАРАХГҮЙ: зохиомол дата
            бодит гэж эндүүрэгдэх эрсдэлтэй.
          */
          <div className="hatch flex h-full items-center justify-center rounded-xs border border-dashed border-line-2">
            <p className="px-6 text-center text-[12.5px] leading-snug text-ink-3">
              Мэдээлэл хүлээгдэж байна
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
