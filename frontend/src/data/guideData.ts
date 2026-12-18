import type { UiLang } from '../types/api';

// Curated A1-A2 European Spanish reference dataset distilled from espanol-A1.pdf and espanol-A2.pdf.
export type TenseId =
  | 'imperfecto'
  | 'indefinido'
  | 'perfecto'
  | 'presente'
  | 'gerundio'
  | 'ir_a'
  | 'futuro'
  | 'condicional'
  | 'imperativo'
  | 'subjuntivo';

export type TenseZone = 'past' | 'present' | 'future' | 'mood';

export interface BilingualText {
  pl: string;
  en: string;
}

export interface TenseDefinition {
  id: TenseId;
  nameEs: string;
  shortName: string;
  level: 'A1' | 'A2';
  zone: TenseZone;
  formula: string;
  whenToUse: BilingualText;
  markers: readonly string[];
}

export interface TenseExampleLine {
  before: string;
  highlight: string;
  after: string;
  fullEs: string;
  translation: BilingualText;
}

export interface TenseScenario {
  id: string;
  label: BilingualText;
  infinitiveEs: string;
  lines: Record<TenseId, TenseExampleLine>;
}

export interface DecisionRuleItem {
  tag: string;
  useCase: BilingualText;
  exampleEs: string;
  translation: BilingualText;
}

export interface ContrastPair {
  leftLabel: string;
  leftEs: string;
  leftMeaning: BilingualText;
  rightLabel: string;
  rightEs: string;
  rightMeaning: BilingualText;
}

export interface GustarPerson {
  id: string;
  emphasis: string;
  pronoun: string;
  label: BilingualText;
}

export interface GustarVerb {
  id: string;
  singular: string;
  plural: string;
  meaning: BilingualText;
}

export interface GustarObject {
  id: string;
  textEs: string;
  isPlural: boolean;
  translation: BilingualText;
}

export interface SyntaxPattern {
  id: 'affirmative' | 'negative' | 'question' | 'reflexive';
  label: BilingualText;
  summary: BilingualText;
  blocks: readonly {
    role: BilingualText;
    token: string;
    accent?: 'vice' | 'ink' | 'muted';
  }[];
  fullEs: string;
  translation: BilingualText;
  tip: BilingualText;
}

export interface ConjugationGroup {
  tenseLabel: string;
  level: 'A1' | 'A2';
  persons: readonly string[];
  ar: readonly string[];
  er: readonly string[];
  ir: readonly string[];
  note: BilingualText;
}

export interface PeriphrasisCard {
  formulaEs: string;
  level: 'A1' | 'A2';
  meaning: BilingualText;
  exampleEs: string;
  translation: BilingualText;
}

export interface CommonTrapItem {
  level: 'A1' | 'A2';
  wrongEs: string;
  rightEs: string;
  why: BilingualText;
}

export interface IrregularSnapshotGroup {
  title: BilingualText;
  level: 'A1' | 'A2';
  subtitle: BilingualText;
  entries: readonly { base: string; forms: string }[];
}

export interface StreetExpression {
  phraseEs: string;
  meaning: BilingualText;
}

export function pickText(text: BilingualText, lang: UiLang): string {
  return lang === 'en' ? text.en : text.pl;
}

export const TENSE_DEFINITIONS: readonly TenseDefinition[] = [
  {
    id: 'imperfecto',
    nameEs: 'Pretérito Imperfecto',
    shortName: 'Imperfecto',
    level: 'A2',
    zone: 'past',
    formula: 'habl-aba · com-ía · viv-ía',
    whenToUse: {
      pl: 'Tło, opisy i dawne nawyki („kiedyś zawsze...”, „podczas gdy...”). Bez wyraźnego początku ani końca.',
      en: 'Background scenes, descriptions, and past habits ("used to...", "was doing..."). No sharp endpoint.',
    },
    markers: ['antes', 'siempre', 'todos los días', 'mientras', 'de pequeño'],
  },
  {
    id: 'indefinido',
    nameEs: 'Pretérito Indefinido',
    shortName: 'Indefinido',
    level: 'A2',
    zone: 'past',
    formula: 'habl-é · com-í · fui / tuve',
    whenToUse: {
      pl: 'Konkretny, zamknięty fakt w przeszłości oderwany od „dzisiaj” (wczoraj, w zeszłym roku, w 2022).',
      en: 'Completed one-off action in a finished past time frame (yesterday, last week, in 2022).',
    },
    markers: ['ayer', 'anoche', 'la semana pasada', 'el año pasado', 'en 2022'],
  },
  {
    id: 'perfecto',
    nameEs: 'Pretérito Perfecto',
    shortName: 'Perfecto',
    level: 'A2',
    zone: 'past',
    formula: 'he / has / ha + -ado / -ido',
    whenToUse: {
      pl: 'Przeszłość połączona z teraźniejszością („dzisiaj”, „w tym tygodniu”, doświadczenia życiowe „już / nigdy”).',
      en: 'Past connected to now ("today", "this week", or life experience with "ever / already / yet").',
    },
    markers: ['hoy', 'esta mañana', 'esta semana', 'ya', 'todavía no', 'nunca'],
  },
  {
    id: 'presente',
    nameEs: 'Presente de Indicativo',
    shortName: 'Presente',
    level: 'A1',
    zone: 'present',
    formula: 'habl-o · com-o · viv-o',
    whenToUse: {
      pl: 'Codzienne nawyki, fakty, aktualny stan i uniwersalne prawdy. Absolutny fundament rozmowy.',
      en: 'Daily routines, current facts, and general truths. The backbone of everyday Spanish.',
    },
    markers: ['normalmente', 'a menudo', 'los lunes', 'siempre', 'cada día'],
  },
  {
    id: 'gerundio',
    nameEs: 'Estar + Gerundio',
    shortName: 'Continuo',
    level: 'A1',
    zone: 'present',
    formula: 'estoy + -ando / -iendo',
    whenToUse: {
      pl: 'Czynność trwająca dokładnie w tej sekundzie („właśnie teraz robię...”).',
      en: 'Action happening right this second ("I am currently doing...").',
    },
    markers: ['ahora mismo', 'en este momento', 'ahora'],
  },
  {
    id: 'ir_a',
    nameEs: 'Ir a + Infinitivo',
    shortName: 'Futuro próximo',
    level: 'A1',
    zone: 'future',
    formula: 'voy / vas / va + a + bezokolicznik',
    whenToUse: {
      pl: 'Konkretny plan i bliska przyszłość („zamierzam”, „zaraz to zrobię”). Najczęściej słyszane w Hiszpanii!',
      en: 'Concrete plans and near future ("going to..."). The most frequent future form in spoken Spain Spanish.',
    },
    markers: ['luego', 'esta tarde', 'mañana', 'el fin de semana'],
  },
  {
    id: 'futuro',
    nameEs: 'Futuro Simple',
    shortName: 'Futuro',
    level: 'A2',
    zone: 'future',
    formula: 'infinitivo + -é / -ás / -á',
    whenToUse: {
      pl: 'Dalsze plany, obietnice, prognozy oraz przypuszczenia o teraźniejszości („pewnie już jest w domu”).',
      en: 'Longer-term plans, promises, predictions, and guesses about the present.',
    },
    markers: ['el próximo año', 'algún día', 'seguramente', 'en el futuro'],
  },
  {
    id: 'condicional',
    nameEs: 'Condicional Simple',
    shortName: 'Condicional',
    level: 'A2',
    zone: 'future',
    formula: 'infinitivo + -ía / -ías / -ía',
    whenToUse: {
      pl: 'Grzeczne prośby („chciałbym / czy mógłbyś”), rady oraz sytuacje hipotetyczne („zrobiłbym...”).',
      en: 'Polite requests ("I would like / could you"), advice, and hypothetical situations.',
    },
    markers: ['me gustaría', 'podría', 'en tu lugar', 'si tuviera tiempo'],
  },
  {
    id: 'imperativo',
    nameEs: 'Imperativo (tú)',
    shortName: 'Imperativo',
    level: 'A1',
    zone: 'mood',
    formula: 'habla / come / ven · ¡no hables!',
    whenToUse: {
      pl: 'Polecenia, wskazówki w mieście, zaproszenia („chodź!”, „spróbuj!”, „nie martw się!”).',
      en: 'Instructions, directions, invitations, and quick commands ("come!", "try it!", "don\'t worry!").',
    },
    markers: ['por favor', '¡mira!', '¡oye!', '¡no te preocupes!'],
  },
  {
    id: 'subjuntivo',
    nameEs: 'Presente de Subjuntivo',
    shortName: 'Subjuntivo',
    level: 'A2',
    zone: 'mood',
    formula: 'espero que habl-e / com-a',
    whenToUse: {
      pl: 'Życzenia, emocje i prośby przy zmianie podmiotu („mam nadzieję, że...”, „chcę, żebyś...”).',
      en: 'Wishes, hopes, and emotions when the subject changes ("I hope that you...", "I want you to...").',
    },
    markers: ['espero que', 'quiero que', 'ojalá', 'es importante que'],
  },
];

export const TENSE_SCENARIOS: readonly TenseScenario[] = [
  {
    id: 'coffee',
    label: { pl: 'Kawa w barze', en: 'Ordering coffee' },
    infinitiveEs: 'tomar un café',
    lines: {
      imperfecto: {
        before: 'Antes siempre ',
        highlight: 'tomaba',
        after: ' un café en este bar.',
        fullEs: 'Antes siempre tomaba un café en este bar.',
        translation: {
          pl: 'Kiedyś zawsze piłem kawę w tym barze.',
          en: 'Before, I always used to have a coffee at this bar.',
        },
      },
      indefinido: {
        before: 'Ayer ',
        highlight: 'tomé',
        after: ' un café con leche en el centro.',
        fullEs: 'Ayer tomé un café con leche en el centro.',
        translation: {
          pl: 'Wczoraj wypiłem kawę z mlekiem w centrum.',
          en: 'Yesterday I had a latte in the city center.',
        },
      },
      perfecto: {
        before: 'Hoy ya ',
        highlight: 'he tomado',
        after: ' dos cafés solo.',
        fullEs: 'Hoy ya he tomado dos cafés solo.',
        translation: {
          pl: 'Dzisiaj wypiłem już dwie czarne kawy.',
          en: 'Today I have already had two black coffees.',
        },
      },
      presente: {
        before: 'Cada mañana ',
        highlight: 'tomo',
        after: ' un café sin azúcar.',
        fullEs: 'Cada mañana tomo un café sin azúcar.',
        translation: {
          pl: 'Każdego ranka piję kawę bez cukru.',
          en: 'Every morning I have a coffee without sugar.',
        },
      },
      gerundio: {
        before: 'Ahora mismo ',
        highlight: 'estoy tomando',
        after: ' un café en la terraza.',
        fullEs: 'Ahora mismo estoy tomando un café en la terraza.',
        translation: {
          pl: 'Właśnie teraz piję kawę na tarasie.',
          en: 'Right now I am having a coffee on the terrace.',
        },
      },
      ir_a: {
        before: 'Luego ',
        highlight: 'voy a tomar',
        after: ' un café con Marta.',
        fullEs: 'Luego voy a tomar un café con Marta.',
        translation: {
          pl: 'Później zamierzam wypić kawę z Martą.',
          en: 'Later I am going to have a coffee with Marta.',
        },
      },
      futuro: {
        before: 'Mañana ',
        highlight: 'tomaré',
        after: ' un café antes del tren.',
        fullEs: 'Mañana tomaré un café antes del tren.',
        translation: {
          pl: 'Jutro wypiję kawę przed pociągiem.',
          en: 'Tomorrow I will have a coffee before the train.',
        },
      },
      condicional: {
        before: 'Con este frío ',
        highlight: 'tomaría',
        after: ' un café bien caliente.',
        fullEs: 'Con este frío tomaría un café bien caliente.',
        translation: {
          pl: 'Przy tym zimnie napiłbym się gorącej kawy.',
          en: 'In this cold, I would gladly have a piping hot coffee.',
        },
      },
      imperativo: {
        before: '¡',
        highlight: 'Toma',
        after: ' un café conmigo antes de salir!',
        fullEs: '¡Toma un café conmigo antes de salir!',
        translation: {
          pl: 'Napij się ze mną kawy przed wyjściem!',
          en: 'Have a coffee with me before you head out!',
        },
      },
      subjuntivo: {
        before: 'Quiero que ',
        highlight: 'tomes',
        after: ' un café tranquilo aquí.',
        fullEs: 'Quiero que tomes un café tranquilo aquí.',
        translation: {
          pl: 'Chcę, żebyś spokojnie wypił tu kawę.',
          en: 'I want you to enjoy a calm coffee here.',
        },
      },
    },
  },
  {
    id: 'madrid',
    label: { pl: 'Podróż do Madrytu', en: 'Trip to Madrid' },
    infinitiveEs: 'viajar a Madrid',
    lines: {
      imperfecto: {
        before: 'De joven ',
        highlight: 'viajaba',
        after: ' a Madrid cada verano.',
        fullEs: 'De joven viajaba a Madrid cada verano.',
        translation: {
          pl: 'Za młodu jeździłem do Madrytu każdego lata.',
          en: 'When I was younger I used to travel to Madrid every summer.',
        },
      },
      indefinido: {
        before: 'El mes pasado ',
        highlight: 'viajé',
        after: ' a Madrid en tren.',
        fullEs: 'El mes pasado viajé a Madrid en tren.',
        translation: {
          pl: 'W zeszłym miesiącu pojechałem do Madrytu pociągiem.',
          en: 'Last month I traveled to Madrid by train.',
        },
      },
      perfecto: {
        before: 'Este año ya ',
        highlight: 'he viajado',
        after: ' a Madrid dos veces.',
        fullEs: 'Este año ya he viajado a Madrid dos veces.',
        translation: {
          pl: 'W tym roku byłem już w Madrycie dwa razy.',
          en: 'This year I have already traveled to Madrid twice.',
        },
      },
      presente: {
        before: 'A menudo ',
        highlight: 'viajo',
        after: ' a Madrid por trabajo.',
        fullEs: 'A menudo viajo a Madrid por trabajo.',
        translation: {
          pl: 'Często jeżdżę do Madrytu służbowo.',
          en: 'I often travel to Madrid for work.',
        },
      },
      gerundio: {
        before: 'Ahora ',
        highlight: 'estoy viajando',
        after: ' a Madrid en AVE.',
        fullEs: 'Ahora estoy viajando a Madrid en AVE.',
        translation: {
          pl: 'Właśnie jadę do Madrytu szybkim pociągiem AVE.',
          en: 'Right now I am traveling to Madrid on the high-speed train.',
        },
      },
      ir_a: {
        before: 'En octubre ',
        highlight: 'voy a viajar',
        after: ' a Madrid unos días.',
        fullEs: 'En octubre voy a viajar a Madrid unos días.',
        translation: {
          pl: 'W październiku wybieram się na kilka dni do Madrytu.',
          en: 'In October I am going to travel to Madrid for a few days.',
        },
      },
      futuro: {
        before: 'Algún día ',
        highlight: 'viajaré',
        after: ' por toda España.',
        fullEs: 'Algún día viajaré por toda España.',
        translation: {
          pl: 'Kiedyś objeżdżę całą Hiszpanię.',
          en: 'Someday I will travel all across Spain.',
        },
      },
      condicional: {
        before: 'Si pudiera, ',
        highlight: 'viajaría',
        after: ' a Madrid este fin de semana.',
        fullEs: 'Si pudiera, viajaría a Madrid este fin de semana.',
        translation: {
          pl: 'Gdybym mógł, pojechałbym do Madrytu w ten weekend.',
          en: 'If I could, I would travel to Madrid this weekend.',
        },
      },
      imperativo: {
        before: '¡',
        highlight: 'Viaja',
        after: ' ligero y lleva solo una mochila!',
        fullEs: '¡Viaja ligero y lleva solo una mochila!',
        translation: {
          pl: 'Podróżuj na lekko i weź tylko plecak!',
          en: 'Travel light and bring just a backpack!',
        },
      },
      subjuntivo: {
        before: 'Espero que ',
        highlight: 'viajes',
        after: ' a Madrid muy pronto.',
        fullEs: 'Espero que viajes a Madrid muy pronto.',
        translation: {
          pl: 'Mam nadzieję, że wkrótce pojedziesz do Madrytu.',
          en: 'I hope you travel to Madrid very soon.',
        },
      },
    },
  },
  {
    id: 'speak',
    label: { pl: 'Mówić po hiszpańsku', en: 'Speaking Spanish' },
    infinitiveEs: 'hablar español',
    lines: {
      imperfecto: {
        before: 'Al principio ',
        highlight: 'hablaba',
        after: ' español muy despacio.',
        fullEs: 'Al principio hablaba español muy despacio.',
        translation: {
          pl: 'Na początku mówiłem po hiszpańsku bardzo wolno.',
          en: 'At first I used to speak Spanish very slowly.',
        },
      },
      indefinido: {
        before: 'Ayer ',
        highlight: 'hablé',
        after: ' español con el camarero.',
        fullEs: 'Ayer hablé español con el camarero.',
        translation: {
          pl: 'Wczoraj rozmawiałem po hiszpańsku z kelnerem.',
          en: 'Yesterday I spoke Spanish with the waiter.',
        },
      },
      perfecto: {
        before: 'Esta semana ',
        highlight: 'he hablado',
        after: ' español todos los días.',
        fullEs: 'Esta semana he hablado español todos los días.',
        translation: {
          pl: 'W tym tygodniu mówiłem po hiszpańsku codziennie.',
          en: 'This week I have spoken Spanish every single day.',
        },
      },
      presente: {
        before: 'Ya ',
        highlight: 'hablo',
        after: ' español sin miedo.',
        fullEs: 'Ya hablo español sin miedo.',
        translation: {
          pl: 'Mówię już po hiszpańsku bez strachu.',
          en: 'I already speak Spanish without fear.',
        },
      },
      gerundio: {
        before: 'Ahora mismo ',
        highlight: 'estoy hablando',
        after: ' español con Lucía.',
        fullEs: 'Ahora mismo estoy hablando español con Lucía.',
        translation: {
          pl: 'Właśnie teraz rozmawiam po hiszpańsku z Lucią.',
          en: 'Right now I am speaking Spanish with Lucia.',
        },
      },
      ir_a: {
        before: 'Hoy ',
        highlight: 'voy a hablar',
        after: ' español quince minutos.',
        fullEs: 'Hoy voy a hablar español quince minutos.',
        translation: {
          pl: 'Dzisiaj zamierzam rozmawiać po hiszpańsku 15 minut.',
          en: 'Today I am going to speak Spanish for fifteen minutes.',
        },
      },
      futuro: {
        before: 'En un año ',
        highlight: 'hablaré',
        after: ' español con soltura.',
        fullEs: 'En un año hablaré español con soltura.',
        translation: {
          pl: 'Za rok będę mówić po hiszpańsku płynnie.',
          en: 'In a year I will speak Spanish fluently.',
        },
      },
      condicional: {
        before: 'En tu lugar ',
        highlight: 'hablaría',
        after: ' español desde el primer día.',
        fullEs: 'En tu lugar hablaría español desde el primer día.',
        translation: {
          pl: 'Na Twoim miejscu mówiłbym po hiszpańsku od pierwszego dnia.',
          en: 'In your place I would speak Spanish from day one.',
        },
      },
      imperativo: {
        before: '¡',
        highlight: 'Habla',
        after: ' sin pensar demasiado en cada regla!',
        fullEs: '¡Habla sin pensar demasiado en cada regla!',
        translation: {
          pl: 'Mów bez zbytniego rozkminiania każdej reguły!',
          en: 'Speak without overthinking every single rule!',
        },
      },
      subjuntivo: {
        before: 'Es importante que ',
        highlight: 'hables',
        after: ' en voz alta cada día.',
        fullEs: 'Es importante que hables en voz alta cada día.',
        translation: {
          pl: 'Ważne, żebyś codziennie mówił na głos.',
          en: 'It is important that you speak out loud every day.',
        },
      },
    },
  },
  {
    id: 'ticket',
    label: { pl: 'Kupić bilet', en: 'Buying a ticket' },
    infinitiveEs: 'comprar un billete',
    lines: {
      imperfecto: {
        before: 'Antes ',
        highlight: 'compraba',
        after: ' los billetes en la taquilla.',
        fullEs: 'Antes compraba los billetes en la taquilla.',
        translation: {
          pl: 'Kiedyś kupowałem bilety w kasie.',
          en: 'Before, I used to buy tickets at the ticket window.',
        },
      },
      indefinido: {
        before: 'Anoche ',
        highlight: 'compré',
        after: ' un billete de ida y vuelta.',
        fullEs: 'Anoche compré un billete de ida y vuelta.',
        translation: {
          pl: 'Wczoraj wieczorem kupiłem bilet w obie strony.',
          en: 'Last night I bought a round-trip ticket.',
        },
      },
      perfecto: {
        before: 'Todavía no ',
        highlight: 'he comprado',
        after: ' el billete de vuelta.',
        fullEs: 'Todavía no he comprado el billete de vuelta.',
        translation: {
          pl: 'Jeszcze nie kupiłem biletu powrotnego.',
          en: 'I have not bought the return ticket yet.',
        },
      },
      presente: {
        before: 'Siempre ',
        highlight: 'compro',
        after: ' el billete por internet.',
        fullEs: 'Siempre compro el billete por internet.',
        translation: {
          pl: 'Zawsze kupuję bilet przez internet.',
          en: 'I always buy the ticket online.',
        },
      },
      gerundio: {
        before: 'Espera, ',
        highlight: 'estoy comprando',
        after: ' los billetes ahora.',
        fullEs: 'Espera, estoy comprando los billetes ahora.',
        translation: {
          pl: 'Czekaj, właśnie teraz kupuję bilety.',
          en: 'Hold on, I am buying the tickets right now.',
        },
      },
      ir_a: {
        before: 'Esta tarde ',
        highlight: 'voy a comprar',
        after: ' el billete del autobús.',
        fullEs: 'Esta tarde voy a comprar el billete del autobús.',
        translation: {
          pl: 'Dziś po południu kupię bilet na autobus.',
          en: 'This afternoon I am going to buy the bus ticket.',
        },
      },
      futuro: {
        before: 'La semana que viene ',
        highlight: 'compraré',
        after: ' el vuelo.',
        fullEs: 'La semana que viene compraré el vuelo.',
        translation: {
          pl: 'W przyszłym tygodniu kupię lot.',
          en: 'Next week I will buy the flight.',
        },
      },
      condicional: {
        before: 'Yo ',
        highlight: 'compraría',
        after: ' el billete hoy porque sube de precio.',
        fullEs: 'Yo compraría el billete hoy porque sube de precio.',
        translation: {
          pl: 'Kupiłbym bilet dzisiaj, bo cena idzie w górę.',
          en: 'I would buy the ticket today because the price is going up.',
        },
      },
      imperativo: {
        before: '¡',
        highlight: 'Compra',
        after: ' el billete antes de las ocho!',
        fullEs: '¡Compra el billete antes de las ocho!',
        translation: {
          pl: 'Kup bilet przed ósmą!',
          en: 'Buy the ticket before eight!',
        },
      },
      subjuntivo: {
        before: 'Ojalá ',
        highlight: 'compres',
        after: ' un billete barato para Valencia.',
        fullEs: 'Ojalá compres un billete barato para Valencia.',
        translation: {
          pl: 'Obyś kupił tani bilet do Walencji.',
          en: 'Hopefully you snag a cheap ticket to Valencia.',
        },
      },
    },
  },
];

export const SER_ESTAR_HAY_RULES: readonly DecisionRuleItem[] = [
  {
    tag: 'SER',
    useCase: {
      pl: 'Tożsamość, zawód, pochodzenie, cecha stała, godzina i data.',
      en: 'Identity, profession, origin, inherent trait, clock time, and dates.',
    },
    exampleEs: 'Soy de Polonia y el café es muy bueno aquí.',
    translation: { pl: 'Jestem z Polski i kawa jest tu świetna.', en: 'I am from Poland and the coffee is great here.' },
  },
  {
    tag: 'ESTAR',
    useCase: {
      pl: 'Lokalizacja konkretnej rzeczy/osoby, nastrój, stan chwilowy oraz Estar + gerundio.',
      en: 'Exact location of specific things/people, mood, temporary state, and ongoing actions.',
    },
    exampleEs: 'El hotel está cerca y hoy estoy muy contento.',
    translation: { pl: 'Hotel jest blisko i dzisiaj jestem bardzo zadowolony.', en: 'The hotel is nearby and today I am really happy.' },
  },
  {
    tag: 'HAY',
    useCase: {
      pl: 'Istnienie („jest / znajduje się / są”) z rzeczownikiem nieokreślonym (un, mucho, cyfry).',
      en: 'Existence ("there is / there are") with indefinite nouns (un, mucho, numbers).',
    },
    exampleEs: 'Hay una farmacia en la esquina y mucha gente.',
    translation: { pl: 'Na rogu jest apteka i dużo ludzi.', en: 'There is a pharmacy on the corner and lots of people.' },
  },
];

export const SER_ESTAR_CONTRASTS: readonly ContrastPair[] = [
  {
    leftLabel: 'SER',
    leftEs: 'Es aburrido',
    leftMeaning: { pl: 'Jest nudny (taki ma charakter)', en: 'He is boring (personality)' },
    rightLabel: 'ESTAR',
    rightEs: 'Está aburrido',
    rightMeaning: { pl: 'Nudzi się (w tej chwili)', en: 'He is bored (right now)' },
  },
  {
    leftLabel: 'SER',
    leftEs: 'Es listo',
    leftMeaning: { pl: 'Jest bystry / sprytny', en: 'He is clever / sharp' },
    rightLabel: 'ESTAR',
    rightEs: 'Está listo',
    rightMeaning: { pl: 'Jest gotowy (do wyjścia)', en: 'He is ready (to go)' },
  },
  {
    leftLabel: 'ESTAR',
    leftEs: 'El bar está aquí',
    leftMeaning: { pl: 'Ten konkretny bar jest tutaj', en: 'That specific bar is here' },
    rightLabel: 'HAY',
    rightEs: 'Hay un bar aquí',
    rightMeaning: { pl: 'Jest tu jakiś bar (istnieje)', en: 'There is a bar here (existence)' },
  },
];

export const POR_PARA_RULES: readonly DecisionRuleItem[] = [
  {
    tag: 'POR',
    useCase: {
      pl: 'Przyczyna („z powodu”), droga/trasa („przez”), pora dnia, cena/wymiana oraz czas trwania.',
      en: 'Cause ("because of"), route ("through"), part of day, price/exchange, and duration.',
    },
    exampleEs: 'Gracias por todo. Paseamos por el parque por la tarde.',
    translation: {
      pl: 'Dzięki za wszystko. Spacerujemy po parku po południu.',
      en: 'Thanks for everything. We walk through the park in the afternoon.',
    },
  },
  {
    tag: 'PARA',
    useCase: {
      pl: 'Cel („żeby”), odbiorca prezentu/rzeczy, kierunek podróży, termin („na kiedy”) oraz opinia.',
      en: 'Goal ("in order to"), recipient, destination, deadline ("by when"), and personal opinion.',
    },
    exampleEs: 'Este regalo es para ti. Estudio español para viajar.',
    translation: {
      pl: 'Ten prezent jest dla Ciebie. Uczę się hiszpańskiego, żeby podróżować.',
      en: 'This gift is for you. I study Spanish in order to travel.',
    },
  },
];

export const POR_PARA_CONTRASTS: readonly ContrastPair[] = [
  {
    leftLabel: 'POR',
    leftEs: 'Por la mañana',
    leftMeaning: { pl: 'Rano (pora dnia)', en: 'In the morning (time of day)' },
    rightLabel: 'PARA',
    rightEs: 'Para mañana',
    rightMeaning: { pl: 'Na jutro (termin / deadline)', en: 'By tomorrow (deadline)' },
  },
  {
    leftLabel: 'POR',
    leftEs: 'Lo hago por ti',
    leftMeaning: { pl: 'Robię to ze względu na Ciebie', en: 'I do it because of you' },
    rightLabel: 'PARA',
    rightEs: 'Esto es para ti',
    rightMeaning: { pl: 'To jest dla Ciebie (odbiorca)', en: 'This is for you (recipient)' },
  },
];

export const PAST_STORY_COMPARISON = {
  title: {
    pl: 'Jedna historia, trzy czasy przeszłe',
    en: 'One scene, all three past tenses together',
  },
  storyEs: 'Mientras llovía mucho, entré en un bar pequeño. Hoy ya he vuelto allí otra vez.',
  translation: {
    pl: 'Podczas gdy mocno padało (tło), wszedłem do małego baru (wydarzenie). Dzisiaj wróciłem tam już kolejny raz (dzisiaj).',
    en: 'While it was raining hard (background), I stepped into a small bar (event). Today I have already gone back there again (today).',
  },
  segments: [
    {
      tense: 'Imperfecto',
      phraseEs: 'Mientras llovía mucho',
      role: { pl: 'Tło / ciągły film', en: 'Continuous background' },
    },
    {
      tense: 'Indefinido',
      phraseEs: 'entré en un bar',
      role: { pl: 'Jeden konkretny punkt', en: 'Single interrupting event' },
    },
    {
      tense: 'Perfecto',
      phraseEs: 'Hoy ya he vuelto',
      role: { pl: 'Okno „dzisiaj” wciąż otwarte', en: '"Today" window still open' },
    },
  ] as const,
};

export const GUSTAR_PERSONS: readonly GustarPerson[] = [
  { id: 'yo', emphasis: 'A mí', pronoun: 'me', label: { pl: 'Ja', en: 'I' } },
  { id: 'tu', emphasis: 'A ti', pronoun: 'te', label: { pl: 'Ty', en: 'You (sg)' } },
  { id: 'el', emphasis: 'A él / ella', pronoun: 'le', label: { pl: 'On / Ona', en: 'He / She' } },
  { id: 'nosotros', emphasis: 'A nosotros', pronoun: 'nos', label: { pl: 'My', en: 'We' } },
  { id: 'vosotros', emphasis: 'A vosotros', pronoun: 'os', label: { pl: 'Wy', en: 'You (pl)' } },
  { id: 'ellos', emphasis: 'A ellos', pronoun: 'les', label: { pl: 'Oni', en: 'They' } },
];

export const GUSTAR_VERBS: readonly GustarVerb[] = [
  { id: 'gustar', singular: 'gusta', plural: 'gustan', meaning: { pl: 'podoba się / lubić', en: 'like' } },
  { id: 'encantar', singular: 'encanta', plural: 'encantan', meaning: { pl: 'uwielbiać', en: 'love' } },
  { id: 'apetecer', singular: 'apetece', plural: 'apetecen', meaning: { pl: 'mieć ochotę na', en: 'feel like' } },
  { id: 'importar', singular: 'importa', plural: 'importan', meaning: { pl: 'obchodzić / zależeć', en: 'matter to' } },
  { id: 'doler', singular: 'duele', plural: 'duelen', meaning: { pl: 'boli / bolą', en: 'hurts / ache' } },
];

export const GUSTAR_OBJECTS: readonly GustarObject[] = [
  { id: 'cafe', textEs: 'el café solo', isPlural: false, translation: { pl: 'czarna kawa (l.poj.)', en: 'black coffee (sg.)' } },
  { id: 'tapas', textEs: 'las tapas de jamón', isPlural: true, translation: { pl: 'tapas z szynką (l.mn.)', en: 'ham tapas (pl.)' } },
  { id: 'viajar', textEs: 'viajar en tren', isPlural: false, translation: { pl: 'podróżować pociągiem (czasownik)', en: 'traveling by train (verb)' } },
  { id: 'pies', textEs: 'los pies', isPlural: true, translation: { pl: 'stopy (l.mn. - idealne do doler)', en: 'feet (pl. - fits doler)' } },
];

export const SYNTAX_PATTERNS: readonly SyntaxPattern[] = [
  {
    id: 'affirmative',
    label: { pl: 'Twierdzenie', en: 'Statement' },
    summary: {
      pl: 'W hiszpańskim końcówka czasownika zdradza osobę, więc zaimek (Yo / Tú) zazwyczaj pomijamy.',
      en: 'Verb endings already show who is speaking, so subject pronouns (Yo / Tú) are usually dropped.',
    },
    blocks: [
      { role: { pl: 'Opcjonalny podmiot', en: 'Optional subject' }, token: '(Yo)', accent: 'muted' },
      { role: { pl: 'Czasownik', en: 'Verb' }, token: 'quiero', accent: 'vice' },
      { role: { pl: 'Dopełnienie', en: 'Object' }, token: 'una mesa', accent: 'ink' },
      { role: { pl: 'Miejsce', en: 'Place' }, token: 'en la terraza.', accent: 'muted' },
    ],
    fullEs: 'Quiero una mesa en la terraza.',
    translation: { pl: 'Poproszę stolik na tarasie.', en: 'I would like a table on the terrace.' },
    tip: {
      pl: 'Dodaj „Yo” tylko wtedy, gdy chcesz podkreślić kontrast: „Yo quiero té, pero ella prefiere café”.',
      en: 'Keep "Yo" only for contrast or emphasis: "Yo quiero té, pero ella prefiere café."',
    },
  },
  {
    id: 'negative',
    label: { pl: 'Przeczenie', en: 'Negative' },
    summary: {
      pl: '„No” stoi zawsze tuż przed odmienionym czasownikiem (lub przed zaimkiem me/te/se).',
      en: '"No" always sits directly before the conjugated verb (or right before me/te/se).',
    },
    blocks: [
      { role: { pl: 'Przeczenie', en: 'Negation' }, token: 'No', accent: 'vice' },
      { role: { pl: 'Czasownik', en: 'Verb' }, token: 'tengo', accent: 'ink' },
      { role: { pl: 'Drugie przeczenie', en: 'Double negative' }, token: 'ningún', accent: 'vice' },
      { role: { pl: 'Reszta', en: 'Rest' }, token: 'problema hoy.', accent: 'muted' },
    ],
    fullEs: 'No tengo ningún problema hoy.',
    translation: { pl: 'Nie mam dzisiaj żadnego problemu.', en: 'I have no problem at all today.' },
    tip: {
      pl: 'Podwójne przeczenie jest w hiszpańskim obowiązkowe: „No veo a nadie”, „No quiero nada”.',
      en: 'Double negatives are required in Spanish: "No veo a nadie", "No quiero nada."',
    },
  },
  {
    id: 'question',
    label: { pl: 'Pytanie', en: 'Question' },
    summary: {
      pl: 'Pytanie zaczyna się od odwróconego „¿”, potem idzie pytajnik z akcentem (qué/dónde/cuándo) i od razu czasownik.',
      en: 'Start with inverted "¿", follow with an accented question word (qué/dónde/cuándo), then the verb.',
    },
    blocks: [
      { role: { pl: 'Otwarcie + pytajnik', en: 'Question word' }, token: '¿A qué hora', accent: 'vice' },
      { role: { pl: 'Czasownik', en: 'Verb' }, token: 'sale', accent: 'ink' },
      { role: { pl: 'Podmiot', en: 'Subject' }, token: 'el tren', accent: 'ink' },
      { role: { pl: 'Kierunek', en: 'Destination' }, token: 'para Sevilla?', accent: 'muted' },
    ],
    fullEs: '¿A qué hora sale el tren para Sevilla?',
    translation: { pl: 'O której odjeżdża pociąg do Sewilli?', en: 'What time does the train to Seville leave?' },
    tip: {
      pl: 'Bez pytajnika wystarczy podnieść intonację na końcu: „¿Tienes la tarjeta de embarque?”.',
      en: 'For yes/no questions, keep the same word order and lift your intonation at the end.',
    },
  },
  {
    id: 'reflexive',
    label: { pl: 'Zwrotny (se)', en: 'Reflexive (se)' },
    summary: {
      pl: 'Zaimek zwrotny (me / te / se / nos / os / se) wskakuje przed odmieniony czasownik - a „no” stoi przed nim.',
      en: 'Reflexive pronouns (me / te / se / nos / os / se) go right before the verb, with "no" in front.',
    },
    blocks: [
      { role: { pl: 'Pora', en: 'Time' }, token: 'Normalmente', accent: 'muted' },
      { role: { pl: 'Zaimek zwrotny', en: 'Reflexive' }, token: 'me', accent: 'vice' },
      { role: { pl: 'Czasownik', en: 'Verb' }, token: 'levanto', accent: 'ink' },
      { role: { pl: 'Godzina', en: 'Clock time' }, token: 'a las siete.', accent: 'muted' },
    ],
    fullEs: 'Normalmente me levanto a las siete.',
    translation: { pl: 'Zazwyczaj wstaję o siódmej.', en: 'Normally I get up at seven.' },
    tip: {
      pl: 'Przy dwóch czasownikach (voy a levantarse -> voy a levantarme) możesz przykleić zaimek na końcu.',
      en: 'With an infinitive (voy a levantarme / me voy a levantar), both placements are natural.',
    },
  },
];

export const CONJUGATION_GROUPS: readonly ConjugationGroup[] = [
  {
    tenseLabel: 'Presente',
    level: 'A1',
    persons: ['yo', 'tú', 'él / ella', 'nosotros', 'vosotros', 'ellos'],
    ar: ['-o', '-as', '-a', '-amos', '-áis', '-an'],
    er: ['-o', '-es', '-e', '-emos', '-éis', '-en'],
    ir: ['-o', '-es', '-e', '-imos', '-ís', '-en'],
    note: {
      pl: 'Uwaga na częste oboczności w rdzeniu (poza nosotros/vosotros): e>ie (quiero), o>ue (puedo), e>i (pido).',
      en: 'Watch out for stem changes (outside nosotros/vosotros): e>ie (quiero), o>ue (puedo), e>i (pido).',
    },
  },
  {
    tenseLabel: 'Indefinido',
    level: 'A2',
    persons: ['yo', 'tú', 'él / ella', 'nosotros', 'vosotros', 'ellos'],
    ar: ['-é', '-aste', '-ó', '-amos', '-asteis', '-aron'],
    er: ['-í', '-iste', '-ió', '-imos', '-isteis', '-ieron'],
    ir: ['-í', '-iste', '-ió', '-imos', '-isteis', '-ieron'],
    note: {
      pl: 'Grupy -ER i -IR mają identyczne końcówki. Kluczowe nieregularne: fui (ir/ser), tuve, hice, pude, dije.',
      en: '-ER and -IR share identical endings. High-frequency irregulars: fui (ir/ser), tuve, hice, pude, dije.',
    },
  },
  {
    tenseLabel: 'Imperfecto',
    level: 'A2',
    persons: ['yo', 'tú', 'él / ella', 'nosotros', 'vosotros', 'ellos'],
    ar: ['-aba', '-abas', '-aba', '-ábamos', '-abais', '-aban'],
    er: ['-ía', '-ías', '-ía', '-íamos', '-íais', '-ían'],
    ir: ['-ía', '-ías', '-ía', '-íamos', '-íais', '-ían'],
    note: {
      pl: 'Najbardziej regularny czas w całym hiszpańskim - tylko 3 wyjątki: era (ser), iba (ir) i veía (ver)!',
      en: 'The cleanest tense in Spanish - only 3 irregular verbs in the entire language: era (ser), iba (ir), veía (ver)!',
    },
  },
  {
    tenseLabel: 'Futuro Simple',
    level: 'A2',
    persons: ['yo', 'tú', 'él / ella', 'nosotros', 'vosotros', 'ellos'],
    ar: ['inf + -é', 'inf + -ás', 'inf + -á', 'inf + -emos', 'inf + -éis', 'inf + -án'],
    er: ['inf + -é', 'inf + -ás', 'inf + -á', 'inf + -emos', 'inf + -éis', 'inf + -án'],
    ir: ['inf + -é', 'inf + -ás', 'inf + -á', 'inf + -emos', 'inf + -éis', 'inf + -án'],
    note: {
      pl: 'Doklejasz te same końcówki do całego bezokolicznika (hablaré). Krótkie rdzenie: tendré, podré, haré, saldré.',
      en: 'Append the same endings to the full infinitive (hablaré). Shortened stems: tendré, podré, haré, saldré.',
    },
  },
  {
    tenseLabel: 'Subjuntivo',
    level: 'A2',
    persons: ['yo', 'tú', 'él / ella', 'nosotros', 'vosotros', 'ellos'],
    ar: ['-e', '-es', '-e', '-emos', '-éis', '-en'],
    er: ['-a', '-as', '-a', '-amos', '-áis', '-an'],
    ir: ['-a', '-as', '-a', '-amos', '-áis', '-an'],
    note: {
      pl: 'Zasada „zamiany samogłosek”: -AR dostaje -e, a -ER/-IR dostają -a. Odpalasz po zmianie podmiotu (quiero que vengas), po ojalá i quizás.',
      en: 'The "vowel swap" rule: -AR takes -e, while -ER/-IR take -a. Triggered by a subject switch (quiero que vengas), ojalá, and quizás.',
    },
  },
];

export const PERIPHRASIS_CARDS: readonly PeriphrasisCard[] = [
  {
    formulaEs: 'Tener que + infinitivo',
    level: 'A1',
    meaning: { pl: 'Osobisty obowiązek („muszę...”)', en: 'Personal obligation ("have to...")' },
    exampleEs: 'Tengo que reservar el hotel hoy.',
    translation: { pl: 'Muszę dziś zarezerwować hotel.', en: 'I have to book the hotel today.' },
  },
  {
    formulaEs: 'Hay que + infinitivo',
    level: 'A1',
    meaning: { pl: 'Ogólna zasada („trzeba...”)', en: 'General rule ("one must...")' },
    exampleEs: 'Cada día hay que beber dos litros de agua.',
    translation: { pl: 'Codziennie trzeba pić dwa litry wody.', en: 'Every day you should drink two liters of water.' },
  },
  {
    formulaEs: 'Deber + infinitivo',
    level: 'A1',
    meaning: { pl: 'Powinność lub rada („powinieneś...”)', en: 'Advice or duty ("should...")' },
    exampleEs: 'Debes escuchar al médico, tiene razón.',
    translation: { pl: 'Powinieneś posłuchać lekarza, ma rację.', en: 'You should listen to the doctor, they are right.' },
  },
  {
    formulaEs: 'Acabar de + infinitivo',
    level: 'A2',
    meaning: { pl: 'Właśnie / dopiero co coś zrobić', en: 'Have just done something' },
    exampleEs: 'Acabo de volver a casa.',
    translation: { pl: 'Właśnie wróciłem do domu.', en: 'I have just got back home.' },
  },
  {
    formulaEs: 'Soler + infinitivo',
    level: 'A2',
    meaning: { pl: 'Zwyczaj („zazwyczaj robię...”)', en: 'Habit ("usually do...")' },
    exampleEs: 'Suelo levantarme a las siete.',
    translation: { pl: 'Zazwyczaj wstaję o siódmej.', en: 'I usually get up at seven.' },
  },
  {
    formulaEs: 'Volver a + infinitivo',
    level: 'A2',
    meaning: { pl: 'Zrobić coś ponownie („znowu...”)', en: 'Do something again' },
    exampleEs: '¿Puedes volver a ayudarme mañana?',
    translation: { pl: 'Możesz pomóc mi jeszcze raz jutro?', en: 'Can you help me again tomorrow?' },
  },
  {
    formulaEs: 'Empezar a + infinitivo',
    level: 'A2',
    meaning: { pl: 'Zacząć coś robić', en: 'Start doing something' },
    exampleEs: 'Empiezo a entender mucho más.',
    translation: { pl: 'Zaczynam rozumieć znacznie więcej.', en: 'I am starting to understand much more.' },
  },
  {
    formulaEs: 'Dejar de + infinitivo',
    level: 'A2',
    meaning: { pl: 'Przestać coś robić (rzucić nawyk)', en: 'Stop doing something (quit a habit)' },
    exampleEs: 'Tienes que dejar de fumar.',
    translation: { pl: 'Musisz przestać palić.', en: 'You have to stop smoking.' },
  },
  {
    formulaEs: 'Llevar + tiempo + gerundio',
    level: 'A2',
    meaning: { pl: 'Robić coś już od jakiegoś czasu', en: 'Have been doing for [duration]' },
    exampleEs: 'Llevo tres años estudiando español.',
    translation: { pl: 'Uczę się hiszpańskiego już trzy lata.', en: 'I have been studying Spanish for three years.' },
  },
  {
    formulaEs: 'Tardar + tiempo + en + inf.',
    level: 'A2',
    meaning: { pl: 'Coś zajmuje komuś ileś czasu', en: 'Take [duration] to do something' },
    exampleEs: 'Tardo una hora en llegar a casa.',
    translation: { pl: 'Dotarcie do domu zajmuje mi godzinę.', en: 'It takes me an hour to get home.' },
  },
  {
    formulaEs: 'Tener ganas de + infinitivo',
    level: 'A2',
    meaning: { pl: 'Mieć na coś ochotę', en: 'Feel like / look forward to' },
    exampleEs: 'Tenemos ganas de ir a las montañas.',
    translation: { pl: 'Mamy ochotę pojechać w góry.', en: 'We feel like heading to the mountains.' },
  },
  {
    formulaEs: 'Antes / después de + inf.',
    level: 'A2',
    meaning: { pl: 'Przed / po zrobieniu czegoś', en: 'Before / after doing something' },
    exampleEs: 'Después de correr voy a ducharme.',
    translation: { pl: 'Po bieganiu idę pod prysznic.', en: 'After running I am going to take a shower.' },
  },
];

// Six frequently confused A1-A2 word pairs sourced directly from espanol-A1.pdf and espanol-A2.pdf.
export const COMMON_PAIR_CONTRASTS: readonly ContrastPair[] = [
  {
    leftLabel: 'SABER',
    leftEs: 'Sé nadar / Sé la hora',
    leftMeaning: { pl: 'Umieć coś albo znać fakt', en: 'Know a fact or skill' },
    rightLabel: 'CONOCER',
    rightEs: 'Conozco Madrid',
    rightMeaning: { pl: 'Znać osobę, miasto lub miejsce', en: 'Know a person or place' },
  },
  {
    leftLabel: 'PEDIR',
    leftEs: 'Pido la cuenta',
    leftMeaning: { pl: 'Prosić o coś / zamawiać', en: 'Ask for / order something' },
    rightLabel: 'PREGUNTAR',
    rightEs: 'Pregunto la hora',
    rightMeaning: { pl: 'Pytać o informację', en: 'Ask a question' },
  },
  {
    leftLabel: 'MUY',
    leftEs: 'Es muy simpática',
    leftMeaning: { pl: 'Bardzo (+ przymiotnik / przysłówek)', en: 'Very (+ adjective / adverb)' },
    rightLabel: 'MUCHO',
    rightEs: 'Viajo mucho / mucho café',
    rightMeaning: { pl: 'Dużo (+ rzeczownik lub po czasowniku)', en: 'A lot (+ noun or after a verb)' },
  },
  {
    leftLabel: 'TAMBIÉN',
    leftEs: 'Yo también quiero té',
    leftMeaning: { pl: 'Też (wyłącznie w twierdzeniu)', en: 'Also / too (affirmative only)' },
    rightLabel: 'TAMPOCO',
    rightEs: 'Yo tampoco bebo vino',
    rightMeaning: { pl: 'Też nie (zawsze w przeczeniu)', en: 'Neither / not either (negative)' },
  },
  {
    leftLabel: 'LLEVAR',
    leftEs: 'Llevo el libro contigo',
    leftMeaning: { pl: 'Zabierać stąd / nosić (ubrania, brodę)', en: 'Take away / wear' },
    rightLabel: 'TRAER',
    rightEs: '¿Me trae la cuenta?',
    rightMeaning: { pl: 'Przynosić tutaj (do mówiącego)', en: 'Bring here (toward speaker)' },
  },
  {
    leftLabel: 'HACE',
    leftEs: 'Vine hace dos días',
    leftMeaning: { pl: 'Temu (cofamy się w przeszłość)', en: 'Ago (looking back)' },
    rightLabel: 'DENTRO DE',
    rightEs: 'Salgo dentro de dos días',
    rightMeaning: { pl: 'Za... (idziemy w przyszłość)', en: 'In... (looking ahead)' },
  },
];

// Ten classic A1-A2 mistakes drawn directly from Polish-speaker notes in espanol-A1.pdf and espanol-A2.pdf.
export const COMMON_TRAPS: readonly CommonTrapItem[] = [
  {
    level: 'A1',
    wrongEs: 'Soy calor / Estoy frío',
    rightEs: 'Tengo calor / Tengo frío',
    why: {
      pl: 'Gorąco, zimno, głód, pragnienie, sen, strach i racja idą zawsze z tener (mieć), nie z ser/estar.',
      en: 'Heat, cold, hunger, thirst, sleepiness, fear, and being right always use tener, not ser/estar.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Tengo veinticinco',
    rightEs: 'Tengo veinticinco años',
    why: {
      pl: 'Podając wiek po hiszpańsku nie ucinamy słowa años (chyba że ktoś właśnie zapytał o liczbę lat).',
      en: 'Always include años when stating your age in Spanish.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Mis cumpleaños son mañana',
    rightEs: 'Mi cumpleaños es mañana',
    why: {
      pl: 'El cumpleaños kończy się na -s, ale w hiszpańskim jest w liczbie pojedynczej!',
      en: 'El cumpleaños ends in -s yet stays grammatically singular in Spanish.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Un rojo coche',
    rightEs: 'Un coche rojo',
    why: {
      pl: 'Przymiotnik (kolor, cecha, narodowość) stawiamy po rzeczowniku i uzgadniamy rodzajem oraz liczbą.',
      en: 'Descriptive adjectives follow the noun and match its gender and number.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Yo gusto el café',
    rightEs: 'Me gusta el café',
    why: {
      pl: 'Dosłownie „kawa podoba się mnie” - czasownik dopasowujesz do rzeczy, a nie do osoby.',
      en: 'Literally "coffee pleases me" - conjugate gustar for the thing liked, not the person.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Insincero y irresponsable',
    rightEs: 'Insincero e irresponsable',
    why: {
      pl: 'Przed wyrazem na i- lub hi- zmieniamy y na e (a przed o- lub ho- zmieniamy o na u).',
      en: 'Before words starting with i-/hi-, y turns into e (and o turns into u before o-/ho-).',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Soy casado',
    rightEs: 'Estoy casado',
    why: {
      pl: 'Stan cywilny (casado, soltero, divorciado) oraz muerto w hiszpańskim łączą się z estar.',
      en: 'Marital status (casado, divorciado) and muerto pair with estar rather than ser.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'Me he levantado no / He roto me',
    rightEs: 'Hoy no me he levantado temprano',
    why: {
      pl: 'Zaimek zwrotny (me/te/se) stoi przed całą formą złożoną, a „no” zawsze przed nim.',
      en: 'Reflexive pronouns sit before the entire compound verb, with "no" placed right in front.',
    },
  },
  {
    level: 'A1',
    wrongEs: 'El tren sale en diez minutos',
    rightEs: 'El tren sale dentro de diez minutos',
    why: {
      pl: '„Za ileś czasu” w przyszłości wyrażamy naturalnie przez dentro de, nie przez en.',
      en: 'For "in [time]" referring to the future, European Spanish prefers dentro de over en.',
    },
  },
  {
    level: 'A2',
    wrongEs: 'También no quiero ir',
    rightEs: 'Tampoco quiero ir',
    why: {
      pl: 'Po przeczeniu „też nie” to zawsze tampoco (nigdy zbitka también no).',
      en: 'In negative sentences, "neither / not either" is always tampoco, never también no.',
    },
  },
];

export const IRREGULAR_SNAPSHOTS: readonly IrregularSnapshotGroup[] = [
  {
    title: { pl: 'Oboczności w Presente (bez nosotros / vosotros)', en: 'Presente stem changes (not nosotros / vosotros)' },
    level: 'A1',
    subtitle: { pl: 'Rdzeń zmienia się w 4 osobach, ale w nosotros i vosotros wraca do bezokolicznika.', en: 'Only four forms shift; nosotros and vosotros stay untouched.' },
    entries: [
      { base: 'e → ie', forms: 'pensar → pienso · querer → quiero · entender → entiendo · tener → tengo / tienes' },
      { base: 'o → ue', forms: 'poder → puedo · volver → vuelvo · dormir → duermo · encontrar → encuentro' },
      { base: 'e → i', forms: 'pedir → pido · repetir → repito · seguir → sigo · reírse → río' },
    ],
  },
  {
    title: { pl: '8 nieregularnych w Pretérito Perfecto', en: '8 key irregular Pretérito Perfecto participles' },
    level: 'A1',
    subtitle: { pl: 'Używasz ich po odmienionym haber (he / has / ha / hemos / habéis / han).', en: 'Pair directly with conjugated haber (he / has / ha / hemos / habéis / han).' },
    entries: [
      { base: 'hacer / decir', forms: 'hecho · dicho' },
      { base: 'ver / escribir', forms: 'visto · escrito' },
      { base: 'abrir / volver', forms: 'abierto · vuelto' },
      { base: 'romper / morir', forms: 'roto · muerto' },
    ],
  },
  {
    title: { pl: 'Krótkie nieregularne: Imperativo (tú) i Indefinido', en: 'High-frequency irregulars: Imperativo (tú) & Indefinido' },
    level: 'A2',
    subtitle: { pl: 'Najczęstsze formy ratujące w codziennej rozmowie.', en: 'The forms you hear in almost every conversation.' },
    entries: [
      { base: 'Imperativo (tú)', forms: 'tener → ten · hacer → haz · decir → di · ir → ve · ser → sé · salir → sal · venir → ven' },
      { base: 'Indefinido (yo)', forms: 'ir/ser → fui · tener → tuve · hacer → hice · poder → pude · querer → quise · saber → supe · venir → vine · decir → dije' },
    ],
  },
];

// Clean, everyday European Spanish conversational reactions from espanol-A2.pdf (Temat 5).
export const STREET_EXPRESSIONS: readonly StreetExpression[] = [
  { phraseEs: '¡Qué guay!', meaning: { pl: 'Ale super!', en: 'How cool!' } },
  { phraseEs: '¡Qué chulo!', meaning: { pl: 'Ale fajne!', en: 'So neat!' } },
  { phraseEs: '¡Qué rollo!', meaning: { pl: 'Ale nuda / lipa!', en: 'What a drag!' } },
  { phraseEs: '¡Qué va!', meaning: { pl: 'Nie ma mowy / skądże!', en: 'No way!' } },
  { phraseEs: '¡Jolín!', meaning: { pl: 'Kurczę / kurde!', en: 'Darn / oh man!' } },
  { phraseEs: 'Es muy majo', meaning: { pl: 'Jest bardzo sympatyczny', en: 'He is super nice' } },
  { phraseEs: 'Bueno, pues venga', meaning: { pl: 'Dobra, no to dalej', en: 'Alright, come on then' } },
  { phraseEs: '¡Vaya!', meaning: { pl: 'No, no / o rany!', en: 'Whoa / well!' } },
];
