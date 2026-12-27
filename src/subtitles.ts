import { spoken } from "./cues";

export type SubtitleEntry = {
  start: number;
  end: number;
  text: string;
};

export function formatSrtTime(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(clamped * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return (
    String(h).padStart(2, "0") +
    ":" +
    String(m).padStart(2, "0") +
    ":" +
    String(s).padStart(2, "0") +
    "," +
    String(ms).padStart(3, "0")
  );
}

export function renderSrt(entries: SubtitleEntry[]): string {
  const valid = entries.filter((e) => e.text.trim() && e.end > e.start);
  return valid
    .map(
      (e, idx) =>
        `${idx + 1}\n${formatSrtTime(e.start)} --> ${formatSrtTime(e.end)}\n${e.text.trim()}\n`,
    )
    .join("\n");
}

function splitSentences(cleanText: string): string[] {
  const raw =
    cleanText.match(/[^。！？!?；;\r\n]+[。！？!?；;]?/g) || [cleanText];
  return raw.map((s) => s.trim()).filter(Boolean);
}

export function entriesForSingleWork(
  work: any,
  offsetSec = 0,
): SubtitleEntry[] {
  const dur = Math.max(0.05, Number(work?.duration) || 0);
  const timing = work?.timing;
  if (
    timing?.rate > 0 &&
    Array.isArray(timing.parts) &&
    timing.parts.length > 0 &&
    timing.parts.every((p: any) => typeof p.text === "string" && p.text.trim())
  ) {
    return timing.parts.map((p: any) => {
      const st = offsetSec + p.start / timing.rate;
      const en = offsetSec + (p.start + p.frames) / timing.rate;
      return {
        start: st,
        end: Math.max(st + 0.04, en),
        text: spoken(p.text),
      };
    });
  }

  const clean = spoken(work?.text || work?.name || "");
  if (!clean) return [];
  const sentences = splitSentences(clean);
  if (sentences.length <= 1) {
    return [{ start: offsetSec, end: offsetSec + dur, text: clean }];
  }
  const weights = sentences.map((s) =>
    Math.max(1, s.replace(/[\s\p{P}]/gu, "").length),
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = offsetSec;
  return sentences.map((s, idx) => {
    const share =
      idx === sentences.length - 1
        ? offsetSec + dur - cursor
        : (dur * weights[idx]) / totalWeight;
    const st = cursor;
    const en = st + Math.max(0.04, share);
    cursor = en;
    return { start: st, end: en, text: s };
  });
}

export function buildExportSrt(
  items: any[],
  opts: { gap?: number; timeline?: boolean; merge?: boolean } = {},
): string {
  if (!Array.isArray(items) || !items.length) return "";
  if (items.length === 1 && !items[0]?.times) {
    return renderSrt(entriesForSingleWork(items[0], 0));
  }
  const gap = Math.max(0, Number(opts.gap) || 0);
  const useTimeline = !!opts.timeline && items.every((x) => Array.isArray(x?.times));
  const entries: SubtitleEntry[] = [];
  let cursor = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const dur = Math.max(0.05, Number(item?.duration) || 0);
    if (useTimeline) {
      const [st, en] = item.times;
      const clean = spoken(item.text || item.name || "");
      if (clean) {
        entries.push({
          start: Number(st) || 0,
          end: Math.max((Number(st) || 0) + 0.04, Number(en) || dur),
          text: clean,
        });
      }
      cursor = Math.max(cursor, Number(en) || cursor + dur);
    } else {
      const sub = entriesForSingleWork(item, cursor);
      if (sub.length) {
        entries.push(...sub);
      }
      cursor += dur + (i < items.length - 1 ? gap : 0);
    }
  }
  return renderSrt(entries);
}
