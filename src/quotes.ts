// Words for the landing page. All are old enough to be public domain, and each was checked
// against its source: famous quotes are very often misquoted or credited to the wrong person.
export interface Quote { text: string; author: string; from: string }

export const QUOTES: Quote[] = [
  { text: 'I have loved the stars too truly to be fearful of the night.', author: 'Sarah Williams', from: 'The Old Astronomer' },
  { text: 'No great thing is created suddenly, any more than a bunch of grapes or a fig.', author: 'Epictetus', from: 'Discourses' },
  { text: 'Adopt the pace of Nature. Her secret is patience.', author: 'Ralph Waldo Emerson', from: 'Education' },
  { text: 'Very little indeed is necessary for living a happy life.', author: 'Marcus Aurelius', from: 'Meditations' },
  { text: 'Now good digestion wait on appetite,\nAnd health on both!', author: 'William Shakespeare', from: 'Macbeth' },
  { text: 'The moon, like a flower\nIn heaven’s high bower,\nWith silent delight,\nSits and smiles on the night.', author: 'William Blake', from: 'Night' },
  { text: 'But they, while their companions slept,\nWere toiling upward in the night.', author: 'Henry Wadsworth Longfellow', from: 'The Ladder of St. Augustine' },
  { text: 'I believe a leaf of grass is no less than the journey work of the stars.', author: 'Walt Whitman', from: 'Song of Myself' },
  { text: 'This is thy hour O Soul, thy free flight into the wordless.', author: 'Walt Whitman', from: 'A Clear Midnight' },
  { text: 'Now came still evening on, and twilight gray\nHad in her sober livery all things clad.', author: 'John Milton', from: 'Paradise Lost' },
];

/** A random quote, but never the one just shown. */
export function nextQuote(current?: Quote): Quote {
  const others = QUOTES.filter((q) => q !== current);
  return others[Math.floor(Math.random() * others.length)];
}
