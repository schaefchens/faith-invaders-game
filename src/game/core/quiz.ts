/**
 * Scroll of Wisdom — Bible quiz questions. `a[0]` is always the correct answer;
 * answers are shuffled when a question is asked. References: KJV / Luther 1912 naming.
 */
import type { Locale } from '../../../native/protocol';

export interface QuizItem {
  q: string;
  a: [string, string, string, string];
  r: string;
}

const EN: QuizItem[] = [
  { q: 'Who built the ark?', a: ['Noah', 'Moses', 'Abraham', 'David'], r: 'Genesis 6:14' },
  { q: 'How many days and nights did it rain during the flood?', a: ['40', '7', '12', '100'], r: 'Genesis 7:12' },
  { q: 'What sign did God set in the clouds after the flood?', a: ['A rainbow', 'A star', 'A pillar of fire', 'Lightning'], r: 'Genesis 9:13' },
  { q: 'Who was the first man?', a: ['Adam', 'Abel', 'Noah', 'Seth'], r: 'Genesis 2:7' },
  { q: '“In the beginning God created …”', a: ['the heaven and the earth', 'the light', 'man', 'the animals'], r: 'Genesis 1:1' },
  { q: 'Who was sold by his brothers and became a ruler in Egypt?', a: ['Joseph', 'Benjamin', 'Moses', 'Jacob'], r: 'Genesis 37 & 41' },
  { q: 'Who led Israel out of Egypt?', a: ['Moses', 'Joshua', 'Aaron', 'Joseph'], r: 'Exodus 3:10' },
  { q: 'Which sea did God part for Israel?', a: ['The Red Sea', 'The Dead Sea', 'The Sea of Galilee', 'The Great Sea'], r: 'Exodus 15:4' },
  { q: 'What did God feed Israel with in the wilderness?', a: ['Manna', 'Figs', 'Fish', 'Honey cakes'], r: 'Exodus 16:35' },
  { q: 'How many commandments did God write on the tables of stone?', a: ['Ten', 'Seven', 'Twelve', 'Five'], r: 'Exodus 34:28' },
  { q: 'Which city’s walls fell down when the trumpets sounded?', a: ['Jericho', 'Babylon', 'Nineveh', 'Jerusalem'], r: 'Joshua 6:20' },
  { q: 'Whose great strength was in his hair?', a: ['Samson', 'Goliath', 'Gideon', 'Saul'], r: 'Judges 16:17' },
  { q: 'Who defeated the giant Goliath?', a: ['David', 'Saul', 'Samson', 'Jonathan'], r: '1 Samuel 17:50' },
  { q: 'What did David use to defeat Goliath?', a: ['A sling and a stone', 'A sword', 'A spear', 'A bow'], r: '1 Samuel 17:49' },
  { q: '“The LORD is my shepherd; I shall not want.” Which psalm?', a: ['Psalm 23', 'Psalm 1', 'Psalm 91', 'Psalm 119'], r: 'Psalm 23:1' },
  { q: 'Who was thrown into the lions’ den?', a: ['Daniel', 'Elijah', 'Jeremiah', 'Paul'], r: 'Daniel 6:16' },
  { q: 'Who was swallowed by a great fish?', a: ['Jonah', 'Peter', 'Elijah', 'Daniel'], r: 'Jonah 1:17' },
  { q: 'In which town was Jesus born?', a: ['Bethlehem', 'Nazareth', 'Jerusalem', 'Capernaum'], r: 'Matthew 2:1' },
  { q: 'Who was the mother of Jesus?', a: ['Mary', 'Martha', 'Elisabeth', 'Sarah'], r: 'Luke 1:30–31' },
  { q: 'What did the wise men follow to find Jesus?', a: ['A star', 'An angel', 'A cloud', 'A river'], r: 'Matthew 2:9' },
  { q: 'Who baptized Jesus?', a: ['John the Baptist', 'Peter', 'Andrew', 'Elijah'], r: 'Matthew 3:13' },
  { q: 'How many disciples did Jesus choose?', a: ['Twelve', 'Seven', 'Ten', 'Three'], r: 'Luke 6:13' },
  { q: 'What did Jesus turn water into at the wedding in Cana?', a: ['Wine', 'Milk', 'Oil', 'Honey'], r: 'John 2:9' },
  { q: 'How many loaves did the boy have when Jesus fed the five thousand?', a: ['Five', 'Two', 'Seven', 'Twelve'], r: 'John 6:9' },
  { q: 'Who walked on the water towards Jesus?', a: ['Peter', 'John', 'Andrew', 'Thomas'], r: 'Matthew 14:29' },
  { q: 'Who climbed a sycomore tree to see Jesus?', a: ['Zacchaeus', 'Nicodemus', 'Bartimaeus', 'Lazarus'], r: 'Luke 19:4' },
  { q: 'Whom did Jesus raise after four days in the grave?', a: ['Lazarus', 'Jairus', 'Nicodemus', 'Simon'], r: 'John 11:39' },
  { q: 'What does the good shepherd leave the ninety and nine to find?', a: ['The one lost sheep', 'A lost coin', 'A wolf', 'Fresh water'], r: 'Luke 15:4' },
  { q: 'Who denied Jesus three times?', a: ['Peter', 'Judas', 'Thomas', 'John'], r: 'Luke 22:61' },
  { q: 'Who betrayed Jesus?', a: ['Judas Iscariot', 'Peter', 'Thomas', 'Matthew'], r: 'Matthew 26:14–16' },
  { q: 'On which day did Jesus rise again?', a: ['The third day', 'The first day', 'The seventh day', 'The fortieth day'], r: '1 Corinthians 15:4' },
  { q: 'In the armour of God, what is the word of God?', a: ['The sword of the Spirit', 'The shield of faith', 'The helmet of salvation', 'The breastplate of righteousness'], r: 'Ephesians 6:17' },
  { q: 'What is the first book of the Bible?', a: ['Genesis', 'Exodus', 'Psalms', 'Matthew'], r: 'Genesis 1:1' },
  { q: 'How many books are in the New Testament?', a: ['27', '39', '66', '12'], r: '' },
];

const DE: QuizItem[] = [
  { q: 'Wer baute die Arche?', a: ['Noah', 'Mose', 'Abraham', 'David'], r: '1. Mose 6,14' },
  { q: 'Wie viele Tage und Nächte regnete es bei der Sintflut?', a: ['40', '7', '12', '100'], r: '1. Mose 7,12' },
  { q: 'Welches Zeichen setzte Gott nach der Sintflut in die Wolken?', a: ['Einen Regenbogen', 'Einen Stern', 'Eine Feuersäule', 'Einen Blitz'], r: '1. Mose 9,13' },
  { q: 'Wer war der erste Mensch?', a: ['Adam', 'Abel', 'Noah', 'Set'], r: '1. Mose 2,7' },
  { q: '„Am Anfang schuf Gott …“', a: ['Himmel und Erde', 'das Licht', 'den Menschen', 'die Tiere'], r: '1. Mose 1,1' },
  { q: 'Wer wurde von seinen Brüdern verkauft und wurde ein Herrscher in Ägypten?', a: ['Josef', 'Benjamin', 'Mose', 'Jakob'], r: '1. Mose 37 und 41' },
  { q: 'Wer führte Israel aus Ägypten?', a: ['Mose', 'Josua', 'Aaron', 'Josef'], r: '2. Mose 3,10' },
  { q: 'Welches Meer teilte Gott für Israel?', a: ['Das Schilfmeer (Rote Meer)', 'Das Tote Meer', 'Den See Genezareth', 'Das Mittelmeer'], r: '2. Mose 15,4' },
  { q: 'Womit speiste Gott Israel in der Wüste?', a: ['Mit Manna', 'Mit Feigen', 'Mit Fischen', 'Mit Honigkuchen'], r: '2. Mose 16,35' },
  { q: 'Wie viele Gebote schrieb Gott auf die steinernen Tafeln?', a: ['Zehn', 'Sieben', 'Zwölf', 'Fünf'], r: '2. Mose 34,28' },
  { q: 'Welche Stadtmauern fielen, als die Posaunen erklangen?', a: ['Jericho', 'Babylon', 'Ninive', 'Jerusalem'], r: 'Josua 6,20' },
  { q: 'Wessen große Kraft lag in seinen Haaren?', a: ['Simson', 'Goliath', 'Gideon', 'Saul'], r: 'Richter 16,17' },
  { q: 'Wer besiegte den Riesen Goliath?', a: ['David', 'Saul', 'Simson', 'Jonathan'], r: '1. Samuel 17,50' },
  { q: 'Womit besiegte David Goliath?', a: ['Mit Schleuder und Stein', 'Mit einem Schwert', 'Mit einem Speer', 'Mit einem Bogen'], r: '1. Samuel 17,49' },
  { q: '„Der HERR ist mein Hirte; mir wird nichts mangeln.“ Welcher Psalm?', a: ['Psalm 23', 'Psalm 1', 'Psalm 91', 'Psalm 119'], r: 'Psalm 23,1' },
  { q: 'Wer wurde in die Löwengrube geworfen?', a: ['Daniel', 'Elia', 'Jeremia', 'Paulus'], r: 'Daniel 6,17' },
  { q: 'Wer wurde von einem großen Fisch verschlungen?', a: ['Jona', 'Petrus', 'Elia', 'Daniel'], r: 'Jona 2,1' },
  { q: 'In welcher Stadt wurde Jesus geboren?', a: ['Bethlehem', 'Nazareth', 'Jerusalem', 'Kapernaum'], r: 'Matthäus 2,1' },
  { q: 'Wer war die Mutter Jesu?', a: ['Maria', 'Martha', 'Elisabeth', 'Sara'], r: 'Lukas 1,30–31' },
  { q: 'Wem folgten die Weisen, um Jesus zu finden?', a: ['Einem Stern', 'Einem Engel', 'Einer Wolke', 'Einem Fluss'], r: 'Matthäus 2,9' },
  { q: 'Wer taufte Jesus?', a: ['Johannes der Täufer', 'Petrus', 'Andreas', 'Elia'], r: 'Matthäus 3,13' },
  { q: 'Wie viele Jünger erwählte Jesus?', a: ['Zwölf', 'Sieben', 'Zehn', 'Drei'], r: 'Lukas 6,13' },
  { q: 'Wozu machte Jesus das Wasser auf der Hochzeit zu Kana?', a: ['Zu Wein', 'Zu Milch', 'Zu Öl', 'Zu Honig'], r: 'Johannes 2,9' },
  { q: 'Wie viele Brote hatte der Knabe bei der Speisung der Fünftausend?', a: ['Fünf', 'Zwei', 'Sieben', 'Zwölf'], r: 'Johannes 6,9' },
  { q: 'Wer ging auf dem Wasser Jesus entgegen?', a: ['Petrus', 'Johannes', 'Andreas', 'Thomas'], r: 'Matthäus 14,29' },
  { q: 'Wer stieg auf einen Maulbeerbaum, um Jesus zu sehen?', a: ['Zachäus', 'Nikodemus', 'Bartimäus', 'Lazarus'], r: 'Lukas 19,4' },
  { q: 'Wen erweckte Jesus, nachdem er vier Tage im Grab gelegen hatte?', a: ['Lazarus', 'Jaïrus', 'Nikodemus', 'Simon'], r: 'Johannes 11,39' },
  { q: 'Was sucht der gute Hirte, als er die neunundneunzig zurücklässt?', a: ['Das eine verlorene Schaf', 'Einen verlorenen Groschen', 'Einen Wolf', 'Frisches Wasser'], r: 'Lukas 15,4' },
  { q: 'Wer verleugnete Jesus dreimal?', a: ['Petrus', 'Judas', 'Thomas', 'Johannes'], r: 'Lukas 22,61' },
  { q: 'Wer verriet Jesus?', a: ['Judas Iskariot', 'Petrus', 'Thomas', 'Matthäus'], r: 'Matthäus 26,14–16' },
  { q: 'An welchem Tag ist Jesus auferstanden?', a: ['Am dritten Tag', 'Am ersten Tag', 'Am siebten Tag', 'Am vierzigsten Tag'], r: '1. Korinther 15,4' },
  { q: 'Was ist in der Waffenrüstung Gottes das Wort Gottes?', a: ['Das Schwert des Geistes', 'Der Schild des Glaubens', 'Der Helm des Heils', 'Der Panzer der Gerechtigkeit'], r: 'Epheser 6,17' },
  { q: 'Wie heißt das erste Buch der Bibel?', a: ['1. Mose (Genesis)', '2. Mose (Exodus)', 'Psalmen', 'Matthäus'], r: '1. Mose 1,1' },
  { q: 'Wie viele Bücher hat das Neue Testament?', a: ['27', '39', '66', '12'], r: '' },
];

const BANK: Record<Locale, QuizItem[]> = { en: EN, de: DE };

export interface QuizRound {
  index: number;
  question: string;
  answers: string[];
  correct: number;
  ref: string;
}

/**
 * Pick a question not yet asked in this run and shuffle its answers; null once every question was
 * asked (a run never hears one twice, right or wrong).
 */
export function pickQuestion(locale: Locale, asked: Set<number>): QuizRound | null {
  const bank = BANK[locale] ?? EN;
  if (asked.size >= bank.length) return null;
  let index = Math.floor(Math.random() * bank.length);
  while (asked.has(index)) index = (index + 1) % bank.length;
  asked.add(index);
  const item = bank[index];
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { index, question: item.q, answers: order.map((i) => item.a[i]), correct: order.indexOf(0), ref: item.r };
}

export const QUIZ_COUNT = EN.length;
