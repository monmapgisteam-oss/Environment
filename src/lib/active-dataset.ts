"use client";

import * as React from "react";

/*
  ИДЭВХТЭЙ ӨГӨГДЛИЙН БАГЦ — хэлтсийн ажлын талбарын хажуугийн "Өгөгдлийн
  багц" (`SourceTabs`) одоо аль хэсэг (`scope`), аль цэс (`tab`) сонгосныг
  зарлана. Газрын зураг (`WellsMap`) түүгээр "Хэлтсийн давхарга" товчны
  жагсаалтыг угсарна: самбар бүрд дамжуулах шаардлагагүй, бүх хэлтэст
  өөрөө ажиллана (хэрэглэгч 2026-12-01: "busad buh heltsuud deer layer
  dawhraldag eniigee hiigeerei").

  ⚠ Жагсаалт ба зураг нь React-ын хөрш (эцэг-хүүхэд биш) тул контекст биш
  модулийн жижиг дэлгүүр (`useSyncExternalStore`).
*/

export type ActiveDataset = { scope: string; tab: string } | null;

let current: ActiveDataset = null;
const listeners = new Set<() => void>();

export function setActiveDataset(next: ActiveDataset) {
  if (current?.scope === next?.scope && current?.tab === next?.tab) return;
  current = next;
  for (const l of listeners) l();
}

export function useActiveDataset(): ActiveDataset {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}
