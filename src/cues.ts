import grammar from "../backend/cues.json";
export const { pauseMin, pauseMax, speedMin, speedMax } = grammar;
const token = new RegExp(grammar.token, "gu");
const reserved = new RegExp(grammar.reserved, "iu"),
  pause = new RegExp(grammar.pause, "iu"),
  rate = new RegExp(grammar.speed, "iu"),
  reset = new RegExp(grammar.reset, "iu");
export type Kind = "pause" | "speed" | "reset";
export type Cue = {
  kind: Kind;
  start: number;
  end: number;
  value: number;
  invalid: boolean;
};
export function findCues(text: string) {
  const cues: Cue[] = [];
  for (const m of text.matchAll(token)) {
    const tag = (m[1] || m[2] || "").trim();
    if (!reserved.test(tag)) continue;
    const a = pause.exec(tag),
      b = rate.exec(tag);
    const kind: Kind = reset.test(tag)
      ? "reset"
      : b || tag.startsWith("语速")
        ? "speed"
        : "pause";
    const value = a
      ? Number(a[1]) / (/^(ms|毫秒)$/i.test(a[2]) ? 1000 : 1)
      : b
        ? Number(b[1])
        : 0;
    const invalid =
      kind === "pause"
        ? value < pauseMin ||
          value > pauseMax ||
          Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6
        : kind === "speed" && (value < speedMin || value > speedMax);
    cues.push({
      kind,
      start: m.index,
      end: m.index + m[0].length,
      value,
      invalid,
    });
  }
  return cues;
}
export const marked = (text: string) =>
  /[【\[]\s*(?:停顿|语速|恢复默认|恢复语速)/.test(text) ||
  !!findCues(text).length;
export function spoken(text: string) {
  return text
    .replace(token, (raw, a, b) =>
      reserved.test((a || b || "").trim()) ? "" : raw,
    )
    .trim();
}
export function labelOf(kind: Kind, value: number) {
  return kind === "reset"
    ? "【恢复默认】"
    : kind === "pause"
      ? "【停顿" + value + "秒】"
      : "【语速" + value + "】";
}
// Keep the prior absolute speed after changing a selection inside another speed range.
export function replacement(
  text: string,
  from: number,
  to: number,
  kind: Kind,
  value: number,
) {
  const prefix = labelOf(kind, value);
  if (kind !== "speed" || from === to) return prefix;
  const previous = findCues(text.slice(0, from))
    .filter((c) => !c.invalid && c.kind !== "pause")
    .at(-1);
  const inner = text
    .slice(from, to)
    .replace(token, (raw, a, b) =>
      /^(语速|恢复默认|恢复语速)/.test((a || b || "").trim()) ? "" : raw,
    );
  return (
    prefix +
    inner +
    (previous?.kind === "speed"
      ? labelOf("speed", previous.value)
      : labelOf("reset", 0))
  );
}
