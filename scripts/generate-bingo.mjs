import fs from "node:fs";

const res = await fetch(
  "https://translate.google.com/translate_tts?ie=UTF-8&q=" +
    encodeURIComponent("ቢንጎ!") +
    "&tl=am&client=tw-ob",
  { headers: { "User-Agent": "Mozilla/5.0" } }
);

if (!res.ok) {
  throw new Error("HTTP " + res.status);
}

const buf = Buffer.from(await res.arrayBuffer());
fs.writeFileSync("public/sounds/amharic/bingo.mp3", buf);
console.log("Saved public/sounds/amharic/bingo.mp3");
