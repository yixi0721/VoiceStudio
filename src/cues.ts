import grammar from "../backend/cues.json";
export const { pauseMin, pauseMax, speedMin, speedMax } = grammar;
const token = new RegExp(grammar.token, "gu");
const reserved = new RegExp(grammar.reserved, "iu"),
  pause = new RegExp(grammar.pause, "iu"),
  rate = new RegExp(grammar.speed, "iu"),
  reset = new RegExp(grammar.reset, "iu"),
  emotion = new RegExp(grammar.emotion, "iu"),
  emotionReset = new RegExp(grammar.emotionReset, "iu");
export type Kind = "pause" | "speed" | "reset" | "emotion" | "emotionReset";
export type Cue = {
  kind: Kind;
  start: number;
  end: number;
  value: number;
  label?: string;
  invalid: boolean;
};
export function findCues(text: string) {
  const cues: Cue[] = [];
  for (const m of text.matchAll(token)) {
    const tag = (m[1] || m[2] || "").trim();
    if (!reserved.test(tag)) continue;
    const a = pause.exec(tag),
      b = rate.exec(tag),
      em = emotion.exec(tag);
    const kind: Kind = reset.test(tag)
      ? "reset"
      : emotionReset.test(tag)
        ? "emotionReset"
        : em || /^(情绪|语气|emotion)/i.test(tag)
          ? "emotion"
          : b || tag.startsWith("语速")
            ? "speed"
            : "pause";
    const value = a
      ? Number(a[1]) / (/^(ms|毫秒)$/i.test(a[2]) ? 1000 : 1)
      : b
        ? Number(b[1])
        : 0;
    const label = em ? em[1].trim() : "";
    const invalid =
      kind === "pause"
        ? value < pauseMin ||
          value > pauseMax ||
          Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6
        : kind === "speed"
          ? value < speedMin || value > speedMax
          : kind === "emotion" && !label;
    cues.push({
      kind,
      start: m.index!,
      end: m.index! + m[0].length,
      value,
      label,
      invalid,
    });
  }
  return cues;
}
export const marked = (text: string) =>
  /[【\[]\s*(?:停顿|语速|恢复默认|恢复语速|默认情绪|恢复情绪|(?:情绪|语气|emotion)\s*[:：])/i.test(
    text,
  ) || !!findCues(text).length;
export function spoken(text: string) {
  return text
    .replace(token, (raw, a, b) =>
      reserved.test((a || b || "").trim()) ? "" : raw,
    )
    .trim();
}
export function labelOf(kind: Kind, value: number, label = "") {
  return kind === "reset"
    ? "【恢复默认】"
    : kind === "emotionReset"
      ? "【默认情绪】"
      : kind === "emotion"
        ? "【情绪:" + label + "】"
        : kind === "pause"
          ? "【停顿" + value + "秒】"
          : "【语速" + value + "】";
}
// Keep the prior absolute speed or emotion after changing a selection inside another range.
export function replacement(
  text: string,
  from: number,
  to: number,
  kind: Kind,
  value: number,
  label = "",
) {
  const prefix = labelOf(kind, value, label);
  if ((kind !== "speed" && kind !== "emotion") || from === to) return prefix;
  if (kind === "emotion") {
    const prevEmo = findCues(text.slice(0, from))
      .filter(
        (c) =>
          !c.invalid && (c.kind === "emotion" || c.kind === "emotionReset"),
      )
      .at(-1);
    const inner = text
      .slice(from, to)
      .replace(token, (raw, a, b) =>
        /^(情绪|语气|emotion|默认情绪|恢复情绪)/i.test((a || b || "").trim())
          ? ""
          : raw,
      );
    return (
      prefix +
      inner +
      (prevEmo?.kind === "emotion" && prevEmo.label
        ? labelOf("emotion", 0, prevEmo.label)
        : labelOf("emotionReset", 0))
    );
  }
  const previous = findCues(text.slice(0, from))
    .filter((c) => !c.invalid && c.kind !== "pause" && c.kind !== "emotion" && c.kind !== "emotionReset")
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
