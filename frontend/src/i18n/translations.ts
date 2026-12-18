import type { MascotState, UiLang } from '../types/api';

// Strongly typed, zero-dependency PL/EN dictionary powering natural personal Polish copy and full English Sandbox support.
export interface AppDictionary {
  nav: {
    home: string;
    studio: string;
    conversation: string;
    practice: string;
    guide: string;
    materials: string;
    weakSpots: string;
    appModesAria: string;
    appModesMobileAria: string;
    ownerBadge: string;
    logoutTitle: string;
    demoUnlockTitle: string;
    demoTurns: (remaining: number, max: number) => string;
    demoLimitReached: string;
    loading: string;
    unlockedNotice: string;
    loggedOutNotice: string;
    switchLangTitle: string;
  };
  mascot: Record<MascotState, string>;
  mascotInteract: {
    pokeAria: string;
    greetings: {
      morning: string;
      afternoon: string;
      evening: string;
    };
    tapQuotes: readonly string[];
    tickleQuotes: readonly string[];
  };
  nudge: {
    toggleLabel: string;
    offLabel: string;
    titleOn: string;
    titleOff: string;
    quotes: readonly string[];
    summaryFast: string;
    summarySlow: (count: number) => string;
  };
  sound: {
    muteTitle: string;
    unmuteTitle: string;
    activateTitle: string;
    muteAria: string;
    unmuteAria: string;
    audioLabel: string;
    mutedLabel: string;
  };
  audio: {
    play: string;
    stop: string;
    slower: string;
    autoplayBlocked: string;
  };
  recorder: {
    start: string;
    stopAndSend: string;
    hintDesktop: (maxSeconds: number) => string;
    hintTouch: (maxSeconds: number) => string;
    unsupportedBrowser: string;
    tooShort: string;
    noAudioCaptured: string;
    noVoiceDetected: string;
    micDenied: string;
    micNotFound: string;
    micStartFailed: string;
  };
  topicSelect: {
    randomLabel: string;
    searchPlaceholder: string;
    clearSearchAria: string;
    noMatches: string;
    demoTag: string;
  };
  grammarCard: {
    eyebrow: string;
  };
  pagination: {
    range: (start: number, end: number, total: number) => string;
    prevAria: string;
    nextAria: string;
  };
  ownerModal: {
    title: string;
    closeAria: string;
    description: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    cancel: string;
    unlock: string;
  };
  categories: Record<string, string>;
  mission: {
    changeTopic: string;
    finishAndReport: string;
    showSetting: string;
    hideSetting: string;
    goalsHeading: string;
  };
  conversation: {
    startButton: string;
    startingButton: string;
    luciaStarting: string;
    steps: readonly { num: string; title: string; desc: string }[];
    autoplayBlocked: string;
    demoLimitNotice: string;
    noSpeechNotice: string;
    goalsWrapUpNotice: string;
    userBubbleLabel: string;
    revealText: string;
    hideText: string;
    textShort: string;
    translate: string;
    hideTranslation: string;
    processingTurn: string;
    reportEyebrow: (completed: number, total: number) => string;
    reportIncompleteTitle: (completed: number, total: number) => string;
    reportFlawlessTitle: string;
    reportCompletedWithNotes: (count: number) => string;
    reportGoalsMetric: string;
    reportMistakesMetric: string;
    reportPausesMetric: string;
    newScenario: string;
    missedGoalsWarning: (missed: number) => string;
    goalDone: string;
    goalMissed: string;
    tableCategory: string;
    tableYouSaid: string;
    tableBetter: string;
    tableRule: string;
    generalCategory: string;
    noMistakesComplete: string;
    noMistakesSoFar: string;
  };
  practice: {
    startButton: string;
    startingButton: string;
    luciaStarting: string;
    steps: readonly { num: string; title: string; desc: string }[];
    demoLimitNotice: string;
    noSpeechNotice: string;
    autoplayBlocked: string;
    summaryEyebrow: (topicTitle: string) => string;
    summaryPartialEyebrow: (answered: number, total: number, topicTitle: string) => string;
    summaryTitle: string;
    perfectLabel: string;
    almostLabel: string;
    improveLabel: string;
    newSeries: string;
    changeTopic: string;
    activeEyebrow: string;
    finishButton: string;
    finishButtonShort: string;
    scoreAria: (perfect: number, almost: number, incorrect: number) => string;
    promptEyebrow: string;
    hintToggle: string;
    evaluating: string;
    waitingEyebrow: string;
    youSaid: string;
    noTranscript: string;
    optimalForm: string;
    enterShortcutHint: string;
    seeSummary: string;
    nextSentence: string;
  };
  errors: {
    aiRateLimit: string;
    demoQuotaExceeded: string;
    burstLimit: string;
    wrongPassword: string;
    ownerRequired: string;
    forbidden: string;
    notFound: string;
    ownerNotConfigured: string;
    upstreamOverloaded: string;
    genericServer: string;
    noConnection: string;
    unexpected: string;
  };
  seo: {
    homeDesc: string;
    studioDesc: string;
    conversationDesc: string;
    practiceDesc: string;
    guideDesc: string;
    materialsDesc: string;
    weakSpotsDesc: string;
  };
  a11y: {
    skipToContent: string;
    logoAlt: string;
    mascotAlt: (statusLabel: string) => string;
    playSpanishAria: string;
    stopAudioAria: string;
    slowSpanishAria: string;
    recordingStartedLive: string;
    recordingStoppedLive: string;
    soundOnLive: string;
    soundMutedLive: string;
    moreInfoAria: (topic: string) => string;
  };
  tooltips: {
    langSwitchHeading: string;
    langSwitchBody: string;
    demoCapsuleHeading: string;
    demoCapsuleBody: (maxTurns: number) => string;
    ownerCapsuleHeading: string;
    ownerCapsuleBody: string;
    logoutBody: string;
    soundDockHeading: string;
    soundDockBody: string;
    nudgeHeading: string;
    nudgeBody: string;
    audioPlayBody: string;
    audioSlowBody: string;
    revealTextBody: string;
    translateBody: string;
    missionGoalsHeading: string;
    missionGoalsBody: string;
    finishReportBody: string;
    drillScoreHeading: string;
    drillScoreBody: string;
    smartCheckHeading: string;
    smartCheckBody: string;
    tenseCompareBody: string;
  };
  guide: {
    eyebrow: string;
    title: string;
    jumpAria: string;
    jumpTimeline: string;
    jumpCompasses: string;
    jumpTraps: string;
    jumpSyntax: string;
    jumpEndings: string;
    jumpPeriphrases: string;
    checkerEyebrow: string;
    checkerTitle: string;
    checkerPlaceholder: string;
    checkerSubmit: string;
    checkerLoading: string;
    checkerTryLabel: string;
    checkerQuickSamples: readonly string[];
    checkerDemoLimit: string;
    checkerCachedTag: string;
    checkerStatusPerfect: string;
    checkerStatusCorrected: string;
    checkerStatusTranslated: string;
    checkerStatusRejected: string;
    checkerSpanishLabel: string;
    checkerTranslationLabel: string;
    checkerExampleLabel: string;
    checkerNoteLabel: string;
    timelineEyebrow: string;
    timelineTitle: string;
    timelineSubtitle: string;
    scenarioLabel: string;
    levelAll: string;
    compareToggleOn: string;
    compareToggleOff: string;
    compareSecondLabel: string;
    zonePast: string;
    zonePresent: string;
    zoneFuture: string;
    zoneMood: string;
    formulaLabel: string;
    markersLabel: string;
    compassEyebrow: string;
    compassTitle: string;
    compassSubtitle: string;
    tabSerEstar: string;
    tabPorPara: string;
    tabPastThree: string;
    tabGustar: string;
    tabCommonPairs: string;
    contrastsHeading: string;
    gustarPersonLabel: string;
    gustarVerbLabel: string;
    gustarObjectLabel: string;
    gustarResultLabel: string;
    gustarRuleHint: string;
    syntaxEyebrow: string;
    syntaxTitle: string;
    syntaxSubtitle: string;
    endingsEyebrow: string;
    endingsTitle: string;
    endingsSubtitle: string;
    endingsTabRegular: string;
    endingsTabIrregular: string;
    personColumn: string;
    trapsEyebrow: string;
    trapsTitle: string;
    trapsSubtitle: string;
    periphrasisEyebrow: string;
    periphrasisTitle: string;
    streetEyebrow: string;
    streetTitle: string;
  };
  footer: {
    tagline: string;
    backToTop: string;
    backToTopTooltip: string;
    githubLabel: string;
    githubTooltip: string;
    linkedinLabel: string;
    linkedinTooltip: string;
  };
  studio: {
    modeSwitchAria: string;
    eyebrow: string;
    stepMode: string;
    stepTopic: string;
    roleplayMeta: string;
    roleplayTagline: string;
    roleplayStageTag: string;
    drillMeta: string;
    drillTagline: string;
    drillStageTag: string;
    topicsCount: (count: number) => string;
    randomLabel: string;
    randomHint: string;
    levelLabel: string;
    hintDesktop: string;
    hintTouch: string;
    drillHintDesktop: string;
  };
  home: {
    eyebrow: string;
    heroLine1: string;
    heroLine2Prefix: string;
    heroLine2Accent: string;
    heroSubtitle: string;
    heroPrimaryCta: string;
    heroSecondaryCta: string;
    heroLuciaCaption: string;
    heroMeta: readonly string[];
    scrollCue: string;
    timelineAria: string;
    marqueeWords: readonly { text: string; accent?: boolean }[];
    manifestoEyebrow: string;
    manifestoLead: string;
    manifestoHighlight: string;
    manifestoAside: string;
    ch1: {
      eyebrow: string;
      title: string;
      cta: string;
      mockBlurred: string;
      mockUser: string;
      mockReply: string;
      mockPlay: string;
      mockGoalsLabel: string;
      mockGoals: readonly { text: string; done: boolean }[];
      mockTempo: string;
      mockRecord: string;
      mockUserLabel: string;
    };
    ch2: {
      eyebrow: string;
      title: string;
      cta: string;
      mockPromptLabel: string;
      mockPrompt: string;
      mockVerdict: string;
      mockAnswer: string;
      mockCardLabel: string;
      mockCardTitle: string;
      mockCardRule: string;
    };
    ch3: {
      eyebrow: string;
      title: string;
      cta: string;
      steps: readonly { num: string; title: string; desc: string }[];
      mockInputLabel: string;
      mockWrong: string;
      mockRight: string;
      mockTranslation: string;
      mockNote: string;
      mockAudio: string;
      mockZones: readonly { label: string; active?: boolean }[];
    };
    ch4: {
      eyebrow: string;
      title: string;
      ctaOwnerMaterials: string;
      ctaOwnerWeakSpots: string;
      ctaDemo: string;
      ctaUnlock: string;
      steps: readonly { num: string; title: string; desc: string }[];
      mockFileA1: string;
      mockStatsA1: string;
      mockFile: string;
      mockStats: string;
      mockMistake: string;
      mockFix: string;
      mockStreak: string;
      mockMistake2: string;
      mockFix2: string;
      mockStreak2: string;
    };
    splitLeft: {
      label: string;
      title: string;
      desc: string;
      cta: string;
    };
    splitRight: {
      label: string;
      title: string;
      desc: string;
      cta: string;
    };
  };
}

const PL_DICTIONARY: AppDictionary = {
  nav: {
    home: 'Start',
    studio: 'Studio',
    conversation: 'Rozmowa',
    practice: 'Trening',
    guide: 'Ściągawka',
    materials: 'Materiały',
    weakSpots: 'Wtopy',
    appModesAria: 'Tryby aplikacji',
    appModesMobileAria: 'Tryby aplikacji (mobile)',
    ownerBadge: 'Właściciel',
    logoutTitle: 'Wyloguj z Trybu Właściciela',
    demoUnlockTitle: 'Odblokuj prywatny Tryb Właściciela',
    demoTurns: (remaining, max) => `Demo · ${remaining}/${max}`,
    demoLimitReached: 'Demo · limit',
    loading: 'URUCHAMIAM HABLĘ...',
    unlockedNotice: 'Tryb Właściciela odblokowany - masz dostęp do swoich notatek i historii.',
    loggedOutNotice: 'Wylogowano. Wróciłeś do publicznego trybu Demo.',
    switchLangTitle: 'Zmień język trybu Demo (Polski / English)',
  },
  mascot: {
    idle: 'GOTOWA',
    listening: 'SŁUCHAM',
    thinking: 'MYŚLĘ',
    speaking: 'MÓWIĘ',
    happy: 'ŚWIETNIE',
    waiting: 'CZEKA...',
  },
  mascotInteract: {
    pokeAria: 'Kliknij Lucię, aby się przywitać',
    greetings: {
      morning: '¡Buenos días! Zaczynamy?',
      afternoon: '¡Buenas tardes! Gotowy na chwilę hiszpańskiego?',
      evening: '¡Buenas noches! Szybka rozgrzewka?',
    },
    tapQuotes: [
      '¡Vamos! Dajesz!',
      'Kawka gotowa - teraz Ty mówisz.',
      '¡Hola! Zaczynamy małą scenkę?',
      'Nie gryzę, błędy to paliwo.',
      '¡Perfecto! Kiedy startujemy?',
      'Jedno zdanie na głos robi różnicę.',
    ],
    tickleQuotes: [
      'Hej, łaskocze! Lepiej coś powiedz!',
      '¡Oye! To mikrofon jest od klikania.',
      'Dobra, dobra - wygrywasz, teraz po hiszpańsku!',
    ],
  },
  nudge: {
    toggleLabel: 'TEMPO',
    offLabel: 'TEMPO: WYŁ.',
    titleOn: 'Wyłącz 15-sekundowe przypomnienie Lucii',
    titleOff: 'Włącz 15-sekundowe przypomnienie Lucii na refleks',
    quotes: [
      'Haloo, jesteś tam? Kawa mi stygnie!',
      'Cisza w eterze - rzuć cokolwiek, choćby po swojemu!',
      '¿Hola? Mikrofon nie gryzie, obiecuję!',
      'Jeszcze moment i sama za Ciebie odpowiem!',
      'Spokojnie, to nie egzamin ustny - powiedz pierwszą myśl!',
      'Zegar tyka, a tapas same się nie zamówią!',
      'Halo, Madryt woła! Dalej tu na Ciebie czekam!',
      'Lepiej powiedzieć krzywo niż milczeć idealnie - dawaj!',
      'Zamyśliłeś się czy polujesz na idealny akcent?',
      'Puk, puk... słyszysz mnie? Klikaj mikrofon i jedziemy!',
    ],
    summaryFast: 'Refleks jak błyskawica - ani razu nie dałeś Lucii czekać 15 s. O to właśnie chodzi!',
    summarySlow: (count) =>
      count === 1
        ? 'Raz Lucia musiała zapukać po 15 s ciszy - następnym razem strzelaj pierwszą myślą od razu!'
        : `Lucia musiała Cię poganiać ${count} razy po 15 s ciszy - kawa ostygła, następnym razem bez długiego namysłu!`,
  },
  sound: {
    muteTitle: 'Wycisz muzykę i dźwięki w tle',
    unmuteTitle: 'Włącz muzykę i dźwięki aplikacji',
    activateTitle: 'Kliknij, aby uruchomić dźwięk w tle',
    muteAria: 'Wycisz dźwięki aplikacji',
    unmuteAria: 'Włącz dźwięki aplikacji',
    audioLabel: 'Audio',
    mutedLabel: 'Cisza',
  },
  audio: {
    play: 'Odtwórz',
    stop: 'Zatrzymaj',
    slower: 'Wolniej (0.8x)',
    autoplayBlocked: 'Przeglądarka zablokowała automatyczne odtwarzanie - kliknij „Odtwórz”.',
  },
  recorder: {
    start: 'Nagraj odpowiedź',
    stopAndSend: 'Zatrzymaj i wyślij',
    hintDesktop: (maxSeconds) => `KLIKNIJ LUB PRZYTRZYMAJ SPACJĘ (MAX ${maxSeconds}S)`,
    hintTouch: (maxSeconds) => `DOTKNIJ, ABY NAGRAĆ · MAX ${maxSeconds}S`,
    unsupportedBrowser: 'Twoja przeglądarka nie obsługuje mikrofonu albo strona nie działa przez HTTPS.',
    tooShort: 'Nagranie było za krótkie - przytrzymaj chwilę dłużej i spróbuj jeszcze raz.',
    noAudioCaptured: 'Mikrofon nie złapał żadnego dźwięku. Sprawdź ustawienia i spróbuj ponownie.',
    noVoiceDetected: 'Nie usłyszałam Twojego głosu - sprawdź mikrofon i powiedz zdanie jeszcze raz.',
    micDenied: 'Brak dostępu do mikrofonu. Zezwól przeglądarce na nagrywanie i spróbuj ponownie.',
    micNotFound: 'Nie wykryto podłączonego mikrofonu.',
    micStartFailed: 'Nie udało się uruchomić mikrofonu.',
  },
  topicSelect: {
    randomLabel: 'Zaskocz mnie - losuj temat',
    searchPlaceholder: 'Szukaj tematu albo poziomu (np. A2, Podróże)...',
    clearSearchAria: 'Wyczyść wyszukiwanie',
    noMatches: 'Brak pasujących tematów',
    demoTag: 'Demo',
  },
  grammarCard: {
    eyebrow: 'ŚCIĄGAWKA GRAMATYCZNA',
  },
  pagination: {
    range: (start, end, total) => `${start}–${end} z ${total}`,
    prevAria: 'Poprzednia strona',
    nextAria: 'Następna strona',
  },
  ownerModal: {
    title: 'Prywatny tryb właściciela',
    closeAria: 'Zamknij',
    description:
      'To moje prywatne zaplecze do codziennej nauki: odblokowuje import własnych PDF-ów, zapis sesji oraz śledzenie słabych punktów bez dziennych limitów trybu Demo.',
    passwordLabel: 'HASŁO DOSTĘPU',
    passwordPlaceholder: 'Wpisz hasło...',
    cancel: 'Anuluj',
    unlock: 'Odblokuj',
  },
  categories: {
    article: 'Rodzajnik',
    conjugation: 'Odmiana',
    preposition: 'Przyimek',
    accent: 'Akcent',
    vocabulary: 'Słownictwo',
    word_order: 'Szyk zdania',
  },
  mission: {
    changeTopic: 'Zmień temat',
    finishAndReport: 'Raport',
    showSetting: 'Opis sytuacji',
    hideSetting: 'Ukryj opis',
    goalsHeading: 'CELE MISJI',
  },
  conversation: {
    startButton: 'Rozpocznij rozmowę',
    startingButton: 'Układam scenkę...',
    luciaStarting: 'Lucia układa scenkę i dobiera cele...',
    steps: [
      {
        num: '01',
        title: 'Najpierw uszy, potem oczy',
        desc: 'Wypowiedzi Lucii są domyślnie rozmyte, żebyś najpierw ćwiczył słuch. Jeśli zgubisz wątek, jednym kliknięciem odsłonisz tekst albo tłumaczenie.',
      },
      {
        num: '02',
        title: 'Trzy konkretne cele',
        desc: 'Koniec z niezręcznym „o czym tu pogadać?”. Każda scenka ma trzy zadania - zamów kawę, poproś o rachunek albo zareklamuj danie. Odhaczają się same.',
      },
      {
        num: '03',
        title: 'Spokojny raport na koniec',
        desc: 'Potknięcia nie przerywają rozmowy. Lucia zbiera je dyskretnie w tle i dopiero na koniec pokazuje, co poszło krzywo, jak brzmi naturalniej i dlaczego.',
      },
    ],
    autoplayBlocked: 'Przeglądarka zablokowała automatyczne odtwarzanie - kliknij „Odtwórz” przy wypowiedzi Lucii.',
    demoLimitNotice: 'Dzienny limit trybu Demo został wykorzystany. Wróć po północy UTC albo zaloguj się jako właściciel.',
    noSpeechNotice: 'Nie usłyszałam Twojej wypowiedzi. Sprawdź mikrofon i spróbuj powiedzieć zdanie jeszcze raz.',
    goalsWrapUpNotice: 'Wszystkie cele misji odhaczone - możesz zakończyć rozmowę i zajrzeć do raportu.',
    userBubbleLabel: 'TWOJA WYPOWIEDŹ',
    revealText: 'Pokaż tekst',
    hideText: 'Ukryj tekst',
    textShort: 'Tekst',
    translate: 'Tłumacz',
    hideTranslation: 'Ukryj tłum.',
    processingTurn: 'Lucia słucha i układa odpowiedź...',
    reportEyebrow: (completed, total) => `PODSUMOWANIE ROZMOWY · CELE ${completed}/${total}`,
    reportIncompleteTitle: (completed, total) => `Przerwano przed końcem (${completed}/${total} celów)`,
    reportFlawlessTitle: 'Czysta robota - wszystko załatwione bezbłędnie',
    reportCompletedWithNotes: (count) => `Scenka zaliczona · rzeczy do dopracowania (${count})`,
    reportGoalsMetric: 'Cele',
    reportMistakesMetric: 'Uwagi',
    reportPausesMetric: 'Pauzy 15s',
    newScenario: 'Nowa rozmowa',
    missedGoalsWarning: (missed) =>
      `Zakończono rozmowę, zanim udało się odhaczyć ${missed} ${missed === 1 ? 'cel' : 'cele'}. Następnym razem spróbuj domknąć całą scenkę do końca.`,
    goalDone: 'ZAŁATWIONE',
    goalMissed: 'POMINIĘTE',
    tableCategory: 'Obszar',
    tableYouSaid: 'Powiedziałeś',
    tableBetter: 'Naturalniej',
    tableRule: 'O co chodzi',
    generalCategory: 'Ogólne',
    noMistakesComplete: 'Ani jednego potknięcia gramatycznego - Twoje zdania brzmiały naturalnie i pewnie.',
    noMistakesSoFar: 'W wypowiedziach, które zdążyłeś nagrać, nie było błędów językowych.',
  },
  practice: {
    startButton: 'Startuj trening',
    startingButton: 'Układam serię...',
    luciaStarting: 'Lucia dobiera 10 zdań pod wybrany zakres...',
    steps: [
      {
        num: '01',
        title: 'Konkretny werdykt od razu',
        desc: 'Po chwili wiesz, czy poszło idealnie, blisko czy do poprawki - razem z dokładnym zapisem tego, co model usłyszał z Twojego mikrofonu.',
      },
      {
        num: '02',
        title: 'Dwa tempa odsłuchu',
        desc: 'Lucia czyta wyłącznie naturalną wersję po hiszpańsku. Za szybko? Przycisk 0.8x zwalnia mowę wyraźnie i czysto, bez brzmienia ze starej kasety.',
      },
      {
        num: '03',
        title: 'Gramatyka w pigułce',
        desc: 'Zamiast czterech stron podręcznika dostajesz jedną konkretną zasadę i prosty schemat odmiany - dokładnie pod zdanie, nad którym pracujesz.',
      },
    ],
    demoLimitNotice: 'Dzienny limit trybu Demo został wykorzystany. Wróć po północy UTC albo zaloguj się jako właściciel.',
    noSpeechNotice: 'Nie usłyszałam Twojej wypowiedzi. Spróbuj nagrać to zdanie jeszcze raz.',
    autoplayBlocked: 'Przeglądarka zablokowała automatyczne odtwarzanie - kliknij „Odtwórz”, żeby odsłuchać wymowę.',
    summaryEyebrow: (topicTitle) => `SERIA UKOŃCZONA / ${topicTitle}`,
    summaryPartialEyebrow: (answered, total, topicTitle) => `ZAKOŃCZONO WCZEŚNIEJ · ${answered}/${total} / ${topicTitle}`,
    summaryTitle: 'Podsumowanie treningu',
    perfectLabel: 'Świetnie',
    almostLabel: 'Blisko',
    improveLabel: 'Do poprawy',
    newSeries: 'Jeszcze jedna seria',
    changeTopic: 'Zmień temat',
    activeEyebrow: 'TRENING',
    finishButton: 'Zakończ i wynik',
    finishButtonShort: 'Wynik',
    scoreAria: (perfect, almost, incorrect) => `Wynik: Świetnie ${perfect}, Blisko ${almost}, Do poprawy ${incorrect}`,
    promptEyebrow: 'POWIEDZ TO PO HISZPAŃSKU',
    hintToggle: 'Podpowiedź',
    evaluating: 'Sprawdzam Twoją odpowiedź...',
    waitingEyebrow: 'TWOJA KOLEJ - POWIEDZ TO NA GŁOS',
    youSaid: 'USŁYSZANO',
    noTranscript: 'Brak rozpoznanej wypowiedzi',
    optimalForm: 'NATURALNIE PO HISZPAŃSKU',
    enterShortcutHint: 'SKRÓT: ENTER - NASTĘPNE ZDANIE',
    seeSummary: 'Zobacz podsumowanie',
    nextSentence: 'Następne zdanie',
  },
  errors: {
    aiRateLimit: 'Model AI złapał chwilowy limit zapytań. Odczekaj kilkanaście sekund i spróbuj ponownie.',
    demoQuotaExceeded:
      'Dzienny limit publicznego trybu Demo został wyczerpany. Wróć po północy UTC albo zaloguj się jako właściciel.',
    burstLimit: 'Zwolnij odrobinę - w trybie Demo limit to 4 zapytania na minutę. Spróbuj ponownie za chwilę.',
    wrongPassword: 'Hasło nie pasuje.',
    ownerRequired: 'Ta sekcja wymaga zalogowania w Trybie Właściciela.',
    forbidden: 'Brak uprawnień do wykonania tej operacji.',
    notFound: 'Nie znaleziono tej sesji albo zasobu.',
    ownerNotConfigured: 'Hasło właściciela nie jest skonfigurowane na serwerze.',
    upstreamOverloaded: 'Usługa AI ma chwilowe przeciążenie. Odczekaj moment i spróbuj jeszcze raz.',
    genericServer: 'Coś poszło nie tak po stronie serwera. Spróbuj ponownie.',
    noConnection: 'Brak połączenia z serwerem aplikacji - sprawdź, czy backend działa.',
    unexpected: 'Wystąpił nieoczekiwany błąd.',
  },
  seo: {
    homeDesc:
      'Habla - głosowe studio hiszpańskiego europejskiego A1-A2 z Lucią. Zamień bierne czytanie notatek na swobodne mówienie na głos - bez konta w trybie Demo.',
    studioDesc:
      'Habla Studio - głosowe rozmowy sytuacyjne i szybkie serie 10 tłumaczeń po hiszpańsku (A1-A2) z Lucią w jednym miejscu.',
    conversationDesc:
      'Habla - głosowe rozmowy sytuacyjne po hiszpańsku (A1-A2) z Lucią, celami misji na żywo i cichym raportem błędów po zakończeniu.',
    practiceDesc:
      'Habla - szybki głosowy trening tłumaczeń 10 codziennych zdań z polskiego na hiszpański z natychmiastową wymową Lucii i ściągawką gramatyczną.',
    guideDesc:
      'Habla - interaktywna ściągawka z hiszpańskiego A1-A2: oś 10 czasów, kompas Ser/Estar/Hay i Por/Para, kreator Gustar, szyk zdania oraz szybki tłumacz i korektor z głosem Lucii.',
    materialsDesc: 'Habla - prywatna biblioteka materiałów PDF i oczyszczonego sylabusa tematów hiszpańskiego A1-A2.',
    weakSpotsDesc: 'Habla - dziennik słabych punktów gramatycznych i leksykalnych z regułą dwóch bezbłędnych powtórek.',
  },
  a11y: {
    skipToContent: 'Przejdź do treści głównej',
    logoAlt: 'Logo Habla',
    mascotAlt: (statusLabel) => `Lucia, hiszpańska mentorka głosowa - status: ${statusLabel}`,
    playSpanishAria: 'Odtwórz hiszpańską wypowiedź Lucii w normalnym tempie',
    stopAudioAria: 'Zatrzymaj odtwarzanie głosu Lucii',
    slowSpanishAria: 'Odtwórz hiszpańską wypowiedź Lucii wolniej (tempo 0.8x)',
    recordingStartedLive: 'Rozpoczęto nagrywanie mikrofonu',
    recordingStoppedLive: 'Zatrzymano nagrywanie i wysłano wypowiedź',
    soundOnLive: 'Dźwięk tła i efekty są włączone',
    soundMutedLive: 'Dźwięk aplikacji został wyciszony',
    moreInfoAria: (topic) => `Więcej informacji: ${topic}`,
  },
  tooltips: {
    langSwitchHeading: 'Język trybu Demo',
    langSwitchBody:
      'Przełącza interfejs, polecenia i tłumaczenia między polskim a angielskim. Sama nauka hiszpańskiego europejskiego pozostaje bez zmian.',
    demoCapsuleHeading: 'Publiczny tryb Demo',
    demoCapsuleBody: (maxTurns) =>
      `Masz ${maxTurns} darmowych tur dziennie bez rejestracji (reset o północy UTC) i bez zapisu w bazie. Kliknij, aby odblokować prywatny Tryb Właściciela.`,
    ownerCapsuleHeading: 'Prywatny skarbiec',
    ownerCapsuleBody:
      'Masz pełny dostęp bez dziennych limitów: własne materiały PDF, historię sesji oraz śledzenie słabych punktów.',
    logoutBody: 'Wyloguj się i wróć do publicznego trybu Demo.',
    soundDockHeading: 'Adaptacyjne audio',
    soundDockBody:
      'Subtelny ambient w tle i lekkie efekty dźwiękowe. Muzyka automatycznie cichnie, gdy mówi Lucia, i wycisza się całkowicie podczas nagrywania.',
    nudgeHeading: 'Refleks 15 s',
    nudgeBody:
      'Po 15 sekundach ciszy Lucia z humorem przypomni o odpowiedzi. Timer nie przerywa ćwiczenia ani nie odejmuje punktów - buduje płynny nawyk mówienia.',
    audioPlayBody: 'Odsłuchaj naturalną hiszpańską wymowę (es-ES) w normalnym tempie.',
    audioSlowBody: 'Wyraźne, zwolnione tempo 0.8x - idealne do wyłapania akcentu i końcówek czasowników.',
    revealTextBody: 'Wypowiedzi są domyślnie rozmyte, żebyś najpierw trenował słuch. Kliknij, aby odsłonić hiszpański zapis.',
    translateBody: 'Pokaż szybkie tłumaczenie na język polski, jeśli jakieś słówko albo zwrot Ci umknął.',
    missionGoalsHeading: 'Cele misji na żywo',
    missionGoalsBody:
      'Lucia na bieżąco wykrywa zrealizowane punkty podczas rozmowy. Wszystkie cele trafiają też do podsumowania na końcu scenki.',
    finishReportBody: 'Zamyka rozmowę i wyświetla spokojny raport z analizą celów oraz ewentualnych potknięć.',
    drillScoreHeading: 'Skala oceny serii',
    drillScoreBody:
      'Świetnie = naturalnie i poprawnie; Blisko = sens zachowany, drobny szczegół do szlifu; Do poprawy = wyraźny błąd gramatyczny lub leksykalny.',
    smartCheckHeading: 'Szybki korektor i tłumacz',
    smartCheckBody:
      'Wpisz słowo albo krótkie zdanie po hiszpańsku (do poprawy) lub po polsku (do tłumaczenia). Głos Lucii generuje się dopiero po kliknięciu Odtwórz, a powtarzane frazy lecą z pamięci 24 h.',
    tenseCompareBody: 'Włącz widok dwóch czasów obok siebie, żeby od razu zobaczyć różnicę w końcówce i znaczeniu.',
  },
  guide: {
    eyebrow: 'Ściągawka A1-A2',
    title: 'Ściągawka',
    jumpAria: 'Skocz do sekcji ściągawki',
    jumpTimeline: 'Czasy',
    jumpCompasses: 'Kompasy',
    jumpTraps: 'Pułapki',
    jumpSyntax: 'Szyk',
    jumpEndings: 'Odmiana',
    jumpPeriphrases: 'Peryfrazy',
    checkerEyebrow: 'SPRAWDŹ U LUCII · PL <-> ES',
    checkerTitle: 'Szybki tłumacz i korektor z wymową',
    checkerPlaceholder: 'Wpisz słowo lub zdanie po hiszpańsku albo po polsku...',
    checkerSubmit: 'Sprawdź',
    checkerLoading: 'Sprawdzam...',
    checkerTryLabel: 'Szybki test:',
    checkerQuickSamples: ['yo quero un cafe con lece', 'poproszę rachunek bez lodu', 'Ayer fui al cine con amigos'],
    checkerDemoLimit: 'Dzienny limit trybu Demo został wykorzystany. Wróć po północy UTC albo zaloguj się jako właściciel.',
    checkerCachedTag: 'Z pamięci 24 h',
    checkerStatusPerfect: 'Naturalnie i poprawnie',
    checkerStatusCorrected: 'Poprawiono pisownię / formę',
    checkerStatusTranslated: 'Przetłumaczono na hiszpański',
    checkerStatusRejected: 'Poza zakresem',
    checkerSpanishLabel: 'PO HISZPAŃSKU',
    checkerTranslationLabel: 'ZNACZENIE PO POLSKU',
    checkerExampleLabel: 'PRZYKŁAD W ZDANIU',
    checkerNoteLabel: 'KOMENTARZ LUCII',
    timelineEyebrow: 'INTERAKTYWNA OŚ CZASU',
    timelineTitle: 'Jedno zdanie przez wszystkie czasy A1-A2',
    timelineSubtitle:
      'Wybierz codzienną sytuację i przeklikaj oś od przeszłości po przyszłość i tryby. Od razu widzisz, jak zmienia się czasownik i jakie słowa-klucze go zdradzają.',
    scenarioLabel: 'WYBIERZ ZDANIE',
    levelAll: 'A1 + A2',
    compareToggleOn: 'Ukryj porównanie',
    compareToggleOff: 'Porównaj 2 czasy',
    compareSecondLabel: 'DRUGI CZAS DO PORÓWNANIA',
    zonePast: 'PRZESZŁOŚĆ',
    zonePresent: 'TERAZ',
    zoneFuture: 'PRZYSZŁOŚĆ / GDYBANIE',
    zoneMood: 'TRYBY',
    formulaLabel: 'SCHEMAT',
    markersLabel: 'SŁOWA-KLUCZE',
    compassEyebrow: 'KOMPASY DECYZYJNE',
    compassTitle: 'Pięć decyzji, które wracają w każdej rozmowie',
    compassSubtitle: 'Szybka mapa zamiast wykładu - co wybrać w trzy sekundy.',
    tabSerEstar: 'Ser / Estar / Hay',
    tabPorPara: 'Por / Para',
    tabPastThree: '3 czasy przeszłe',
    tabGustar: 'Gustar',
    tabCommonPairs: 'Częste pary',
    contrastsHeading: 'PARY, KTÓRE ZMIENIAJĄ SENS',
    gustarPersonLabel: 'KTO? (ODBIORCA)',
    gustarVerbLabel: 'CZASOWNIK',
    gustarObjectLabel: 'CO? (PODMIOT ZDANIA!)',
    gustarResultLabel: 'GOTOWE ZDANIE',
    gustarRuleHint:
      'W konstrukcjach typu gustar / apetecer / doler końcówka (-a albo -an) zależy od tego, CO Ci się podoba (l.poj. czy l.mn.), a NIE od osoby!',
    syntaxEyebrow: 'KLOCKI SKŁADNIOWE',
    syntaxTitle: 'Jak układać hiszpańskie zdanie',
    syntaxSubtitle: 'Kliknij typ zdania i zobacz, gdzie wskakuje „no”, zaimek zwrotny „me/te/se” i znak „¿”.',
    endingsEyebrow: 'ODMIANA I WYJĄTKI',
    endingsTitle: 'Końcówki regularne i kluczowe nieregularne',
    endingsSubtitle: 'Wzory odmiany z notatek A1-A2 oraz wyjątki, które słychać najczęściej.',
    endingsTabRegular: 'Końcówki',
    endingsTabIrregular: 'Nieregularne',
    personColumn: 'Osoba',
    trapsEyebrow: 'NAJCZĘSTSZE BŁĘDY POLAKÓW',
    trapsTitle: 'Dziesięć pułapek prosto z notatek A1-A2',
    trapsSubtitle: 'Rzeczy, które po polsku brzmią logicznie, a po hiszpańsku działają odwrotnie.',
    periphrasisEyebrow: 'PERYFRAZY I KONSTRUKCJE A1-A2',
    periphrasisTitle: 'Dwanaście gotowych schematów do rozmowy',
    streetEyebrow: 'Z ULICY · NA CO DZIEŃ',
    streetTitle: 'Osiem naturalnych reakcji z A2',
  },
  footer: {
    tagline: 'Mów po hiszpańsku. Na głos.',
    backToTop: 'Do góry',
    backToTopTooltip: 'Przewiń płynnie z powrotem na samą górę strony.',
    githubLabel: 'GitHub',
    githubTooltip: 'Kod źródłowy i architektura projektu Habla na GitHubie.',
    linkedinLabel: 'LinkedIn',
    linkedinTooltip: 'Profil autora projektu na LinkedIn.',
  },
  studio: {
    modeSwitchAria: 'Wybierz tryb ćwiczeń w Studio',
    eyebrow: 'Studio głosowe',
    stepMode: '01 / Tryb',
    stepTopic: '02 / Temat',
    roleplayMeta: 'Scenka · 3 cele',
    roleplayTagline: 'Naturalna rozmowa bez przerywania, z cichym raportem na koniec.',
    roleplayStageTag: '01 · Rozmowa · 3 cele',
    drillMeta: '10 zdań · refleks',
    drillTagline: 'Szybkie tłumaczenia na głos z natychmiastową korektą i wymową.',
    drillStageTag: '02 · Trening · 10 zdań',
    topicsCount: (count) =>
      `${count} ${count === 1 ? 'temat' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'tematy' : 'tematów'}`,
    randomLabel: 'Losowo',
    randomHint: 'Zakres losowany ze wszystkich dostępnych tematów (i aktywnych wtop w trybie właściciela).',
    levelLabel: 'Poziom',
    hintDesktop: 'Mikrofon albo spacja - mów spokojnie, we własnym tempie.',
    hintTouch: 'Dotknij mikrofon i mów spokojnie, we własnym tempie.',
    drillHintDesktop: 'Spacja do nagrania, Enter od razu do kolejnego zdania.',
  },
  home: {
    eyebrow: 'Studio głosowe · A1-A2',
    heroLine1: 'Przestań tylko czytać.',
    heroLine2Prefix: 'Zacznij ',
    heroLine2Accent: 'mówić.',
    heroSubtitle:
      'Prywatna pracownia hiszpańskiego z Lucią. Zamiast kolejnych fiszek i quizów klikasz mikrofon i po prostu rozmawiasz na głos.',
    heroPrimaryCta: 'Wejdź do Studio',
    heroSecondaryCta: 'Zobacz, jak to działa',
    heroLuciaCaption: 'Kliknij Lucię, żeby się przywitać',
    heroMeta: ['Poziom A1-A2', '100% na głos', 'Demo bez konta'],
    scrollCue: 'Przewiń w dół',
    timelineAria: 'Spis sekcji strony startowej',
    marqueeWords: [
      { text: 'ROZMOWA' },
      { text: 'TRENING' },
      { text: 'MÓW NA GŁOS', accent: true },
      { text: 'ŚCIĄGAWKA' },
      { text: 'ZERO STRESU' },
    ],
    manifestoEyebrow: 'HABLA',
    manifestoLead:
      'Czytanie notatek daje złudny spokój. Prawdziwy hiszpański zaczyna się dopiero w sekundzie, gdy musisz ',
    manifestoHighlight: 'odpowiedzieć na głos.',
    manifestoAside:
      'Habla pilnuje ściśle Twojego poziomu A1-A2, słucha bez przerywania i nie zamienia nauki w szkolny egzamin. Kilkanaście minut dziennie wystarcza, żeby przełamać ciszę.',
    ch1: {
      eyebrow: 'Rozdział 01 / Rozmowa na żywo',
      title: 'Naturalna scenka zamiast suchego testu',
      cta: 'Otwórz Rozmowę',
      mockBlurred: '¡Hola! ¿Qué deseas tomar hoy?',
      mockUser: 'Quiero un café con leche, por favor.',
      mockReply: '¡Perfecto! Ahora mismo te lo traigo.',
      mockPlay: 'Odtwórz',
      mockGoalsLabel: 'CELE MISJI · 2 / 3',
      mockGoals: [
        { text: 'Zamów kawę w barze', done: true },
        { text: 'Poproś o mleko do kawy', done: true },
        { text: 'Poproś o rachunek', done: false },
      ],
      mockTempo: 'TEMPO · 12S',
      mockRecord: 'Nagraj odpowiedź',
      mockUserLabel: 'TY',
    },
    ch2: {
      eyebrow: 'Rozdział 02 / Trening 10 zdań',
      title: 'Szybki refleks i korekta od ręki',
      cta: 'Uruchom Trening',
      mockPromptLabel: 'POWIEDZ PO HISZPAŃSKU',
      mockPrompt: 'Chcę kawę z mlekiem.',
      mockVerdict: 'Świetnie',
      mockAnswer: 'Quiero un café con leche.',
      mockCardLabel: 'MIKRO-KARTA',
      mockCardTitle: 'Querer (e → ie)',
      mockCardRule: 'yo quiero · tú quieres · nosotros queremos',
    },
    ch3: {
      eyebrow: 'Rozdział 03 / Ściągawka',
      title: 'Szybki rzut oka przed startem',
      cta: 'Przejrzyj Ściągawkę',
      steps: [
        {
          num: '01',
          title: 'Oś 10 czasów i trybów',
          desc: 'Przeklikaj jedno codzienne zdanie od przeszłości po przyszłość i porównaj dwa czasy obok siebie.',
        },
        {
          num: '02',
          title: 'Kompasy na trudne pary',
          desc: 'Ser/Estar/Hay, Por/Para, trzy czasy przeszłe i interaktywny kreator Gustar - bez ścian tekstu.',
        },
        {
          num: '03',
          title: 'Sprawdzacz z głosem Lucii',
          desc: 'Wpisz zdanie po polsku lub hiszpańsku. Dostaniesz tłumaczenie, poprawkę i naturalną wymowę.',
        },
      ],
      mockInputLabel: 'SPRAWDŹ U LUCII',
      mockWrong: 'yo quero un cafe con lece',
      mockRight: 'Yo quiero un café con leche.',
      mockTranslation: 'Chcę kawę z mlekiem.',
      mockNote: 'Dodałam brakujący akcent w słowie café oraz poprawiłam literówki w quiero i leche.',
      mockAudio: 'Odtwórz · 0.8x',
      mockZones: [
        { label: 'Imperfecto' },
        { label: 'Indefinido', active: true },
        { label: 'Presente' },
        { label: 'Futuro' },
      ],
    },
    ch4: {
      eyebrow: 'Rozdział 04 / Baza i wtopy',
      title: 'Notatki, które naprawdę pracują',
      ctaOwnerMaterials: 'Otwórz Materiały',
      ctaOwnerWeakSpots: 'Zobacz Wtopy',
      ctaDemo: 'Wypróbuj tematy Demo',
      ctaUnlock: 'Tryb Właściciela',
      steps: [
        {
          num: '01',
          title: 'Własne materiały PDF',
          desc: 'Wrzucasz notatki z kursu, a Habla dzieli je na tematy i oczyszcza z literówek do poprawnego hiszpańskiego.',
        },
        {
          num: '02',
          title: 'Cichy dziennik wtop',
          desc: 'Każde potknięcie z rozmowy i treningu trafia automatycznie na listę do ponownego przećwiczenia.',
        },
        {
          num: '03',
          title: 'Dwa trafienia i z głowy',
          desc: 'Dwie bezbłędne odpowiedzi z rzędu w Treningu oznaczają błąd jako opanowany. Prosta pętla.',
        },
      ],
      mockFileA1: 'espanol-A1.pdf',
      mockStatsA1: '56 tematów · 1 747 zwrotów',
      mockFile: 'espanol-A2.pdf',
      mockStats: '50 tematów · 1 805 zwrotów',
      mockMistake: 'la problema',
      mockFix: 'el problema',
      mockStreak: '2 / 2 OPANOWANE',
      mockMistake2: 'yo quero',
      mockFix2: 'yo quiero',
      mockStreak2: '1 / 2 W TOKU',
    },
    splitLeft: {
      label: 'STUDIO / TRYB 01',
      title: 'Rozmowa',
      desc: 'Swobodna scenka sytuacyjna z trzema celami misji i spokojnym raportem błędów na koniec.',
      cta: 'Zacznij rozmawiać',
    },
    splitRight: {
      label: 'STUDIO / TRYB 02',
      title: 'Trening',
      desc: 'Dokładnie dziesięć krótkich zdań do powiedzenia na głos z natychmiastową korektą Lucii.',
      cta: 'Odpal 10 zdań',
    },
  },
};

const EN_DICTIONARY: AppDictionary = {
  nav: {
    home: 'Start',
    studio: 'Studio',
    conversation: 'Conversation',
    practice: 'Practice',
    guide: 'Cheat Sheet',
    materials: 'Materials',
    weakSpots: 'Slip-ups',
    appModesAria: 'App modes',
    appModesMobileAria: 'App modes (mobile)',
    ownerBadge: 'Owner',
    logoutTitle: 'Sign out of Owner Mode',
    demoUnlockTitle: 'Unlock private Owner Vault',
    demoTurns: (remaining, max) => `Demo · ${remaining}/${max}`,
    demoLimitReached: 'Demo · limit',
    loading: 'STARTING HABLA...',
    unlockedNotice: 'Owner Vault unlocked - private study notes and history enabled.',
    loggedOutNotice: 'Signed out. Back in Public Demo mode.',
    switchLangTitle: 'Switch Demo interface & coaching language (PL / EN)',
  },
  mascot: {
    idle: 'READY',
    listening: 'LISTENING',
    thinking: 'THINKING',
    speaking: 'SPEAKING',
    happy: 'NAILED IT',
    waiting: 'WAITING...',
  },
  mascotInteract: {
    pokeAria: 'Tap Lucia to say hello',
    greetings: {
      morning: '¡Buenos días! Ready to speak?',
      afternoon: '¡Buenas tardes! Up for a quick chat?',
      evening: '¡Buenas noches! One quick warm-up?',
    },
    tapQuotes: [
      '¡Vamos! Your turn!',
      'Coffee is ready - let us talk.',
      '¡Hola! Fancy a quick scene?',
      'Mistakes are just fuel here.',
      '¡Perfecto! Whenever you are ready.',
      'One spoken sentence beats ten read silently.',
    ],
    tickleQuotes: [
      'Hey, that tickles! Say something instead!',
      '¡Oye! The mic button is the one to tap.',
      'Alright, you win - now try it in Spanish!',
    ],
  },
  nudge: {
    toggleLabel: 'PACE',
    offLabel: 'PACE: OFF',
    titleOn: 'Turn off Lucia 15-second speaking nudge',
    titleOff: 'Turn on Lucia 15-second speaking reflex nudge',
    quotes: [
      'Hellooo, still there? My coffee is getting cold!',
      'Radio silence - throw something out there, even imperfectly!',
      '¿Hola? The microphone does not bite, I promise!',
      'One more second and I am answering this myself!',
      'Relax, not a viva exam - say the first phrase that comes up!',
      'Clock is ticking and those tapas will not order themselves!',
      'Earth to Madrid! Still waiting right here for you!',
      'Messy Spanish beats perfect silence every time - go for it!',
      'Lost in thought or hunting for the textbook phrasing?',
      'Knock, knock... still with me? Hit the mic and jump in!',
    ],
    summaryFast: 'Lightning-fast reflexes - you never once left Lucia waiting 15s. That is the flow!',
    summarySlow: (count) =>
      count === 1
        ? 'Lucia had to knock once after 15s of silence - next time jump in with your first instinct!'
        : `Lucia had to nudge you ${count} times after 15s of silence - her coffee went cold, trust your gut next round!`,
  },
  sound: {
    muteTitle: 'Mute background music and sounds',
    unmuteTitle: 'Enable background music and sounds',
    activateTitle: 'Click to start background audio',
    muteAria: 'Mute app audio',
    unmuteAria: 'Unmute app audio',
    audioLabel: 'Audio',
    mutedLabel: 'Muted',
  },
  audio: {
    play: 'Play',
    stop: 'Stop',
    slower: 'Slower (0.8x)',
    autoplayBlocked: 'Your browser blocked autoplay - hit "Play" to listen.',
  },
  recorder: {
    start: 'Record reply',
    stopAndSend: 'Stop & send',
    hintDesktop: (maxSeconds) => `CLICK OR HOLD SPACEBAR (MAX ${maxSeconds}S)`,
    hintTouch: (maxSeconds) => `TAP TO RECORD · MAX ${maxSeconds}S`,
    unsupportedBrowser: 'Your browser does not support microphone recording or requires HTTPS.',
    tooShort: 'Recording was too short - hold a bit longer and try again.',
    noAudioCaptured: 'No audio was captured. Check your microphone and try again.',
    noVoiceDetected: "I didn't catch your voice - check your microphone and try speaking again.",
    micDenied: 'Microphone permission was denied. Allow access in your browser and try again.',
    micNotFound: 'No microphone was detected on this device.',
    micStartFailed: 'Could not start microphone recording.',
  },
  topicSelect: {
    randomLabel: 'Surprise me - pick a random topic',
    searchPlaceholder: 'Search topic or level (e.g. A2, Travel)...',
    clearSearchAria: 'Clear search',
    noMatches: 'No matching topics',
    demoTag: 'Demo',
  },
  grammarCard: {
    eyebrow: 'GRAMMAR CHEAT SHEET',
  },
  pagination: {
    range: (start, end, total) => `${start}–${end} of ${total}`,
    prevAria: 'Previous page',
    nextAria: 'Next page',
  },
  ownerModal: {
    title: 'Private Owner Vault',
    closeAria: 'Close',
    description:
      'This is my personal daily study vault: unlocking it enables custom PDF note imports, persistent history, weak-spot tracking, and removes Public Demo limits.',
    passwordLabel: 'OWNER PASSWORD',
    passwordPlaceholder: 'Enter password...',
    cancel: 'Cancel',
    unlock: 'Unlock',
  },
  categories: {
    article: 'Article',
    conjugation: 'Conjugation',
    preposition: 'Preposition',
    accent: 'Accent',
    vocabulary: 'Vocabulary',
    word_order: 'Word order',
  },
  mission: {
    changeTopic: 'Change topic',
    finishAndReport: 'Report',
    showSetting: 'Scene details',
    hideSetting: 'Hide details',
    goalsHeading: 'MISSION GOALS',
  },
  conversation: {
    startButton: 'Start talking',
    startingButton: 'Setting the scene...',
    luciaStarting: 'Lucia is setting the scene and goals...',
    steps: [
      {
        num: '01',
        title: 'Ears first, text second',
        desc: "Lucia's replies stay blurred by default so your brain trains real listening first. Lost the thread? One click reveals the Spanish text or a quick English translation.",
      },
      {
        num: '02',
        title: 'Three concrete goals',
        desc: 'No awkward "so what should we talk about?" pauses. Every scene gives you three real tasks - order tapas, ask about your flight, or grab the bill - ticking off live as you go.',
      },
      {
        num: '03',
        title: 'Quiet audit, clean report',
        desc: 'Mistakes never break the flow of conversation. Lucia silently logs grammar or vocabulary slips in the background and lays them out clearly once you wrap up.',
      },
    ],
    autoplayBlocked: 'Your browser blocked autoplay - click "Play" on Lucia\'s message.',
    demoLimitNotice: 'Public Demo daily turn limit reached. Come back after midnight UTC or unlock Owner mode.',
    noSpeechNotice: "I didn't catch your voice. Check your microphone and try saying that again.",
    goalsWrapUpNotice: 'All three goals ticked off - feel free to finish up and check your report.',
    userBubbleLabel: 'YOU SAID',
    revealText: 'Show text',
    hideText: 'Hide text',
    textShort: 'Text',
    translate: 'Translate',
    hideTranslation: 'Hide trans.',
    processingTurn: 'Lucia is listening and replying...',
    reportEyebrow: (completed, total) => `CONVERSATION REPORT · GOALS ${completed}/${total}`,
    reportIncompleteTitle: (completed, total) => `Wrapped up early (${completed}/${total} goals)`,
    reportFlawlessTitle: 'Clean sweep - every goal hit with zero mistakes',
    reportCompletedWithNotes: (count) => `Mission complete · notes to polish (${count})`,
    reportGoalsMetric: 'Goals',
    reportMistakesMetric: 'Notes',
    reportPausesMetric: '15s pauses',
    newScenario: 'New conversation',
    missedGoalsWarning: (missed) =>
      `You wrapped up with ${missed} ${missed === 1 ? 'goal' : 'goals'} still open. Next round, try steering the chat all the way through.`,
    goalDone: 'COMPLETED',
    goalMissed: 'MISSED',
    tableCategory: 'Area',
    tableYouSaid: 'You said',
    tableBetter: 'More natural',
    tableRule: 'Why',
    generalCategory: 'General',
    noMistakesComplete: 'Zero grammar slips - your Spanish sounded natural and confident.',
    noMistakesSoFar: 'No language mistakes were logged in the lines you recorded so far.',
  },
  practice: {
    startButton: 'Start practice',
    startingButton: 'Building set...',
    luciaStarting: 'Lucia is putting together 10 sentences...',
    steps: [
      {
        num: '01',
        title: 'Instant honest feedback',
        desc: 'Within a moment you see whether it was spot-on, close, or needs work - along with what the model actually heard from your mic.',
      },
      {
        num: '02',
        title: 'Two playback speeds',
        desc: 'Lucia reads only the clean Spanish phrasing. Moving too fast? Hit 0.8x to slow it down clearly without robotic distortion.',
      },
      {
        num: '03',
        title: 'Bite-sized grammar',
        desc: 'Instead of four textbook pages, you get one crisp rule and conjugation pattern tailored directly to the sentence in front of you.',
      },
    ],
    demoLimitNotice: 'Public Demo daily turn limit reached. Come back after midnight UTC or unlock Owner mode.',
    noSpeechNotice: "I didn't catch your voice. Try speaking this sentence again.",
    autoplayBlocked: 'Your browser blocked autoplay - click "Play" to hear the Spanish phrasing.',
    summaryEyebrow: (topicTitle) => `SET COMPLETE / ${topicTitle}`,
    summaryPartialEyebrow: (answered, total, topicTitle) => `ENDED EARLY · ${answered}/${total} / ${topicTitle}`,
    summaryTitle: 'Practice wrap-up',
    perfectLabel: 'Nailed it',
    almostLabel: 'Close',
    improveLabel: 'Needs work',
    newSeries: 'Run another set',
    changeTopic: 'Change topic',
    activeEyebrow: 'PRACTICE',
    finishButton: 'Finish & summary',
    finishButtonShort: 'Summary',
    scoreAria: (perfect, almost, incorrect) => `Score: Nailed it ${perfect}, Close ${almost}, Needs work ${incorrect}`,
    promptEyebrow: 'SAY THIS IN SPANISH',
    hintToggle: 'Hint',
    evaluating: 'Checking your answer...',
    waitingEyebrow: 'YOUR TURN - SAY IT OUT LOUD',
    youSaid: 'HEARD',
    noTranscript: 'No speech recognized',
    optimalForm: 'NATURAL SPANISH',
    enterShortcutHint: 'SHORTCUT: ENTER - NEXT SENTENCE',
    seeSummary: 'See wrap-up',
    nextSentence: 'Next sentence',
  },
  errors: {
    aiRateLimit: 'The AI service hit a temporary rate limit. Wait a few seconds and try again.',
    demoQuotaExceeded:
      'Public Demo daily quota reached. Come back after midnight UTC or sign in to Owner mode.',
    burstLimit: 'Slow down a touch - Public Demo allows 4 requests per minute. Try again shortly.',
    wrongPassword: 'Incorrect owner password.',
    ownerRequired: 'Owner Mode sign-in is required for this action.',
    forbidden: 'You do not have permission to perform this action.',
    notFound: 'That session or resource could not be found.',
    ownerNotConfigured: 'Owner authentication is not configured on the server.',
    upstreamOverloaded: 'The AI service is briefly overloaded. Wait a moment and try again.',
    genericServer: 'Something went wrong talking to the server. Please try again.',
    noConnection: 'Cannot reach the application server - check your connection.',
    unexpected: 'An unexpected error occurred.',
  },
  seo: {
    homeDesc:
      'Habla - voice-first European Spanish (A1-A2) speaking studio with Lucia. Turn passive reading notes into active spoken fluency - try the Demo with no account.',
    studioDesc:
      'Habla Studio - live situational Spanish roleplays and rapid 10-sentence spoken translation drills (A1-A2) in one place.',
    conversationDesc:
      'Habla - voice-first European Spanish (A1-A2) situational conversations with Lucia, live mission goals, and quiet post-session grammar audit.',
    practiceDesc:
      'Habla - rapid 10-sentence voice translation drills into European Spanish with instant native audio feedback and compact grammar cheat sheets.',
    guideDesc:
      'Habla - interactive A1-A2 European Spanish visual cheat sheet: 10-form tense timeline, Ser/Estar/Hay and Por/Para compass, Gustar builder, word order, and instant AI phrase checker with voice playback.',
    materialsDesc: 'Habla - private PDF curriculum library and sanitized A1-A2 Spanish study topics.',
    weakSpotsDesc: 'Habla - personal Spanish weak-spot tracker with a 2-in-a-row mastery streak.',
  },
  a11y: {
    skipToContent: 'Skip to main content',
    logoAlt: 'Habla logo',
    mascotAlt: (statusLabel) => `Lucia, European Spanish voice tutor - status: ${statusLabel}`,
    playSpanishAria: "Play Lucia's Spanish voice reply at normal speed",
    stopAudioAria: "Stop Lucia's voice playback",
    slowSpanishAria: "Play Lucia's Spanish voice reply slower at 0.8x speed",
    recordingStartedLive: 'Microphone recording started',
    recordingStoppedLive: 'Recording stopped and sent',
    soundOnLive: 'Background audio and sound effects are on',
    soundMutedLive: 'Application audio is muted',
    moreInfoAria: (topic) => `More info: ${topic}`,
  },
  tooltips: {
    langSwitchHeading: 'Demo coaching language',
    langSwitchBody:
      'Switches the interface, prompts, and translations between Polish and English. European Spanish practice stays unchanged.',
    demoCapsuleHeading: 'Public Demo Sandbox',
    demoCapsuleBody: (maxTurns) =>
      `Includes ${maxTurns} free spoken turns per day with no account (resets at midnight UTC) and zero database writes. Click to sign in to Owner Mode.`,
    ownerCapsuleHeading: 'Private Owner Vault',
    ownerCapsuleBody:
      'Full unlimited access to custom PDF imports, saved session history, and personal weak-spot tracking.',
    logoutBody: 'Sign out and return to the Public Demo Sandbox.',
    soundDockHeading: 'Adaptive soundscape',
    soundDockBody:
      'Soft background ambient and light UI cues. Music ducks automatically when Lucia speaks and mutes completely while you record.',
    nudgeHeading: '15s speaking pace',
    nudgeBody:
      'After 15 seconds of silence, Lucia gives a playful nudge. It never cuts you off or penalizes scores - just keeps speaking reflexes sharp.',
    audioPlayBody: 'Listen to natural European Spanish (es-ES) pronunciation at normal speed.',
    audioSlowBody: 'Clear 0.8x slowed playback - ideal for catching verb endings and accent nuances.',
    revealTextBody: 'Replies stay blurred by default so your ears train first. Click to reveal the Spanish transcript.',
    translateBody: 'Show a quick English translation whenever a phrase catches you off guard.',
    missionGoalsHeading: 'Live mission goals',
    missionGoalsBody:
      'Lucia ticks off goals automatically as you weave them into conversation, then compiles them in your final report.',
    finishReportBody: 'Wraps up the scene and opens your calm end-of-chat report with goal status and grammar notes.',
    drillScoreHeading: 'Drill scoring scale',
    drillScoreBody:
      'Nailed it = natural and accurate; Close = clear meaning with a minor tweak; Needs work = noticeable grammar or vocabulary slip.',
    smartCheckHeading: 'Quick phrase checker & translator',
    smartCheckBody:
      'Type a word or short sentence in Spanish (for instant polish) or English (for natural es-ES translation). Audio is generated on demand when you hit Play, with 24h caching.',
    tenseCompareBody: 'Put two tenses side by side to spot the verb-ending and meaning shift immediately.',
  },
  guide: {
    eyebrow: 'A1-A2 Cheat Sheet',
    title: 'Cheat Sheet',
    jumpAria: 'Jump to cheat sheet section',
    jumpTimeline: 'Tenses',
    jumpCompasses: 'Compasses',
    jumpTraps: 'Traps',
    jumpSyntax: 'Word order',
    jumpEndings: 'Endings',
    jumpPeriphrases: 'Phrases',
    checkerEyebrow: 'ASK LUCIA · EN <-> ES',
    checkerTitle: 'Instant Spanish checker, translator & pronunciation',
    checkerPlaceholder: 'Type a word or short phrase in Spanish or English...',
    checkerSubmit: 'Check',
    checkerLoading: 'Checking...',
    checkerTryLabel: 'Quick try:',
    checkerQuickSamples: ['yo quero un cafe con lece', 'could I get the bill please', 'Ayer fui al cine con amigos'],
    checkerDemoLimit: 'Public Demo daily turn limit reached. Come back after midnight UTC or unlock Owner mode.',
    checkerCachedTag: 'Cached 24h',
    checkerStatusPerfect: 'Natural & spot-on',
    checkerStatusCorrected: 'Polished spelling / grammar',
    checkerStatusTranslated: 'Translated to Spanish',
    checkerStatusRejected: 'Outside Spanish scope',
    checkerSpanishLabel: 'SPANISH',
    checkerTranslationLabel: 'ENGLISH MEANING',
    checkerExampleLabel: 'IN A SENTENCE',
    checkerNoteLabel: "LUCIA'S NOTE",
    timelineEyebrow: 'INTERACTIVE TENSE TIMELINE',
    timelineTitle: 'One sentence across all A1-A2 tenses',
    timelineSubtitle:
      'Pick an everyday action and click along the timeline from past to future and moods. Watch the verb ending shift alongside its trigger words.',
    scenarioLabel: 'PICK A SENTENCE',
    levelAll: 'A1 + A2',
    compareToggleOn: 'Hide comparison',
    compareToggleOff: 'Compare 2 tenses',
    compareSecondLabel: 'SECOND TENSE TO COMPARE',
    zonePast: 'PAST',
    zonePresent: 'NOW',
    zoneFuture: 'FUTURE / WOULD',
    zoneMood: 'MOODS',
    formulaLabel: 'PATTERN',
    markersLabel: 'TRIGGER WORDS',
    compassEyebrow: 'DECISION COMPASSES',
    compassTitle: 'Five classic Spanish A1-A2 crossroads',
    compassSubtitle: 'Visual cheat tables built for 3-second decisions mid-conversation.',
    tabSerEstar: 'Ser / Estar / Hay',
    tabPorPara: 'Por / Para',
    tabPastThree: '3 past tenses',
    tabGustar: 'Gustar',
    tabCommonPairs: 'Tricky pairs',
    contrastsHeading: 'PAIRS THAT FLIP THE MEANING',
    gustarPersonLabel: 'WHO? (EXPERIENCER)',
    gustarVerbLabel: 'VERB',
    gustarObjectLabel: 'WHAT? (GRAMMATICAL SUBJECT!)',
    gustarResultLabel: 'BUILT SENTENCE',
    gustarRuleHint:
      'With gustar / apetecer / doler, the ending (-a vs -an) matches the THING liked or hurting (singular vs plural), NOT the person!',
    syntaxEyebrow: 'SENTENCE BUILDING BLOCKS',
    syntaxTitle: 'How Spanish word order clicks together',
    syntaxSubtitle: 'Switch sentence modes to see where "no", reflexive "me/te/se", and "¿" land.',
    endingsEyebrow: 'CONJUGATION & EXCEPTIONS',
    endingsTitle: 'Regular endings & key irregulars',
    endingsSubtitle: 'Compact endings grid plus the high-frequency exceptions from A1-A2.',
    endingsTabRegular: 'Endings',
    endingsTabIrregular: 'Irregulars',
    personColumn: 'Person',
    trapsEyebrow: 'COMMON LEARNER TRAPS',
    trapsTitle: 'Ten classic A1-A2 pitfalls to skip',
    trapsSubtitle: 'Direct translations that feel natural at first but flip in Spanish.',
    periphrasisEyebrow: 'PERIPHRASES & PATTERNS',
    periphrasisTitle: 'Twelve everyday verb phrases that sound native fast',
    streetEyebrow: 'EVERYDAY SPANISH · A2',
    streetTitle: 'Eight casual reactions you hear everywhere',
  },
  footer: {
    tagline: 'Speak Spanish. Out loud.',
    backToTop: 'Back to top',
    backToTopTooltip: 'Scroll smoothly back to the top of the page.',
    githubLabel: 'GitHub',
    githubTooltip: 'Explore the Habla source code and architecture on GitHub.',
    linkedinLabel: 'LinkedIn',
    linkedinTooltip: 'Connect with the author of Habla on LinkedIn.',
  },
  studio: {
    modeSwitchAria: 'Choose Studio practice mode',
    eyebrow: 'Voice studio',
    stepMode: '01 / Mode',
    stepTopic: '02 / Topic',
    roleplayMeta: 'Scene · 3 goals',
    roleplayTagline: 'Natural dialogue with zero interruptions and a calm report at the end.',
    roleplayStageTag: '01 · Conversation · 3 goals',
    drillMeta: '10 lines · pace',
    drillTagline: 'Rapid spoken translation with instant coaching and native audio.',
    drillStageTag: '02 · Practice · 10 lines',
    topicsCount: (count) => `${count} ${count === 1 ? 'topic' : 'topics'}`,
    randomLabel: 'Random',
    randomHint: 'Picks a balanced mix across all available topics.',
    levelLabel: 'Level',
    hintDesktop: 'Mic button or Spacebar - speak naturally at your own pace.',
    hintTouch: 'Tap the mic and speak naturally at your own pace.',
    drillHintDesktop: 'Spacebar to record, Enter to jump straight to the next line.',
  },
  home: {
    eyebrow: 'Voice studio · A1-A2',
    heroLine1: 'Stop only reading.',
    heroLine2Prefix: 'Start ',
    heroLine2Accent: 'speaking.',
    heroSubtitle:
      'A personal European Spanish studio with Lucia. Skip flashcards and multiple-choice quizzes - tap the mic and actually talk out loud.',
    heroPrimaryCta: 'Open Studio',
    heroSecondaryCta: 'See how it works',
    heroLuciaCaption: 'Tap Lucia to say hello',
    heroMeta: ['Level A1-A2', '100% voice-first', 'No-account Demo'],
    scrollCue: 'Scroll down',
    timelineAria: 'Home page sections',
    marqueeWords: [
      { text: 'CONVERSATION' },
      { text: 'PRACTICE' },
      { text: 'SPEAK OUT LOUD', accent: true },
      { text: 'CHEAT SHEET' },
      { text: 'ZERO PRESSURE' },
    ],
    manifestoEyebrow: 'HABLA',
    manifestoLead:
      'Reading study notes feels safe. Real Spanish only begins the exact second you have to ',
    manifestoHighlight: 'answer out loud.',
    manifestoAside:
      'Habla stays strictly within your A1-A2 scope, listens without interrupting, and never feels like a school exam. Fifteen minutes a day breaks the silence.',
    ch1: {
      eyebrow: 'Chapter 01 / Live conversation',
      title: 'A real scene instead of a dry quiz',
      cta: 'Open Conversation',
      mockBlurred: '¡Hola! ¿Qué deseas tomar hoy?',
      mockUser: 'Quiero un café con leche, por favor.',
      mockReply: '¡Perfecto! Ahora mismo te lo traigo.',
      mockPlay: 'Play',
      mockGoalsLabel: 'MISSION GOALS · 2 / 3',
      mockGoals: [
        { text: 'Order a coffee at the bar', done: true },
        { text: 'Ask for milk with it', done: true },
        { text: 'Ask for the bill', done: false },
      ],
      mockTempo: 'PACE · 12S',
      mockRecord: 'Record reply',
      mockUserLabel: 'YOU',
    },
    ch2: {
      eyebrow: 'Chapter 02 / 10-sentence drill',
      title: 'Fast reflexes and instant coaching',
      cta: 'Start Practice',
      mockPromptLabel: 'SAY IN SPANISH',
      mockPrompt: 'I want a coffee with milk.',
      mockVerdict: 'Perfect',
      mockAnswer: 'Quiero un café con leche.',
      mockCardLabel: 'MICRO-CARD',
      mockCardTitle: 'Querer (e → ie)',
      mockCardRule: 'yo quiero · tú quieres · nosotros queremos',
    },
    ch3: {
      eyebrow: 'Chapter 03 / Cheat sheet',
      title: 'A quick glance before you speak',
      cta: 'Browse Cheat Sheet',
      steps: [
        {
          num: '01',
          title: '10-form tense timeline',
          desc: 'Click one everyday sentence from past to future and compare any two tenses side by side.',
        },
        {
          num: '02',
          title: 'Compasses for tricky pairs',
          desc: 'Ser/Estar/Hay, Por/Para, three past tenses, and an interactive Gustar builder - zero textbook walls.',
        },
        {
          num: '03',
          title: 'Quick checker with voice',
          desc: 'Type a phrase in English or Spanish for an instant translation, fix, and native playback.',
        },
      ],
      mockInputLabel: 'ASK LUCIA',
      mockWrong: 'yo quero un cafe con lece',
      mockRight: 'Yo quiero un café con leche.',
      mockTranslation: 'I want a coffee with milk.',
      mockNote: 'Added the missing accent on café and fixed the typos in quiero and leche.',
      mockAudio: 'Play · 0.8x',
      mockZones: [
        { label: 'Imperfecto' },
        { label: 'Indefinido', active: true },
        { label: 'Presente' },
        { label: 'Futuro' },
      ],
    },
    ch4: {
      eyebrow: 'Chapter 04 / Notes & slip-ups',
      title: 'Study notes that actually work',
      ctaOwnerMaterials: 'Open Materials',
      ctaOwnerWeakSpots: 'View Slip-ups',
      ctaDemo: 'Try Demo topics',
      ctaUnlock: 'Owner Vault',
      steps: [
        {
          num: '01',
          title: 'Your own PDF notes',
          desc: 'Drop course PDFs and Habla splits them into topics while cleaning typos into clean Spanish.',
        },
        {
          num: '02',
          title: 'Quiet slip-up log',
          desc: 'Every mistake from conversation or drills lands automatically in your personal review queue.',
        },
        {
          num: '03',
          title: 'Two hits and it is done',
          desc: 'Land two flawless answers in a row during Practice to mark any weak spot as mastered.',
        },
      ],
      mockFileA1: 'espanol-A1.pdf',
      mockStatsA1: '56 topics · 1,747 phrases',
      mockFile: 'espanol-A2.pdf',
      mockStats: '50 topics · 1,805 phrases',
      mockMistake: 'la problema',
      mockFix: 'el problema',
      mockStreak: '2 / 2 MASTERED',
      mockMistake2: 'yo quero',
      mockFix2: 'yo quiero',
      mockStreak2: '1 / 2 ACTIVE',
    },
    splitLeft: {
      label: 'STUDIO / MODE 01',
      title: 'Conversation',
      desc: 'Improvised situational dialogue with three mission goals and a quiet audit report at the end.',
      cta: 'Start talking',
    },
    splitRight: {
      label: 'STUDIO / MODE 02',
      title: 'Practice',
      desc: 'Exactly ten short sentences spoken aloud with immediate correction and voice feedback.',
      cta: 'Run 10 sentences',
    },
  },
};

export function getDictionary(lang: UiLang): AppDictionary {
  return lang === 'en' ? EN_DICTIONARY : PL_DICTIONARY;
}
