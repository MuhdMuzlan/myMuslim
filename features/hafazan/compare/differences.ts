// Align whole words in their original order. Never change the displayed Arabic.
function normal(word: string) {
  return word
    .normalize("NFC")
    .replace(/[\p{M}\u0640\u200c\u200d\u06dd\u06de\u06e9]/gu, "");
}
export function differences(left: string[], right: string[]) {
  const a = left.map(normal),
    b = right.map(normal);
  const lengths = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] =
        a[i] && a[i] === b[j]
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  const masks = [a.map(() => true), b.map(() => true)];
  let i = 0,
    j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] && a[i] === b[j]) {
      masks[0][i++] = false;
      masks[1][j++] = false;
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++;
    else j++;
  }
  return masks;
}

// Compare ordered word overlap, ignoring exact repetitions and weak matches.
export function closestWording(verses: string[][], index: number) {
  const source = verses[index];
  if (!source) return;
  let best: number | undefined;
  let score = 0;
  verses.forEach((candidate, i) => {
    if (i === index) return;
    const [mask] = differences(source, candidate);
    const shared = mask.filter((changed) => !changed).length;
    const similarity = (2 * shared) / (source.length + candidate.length);
    if (
      shared >= 2 &&
      similarity >= 0.4 &&
      similarity < 1 &&
      similarity > score
    ) {
      best = i;
      score = similarity;
    }
  });
  return best;
}

export function makeQuiz(pairs: string[][], random = Math.random) {
  const unique = new Map<string, string[]>();
  for (const p of pairs)
    unique.set(p.slice(0, 2).sort().join(","), p.slice(0, 2));
  const questions = Array.from(unique.values(), (pair) => ({
    pair,
    answer: random() < 0.5 ? 0 : 1,
  }));
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions;
}
