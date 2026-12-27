const referenceCodes: Record<string, string> = {
  zh: "中文",
  en: "英文",
  ja: "日文",
  yue: "粤语",
  ko: "韩文",
};

export function hasKana(text: string) {
  return /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
}

// Han characters alone cannot distinguish a Japanese reference from Chinese.
export function referenceLanguage(text: string, language = "") {
  if (hasKana(text)) return "日文";
  if (/\p{Script=Hangul}/u.test(text)) return "韩文";
  const code = language?.toLowerCase().split(/[-_]/)[0];
  return referenceCodes[code] || "";
}

// Japanese kana and Korean Hangul are decisive script signals. They can repair
// old voice records whose reference transcript was recognized as Chinese.
export function normalizeReferenceLanguage(
  text: string,
  current = "",
  manual = false,
) {
  if (manual) return current;
  const inferred = referenceLanguage(text);
  if (hasKana(text) || /\p{Script=Hangul}/u.test(text)) return inferred;
  return current || inferred;
}

// A few simplified-only characters make an otherwise Han-only sentence
// unambiguously Chinese for the common Japanese-target mismatch.
export function likelyChineseForJapanese(text: string) {
  return (
    !hasKana(text) &&
    /[这说为发时门车东经实开后无对从过把给让还进长见机边电气哦]/u.test(
      text,
    )
  );
}

export function referenceAsr(settings, language: string) {
  const asr = { ...settings };
  const code = Object.keys(referenceCodes).find(
    (key) => referenceCodes[key] === language,
  );
  if (asr.asr === "达摩" && !["zh", "yue"].includes(code) && asr.SenseVoice) {
    asr.asr = "SenseVoice";
    asr.asrDir = asr.SenseVoice;
  }
  asr.language =
    asr.asr === "达摩" ? (code === "yue" ? "yue" : "zh") : code || "auto";
  return asr;
}
