import grammar from "../backend/cues.json";

const cueToken = new RegExp(grammar.token, "giu");
const cueReserved = new RegExp(grammar.reserved, "iu");

export type LexiconRule = {
  id: string;
  from: string;
  to: string;
  regex?: boolean;
  lang?: string;
  enabled?: boolean;
};

export type LexiconOptions = {
  enabled?: boolean;
  cleanMarkdown?: boolean;
  cleanStage?: boolean;
  normalizeNumbers?: boolean;
};

const DIGITS = "零一二三四五六七八九";
const UNITS = ["", "十", "百", "千"];
const BIG_UNITS = ["", "万", "亿", "兆"];

function intToZh(numStr: string): string {
  if (numStr.length > 12 || (numStr.length > 1 && numStr.startsWith("0"))) {
    return Array.from(numStr)
      .map((c) => DIGITS[Number(c)])
      .join("");
  }
  let n = Number(numStr);
  if (n === 0) return "零";
  const groups: string[] = [];
  let unitIdx = 0;
  while (n > 0) {
    const chunk = n % 10000;
    n = Math.floor(n / 10000);
    if (chunk) {
      const parts: string[] = [];
      let zeroPending = false;
      for (let pos = 3; pos >= 0; pos--) {
        const d = Math.floor(chunk / 10 ** pos) % 10;
        if (d === 0) {
          if (parts.length) zeroPending = true;
        } else {
          if (zeroPending) {
            parts.push("零");
            zeroPending = false;
          }
          if (!(d === 1 && pos === 1 && !parts.length && n === 0)) {
            parts.push(DIGITS[d]);
          }
          parts.push(UNITS[pos]);
        }
      }
      const prefix = n > 0 && chunk < 1000 ? "零" : "";
      groups.push(prefix + parts.join("") + BIG_UNITS[unitIdx]);
    } else if (groups.length && !groups[groups.length - 1].startsWith("零")) {
      groups.push("零");
    }
    unitIdx++;
  }
  return (
    groups
      .reverse()
      .join("")
      .replace(/零+/g, "零")
      .replace(/^零|零$/g, "") || "零"
  );
}

function numToZh(raw: string): string {
  const neg = raw.startsWith("-");
  const body = neg ? raw.slice(1) : raw;
  let out: string;
  if (body.includes(".")) {
    const [left, right] = body.split(".");
    out =
      intToZh(left) +
      "点" +
      Array.from(right)
        .map((c) => DIGITS[Number(c)])
        .join("");
  } else {
    out = intToZh(body);
  }
  return neg ? "负" + out : out;
}

export function previewLexicon(
  text: string,
  rules: LexiconRule[] = [],
  options: LexiconOptions = {},
  lang = "",
): { text: string; changed: boolean; hits: number; error?: string } {
  if (!text) return { text: "", changed: false, hits: 0 };
  const activeRules =
    options.enabled !== false
      ? (rules || []).filter((r) => r && r.enabled !== false && r.from)
      : [];
  if (
    !activeRules.length &&
    !options.cleanMarkdown &&
    !options.cleanStage &&
    !options.normalizeNumbers
  ) {
    return { text, changed: false, hits: 0 };
  }
  let hits = 0;
  let errMsg = "";

  const transformSpan = (span: string) => {
    if (!span) return span;
    let cur = span;
    if (options.cleanMarkdown) {
      const nxt = cur
        .replace(/\[([^\[\]\r\n]+)\]\((?:https?:\/\/|mailto:)[^\s)]+\)/g, "$1")
        .replace(/https?:\/\/[^\s)\]>]+/g, "")
        .replace(/^\s*#{1,6}\s+/gm, "")
        .replace(/(\*\*|__|~~|`)(.+?)\1/g, "$2");
      if (nxt !== cur) {
        hits++;
        cur = nxt;
      }
    }
    if (options.cleanStage) {
      const nxt = cur.replace(/（[^（）\r\n]{1,16}）|\([^()\r\n]{1,16}\)/g, "");
      if (nxt !== cur) {
        hits++;
        cur = nxt;
      }
    }
    if (options.normalizeNumbers) {
      const isZh =
        !lang || /(中文|粤|中英|多语|zh|yue)/i.test(lang);
      if (isZh) {
        const nxt = cur
          .replace(/\b([12]\d{3})年/g, (_, y) =>
            Array.from(y as string)
              .map((c) => DIGITS[Number(c)])
              .join("") + "年",
          )
          .replace(/(?<![A-Za-z0-9])(-?\d+(?:\.\d+)?)%/g, (_, n) =>
            "百分之" + numToZh(n),
          )
          .replace(
            /(?<![A-Za-z0-9.])(-?\d+(?:\.\d+)?)(?![A-Za-z0-9.])/g,
            (_, n) => numToZh(n),
          );
        if (nxt !== cur) {
          hits++;
          cur = nxt;
        }
      }
    }
    for (const rule of activeRules) {
      if (
        rule.lang &&
        !["全部", "all", "*"].includes(rule.lang) &&
        lang &&
        rule.lang !== lang
      )
        continue;
      if (rule.regex) {
        try {
          const re = new RegExp(rule.from, "g");
          const before = cur;
          cur = cur.replace(re, () => {
            hits++;
            return rule.to || "";
          });
          if (before === cur) {
            /* no match */
          }
        } catch (e: any) {
          errMsg = `正则无效 (${rule.from})：${e?.message || e}`;
        }
      } else {
        const parts = cur.split(rule.from);
        if (parts.length > 1) {
          hits += parts.length - 1;
          cur = parts.join(rule.to || "");
        }
      }
    }
    return cur;
  };

  let out = "";
  let cursor = 0;
  for (const m of text.matchAll(cueToken)) {
    const tag = (m[1] || m[2] || "").trim();
    if (!cueReserved.test(tag)) continue;
    out += transformSpan(text.slice(cursor, m.index!));
    out += m[0];
    cursor = m.index! + m[0].length;
  }
  out += transformSpan(text.slice(cursor));
  return { text: out, changed: out !== text, hits, error: errMsg || undefined };
}

export function parseLexiconImport(raw: string, makeId: () => string): LexiconRule[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : parsed.rules || [];
    return arr
      .filter((x: any) => x && typeof x.from === "string" && x.from)
      .map((x: any) => ({
        id: makeId(),
        from: x.from,
        to: String(x.to ?? ""),
        regex: !!x.regex,
        lang: x.lang || "",
        enabled: x.enabled !== false,
      }));
  }
  const rules: LexiconRule[] = [];
  for (const line of trimmed.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith("#") || s.startsWith("//")) continue;
    const sep = s.includes("\t")
      ? "\t"
      : s.includes("=")
        ? "="
        : s.includes("->")
          ? "->"
          : "";
    if (!sep) continue;
    const idx = s.indexOf(sep);
    const from = s.slice(0, idx).trim();
    const to = s.slice(idx + sep.length).trim();
    if (from) {
      rules.push({ id: makeId(), from, to, regex: false, lang: "", enabled: true });
    }
  }
  return rules;
}

export function formatLexiconExport(rules: LexiconRule[]): string {
  return [
    "# 声屿发音词典（每行格式：原词=替换读音）",
    ...(rules || [])
      .filter((r) => r && r.from && !r.regex)
      .map((r) => `${r.from}=${r.to ?? ""}`),
  ].join("\n");
}
