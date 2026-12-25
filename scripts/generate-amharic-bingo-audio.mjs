import fs from "node:fs";
import path from "node:path";

const OUTPUT_DIR = path.resolve(process.cwd(), "public/sounds/amharic");

const COLUMNS = [
  { letter: "B", start: 1, end: 15 },
  { letter: "I", start: 16, end: 30 },
  { letter: "N", start: 31, end: 45 },
  { letter: "G", start: 46, end: 60 },
  { letter: "O", start: 61, end: 75 },
];

const AMHARIC_LETTERS = {
  B: "ቢ",
  I: "አይ",
  N: "ኤን",
  G: "ጂ",
  O: "ኦ",
};

const AMHARIC_NUMBERS = {
  1: "አንድ",
  2: "ሁለት",
  3: "ሶስት",
  4: "አራት",
  5: "አምስት",
  6: "ስድስት",
  7: "ሰባት",
  8: "ስምንት",
  9: "ዘጠኝ",
  10: "አስር",
  11: "አስራ አንድ",
  12: "አስራ ሁለት",
  13: "አስራ ሶስት",
  14: "አስራ አራት",
  15: "አስራ አምስት",
  16: "አስራ ስድስት",
  17: "አስራ ሰባት",
  18: "አስራ ስምንት",
  19: "አስራ ዘጠኝ",
  20: "ሃያ",
  21: "ሃያ አንድ",
  22: "ሃያ ሁለት",
  23: "ሃያ ሶስት",
  24: "ሃያ አራት",
  25: "ሃያ አምስት",
  26: "ሃያ ስድስት",
  27: "ሃያ ሰባት",
  28: "ሃያ ስምንት",
  29: "ሃያ ዘጠኝ",
  30: "ሰላሳ",
  31: "ሰላሳ አንድ",
  32: "ሰላሳ ሁለት",
  33: "ሰላሳ ሶስት",
  34: "ሰላሳ አራት",
  35: "ሰላሳ አምስት",
  36: "ሰላሳ ስድስት",
  37: "ሰላሳ ሰባት",
  38: "ሰላሳ ስምንት",
  39: "ሰላሳ ዘጠኝ",
  40: "አርባ",
  41: "አርባ አንድ",
  42: "አርባ ሁለት",
  43: "አርባ ሶስት",
  44: "አርባ አራት",
  45: "አርባ አምስት",
  46: "አርባ ስድስት",
  47: "አርባ ሰባት",
  48: "አርባ ስምንት",
  49: "አርባ ዘጠኝ",
  50: "ሃምሳ",
  51: "ሃምሳ አንድ",
  52: "ሃምሳ ሁለት",
  53: "ሃምሳ ሶስት",
  54: "ሃምሳ አራት",
  55: "ሃምሳ አምስት",
  56: "ሃምሳ ስድስት",
  57: "ሃምሳ ሰባት",
  58: "ሃምሳ ስምንት",
  59: "ሃምሳ ዘጠኝ",
  60: "ስልሳ",
  61: "ስልሳ አንድ",
  62: "ስልሳ ሁለት",
  63: "ስልሳ ሶስት",
  64: "ስልሳ አራት",
  65: "ስልሳ አምስት",
  66: "ስልሳ ስድስት",
  67: "ስልሳ ሰባት",
  68: "ስልሳ ስምንት",
  69: "ስልሳ ዘጠኝ",
  70: "ሰባ",
  71: "ሰባ አንድ",
  72: "ሰባ ሁለት",
  73: "ሰባ ሶስት",
  74: "ሰባ አራት",
  75: "ሰባ አምስት",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchAmharicTtsMp3(text) {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
    text
  )}&tl=am&client=tw-ob`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
    },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for "${text}"`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  let count = 0;
  for (const col of COLUMNS) {
    const amLetter = AMHARIC_LETTERS[col.letter];
    for (let num = col.start; num <= col.end; num++) {
      const phrase = `${amLetter} ${AMHARIC_NUMBERS[num]}`;
      const filePath = path.join(OUTPUT_DIR, `${col.letter}-${num}.mp3`);

      const mp3Buffer = await fetchAmharicTtsMp3(phrase);
      fs.writeFileSync(filePath, mp3Buffer);

      count++;
      console.log(`[${count}/75] Saved ${col.letter}-${num}.mp3 -> "${phrase}"`);
      await sleep(250);
    }
  }

  console.log(`Finished generating ${count} files in ${OUTPUT_DIR}`);
}

main().catch((err) => {
  console.error("Generation failed:", err);
  process.exit(1);
});
