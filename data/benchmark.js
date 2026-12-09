// Canonical means and reported uncertainty from arXiv:2604.16211v3, Tables 3–5.
// Every ranking mean also on the official demo page matches that published value.
export const sources = {
  paper: "https://arxiv.org/pdf/2604.16211",
  demo: "https://lmxue.github.io/NVV-SuperBench/",
  repository: "https://github.com/lmxue/NVV-SuperBench",
};

export const models = [
  { id: "parler-tts-mini", name: "Parler-TTS Mini", control: "prompt", access: "open" },
  { id: "parler-tts-large", name: "Parler-TTS Large", control: "prompt", access: "open" },
  { id: "capspeech", name: "CapSpeech", control: "prompt", access: "open" },
  { id: "qwen3-tts", name: "Qwen3-TTS", control: "prompt", access: "open" },
  { id: "gpt-4o-mini-tts", name: "GPT-4o mini TTS", control: "prompt", access: "commercial", aliases: ["GPT-4o mini"] },
  { id: "gemini-2-5-flash", name: "Gemini 2.5 Flash", control: "prompt", access: "commercial" },
  { id: "gemini-2-5-pro", name: "Gemini 2.5 Pro", control: "prompt", access: "commercial" },
  { id: "bark", name: "Bark", control: "tag", access: "open" },
  { id: "higgs-audio", name: "Higgs-Audio", control: "tag", access: "open" },
  { id: "chattts", name: "ChatTTS", control: "tag", access: "open" },
  { id: "fish-speech", name: "Fish-Speech", control: "tag", access: "open" },
  { id: "dia", name: "Dia", control: "tag", access: "open" },
  { id: "cosyvoice-2", name: "CosyVoice 2", control: "tag", access: "open" },
  { id: "orpheus-tts", name: "Orpheus TTS", control: "tag", access: "open" },
  { id: "elevenlabs", name: "ElevenLabs", control: "tag", access: "commercial" },
];

export const metrics = {
  wer: {
    label: "WER", direction: "asc", decimals: 2, unit: "%",
    description: "Word error rate measured with automatic speech recognition on English speech.",
  },
  cer: {
    label: "CER", direction: "asc", decimals: 2, unit: "%",
    description: "Character error rate measured with automatic speech recognition on Chinese speech.",
  },
  dnsmosSig: {
    label: "DNSMOS SIG", direction: "desc", decimals: 2,
    description: "Estimated speech signal quality under P.835.",
  },
  dnsmosBak: {
    label: "DNSMOS BAK", direction: "desc", decimals: 2,
    description: "Estimated background-noise quality under P.835. Higher scores indicate less intrusive noise.",
  },
  dnsmosOvrl: {
    label: "DNSMOS OVRL", direction: "desc", decimals: 2,
    description: "Estimated overall speech quality under P.835.",
  },
  clap: {
    label: "CLAP Score", direction: "desc", decimals: 2,
    description: "Cosine similarity between embeddings of the synthesized speech and its prompt caption.",
  },
  coverage: {
    label: "Coverage", direction: "desc", decimals: 2,
    description: "Fraction of the benchmark's 45 vocalization types a system supports.",
  },
  precision: {
    label: "Precision", direction: "desc", decimals: 3,
    description: "Fraction of predicted NVV events that match the reference type and position within tolerance.",
  },
  recall: {
    label: "Recall", direction: "desc", decimals: 3,
    description: "Fraction of reference NVV events matched in type and position within tolerance.",
  },
  f1: {
    label: "F1", direction: "desc", decimals: 3,
    description: "Harmonic mean of NVV matching precision and recall.",
  },
  ntd: {
    label: "NTD", direction: "asc", decimals: 4,
    description: "Normalized Tag Distance. Mean position error for matched events, normalized by transcript length.",
  },
  naturalness: {
    label: "Naturalness", direction: "desc", decimals: 2,
    description: "Perceived human-likeness and prosodic fluency of the full utterance.",
  },
  quality: {
    label: "Quality", direction: "desc", decimals: 2,
    description: "Perceived acoustic fidelity, including background noise, distortion and other artifacts.",
  },
  pe: {
    label: "NVV PE", direction: "desc", decimals: 2,
    description: "NVV Perceptual Effect. How natural and expressive the NVV sounds and how smoothly it fits the surrounding speech.",
  },
  overallIf: {
    label: "Overall IF", direction: "desc", decimals: 2,
    description: "Overall Instruction Following. How well the generated speech matches the caption's speaker and style instructions.",
  },
  instructionFollowing: {
    label: "NVV IF", direction: "desc", decimals: 2,
    description: "NVV Instruction Following. How well the requested vocalization and its approximate placement match the caption.",
  },
  accuracy: {
    label: "NVV Accuracy", direction: "desc", decimals: 2,
    description: "How well the synthesized vocalization matches the input tag's type and approximate placement.",
  },
  expression: {
    label: "Expression", direction: "desc", decimals: 2,
    description: "Expressive effectiveness and coherence of the whole utterance, including its NVVs.",
  },
};

const qualityMetrics = ["wer", "cer", "dnsmosSig", "dnsmosBak", "dnsmosOvrl"];
const ratings = {
  prompt: ["naturalness", "quality", "pe", "overallIf", "instructionFollowing"],
  tag: ["naturalness", "quality", "pe", "accuracy", "expression"],
};

export const metricGroups = {
  objective: {
    prompt: [...qualityMetrics, "clap"],
    tag: [...qualityMetrics, "coverage", "precision", "recall", "f1", "ntd"],
  },
  human: ratings,
  llm: ratings,
};

export const uncertaintyLabels = {
  objective: "Reported variation across three generation runs",
  human: "95% confidence interval",
  llm: "95% confidence interval",
};

function makeResults(evaluation, control, rows) {
  return rows.map(([model, lang, scores, margins]) => {
    const columns = metricGroups[evaluation][control].filter(metric => (
      (metric !== "wer" || lang === "en") && (metric !== "cer" || lang === "zh")
    ));

    return {
      model,
      lang,
      evaluation,
      values: Object.fromEntries(columns.map((metric, index) => [metric, scores[index]])),
      uncertainty: Object.fromEntries(
        columns.flatMap((metric, index) => (
          margins[index] === null ? [] : [[metric, margins[index]]]
        )),
      ),
    };
  });
}

// Each row lists a system, language, means, and reported ± values in metric order.
// A null margin indicates that the paper did not report uncertainty for that measure.
// Unreported model-language pairs are omitted entirely.
export const results = [
  ...makeResults("objective", "prompt", [
    ["parler-tts-mini", "en", [6.25, 3.48, 4.03, 3.20, 0.34], [0.36, 0.00, 0.00, 0.00, 0.00]],
    ["parler-tts-large", "en", [9.30, 3.45, 4.00, 3.15, 0.35], [1.40, 0.00, 0.00, 0.00, 0.00]],
    ["capspeech", "en", [4.56, 3.46, 3.96, 3.16, 0.40], [0.04, 0.00, 0.00, 0.00, 0.00]],
    ["qwen3-tts", "en", [2.06, 3.56, 4.07, 3.30, 0.45], [0.03, 0.00, 0.00, 0.00, 0.00]],
    ["gpt-4o-mini-tts", "en", [4.81, 3.59, 4.14, 3.35, 0.44], [0.67, 0.00, 0.00, 0.00, 0.00]],
    ["gemini-2-5-flash", "en", [58.80, 3.57, 4.02, 3.29, 0.42], [19.52, 0.00, 0.00, 0.03, 0.00]],
    ["gemini-2-5-pro", "en", [5.40, 3.52, 4.00, 3.23, 0.41], [0.28, 0.00, 0.00, 0.00, 0.00]],
    ["qwen3-tts", "zh", [4.08, 3.50, 3.98, 3.19, 0.39], [0.07, 0.00, 0.00, 0.00, 0.00]],
    ["gpt-4o-mini-tts", "zh", [4.67, 3.64, 4.16, 3.40, 0.43], [0.23, 0.00, 0.00, 0.00, 0.00]],
    ["gemini-2-5-flash", "zh", [16.45, 3.57, 3.97, 3.25, 0.41], [1.76, 0.00, 0.00, 0.00, 0.00]],
    ["gemini-2-5-pro", "zh", [7.68, 3.55, 4.01, 3.26, 0.42], [0.22, 0.00, 0.00, 0.00, 0.00]],
  ]),
  ...makeResults("objective", "tag", [
    ["bark", "en", [14.73, 3.00, 3.08, 2.52, 0.11, 0.614, 0.700, 0.654, 0.0037], [1.53, 0.03, 0.03, 0.00, null, 0.040, 0.043, 0.041, 0.0000]],
    ["higgs-audio", "en", [9.41, 3.55, 3.96, 3.23, 0.09, 0.360, 0.407, 0.382, 0.0111], [3.77, 0.00, 0.03, 0.00, null, 0.053, 0.047, 0.050, 0.0033]],
    ["chattts", "en", [5.58, 3.67, 4.12, 3.42, 0.02, 0.652, 0.680, 0.664, 0.0028], [0.90, 0.00, 0.03, 0.03, null, 0.140, 0.203, 0.167, 0.0028]],
    ["fish-speech", "en", [5.65, 3.55, 4.06, 3.28, 0.16, 0.447, 0.418, 0.432, 0.0157], [1.36, 0.00, 0.00, 0.00, null, 0.023, 0.024, 0.024, 0.0022]],
    ["dia", "en", [21.95, 2.94, 2.71, 2.27, 0.29, 0.574, 0.705, 0.632, 0.0052], [1.14, 0.00, 0.00, 0.00, null, 0.010, 0.006, 0.008, 0.0000]],
    ["cosyvoice-2", "en", [3.82, 3.67, 4.19, 3.45, 0.18, 0.475, 0.451, 0.463, 0.0159], [0.18, 0.00, 0.00, 0.00, null, 0.024, 0.025, 0.024, 0.0042]],
    ["orpheus-tts", "en", [4.98, 3.62, 4.11, 3.34, 0.18, 0.687, 0.774, 0.728, 0.0031], [0.34, 0.00, 0.00, 0.00, null, 0.026, 0.034, 0.029, 0.0000]],
    ["elevenlabs", "en", [2.31, 3.59, 4.06, 3.32, 0.27, 0.664, 0.787, 0.720, 0.0091], [0.59, 0.11, 0.08, 0.14, null, 0.017, 0.034, 0.024, 0.0014]],
    ["bark", "zh", [41.86, 2.99, 3.10, 2.54, 0.11, 0.572, 0.605, 0.588, 0.0141], [2.14, 0.00, 0.03, 0.00, null, 0.032, 0.016, 0.017, 0.0069]],
    ["orpheus-tts", "zh", [18.78, 3.60, 4.11, 3.30, 0.18, 0.585, 0.671, 0.625, 0.0159], [0.59, 0.00, 0.00, 0.00, null, 0.020, 0.021, 0.020, 0.0030]],
    ["higgs-audio", "zh", [5.98, 3.52, 3.91, 3.17, 0.09, 0.429, 0.369, 0.396, 0.0186], [1.08, 0.00, 0.03, 0.03, null, 0.013, 0.021, 0.016, 0.0035]],
    ["fish-speech", "zh", [9.25, 3.49, 4.00, 3.19, 0.16, 0.592, 0.605, 0.598, 0.0397], [0.45, 0.00, 0.00, 0.00, null, 0.004, 0.011, 0.003, 0.0037]],
    ["chattts", "zh", [4.52, 3.49, 3.50, 2.94, 0.02, 0.644, 0.773, 0.703, 0.0237], [0.91, 0.00, 0.58, 0.29, null, 0.045, 0.064, 0.052, 0.0092]],
    ["cosyvoice-2", "zh", [6.27, 3.63, 4.17, 3.40, 0.18, 0.515, 0.480, 0.496, 0.0383], [1.07, 0.00, 0.00, 0.00, null, 0.014, 0.018, 0.016, 0.0024]],
    ["elevenlabs", "zh", [4.13, 3.61, 4.03, 3.32, 0.27, 0.630, 0.750, 0.684, 0.0246], [0.87, 0.04, 0.00, 0.04, null, 0.025, 0.041, 0.032, 0.0028]],
  ]),
  ...makeResults("human", "prompt", [
    ["parler-tts-large", "en", [2.69, 3.35, 0.93, 2.52, 0.99], [0.08, 0.09, 0.09, 0.08, 0.09]],
    ["parler-tts-mini", "en", [2.62, 3.40, 0.85, 2.44, 0.92], [0.08, 0.09, 0.09, 0.08, 0.09]],
    ["capspeech", "en", [2.73, 3.41, 1.01, 2.63, 1.11], [0.08, 0.09, 0.09, 0.08, 0.10]],
    ["gpt-4o-mini-tts", "en", [3.33, 3.56, 1.74, 3.20, 1.89], [0.08, 0.08, 0.12, 0.09, 0.12]],
    ["qwen3-tts", "en", [3.44, 3.86, 2.03, 3.58, 2.15], [0.09, 0.08, 0.14, 0.09, 0.14]],
    ["gemini-2-5-flash", "en", [4.00, 4.28, 2.60, 3.86, 2.67], [0.07, 0.07, 0.13, 0.08, 0.13]],
    ["gemini-2-5-pro", "en", [4.07, 4.30, 2.68, 3.92, 2.74], [0.07, 0.06, 0.13, 0.07, 0.13]],
    ["gpt-4o-mini-tts", "zh", [2.11, 2.77, 0.84, 2.46, 0.92], [0.09, 0.12, 0.11, 0.12, 0.12]],
    ["qwen3-tts", "zh", [3.45, 3.93, 2.01, 3.40, 1.98], [0.11, 0.10, 0.16, 0.11, 0.16]],
    ["gemini-2-5-flash", "zh", [3.04, 3.71, 2.29, 3.16, 2.42], [0.11, 0.10, 0.14, 0.11, 0.15]],
    ["gemini-2-5-pro", "zh", [3.38, 3.75, 2.07, 3.32, 2.11], [0.10, 0.10, 0.15, 0.11, 0.16]],
  ]),
  ...makeResults("human", "tag", [
    ["bark", "en", [2.75, 2.37, 2.07, 2.65, 2.62], [0.39, 0.34, 0.49, 0.47, 0.41]],
    ["dia", "en", [3.12, 2.82, 2.45, 2.99, 3.24], [0.20, 0.19, 0.25, 0.25, 0.20]],
    ["fish-speech", "en", [3.53, 3.62, 1.01, 1.04, 2.81], [0.26, 0.28, 0.30, 0.30, 0.26]],
    ["higgs-audio", "en", [3.63, 3.63, 2.41, 2.28, 3.28], [0.32, 0.36, 0.45, 0.49, 0.32]],
    ["cosyvoice-2", "en", [3.65, 3.92, 2.39, 2.22, 3.34], [0.22, 0.24, 0.35, 0.36, 0.26]],
    ["chattts", "en", [3.30, 3.10, 3.00, 3.40, 2.95], [0.75, 0.79, 0.73, 0.73, 0.80]],
    ["orpheus-tts", "en", [4.01, 4.11, 3.31, 3.71, 3.49], [0.28, 0.27, 0.32, 0.32, 0.29]],
    ["elevenlabs", "en", [4.60, 4.71, 3.92, 4.21, 4.28], [0.10, 0.10, 0.22, 0.20, 0.14]],
    ["bark", "zh", [2.23, 2.00, 1.09, 1.12, 2.02], [0.22, 0.20, 0.25, 0.28, 0.21]],
    ["fish-speech", "zh", [2.71, 3.09, 0.10, 0.13, 2.43], [0.18, 0.20, 0.05, 0.08, 0.19]],
    ["orpheus-tts", "zh", [3.20, 3.29, 2.05, 2.17, 2.92], [0.17, 0.16, 0.28, 0.28, 0.17]],
    ["higgs-audio", "zh", [3.48, 3.68, 1.38, 1.18, 3.36], [0.24, 0.25, 0.40, 0.40, 0.24]],
    ["cosyvoice-2", "zh", [3.76, 4.35, 1.56, 1.65, 3.28], [0.14, 0.13, 0.26, 0.29, 0.16]],
    ["chattts", "zh", [3.53, 3.13, 2.13, 2.23, 3.40], [0.36, 0.36, 0.59, 0.58, 0.40]],
    ["elevenlabs", "zh", [4.09, 4.31, 3.38, 3.41, 3.98], [0.11, 0.10, 0.25, 0.26, 0.12]],
  ]),
  ...makeResults("llm", "prompt", [
    ["parler-tts-mini", "en", [1.65, 3.30, 0.23, 1.54, 0.30], [0.05, 0.08, 0.05, 0.05, 0.06]],
    ["parler-tts-large", "en", [1.67, 3.13, 0.30, 1.59, 0.38], [0.05, 0.09, 0.06, 0.06, 0.07]],
    ["capspeech", "en", [1.88, 3.52, 0.48, 1.88, 0.57], [0.06, 0.07, 0.07, 0.07, 0.09]],
    ["gpt-4o-mini-tts", "en", [3.16, 3.93, 1.73, 3.17, 1.65], [0.07, 0.06, 0.14, 0.09, 0.13]],
    ["qwen3-tts", "en", [3.17, 3.96, 2.16, 3.44, 1.98], [0.07, 0.06, 0.15, 0.09, 0.14]],
    ["gemini-2-5-flash", "en", [3.30, 3.80, 2.84, 3.67, 2.78], [0.09, 0.06, 0.14, 0.10, 0.13]],
    ["gemini-2-5-pro", "en", [3.20, 3.65, 2.54, 3.53, 2.64], [0.08, 0.06, 0.14, 0.09, 0.14]],
    ["gpt-4o-mini-tts", "zh", [2.50, 3.85, 0.92, 2.38, 1.04], [0.06, 0.06, 0.10, 0.08, 0.11]],
    ["qwen3-tts", "zh", [3.23, 3.88, 2.10, 3.46, 1.99], [0.07, 0.06, 0.14, 0.08, 0.13]],
    ["gemini-2-5-flash", "zh", [3.27, 3.90, 3.06, 3.78, 3.12], [0.08, 0.06, 0.12, 0.09, 0.12]],
    ["gemini-2-5-pro", "zh", [3.11, 3.73, 2.54, 3.44, 2.71], [0.07, 0.06, 0.13, 0.08, 0.13]],
  ]),
  ...makeResults("llm", "tag", [
    ["bark", "en", [1.78, 2.20, 1.43, 2.34, 1.71], [0.19, 0.22, 0.28, 0.40, 0.20]],
    ["dia", "en", [2.19, 2.51, 2.08, 3.14, 2.49], [0.16, 0.19, 0.24, 0.30, 0.21]],
    ["fish-speech", "en", [1.97, 3.00, 0.48, 0.71, 1.46], [0.18, 0.23, 0.20, 0.32, 0.17]],
    ["cosyvoice-2", "en", [2.46, 3.72, 1.41, 1.80, 2.22], [0.26, 0.25, 0.41, 0.50, 0.31]],
    ["chattts", "en", [2.88, 3.31, 3.00, 3.88, 2.94], [0.55, 0.38, 0.80, 0.73, 0.74]],
    ["higgs-audio", "en", [2.77, 3.50, 1.90, 2.15, 2.60], [0.28, 0.19, 0.56, 0.57, 0.34]],
    ["orpheus-tts", "en", [3.68, 3.76, 4.03, 3.97, 3.69], [0.15, 0.12, 0.24, 0.26, 0.20]],
    ["elevenlabs", "en", [3.92, 4.21, 4.33, 4.58, 4.12], [0.16, 0.13, 0.35, 0.33, 0.23]],
    ["bark", "zh", [1.44, 1.84, 1.28, 2.25, 1.54], [0.18, 0.22, 0.29, 0.44, 0.23]],
    ["fish-speech", "zh", [2.65, 3.83, 1.29, 1.58, 2.30], [0.26, 0.20, 0.37, 0.42, 0.25]],
    ["orpheus-tts", "zh", [2.81, 3.48, 2.74, 3.09, 2.76], [0.22, 0.18, 0.33, 0.34, 0.25]],
    ["cosyvoice-2", "zh", [3.37, 3.84, 1.98, 1.75, 2.95], [0.16, 0.17, 0.45, 0.41, 0.26]],
    ["higgs-audio", "zh", [3.10, 3.37, 2.79, 3.24, 3.03], [0.34, 0.31, 0.55, 0.56, 0.38]],
    ["chattts", "zh", [2.69, 2.75, 1.94, 2.88, 2.50], [0.72, 0.57, 0.92, 1.05, 0.75]],
    ["elevenlabs", "zh", [4.09, 4.09, 3.74, 3.77, 3.94], [0.19, 0.21, 0.64, 0.68, 0.26]],
  ]),
];

// Objective control conditions from Table 3, excluded from the rankings.
export const ablation = [
  { model: "gemini-2-5-pro", lang: "en", values: { wer: 3.65, dnsmosSig: 3.52, dnsmosBak: 4.01, dnsmosOvrl: 3.24, clap: 0.42 } },
  { model: "gemini-2-5-pro", lang: "zh", values: { cer: 5.88, dnsmosSig: 3.52, dnsmosBak: 4.01, dnsmosOvrl: 3.24, clap: 0.43 } },
  { model: "elevenlabs", lang: "en", values: { wer: 2.16, dnsmosSig: 3.70, dnsmosBak: 4.17, dnsmosOvrl: 3.47 } },
  { model: "elevenlabs", lang: "zh", values: { cer: 2.38, dnsmosSig: 3.67, dnsmosBak: 4.08, dnsmosOvrl: 3.39 } },
];

export const taxonomy = [
  {
    name: "Respiratory",
    types: ["breath", "inhale", "exhale", "quick breath", "sigh", "gasp", "panting", "wheezing", "snore", "yawn"],
  },
  {
    name: "Throat / Physiological",
    types: ["cough", "sneeze", "throat clearing", "hiccup", "sniff", "sniffle", "snort"],
  },
  {
    name: "Laughter Spectrum",
    types: ["chuckle", "giggle", "laugh", "laugh harder", "start laughing", "stifled laugh", "burst of laughter"],
  },
  {
    name: "Crying Spectrum",
    types: ["crying", "sobbing", "crying loudly", "wail", "whimper"],
  },
  {
    name: "Emotional Vocalizations",
    types: ["hum", "humming", "groan", "moan", "grunt", "mumble", "exclamation (ah, oh, hmm)"],
  },
  {
    name: "Oral / Miscellaneous",
    types: ["lipsmack", "gulp", "swallow", "burp", "tsk", "sss", "clucking", "hissing", "whisper"],
  },
];

export const heatmap = {
  en: "https://lmxue.github.io/NVV-SuperBench/figs/heatmap_EN-1.png",
  zh: "https://lmxue.github.io/NVV-SuperBench/figs/heatmap_ZH-1.png",
};
