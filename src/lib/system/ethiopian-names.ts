import "server-only";
import { randomInt } from "node:crypto";

export const ETHIOPIAN_FIRST_NAMES = [
  "Abebe","Abebech","Abel","Aberash","Abi","Abigail","Adane","Addis",
  "Addisu","Admas","Afework","Alem","Alemayehu","Alemu","Almaz","Amare",
  "Amanuel","Amarech","Amha","Amir","Ananya","Andualem","Araya","Ashenafi",
  "Asmare","Assefa","Aster","Ayele","Aynalem","Azeb","Bamlaku","Bekele",
  "Belay","Belaynesh","Bereket","Berhanu","Bethlehem","Bezawit","Binyam","Biruk",
  "Birtukan","Bisrat","Bogale","Chala","Chaltu","Chernet","Dagmawi","Dawit",
  "Degu","Demeke","Demelash","Dereje","Desta","Dinkinesh","Dires","Eden",
  "Elias","Elshaday","Endale","Ephrem","Ermias","Eskedar","Eyerusalem","Fantu",
  "Fasil","Fekadu","Fekede","Firehiwot","Fiseha","Fitsum","Frehiwot","Gebre",
  "Gebremedhin","Gedion","Getachew","Getahun","Getaneh","Getaye","Girma","Gizachew",
  "Habtamu","Hailu","Hana","Hanna","Hareg","Haregewoin","Helen","Henok",
  "Hermela","Hilina","Hiwot","Kalkidan","Kassa","Kebede","Kedir","Kidane",
  "Kidist","Kifle","Kokeb","Konjit","Lalise","Lemma","Lensa","Leta",
  "Lidya","Liya","Mahlet","Makeda","Mamuye","Matiyas","Medhanit","Mehari",
  "Mehret","Melaku","Melat","Melkamu","Melkam","Meron","Meseret","Mesfin",
  "Messay","Metages","Mikias","Million","Misgana","Misrak","Moges","Mohammed",
  "Mulu","Mulugeta","Nahom","Nardos","Nathnael","Nebiat","Netsanet","Neway",
  "Nigist","Nuredin","Rahel","Rediet","Robel","Roman","Ruth","Saba",
  "Sador","Sami","Samson","Samuel","Sara","Seble","Seblewongel","Selam",
  "Selamawit","Semere","Senait","Sewnet","Sibhat","Simret","Sine","Sisay",
  "Sofia","Solomon","Surafel","Tadesse","Tafese","Taye","Temesgen","Terefe",
  "Tesfaye","Tesfahun","Teshale","Tigist","Tilahun","Tirhas","Tirunesh","Tizita",
  "Tsegaye","Tsion","Tsegab","Wondimu","Worku","Wubet","Yared","Yasmin",
  "Yechale","Yenenesh","Yeshi","Yeshimebet","Yidnekachew","Yohannes","Yonas","Zelalem",
  "Zemen","Zenebe","Zerihun","Zewditu",
];

export const ETHIOPIAN_LAST_NAMES = [
  "Abebe","Abebayehu","Abera","Abeje","Abeje","Adeba","Admasu","Alemayehu",
  "Alemu","Amanu","Amenu","Amare","Amde","Andargachew","Araya","Asfaw",
  "Assefa","Ayele","Balcha","Bekele","Belay","Beyene","Bezabih","Bogale",
  "Chala","Daba","Dagne","Dawit","Debebe","Degu","Demeke","Demissie",
  "Dereje","Desta","Dibaba","Dinka","Ebba","Ejigu","Endale","Ephrem",
  "Ermias","Eshetu","Fekadu","Fekede","Fenta","Feyisa","Fikre","Fikru",
  "Gashaw","Gebeyehu","Gebre","Gebremedhin","Gebremariam","Gebreselassie","Gedamu","Gezahegn",
  "Getachew","Getahun","Getaneh","Girma","Gizachew","Gobena","Gobeze","Goshu",
  "Gudeta","Guta","Haile","Hailemariam","Hailu","Hassen","Ibrahim","Jote",
  "Kassa","Kebede","Kedir","Kenenisa","Kifle","Kiros","Kuma","Lamma",
  "Lemma","Leta","Mamo","Mariam","Mekonnen","Mekuria","Melaku","Melesse",
  "Mengistu","Mesfin","Meshesha","Mideksa","Miruts","Mitiku","Mohammed","Molla",
  "Mulu","Mulugeta","Mussie","Negash","Negussie","Nida","Nure","Oumer",
  "Regassa","Reta","Robale","Sahle","Sahlemariam","Seifu","Seyoum","Shiferaw",
  "Sisay","Sole","Tadesse","Tafese","Takele","Tamene","Taye","Tefera",
  "Tegegne","Tekle","Teklu","Terefe","Tesfaye","Tesfahun","Teshome","Tessema",
  "Tewodros","Tilahun","Tolera","Tolossa","Tsegaye","Tsegab","Tulu","Wakjira",
  "Wako","Wolde","Woldegiorgis","Woldemariam","Wondimu","Worku","Wubet","Yadeta",
  "Yilma","Zeleke","Zenbaba","Zerihun","Zewdie",
];

const PHONE_PREFIXES = ["911","912","913","921","922","931","932","941","942","951","953"];

export function randomEthiopianFirstName(): string {
  return ETHIOPIAN_FIRST_NAMES[randomInt(0, ETHIOPIAN_FIRST_NAMES.length)];
}

export function randomEthiopianLastName(): string {
  return ETHIOPIAN_LAST_NAMES[randomInt(0, ETHIOPIAN_LAST_NAMES.length)];
}

export function randomEthiopianPhone(): string {
  const prefix = PHONE_PREFIXES[randomInt(0, PHONE_PREFIXES.length)];
  const suffix = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return `+251${prefix}${suffix}`;
}