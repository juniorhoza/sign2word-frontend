// Groups signs into lessons. Letter and number lessons are fixed; word lessons are
// built from whatever words the word model or the reference clips provide.
export type SignKind = "letter" | "word";

export type Theme = {
  id: string;
  title: string;
  blurb: string;
  kind: SignKind;
  signs: string[];
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const DIGITS = "0123456789".split("");

export const LETTER_THEMES: Theme[] = [
  { id: "alphabet-1", title: "Alphabet A to I", blurb: "The first nine letters.", kind: "letter", signs: ALPHABET.slice(0, 9) },
  { id: "alphabet-2", title: "Alphabet J to R", blurb: "The middle of the alphabet, with J's motion.", kind: "letter", signs: ALPHABET.slice(9, 18) },
  { id: "alphabet-3", title: "Alphabet S to Z", blurb: "The last eight, with Z's motion.", kind: "letter", signs: ALPHABET.slice(18) },
  { id: "numbers", title: "Numbers 0 to 9", blurb: "Counting on one hand.", kind: "letter", signs: DIGITS },
];

const WORD_GROUPS: { id: string; title: string; blurb: string; words: string[] }[] = [
  {
    id: "greetings",
    title: "Greetings and questions",
    blurb: "Hello, please, thanks and the question words.",
    words: "hello hi bye goodbye nice meet please thanks thank-you sorry yes no what where who how when why which name again help same but right wrong sign understand know fine good bad".split(" "),
  },
  {
    id: "people",
    title: "People and family",
    blurb: "Family members and the people around you.",
    words: "mother father mom dad sister brother cousin family grandmother grandfather son daughter baby girl boy man woman friend teacher student doctor nurse secretary deaf hearing you me i".split(" "),
  },
  {
    id: "feelings",
    title: "Feelings",
    blurb: "How you feel and what you like.",
    words: "happy sad tired bored sick hurt angry excited scared like enjoy want need cool hot cold love hungry".split(" "),
  },
  {
    id: "colors",
    title: "Colors",
    blurb: "From black to purple.",
    words: "black white red blue green yellow brown pink purple orange gray color dark".split(" "),
  },
  {
    id: "food",
    title: "Food and drink",
    blurb: "Eating, drinking and favourite foods.",
    words: "eat drink water milk apple pizza candy corn cook thanksgiving bread egg cheese coffee tea food".split(" "),
  },
  {
    id: "animals",
    title: "Animals",
    blurb: "Pets and farm animals.",
    words: "bird fish dog cat cow horse pig animal".split(" "),
  },
  {
    id: "actions",
    title: "Actions",
    blurb: "Everyday verbs.",
    words: "walk go come play dance read write draw work study learn sit stand give meet pull paint change decide forget finish cheat kiss tell graduate live bowling basketball run drive".split(" "),
  },
  {
    id: "things",
    title: "Things and places",
    blurb: "Around the house, school and the world.",
    words: "book paper pencil computer table chair bed shirt hat jacket clothes school bathroom city letter medicine africa france english language home house car money".split(" "),
  },
  {
    id: "time",
    title: "Time",
    blurb: "Now, later and the days in between.",
    words: "now later before after year time day night today tomorrow yesterday thursday birthday spring summer winter fall last week".split(" "),
  },
];

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function wordThemes(words: string[]): Theme[] {
  const used = new Set<string>();
  const themes: Theme[] = [];
  for (const g of WORD_GROUPS) {
    const keys = new Set(g.words);
    const signs = words.filter((w) => !used.has(w) && keys.has(norm(w)));
    signs.forEach((w) => used.add(w));
    if (signs.length >= 2) themes.push({ id: g.id, title: g.title, blurb: g.blurb, kind: "word", signs });
    else signs.forEach((w) => used.delete(w));
  }
  const rest = words.filter((w) => !used.has(w)).sort();
  // Split leftovers into lessons of at most 12 words.
  for (let i = 0; i < rest.length; i += 12) {
    const part = rest.slice(i, i + 12);
    const n = Math.floor(i / 12) + 1;
    themes.push({
      id: `more-${n}`,
      title: rest.length > 12 ? `More words ${n}` : "More words",
      blurb: `${part[0]} to ${part[part.length - 1]}.`,
      kind: "word",
      signs: part,
    });
  }
  return themes;
}

export function displayName(sign: string, kind: SignKind): string {
  return kind === "letter" ? sign : sign.charAt(0).toUpperCase() + sign.slice(1);
}

// Progress keys keep letters and words apart (the letter "I" vs the word "i").
export const signKey = (kind: SignKind, sign: string) => `${kind}:${sign}`;
