import type { Translation } from '../../types';
import type en from '../en/help';

const help: Translation<typeof en> = {
  ui: {
    searchPlaceholder: 'Tafuta makala za msaada',
    searchLabel: 'Tafuta msaada',
    clearSearch: 'Futa utafutaji',
    draftBanner:
      'Rasimu inayosubiri kukaguliwa na mwanasheria kabla ya kuzinduliwa hadharani. Maneno yanaweza kubadilika.',
    danger:
      'Ikiwa mtu yuko katika hatari ya haraka, piga <strong>112</strong> au mwambie mtu mzima unayemwamini mara moja.',
    includeDevice: 'Jumuisha taarifa za kifaa',
    eyebrow: 'KITUO CHA MSAADA',
    safetyEyebrow: 'USALAMA',
    readGuidelines: 'Soma Miongozo ya Jumuiya',
    contactSupport: 'Wasiliana na huduma kwa wateja',
    reportContent: 'Ripoti maudhui',
  },
  tickets: {
    kind: {
      support: 'Msaada',
      bug: 'Ripoti ya hitilafu',
      feedback: 'Maoni',
      report: 'Ripoti ya usalama',
      copyright: 'Hakimiliki',
      appeal: 'Rufaa',
    },
    status: {
      open: 'Wazi',
      waiting: 'Inakusubiri',
      resolved: 'Imetatuliwa',
    },
    rowLabel: '{{subject}}, {{status}}',
    lastFromSupport: 'Knowzone: {{text}}',
    lastFromMe: 'Wewe: {{text}}',
    loadError: 'Imeshindikana kupakia maombi yako',
    title: 'Maombi yako',
    filters: { all: 'Yote', open: 'Wazi', resolved: 'Yaliyotatuliwa' },
    emptyTitle: 'Hakuna kitu hapa',
    emptyBody: 'Ujumbe, ripoti za hitilafu na ripoti unazotuma zinaonekana hapa ili uweze kuzifuatilia.',
  },
  centre: {
    eyebrow: 'MSAADA',
    title: 'Kituo cha msaada',
    greeting: 'Habari {{name}}, tukusaidie vipi?',
    greetingAnonymous: 'Habari, tukusaidie vipi?',
    openRequests: 'Maombi yako yaliyo wazi',
    actions: {
      contact: { title: 'Wasiliana na huduma kwa wateja', body: 'Majibu ndani ya siku 1 ya kazi' },
      bug: { title: 'Ripoti hitilafu', body: 'Kuna kitu hakifanyi kazi?' },
      feedback: { title: 'Tuma maoni', body: 'Mawazo na mapendekezo' },
      report: { title: 'Ripoti maudhui', body: 'Si salama au hayafai' },
    },
    browse: 'Vinjari kwa mada',
    popular: 'Maswali maarufu',
    allFaqs: 'Maswali yote',
    safetyLegal: 'Usalama na sheria',
    links: {
      guidelines: 'Miongozo ya jumuiya',
      blocked: 'Wachezaji na maudhui yaliyozuiwa',
      ai: 'Mipaka na usahihi wa AI',
      terms: 'Masharti ya huduma',
      privacy: 'Sera ya faragha',
      copyright: 'Hakimiliki na kuripoti maudhui',
    },
    viewAll: 'Ona maombi yako yote ({{count}})',
  },
  faq: {
    title: 'Maswali yanayoulizwa mara kwa mara',
    all: 'Yote',
    results_one: 'Tokeo {{count}}',
    results_other: 'Matokeo {{count}}',
    helpfulQuestion: 'Je, hili limejibu swali lako?',
    gladItHelped: 'Tunafurahi limekusaidia!',
    askTeam: 'Samahani kwa hilo. Uliza timu yetu →',
    noResultsTitle: 'Hakuna majibu ya “{{query}}”',
    noResultsBody: 'Jaribu maneno mengine, au uliza timu yetu moja kwa moja.',
    stillNeedHelp: 'Bado unahitaji msaada?',
    categories: {
      start: 'Kuanza',
      ai: 'Mwalimu wa AI na zana za kusoma',
      videos: 'Video',
      courses: 'Kozi',
      world: 'Knowzone World na zawadi',
      account: 'Akaunti na faragha',
      payments: 'Mipango na malipo',
      safety: 'Usalama na kuripoti',
      teachers: 'Kwa walimu',
    },
    items: {
      'what-is': {
        q: 'Knowzone AI ni nini?',
        a: 'Knowzone hugeuza madokezo, PDF na mada zako kuwa muhtasari, kadi za kujifunzia, majaribio na video fupi za maelezo, pamoja na mwalimu wa AI kwa maswali na Knowzone World kwa kujifunza kupitia mchezo.',
      },
      'first-pack': {
        q: 'Ninaundaje kifurushi changu cha kwanza cha kusoma?',
        a: 'Gusa Unda (kichupo cha +), kisha bandika madokezo, pakia faili, chagua mada au chagua video. Knowzone huunda muhtasari, kadi za kujifunzia na jaribio. Kifurushi cha kusoma hutumia krediti 1 ya AI, na ni pale tu kinapoundwa kwa mafanikio.',
      },
      streaks: {
        q: 'Mfululizo hufanya kazi vipi?',
        a: 'Jifunze kitu siku fulani (somo, jaribio, kiwango au kipindi cha kusoma) na mfululizo wako unaongezeka kwa moja. Ukikosa siku moja unaanza upya, isipokuwa kama una kigandisha mfululizo.',
      },
      credits: {
        q: 'Krediti za AI ni nini?',
        a: 'Krediti hulipia kazi kubwa za AI: kifurushi cha kusoma hugharimu 1 na video ya maelezo 1–5, kulingana na urefu. Akaunti mpya hupata {{welcome}}. Kila mwaliko hukupatia {{referral}}, na Plus huongeza {{plusMonthly}} kwa mwezi. Krediti hutumika tu utengenezaji unapofanikiwa.',
      },
      'tutor-limit': {
        q: 'Ninaweza kumuuliza mwalimu maswali mangapi?',
        a: 'Akaunti za Bure hupata maswali {{tutorFree}} kwa mwalimu kwa siku, Plus {{tutorPlus}} na Pro {{tutorPro}}. Hesabu huanza upya saa sita usiku. Maswali kwa mwalimu hayatumii krediti za AI.',
      },
      'ai-wrong': {
        q: 'AI imekosea kitu. Nifanye nini?',
        a: 'AI inaweza kukosea, hasa katika hesabu, matukio ya hivi karibuni na maelezo mahususi ya mtaala. Hakiki mambo muhimu kwa kitabu chako au mwalimu wako, na utumie “Ripoti tatizo” kwenye jibu au video ili tuirekebishe.',
      },
      'ai-data': {
        q: 'Je, vifaa ninavyopakia vinatumika kufunza AI?',
        a: 'Hapana, isipokuwa ukiwasha “Saidia kuboresha Knowzone AI” katika Mipangilio → Faragha. Kimezimwa kwa chaguo-msingi. Faili zako hutumika kutengeneza vifaa vyako vya kusoma.',
      },
      'video-length': {
        q: 'Kwa nini siwezi kuchagua video ya dakika 3 au 5?',
        a: 'Maelezo marefu zaidi ni sehemu ya Knowzone Plus na Pro. Akaunti za Bure zinaweza kutengeneza video za sekunde 30 na dakika 1.',
      },
      'video-failed': {
        q: 'Video yangu haikumaliza kutengenezwa',
        a: 'Ifungue kutoka Video zangu na uguse Jaribu tena. Hutozwi krediti kwa video inayoshindikana.',
      },
      certificate: {
        q: 'Je, kozi zinakuja na vyeti?',
        a: 'Hapana. Kozi ni za kujifunza, zikiwa na masomo ya video, usomaji na majaribio, na ukimaliza moja unapata XP na sarafu. Vyeti vitakuja na vitabu vya Knowzone vyenyewe.',
      },
      'course-progress': {
        q: 'Je, maendeleo yangu ya kozi yanahifadhiwa?',
        a: 'Ndiyo. Endelea pale ulipoishia kutoka Nyumbani au Wasifu → Kozi zangu.',
      },
      coins: {
        q: 'Ninaweza kufanya nini na sarafu?',
        a: 'Tumia sarafu kwenye duka la Zawadi kwa vitu vya avatar, fremu za wasifu, vyeo na vigandisha mfululizo. Sarafu haziwezi kubadilishwa kuwa pesa au krediti za AI.',
      },
      'leaderboard-privacy': {
        q: 'Ninaweza kujificha kwenye ubao wa viongozi?',
        a: 'Ndiyo. Katika Knowzone World → Mipangilio, zima ubao wa viongozi au jionyeshe kama mvumbuzi asiyejulikana.',
      },
      password: {
        q: 'Nimesahau nenosiri langu',
        a: 'Kwenye skrini ya kuingia gusa “Umesahau nenosiri?” nasi tutakutumia barua pepe yenye msimbo wa tarakimu 6 ili uweke jipya.',
      },
      export: {
        q: 'Ninapakuaje data yangu?',
        a: 'Mipangilio → Pakua data yangu inakupa kila kitu tunachohifadhi kukuhusu kama faili, au kiungo kwa barua pepe.',
      },
      delete: {
        q: 'Ninafutaje akaunti yangu?',
        a: 'Mipangilio → Futa akaunti. Una siku 14 za kubadilisha mawazo: kuingia tena kunaghairi ufutaji. Baada ya hapo, akaunti na data yako huondolewa kabisa.',
      },
      refund: {
        q: 'Ninaweza kurejeshewa pesa?',
        a: 'Malipo yako ya kwanza ya mpango hurejeshwa kikamilifu ukiomba ndani ya siku 7. Nenda Mipangilio → Marejesho ya pesa na msaada wa malipo. Usasishaji hukaguliwa kila kesi kivyake.',
      },
      cancel: {
        q: 'Ninaghairije usajili wangu?',
        a: 'Mipangilio → Usajili → Ghairi usajili. Unabaki na mpango wako hadi mwisho wa kipindi ulicholipia. Mipango ya App Store na Google Play hughairiwa kwenye duka husika.',
      },
      transfer: {
        q: 'Nililipa kwa uhamisho wa benki lakini mpango wangu haufanyi kazi',
        a: 'Uhamisho unaweza kuchukua dakika chache. Fungua Usajili, gusa malipo yanayosubiri na uchague “Nimetuma pesa”. Ikiwa bado haionekani, wasiliana na msaada wa malipo ukiwa na kumbukumbu yako.',
      },
      report: {
        q: 'Ninaripotije kitu?',
        a: 'Tumia “Ripoti” kwenye video, jibu la mwalimu au mchezaji, au nenda Msaada → Ripoti maudhui yasiyofaa. Msimamizi hukagua ripoti ndani ya saa 24, na mhusika haambiwi nani alimripoti.',
      },
      block: {
        q: 'Ninamzuiaje mtu?',
        a: 'Kwenye ubao wa viongozi au orodha ya marafiki, gusa ⋯ kando ya mchezaji na uchague Zuia. Hamtaonana kwenye ubao wa viongozi wala kwenye mapambano. Simamia wachezaji uliowazuia katika Mipangilio → Wachezaji na maudhui yaliyozuiwa.',
      },
      danger: {
        q: 'Mtu yuko hatarini',
        a: 'Ikiwa mtu yeyote yuko katika hatari ya haraka, piga 112 (namba ya dharura ya Nigeria) au mwambie mtu mzima unayemwamini mara moja. Kisha turipotie ili tuchukue hatua kwenye akaunti hiyo.',
      },
      'class-code': {
        q: 'Wanafunzi hujiungaje na darasa langu?',
        a: 'Shiriki msimbo wa kujiunga wa darasa lako wenye herufi 6. Wanafunzi huuweka kwenye Knowzone na kuonekana darasani kwako mara moja.',
      },
      'class-reports': {
        q: 'Ripoti za darasa huonekana lini?',
        a: 'Mara tu wanafunzi wanapoanza mazoezi uliyowapa. Kila kazi inaonyesha alama na mada ambazo wanafunzi wanaziona ngumu zaidi.',
      },
    },
  },
  contact: {
    title: 'Wasiliana na huduma kwa wateja',
    intro: 'Timu yetu husoma kila ujumbe na kwa kawaida hujibu ndani ya siku 1 ya kazi, hapa ndani ya programu.',
    topicQuestion: 'Ni kuhusu nini?',
    topics: {
      account: 'Akaunti na kuingia',
      learning: 'Masomo na kozi',
      ai: 'Mwalimu wa AI na zana za kusoma',
      payments: 'Mipango na malipo',
      technical: 'Programu haifanyi kazi',
      safety: 'Wasiwasi wa usalama',
      other: 'Kitu kingine',
    },
    paymentsTip:
      'Marejesho ya pesa, kutozwa mara mbili na mipango isiyoonekana hushughulikiwa haraka zaidi kupitia Msaada wa malipo.',
    safetyTip: 'Unaripoti mtu au maudhui? Tumia Ripoti maudhui ili msimamizi aone kwanza.',
    subject: 'Kichwa',
    subjectPlaceholder: 'Maneno machache kuhusu tatizo',
    suggestions: 'HAYA YANAWEZA KUSAIDIA',
    suggestion: '{{question}} →',
    message: 'Ujumbe',
    messagePlaceholder: 'Kilichotokea, ulichotarajia, na chochote ambacho tayari umejaribu',
    sendError: 'Imeshindikana kutuma ujumbe wako. Tafadhali jaribu tena.',
    send: 'Tuma ujumbe',
    footer:
      'Majibu yanaonekana katika Msaada → Maombi yako. Usishiriki nenosiri lako kamwe: wafanyakazi wa Knowzone hawatawahi kuliomba.',
  },
  feedback: {
    title: 'Tuma maoni',
    moods: {
      '1': 'Sifurahii kabisa',
      '2': 'Sifurahii',
      '3': 'Sawa',
      '4': 'Nafurahi',
      '5': 'Naipenda',
    },
    areas: {
      tutor: 'Mwalimu wa AI',
      packs: 'Vifurushi vya kusoma',
      videos: 'Video',
      courses: 'Kozi',
      world: 'Knowzone World',
      rewards: 'Zawadi',
      design: 'Muundo',
      new: 'Kitu kipya',
    },
    sendError: 'Imeshindikana kutuma maoni yako',
    thanksTitle: 'Asante!',
    thanksBody:
      'Kila pendekezo husomwa na watu wanaojenga Knowzone. Mawazo yako yanaamua tutakachofanyia kazi baadaye.',
    seeRequests: 'Ona maombi yako',
    feelQuestion: 'Unajisikiaje kuhusu Knowzone?',
    aboutQuestion: 'Ni kuhusu nini? (si lazima)',
    label: 'Maoni yako',
    placeholderUnhappy: 'Nini kimekuwa kikikukera? Tungependa kukirekebisha.',
    placeholderHappy: 'Unapenda nini, na nini kingeifanya Knowzone kuwa bora zaidi?',
    send: 'Tuma maoni',
    bugFooter: 'Kuna kitu kimeharibika? <link>Ripoti hitilafu</link> badala yake ili wahandisi wetu waione.',
  },
  bug: {
    title: 'Ripoti hitilafu',
    intro: 'Tuambie kilichoharibika. Kadiri maelezo yanavyokuwa mengi, ndivyo tunavyoweza kurekebisha haraka.',
    whatLabel: 'Nini kimeharibika?',
    whatPlaceholder: 'mf. Jaribio linakwama kwenye swali la 3',
    whereQuestion: 'Wapi ndani ya programu?',
    areas: {
      signIn: 'Kuingia',
      home: 'Nyumbani',
      tutor: 'Mwalimu wa AI',
      packs: 'Vifurushi vya kusoma',
      videos: 'Video',
      courses: 'Kozi',
      world: 'Knowzone World',
      payments: 'Malipo',
      other: 'Nyingine',
    },
    stepsLabel: 'Hatua za kusababisha tatizo',
    stepsPlaceholder: '1. Fungua kifurushi cha kusoma\n2. Anza jaribio\n3. Jibu swali la 2…',
    expectedLabel: 'Ulitarajia nini? (si lazima)',
    expectedPlaceholder: 'mf. Swali linalofuata lilipaswa kuonekana',
    frequencyQuestion: 'Mara ngapi?',
    frequency: {
      always: 'Kila mara',
      sometimes: 'Wakati mwingine',
      once: 'Mara moja tu',
    },
    screenshotAdded: 'Picha ya skrini imeongezwa',
    addScreenshot: 'Ongeza picha ya skrini',
    addScreenshotOptional: 'Ongeza picha ya skrini (si lazima)',
    photosError: 'Imeshindikana kufungua picha zako. Bado unaweza kutuma ripoti bila picha ya skrini.',
    sendError: 'Imeshindikana kutuma ripoti',
    send: 'Tuma ripoti ya hitilafu',
  },
  report: {
    reasons: {
      bullying: 'Uonevu au unyanyasaji',
      name: 'Jina au avatar isiyofaa',
      cheating: 'Udanganyifu katika mapambano au ubao wa viongozi',
      impersonation: 'Kujifanya mtu mwingine',
      'underage-risk': 'Kuomba taarifa binafsi au kukutana',
      inappropriate: 'Maudhui ya ngono, vurugu au yasiyofaa kwa wanafunzi',
      harmful: 'Yenye madhara au hatari',
      hate: 'Ya chuki au ubaguzi',
      incorrect: 'Taarifa zisizo sahihi au za kupotosha',
      spam: 'Barua taka au utapeli',
      copyright: 'Imenakili kazi ya mtu mwingine',
      other: 'Kitu kingine',
    },
    types: {
      player: 'Mchezaji',
      video: 'Video',
      'tutor-answer': 'Jibu la mwalimu',
      course: 'Kozi au somo',
      other: 'Kitu kingine',
    },
    titleFor: {
      class: 'Ripoti darasa',
      announcement: 'Ripoti tangazo',
      player: 'Ripoti mchezaji',
      video: 'Ripoti video',
      'tutor-answer': 'Ripoti jibu',
      course: 'Ripoti kozi',
      lesson: 'Ripoti somo',
      'study-pack': 'Ripoti kifurushi cha kusoma',
      other: 'Ripoti maudhui',
    },
    hideToggle: {
      video: 'Nifichie video hii',
      'tutor-answer': 'Nifichie jibu hili',
      course: 'Nifichie kozi hii',
      lesson: 'Nifichie somo hili',
      'study-pack': 'Nifichie kifurushi hiki cha kusoma',
      other: 'Nifichie maudhui haya',
    },
    hiddenNow: {
      video: 'Video hii sasa imefichwa kwako',
      'tutor-answer': 'Jibu hili sasa limefichwa kwako',
      course: 'Kozi hii sasa imefichwa kwako',
      lesson: 'Somo hili sasa limefichwa kwako',
      'study-pack': 'Kifurushi hiki cha kusoma sasa kimefichwa kwako',
      other: 'Maudhui haya sasa yamefichwa kwako',
    },
    sendError: 'Imeshindikana kutuma ripoti yako. Tafadhali jaribu tena.',
    thanksTitle: 'Asante kwa kuripoti',
    thanksBodyPlayer: 'Msimamizi ataikagua ndani ya saa 24. Mhusika hataambiwa nani aliripoti.',
    thanksBodyContent: 'Msimamizi ataikagua ndani ya saa 24. Mtunzi hataambiwa nani aliripoti.',
    reference: 'KUMBUKUMBU {{id}}',
    nextTitle: 'Kinachofuata',
    next: {
      review: 'Msimamizi aliyefunzwa huikagua dhidi ya Miongozo yetu ya Jumuiya',
      action: 'Ikivunja sheria, tunaiondoa au kuzuia akaunti',
      follow: 'Unaweza kufuatilia ripoti katika Msaada → Maombi yako',
      blocked: '{{name}} amezuiwa. Ondoa kizuizi wakati wowote katika Mipangilio',
    },
    viewReport: 'Ona ripoti',
    whatQuestion: 'Unaripoti nini?',
    playerName: 'Jina la mchezaji',
    whichOne: 'Kipi hasa?',
    playerPlaceholder: 'Jina kama linavyoonekana kwenye ubao wa viongozi',
    itemPlaceholder: 'Kichwa, au mahali ulipokiona',
    wrongQuestion: 'Kuna tatizo gani?',
    copyrightLink: 'Wewe ni mmiliki wa kazi hiyo? Tuma notisi ya hakimiliki badala yake →',
    detailsLabel: 'Tuambie zaidi (si lazima)',
    detailsPlaceholder: 'Nini kilitokea? Lini? Chochote kitakachomsaidia msimamizi kuelewa.',
    alsoBlock: 'Mzuie pia {{name}}',
    alsoBlockHint: 'Hamtaonana kwenye ubao wa viongozi wala kwenye mapambano',
    hideHint: 'Haitaonekana kwenye milisho yako wakati tunaikagua',
    alsoBlockLabel: 'Zuia pia',
    hideLabel: 'Nifichie',
    send: 'Tuma ripoti',
  },
  blocked: {
    title: 'Vilivyozuiwa na kufichwa',
    types: {
      video: 'Video',
      course: 'Kozi',
      lesson: 'Somo',
      'study-pack': 'Kifurushi cha kusoma',
      'tutor-answer': 'Jibu la mwalimu',
      player: 'Mchezaji',
      other: 'Maudhui',
    },
    blockedOn: 'Alizuiwa {{date}}',
    hiddenOn: '{{type}} · kilifichwa {{date}}',
    playersTab: 'Wachezaji ({{count}})',
    contentTab: 'Maudhui ({{count}})',
    playersIntro:
      'Wachezaji uliowazuia hawakuoni, nawe huwaoni, kwenye ubao wa viongozi, orodha za marafiki au mapambano ya maswali. Hawaambiwi.',
    contentIntro: 'Video na maudhui mengine uliyoficha au kuripoti hayaonekani kwenye milisho yako.',
    noPlayers: 'Hakuna wachezaji waliozuiwa',
    noContent: 'Hakuna kilichofichwa',
    noPlayersHint: 'Gusa ⋯ kando ya mchezaji kwenye ubao wa viongozi ili umzuie au umripoti.',
    noContentHint: 'Tumia Ripoti kwenye video au jibu ili kulificha kwako.',
    unblock: 'Ondoa kizuizi',
    show: 'Onyesha',
    unblockTitle: 'Uondoe kizuizi kwa {{name}}?',
    showTitle: 'Ionyeshwe tena?',
    unblockBody: 'Mtaonana tena kwenye ubao wa viongozi na kwenye mapambano. Hataambiwa.',
    showBody: 'Inaweza kuonekana tena kwenye milisho yako. Ripoti yako inabaki kwa wasimamizi wetu.',
    showAgain: 'Onyesha tena',
  },
  ticket: {
    acks: {
      support:
        'Asante kwa kuwasiliana nasi. Mwanachama wa timu ya Knowzone atakujibu hapa, kwa kawaida ndani ya siku 1 ya kazi.',
      bug: 'Asante kwa ripoti. Wahandisi wetu hukagua kila hitilafu. Tutasasisha ombi hili tukihitaji maelezo zaidi au likishatatuliwa.',
      feedback: 'Asante! Timu ya bidhaa husoma kila pendekezo. Hatujibu kila moja, lakini huongoza tunachojenga.',
      report:
        'Asante kwa kusaidia kuweka Knowzone salama. Msimamizi hukagua ripoti ndani ya saa 24. Mtu uliyemripoti haambiwi nani alimripoti.',
      copyright: 'Tumepokea taarifa yako na tutaikagua ndani ya siku 3 za kazi.',
      appeal: 'Tumepokea rufaa yako. Msimamizi mwingine, si yule aliyefanya uamuzi, ataikagua ndani ya siku 3 za kazi.',
    },
    eyebrow: 'OMBI',
    notFound: 'Hatukuweza kupata ombi hili.',
    eyebrowWithId: '{{kind}} · {{id}}',
    sendError: 'Imeshindikana kutuma. Tafadhali jaribu tena.',
    updateError: 'Imeshindikana kusasisha ombi hili',
    created: 'Imetumwa! Hifadhi kumbukumbu yako <strong>{{id}}</strong>. Majibu yataonekana hapa.',
    opened: 'Lilifunguliwa {{date}}',
    support: 'HUDUMA KWA WATEJA YA KNOWZONE',
    detailsSent: 'TAARIFA ULIZOTUMA',
    meta: {
      app: 'Programu',
      platform: 'Kifaa',
      screen: 'Skrini',
      area: 'Wapi',
      frequency: 'Mara ngapi',
      type: 'Aina ya kitu',
      title: 'Kitu',
      reason: 'Sababu',
      rating: 'Ukadiriaji',
      reference: 'Kumbukumbu',
      screenshot: 'Picha ya skrini',
    },
    screenshotAttached: 'Picha ya skrini imeambatishwa',
    replyToReopen: 'Jibu ili kufungua ombi hili tena',
    addDetails: 'Ongeza maelezo zaidi',
    reply: 'Jibu',
    sendReply: 'Tuma jibu',
    solved: 'Tatizo langu limetatuliwa',
  },
  legal: {
    lastUpdated: 'Ilisasishwa mwisho {{date}}',
    shortVersion: 'KWA UFUPI',
    plainWords: 'KWA MANENO RAHISI',
    contents: 'Yaliyomo',
    reportSomething: 'Ripoti kitu',
    reportWrongAnswer: 'Ripoti jibu lisilo sahihi',
    related: 'VINAVYOHUSIANA',
    copyrightLink: 'Hakimiliki na kuripoti maudhui',
    docs: {
      terms: {
        title: 'Masharti ya Huduma',
        eyebrow: 'KISHERIA',
        summary: [
          'Unahitaji kuwa na miaka 13 au zaidi, au kuwa na ruhusa ya mzazi au mlezi.',
          'Madokezo na vitu unavyopakia vinabaki kuwa vyako. Unaturuhusu kuvichakata ili kutengeneza vifaa vyako vya kusoma.',
          'AI inaweza kukosea. Hakiki mambo muhimu kabla ya kuyategemea.',
          'Mipango ya kulipia hujisasisha hadi itakapoghairiwa; malipo ya kwanza yanarejeshwa ndani ya siku 7.',
          'Kuwa mkarimu na mwaminifu. Tunaweza kuzuia au kusimamisha akaunti zinazovunja sheria.',
        ],
        sections: {
          who: {
            title: '1. Sisi ni nani na masharti haya',
            body: [
              'Knowzone AI (“Knowzone”, “sisi”) hutoa programu ya kujifunzia inayoendeshwa na AI kwa wanafunzi na walimu. Masharti haya ni makubaliano kati yako na Knowzone. Kwa kufungua akaunti au kutumia programu, unayakubali.',
              'Ikiwa una umri chini ya miaka 18, tafadhali soma masharti haya pamoja na mzazi au mlezi.',
            ],
          },
          account: {
            title: '2. Akaunti yako',
            body: ['Ili kutumia Knowzone lazima:'],
            bullets: [
              'Uwe na angalau miaka 13, au uwe na ruhusa kutoka kwa mzazi au mlezi',
              'Utoe taarifa sahihi na uweke nenosiri lako kuwa siri',
              'Utumie akaunti moja binafsi. Akaunti haziwezi kushirikiwa, kuuzwa au kuhamishwa',
              'Utuambie mara moja ukidhani mtu mwingine anatumia akaunti yako',
            ],
          },
          content: {
            title: '3. Maudhui yako',
            body: [
              'Wewe ndiye mmiliki wa madokezo, faili, maswali na vitu vingine unavyoongeza (“maudhui yako”). Unatupa ruhusa ya kuhifadhi na kuchakata maudhui yako kwa ajili tu ya kukuendeshea Knowzone: kwa mfano, kutengeneza muhtasari, kadi za kujifunzia, majaribio na video.',
              'Pakia tu vitu ambavyo una haki ya kuvitumia. Usipakie taarifa binafsi za watu wengine bila ruhusa.',
            ],
          },
          ai: {
            title: '4. Vipengele vya AI',
            body: [
              'Knowzone hutumia akili bandia (AI) kutengeneza maelezo, muhtasari, majaribio na video. Matokeo ya AI yanaweza kuwa pungufu au si sahihi. Ni msaada wa kusoma, si mbadala wa walimu wako, vitabu vyako au mwongozo rasmi wa mitihani. Ona “Mipaka na usahihi wa AI” kwa maelezo zaidi.',
              'Akaunti za Bure zina vikomo vya kila siku (kwa mfano maswali {{tutorFree}} kwa mwalimu kwa siku). Kazi kubwa za AI hutumia krediti za AI, ambazo hazina thamani ya pesa.',
            ],
          },
          rules: {
            title: '5. Kutumia Knowzone kwa uwajibikaji',
            body: ['Unakubali kutofanya yafuatayo:'],
            bullets: [
              'Kuvunja Miongozo ya Jumuiya au sheria yoyote',
              'Kutumia Knowzone kudanganya katika mitihani au tathmini ambapo hairuhusiwi',
              'Kuonea, kutishia au kushiriki maudhui yenye madhara na watumiaji wengine',
              'Kujaribu kukwepa vikomo, kunakili huduma kiotomatiki au kuingilia jinsi inavyofanya kazi',
              'Kupakia vitu vinavyokiuka hakimiliki ya mtu mwingine',
            ],
          },
          paid: {
            title: '6. Mipango, malipo na marejesho',
            body: [
              'Mipango ya kulipia hutozwa mapema. Mipango ya kadi na ya duka la programu hujisasisha yenyewe hadi utakapoghairi; malipo ya uhamisho wa benki na USSD hulipia kipindi kimoja na hayajisasishi. Unaweza kughairi wakati wowote na kubaki na ufikiaji hadi mwisho wa kipindi ulicholipia.',
              'Malipo yako ya kwanza ya mpango hurejeshwa kikamilifu ukiomba ndani ya siku 7. Maombi mengine ya marejesho hukaguliwa kila kesi kivyake na kama sheria inavyotaka. Ununuzi wa App Store na Google Play pia hufuata sheria za marejesho za duka husika.',
              'Tutakujulisha mapema kabla ya kubadilisha bei ya mpango uliojisajili.',
            ],
          },
          rewards: {
            title: '7. XP, sarafu na zawadi',
            body: [
              'XP, sarafu, mfululizo, beji na zawadi nyingine ni sehemu ya uzoefu wa kujifunza. Hazina thamani ya pesa na haziwezi kuuzwa, kuhamishwa au kubadilishwa kuwa pesa.',
            ],
          },
          moderation: {
            title: '8. Usimamizi, vizuizi na kusimamishwa',
            body: [
              'Tunaweza kuondoa maudhui, kuzuia vipengele au kusimamisha akaunti inayovunja masharti haya au Miongozo ya Jumuiya, au ili kuwalinda watumiaji. Tutakuambia sababu na jinsi ya kukata rufaa. Ukiukaji mkubwa au unaorudiwa unaweza kusababisha akaunti kufungwa.',
            ],
          },
          ending: {
            title: '9. Kufunga akaunti yako',
            body: [
              'Unaweza kufuta akaunti yako wakati wowote katika Mipangilio. Ufutaji huanza kutumika baada ya kipindi cha neema cha siku 14, ambapo kuingia tena kunaughairi.',
            ],
          },
          liability: {
            title: '10. Wajibu wetu kwako',
            body: [
              'Tunajitahidi kuhakikisha Knowzone inapatikana, ni sahihi na salama, lakini hatuwezi kuahidi kwamba daima haitakuwa na hitilafu au kukatizwa. Hakuna chochote katika masharti haya kinachopunguza haki ulizo nazo chini ya sheria ya Nigeria ya kulinda watumiaji.',
            ],
          },
          changes: {
            title: '11. Mabadiliko na mawasiliano',
            body: [
              'Tunaweza kusasisha masharti haya. Ikiwa mabadiliko ni makubwa tutakujulisha ndani ya programu kabla hayajaanza kutumika. Una maswali? Wasiliana nasi kupitia Msaada → Wasiliana na huduma kwa wateja ndani ya programu.',
              'Masharti haya yanaongozwa na sheria za Jamhuri ya Shirikisho la Nigeria.',
            ],
          },
          shops: {
            title: '12. Kununua vitabu kwenye maduka mengine',
            body: [
              'Baadhi ya vitabu vya kiada ndani ya Knowzone vina viungo vya “Mahali pa kununua” vinavyokupeleka kwenye maduka ya mtandaoni kama Amazon na Jumia. Knowzone inaweza kupata kamisheni ndogo kutokana na ununuzi unaofanywa kupitia viungo hivi. Haibadilishi bei unayolipa.',
              'Kama Mshirika wa Amazon, Knowzone hupata mapato kutokana na ununuzi unaostahiki.',
              'Unanunua kutoka kwa duka, si kutoka kwa Knowzone: masharti, bei, usafirishaji na urejeshaji wa duka ndivyo vinavyotumika.',
            ],
          },
        },
      },
      privacy: {
        title: 'Sera ya Faragha',
        eyebrow: 'KISHERIA',
        summary: [
          'Hatuuzi data yako kamwe na hakuna matangazo ndani ya masomo.',
          'Tunatumia data yako kuendesha Knowzone na kubinafsisha masomo yako.',
          'Vifaa vyako havitumiki kufunza AI isipokuwa ukiwasha kipengele hicho.',
          'Unaweza kupakua au kufuta data yako wakati wowote katika Mipangilio.',
        ],
        sections: {
          scope: {
            title: '1. Kuhusu sera hii',
            body: [
              'Sera hii inaeleza ni data binafsi gani Knowzone inakusanya, kwa nini, na haki zako chini ya Nigeria Data Protection Act 2023 (NDPA) na sheria nyingine zinazokuhusu.',
              'Kwenye app.knowzoneai.com, Knowzone huweka vitu vichache kwenye kivinjari chako, na huhesabu matembeleo tu ukikubali. Sera yetu ya Vidakuzi (app.knowzoneai.com/legal/cookies) inaeleza ni vitu gani na jinsi ya kubadilisha chaguo lako.',
            ],
          },
          collect: {
            title: '2. Tunachokusanya',
            body: ['Tunakusanya:'],
            bullets: [
              'Taarifa za akaunti: jina, barua pepe, nenosiri (linalohifadhiwa kwa usalama, kamwe si kama maandishi wazi), njia ya kuingia',
              'Wasifu na mapendeleo ya kujifunza: darasa, masomo, malengo, tarehe za mitihani, lugha',
              'Maudhui yako: madokezo, faili, maswali na vifaa vya kusoma vilivyotengenezwa kutokana navyo',
              'Shughuli za kujifunza: masomo, majaribio, alama, XP, mfululizo na muda uliotumika',
              'Malipo: mpango, kiasi na hali. Taarifa za kadi hushughulikiwa na Flutterwave au duka la programu; hatuoni kamwe namba kamili za kadi',
              'Taarifa za kifaa na kipindi: aina ya kifaa, toleo la programu na eneo la takriban la kuingia, ili kulinda akaunti yako',
              'Ujumbe unaotutumia: maombi ya msaada, ripoti za hitilafu, maoni na ripoti',
            ],
          },
          use: {
            title: '3. Jinsi tunavyoitumia',
            body: ['Tunatumia data yako ili:'],
            bullets: [
              'Kutoa Knowzone na kutengeneza vifaa vyako vya kusoma',
              'Kubinafsisha mapendekezo, marudio na vikumbusho',
              'Kulinda akaunti na jumuiya, pamoja na usimamizi wa maudhui',
              'Kushughulikia malipo na kutoa risiti',
              'Kujibu maombi ya msaada na kutatua matatizo',
              'Kuboresha bidhaa kwa kutumia takwimu zisizokutambulisha',
            ],
          },
          ai: {
            title: '4. Uchakataji wa AI',
            body: [
              'Ili kutengeneza vifaa vya kusoma na majibu ya mwalimu, maandishi husika hutumwa kwa mtoa huduma wetu wa AI (OpenAI) kwa ajili ya kuchakatwa. Hayatumiki kufunza miundo yao.',
              'Unapozungumza na Kora, simu au kivinjari chako hugeuza sauti yako kuwa maandishi kwa huduma yake ya utambuzi wa sauti (kutoka Google au Apple). Knowzone hupokea maandishi pekee, kamwe si rekodi. Kora husikiliza tu ukiwa umewasha Sikiliza “Hey Kora” au unatumia maikrofoni ya ubao, na usikilizaji huzimwa tena kila unapofungua Knowzone.',
              'Maudhui yako hutumika kuboresha vipengele vya AI vya Knowzone yenyewe tu ukiwasha “Saidia kuboresha Knowzone AI” katika Mipangilio → Faragha. Kimezimwa kwa chaguo-msingi, na unaweza kukizima wakati wowote.',
            ],
          },
          share: {
            title: '5. Tunaishiriki na nani',
            body: [
              'Tunashiriki data tu na watoa huduma wanaotusaidia kuendesha Knowzone (uhifadhi, uchakataji wa AI, malipo, barua pepe) chini ya mikataba inayoilinda, na mwalimu wako ukijiunga na darasa lake (maendeleo yako kwenye kazi alizotoa), na pale sheria inapotaka. Hatuuzi data binafsi kamwe.',
              'Baadhi ya masomo ya kozi yana video kutoka YouTube, zinazochezwa kwenye kicheza cha YouTube. Knowzone hutumia YouTube API Services kupata video hizi. Ukizitazama, unakubali Masharti ya Huduma ya YouTube (youtube.com/t/terms), na Sera ya Faragha ya Google (policies.google.com/privacy) inahusu taarifa ambazo YouTube hukusanya.',
            ],
          },
          children: {
            title: '6. Watoto na vijana',
            body: [
              'Watumiaji wetu wengi ni wanafunzi. Watumiaji walio chini ya miaka 13 wanahitaji ruhusa ya mzazi au mlezi. Ubao wa viongozi huonyesha majina ya kwanza na herufi za kwanza tu, na unaweza kujificha. Wazazi wanaweza kuwasiliana nasi ili kukagua au kufuta data ya mtoto wao.',
            ],
          },
          keep: {
            title: '7. Tunaihifadhi kwa muda gani',
            body: [
              'Tunahifadhi data yako wakati akaunti yako iko wazi. Unapofuta akaunti yako, tunaondoa data yako binafsi baada ya kipindi cha neema cha siku 14, isipokuwa kumbukumbu ambazo sheria inatulazimu kuhifadhi (kama kumbukumbu za malipo).',
            ],
          },
          rights: {
            title: '8. Haki zako',
            body: ['Unaweza:'],
            bullets: [
              'Kufikia na kupakua data yako (Mipangilio → Pakua data yangu)',
              'Kusahihisha taarifa zako (Mipangilio → Hariri wasifu)',
              'Kufuta akaunti yako (Mipangilio → Futa akaunti)',
              'Kupinga au kuondoa ridhaa kwa uchakataji usio wa lazima, kama kuboresha AI au matangazo ya biashara',
              'Kuwasilisha malalamiko kwa Nigeria Data Protection Commission (NDPC)',
            ],
          },
          security: {
            title: '9. Usalama',
            body: [
              'Tunalinda data yako kwa usimbaji fiche wakati wa usafirishaji, uhifadhi salama wa manenosiri na udhibiti wa ufikiaji. Unaweza kuona na kutoa vifaa katika Mipangilio → Vifaa.',
            ],
          },
          contact: {
            title: '10. Mawasiliano',
            body: [
              'Kwa maswali au maombi kuhusu faragha, tumia Msaada → Wasiliana na huduma kwa wateja ndani ya programu na uchague “Akaunti na faragha”.',
            ],
          },
        },
      },
      cookies: {
        title: 'Sera ya Vidakuzi',
        eyebrow: 'KISHERIA',
        summary: [
          'Knowzone huweka kinachohitaji kwenye kivinjari chako ili ubaki umeingia, kwa lugha yako.',
          'Tunahesabu matembeleo tu ukikubali, bila vidakuzi na bila kukutambua.',
          'Video za YouTube huchezwa kwenye kichezaji cha YouTube chenyewe, chini ya kanuni za Google.',
          'Unaweza kubadilisha chaguo lako wakati wowote kwenye Mipangilio ya vidakuzi.',
        ],
        sections: {
          about: {
            title: '1. Kuhusu sera hii',
            body: [
              'Sera hii inahusu Knowzone kwenye kivinjari cha wavuti (app.knowzoneai.com). Inaeleza Knowzone huweka nini kwenye kivinjari chako, kwa nini, na machaguo uliyo nayo. Sera yetu ya Faragha inaeleza jinsi tunavyotumia data binafsi kwa ujumla.',
              'Kidakuzi ni faili ndogo ambayo tovuti huweka kwenye kivinjari chako. Vivinjari pia vina “local storage”, inayofanya kazi kwa njia inayofanana. Knowzone huweka kidakuzi kimoja tu chake, na huweka kila kitu kingine kwenye local storage.',
            ],
          },
          essential: {
            title: '2. Kile Knowzone inachohitaji ili kufanya kazi',
            body: [
              'Hivi vimewashwa kila wakati, kwa sababu Knowzone haiwezi kufanya kazi bila hivyo. Hatutumii chochote kati ya hivyo kwa matangazo wala kukufuatilia kwenye tovuti nyingine:',
            ],
            bullets: [
              'Kuingia kwako: kipindi kinachowekwa kwenye local storage (jina lake huanza na “sb-”), ili ubaki umeingia hadi utakapotoka',
              'Lugha yako, ukubwa wa maandishi na machaguo mengine ya mwonekano (majina yanayoanza na “knowzone.”, kama knowzone.language)',
              'Kazi yako kwenye kifaa hiki: mitihani ambayo hujamaliza, na nakala za vifurushi vyako vya masomo, mazungumzo na mkufunzi, maendeleo ya kozi na maendeleo ya michezo, ili kurasa zifunguke haraka',
              'Ukurasa uliokuwa ukifungua kabla ya kuingia, ili tukurudishe hapo. Husahaulika unapofunga kichupo',
              'Chaguo lako la vidakuzi: kidakuzi kinachoitwa kz_consent (tazama sehemu ya 3)',
            ],
          },
          choice: {
            title: '3. Chaguo lako la vidakuzi',
            body: [
              'Mara ya kwanza unapotembelea, tunakuuliza unakubali nini. Jibu lako huwekwa kwenye kidakuzi kimoja, kinachoitwa kz_consent, kwa miezi 12, ili tusiulize tena kwenye kila ukurasa. Kina jibu lako tu, hakuna chochote kukuhusu.',
              'Chochote utakachochagua, vitu vilivyo katika sehemu ya 2 hubaki, kwa sababu Knowzone inavihitaji ili kufanya kazi.',
            ],
          },
          analytics: {
            title: '4. Hesabu ya matembeleo',
            body: [
              'Ukichagua “Kubali vyote”, au ukiwasha “Hesabu ya matembeleo”, tunatumia Vercel Web Analytics kuhesabu watu wangapi hutembelea kila ukurasa, ukurasa uliowaleta kwetu, na nchi, kivinjari na aina ya kifaa wanachotumia. Haitumii vidakuzi, na haikutambui wala kukufuatilia kwenye tovuti nyingine. Tunaona jumla pekee, zinazotuonyesha kurasa zipi zinafaa.',
              'Hadi utakapokubali, haipakiwi kabisa. Ukichagua “Vya lazima pekee”, hubaki imezimwa.',
            ],
          },
          others: {
            title: '5. YouTube na huduma nyingine',
            body: ['Baadhi ya sehemu za Knowzone hutoka kwa kampuni nyingine, zinazofuata kanuni zao zenyewe:'],
            bullets: [
              'YouTube: masomo ya video huchezwa kwenye kichezaji cha YouTube chenyewe, katika hali yake ya faragha iliyoimarishwa (youtube-nocookie.com). YouTube inaweza kuweka data kwenye kivinjari chako unapocheza video. Sera ya Faragha ya Google (policies.google.com/privacy) inatumika',
              'Kuingia kwa Google au Apple: unafanya hivyo kwenye ukurasa wao, unaotumia vidakuzi vyao wenyewe',
              'Kulipa kwenye wavuti: unalipa kwenye ukurasa salama wa Flutterwave, unaotumia vidakuzi vyake wenyewe',
              'Vitabu vya bure: baadhi hufunguka kutoka kwenye tovuti ya mchapishaji mwenyewe ndani ya Knowzone, na tovuti hiyo inaweza kuweka vidakuzi vyake',
            ],
          },
          change: {
            title: '6. Kubadilisha chaguo lako',
            body: ['Uamuzi ni wako:'],
            bullets: [
              'Badilisha chaguo lako wakati wowote: “Cookie settings” chini ya kurasa za tovuti yetu, au Mipangilio → Faragha → Mipangilio ya vidakuzi katika Knowzone kwenye wavuti',
              'Toka: hii huondoa kuingia kwako kwenye kivinjari hiki',
              'Futa kila kitu: katika mipangilio ya kivinjari chako, futa vidakuzi na data ya tovuti ya knowzoneai.com. Hii itakutoa kwenye kifaa hiki na kuondoa kazi iliyohifadhiwa hapa pekee. Tutakuuliza tena chaguo lako la vidakuzi',
            ],
          },
          contact: {
            title: '7. Mawasiliano',
            body: [
              'Una maswali? Tumia Msaada → Wasiliana na huduma kwa wateja ndani ya programu, au tuma barua pepe kwa info@knowzoneai.com.',
            ],
          },
        },
      },
      guidelines: {
        title: 'Miongozo ya Jumuiya',
        eyebrow: 'USALAMA',
        summary: [
          'Kuwa mkarimu. Kila mtu hapa anajifunza.',
          'Kuwa mwaminifu. Pata XP yako kwa haki, usidanganye.',
          'Weka taarifa binafsi kuwa siri.',
          'Umeona kitu kibaya? Kiripoti.',
        ],
        sections: {
          kind: {
            title: 'Kuwa mkarimu na mwenye heshima',
            body: [
              'Hakuna uonevu, unyanyasaji, vitisho, chuki wala kumdhihaki mtu kwa jinsi anavyojifunza, anavyoonekana au anakotoka.',
            ],
          },
          safe: {
            title: 'Weka mambo salama na yanayofaa umri',
            body: ['Usishiriki wala kuunda:'],
            bullets: [
              'Maudhui ya ngono, vurugu au ya kutisha',
              'Maudhui yanayohimiza kujidhuru, dawa za kulevya au changamoto hatari',
              'Utapeli, barua taka au viungo vya tovuti zisizo salama',
            ],
          },
          private: {
            title: 'Linda faragha yako',
            body: [
              'Usishiriki namba yako ya simu, anwani, ratiba ya shule au manenosiri, wala ya mtu mwingine. Wafanyakazi wa Knowzone hawatawahi kukuomba nenosiri lako.',
            ],
          },
          honest: {
            title: 'Cheza kwa haki',
            body: [
              'Usidanganye katika mapambano au ubao wa viongozi, usitumie zaidi ya akaunti moja, wala usitumie Knowzone kudanganya katika mitihani. Tumia AI kuelewa, si kunakili.',
            ],
          },
          names: {
            title: 'Majina na avatar',
            body: ['Chagua majina na avatar za kirafiki ambazo hazijifanyi kuwa mtu mwingine.'],
          },
          enforce: {
            title: 'Kinachotokea sheria zikivunjwa',
            body: [
              'Kulingana na uzito wa jambo, tunaweza kuondoa maudhui, kutoa onyo, kuzuia vipengele kama ubao wa viongozi na mapambano, au kusimamisha akaunti. Unaweza kukata rufaa dhidi ya uamuzi wowote kutoka skrini ya hali ya akaunti.',
            ],
          },
          report: {
            title: 'Kuripoti',
            body: [
              'Ripoti wachezaji na maudhui kwa “Ripoti” au kutoka Msaada. Ripoti ni siri. Ikiwa mtu yeyote yuko katika hatari ya haraka, piga 112 au mwambie mtu mzima unayemwamini kwanza.',
            ],
          },
        },
      },
      ai: {
        title: 'Mipaka na usahihi wa AI',
        eyebrow: 'JINSI AI INAVYOFANYA KAZI HAPA',
        summary: [
          'AI inaweza kukosea huku ikionekana kuwa na uhakika. Hakiki mambo muhimu mara mbili.',
          'Itumie pamoja na walimu wako, vitabu na mtaala rasmi.',
          'Umeona kosa? Liripoti ili tulirekebishe.',
        ],
        sections: {
          what: {
            title: 'AI yetu inafanya nini',
            body: [
              'Knowzone hutumia miundo mikubwa ya lugha (kwa sasa kutoka OpenAI) kueleza mada, kujibu maswali, na kugeuza vifaa vyako kuwa muhtasari, kadi za kujifunzia, majaribio na miswada ya video.',
            ],
          },
          limits: {
            title: 'Inapoweza kukosea',
            body: ['Matokeo ya AI yanaweza:'],
            bullets: [
              'Kuwa na makosa ya ukweli, hasa katika hesabu, tarehe na takwimu',
              'Kukosa maelezo ya mtaala wako mahususi au bodi ya mitihani (WAEC, SAT, GCSE…)',
              'Kusoma vibaya mwandiko wa mkono, picha zisizo wazi au michoro tata',
              'Kutojua kuhusu matukio ya hivi karibuni sana au mabadiliko ya mtaala',
              'Kuonekana na uhakika hata ikiwa imekosea',
            ],
          },
          use: {
            title: 'Jinsi ya kuitumia vizuri',
            bullets: [
              'Hakiki mambo muhimu, kanuni na majibu kwa kitabu chako au mwalimu wako',
              'Muombe mwalimu akuonyeshe hatua zake moja baada ya nyingine',
              'Tumia majaribio kupima uelewa wako, si kama majibu rasmi ya mtihani',
              'Usitegemee Knowzone kwa ushauri wa kitabibu, kisheria au wa usalama',
            ],
          },
          exams: {
            title: 'Mitihani na uaminifu',
            body: [
              'Knowzone ni kwa ajili ya kujifunza. Kuitumia wakati wa mtihani au jaribio ambapo hairuhusiwi kunavunja masharti yetu na sheria za shule yako.',
            ],
          },
          safety: {
            title: 'Vichujio vya usalama',
            body: [
              'Tunatumia vichujio ili majibu yafae umri na yabaki kwenye mada, lakini hakuna kichujio kisicho na kasoro. Ukiona kitu kisichofaa, kiripoti mara moja.',
            ],
          },
          improve: {
            title: 'Data yako na AI',
            body: [
              'Vitu unavyopakia hutumika kutengeneza vifaa vyako vya kusoma. Hutumika kuboresha AI ya Knowzone tu ukiwasha kipengele hicho katika Mipangilio → Faragha.',
            ],
          },
        },
      },
    },
  },
  copyright: {
    eyebrow: 'KISHERIA',
    title: 'Hakimiliki',
    steps: [
      'Tuma notisi yenye maelezo yaliyo hapa chini',
      'Tunaikagua ndani ya siku 3 za kazi na kuondoa vitu vinavyokiuka',
      'Ikiwa mtumiaji alikishiriki, anajulishwa na anaweza kutuma notisi ya kupinga akiona tumekosea',
      'Akaunti zinazokiuka mara kwa mara husimamishwa',
    ],
    sendError: 'Imeshindikana kutuma notisi yako. Tafadhali jaribu tena.',
    receivedTitle: 'Notisi imepokelewa',
    receivedBody: 'Kumbukumbu {{reference}}. Tutaikagua ndani ya siku 3 za kazi na kujibu kwa {{email}}.',
    intro:
      'Tunaheshimu kazi za watunzi. Wanafunzi wanapaswa kupakia tu vitu wanavyoruhusiwa kutumia. Ikiwa unamiliki maudhui yanayoonekana kwenye Knowzone bila ruhusa, tuambie hapa.',
    howItWorks: 'Jinsi inavyofanya kazi',
    privateNote:
      'Madokezo na faili ambazo wanafunzi hupakia kwa masomo yao binafsi ni siri yao na hazichapishwi kwa wengine.',
    sendTitle: 'Tuma notisi',
    name: 'Jina lako kamili',
    email: 'Barua pepe',
    organisation: 'Taasisi (si lazima)',
    organisationPlaceholder: 'Mchapishaji, shule, kampuni',
    work: 'Kazi yako',
    workPlaceholder: 'Eleza kazi asili, mf. jina la kitabu, toleo na kurasa, au kiungo chake',
    location: 'Inapoonekana kwenye Knowzone',
    locationPlaceholder: 'Jina la video au kozi, kiungo, au mahali ulipoiona',
    statementLabel: 'Tamko la nia njema',
    statement:
      'Naamini kwa nia njema kwamba matumizi haya hayajaidhinishwa na mmiliki wala sheria, na taarifa katika notisi hii ni sahihi. Mimi ndiye mmiliki au nimeidhinishwa kumwakilisha.',
    send: 'Tuma notisi',
    footer:
      'Maudhui yasiyo sahihi au yenye madhara ambayo hayahusu hakimiliki? Tumia Ripoti maudhui katika Kituo cha msaada badala yake.',
  },
  accountStatus: {
    eyebrow: 'AKAUNTI',
    title: 'Hali ya akaunti',
    appealError: 'Imeshindikana kutuma rufaa yako',
    goodTitle: 'Akaunti yako iko katika hali nzuri',
    goodBody:
      'Hakuna maonyo, vizuizi wala kusimamishwa. Asante kwa kusaidia Knowzone kubaki mahali pazuri pa kujifunza.',
    backToLearning: 'Rudi kwenye kujifunza',
    suspendedTitle: 'Akaunti yako imesimamishwa',
    limitedTitle: 'Baadhi ya vipengele vimezuiliwa',
    suspendedUntil: 'Imesimamishwa hadi {{date}}. Kila kitu kitarudi chenyewe baada ya hapo.',
    limitedUntil: 'Imezuiliwa hadi {{date}}. Kila kitu kitarudi chenyewe baada ya hapo.',
    suspendedReview: 'Hadi timu yetu itakapoikagua. Unaweza kukata rufaa hapa chini.',
    limitedReview: 'Hadi timu yetu itakapoikagua. Unaweza kuendelea kujifunza kama kawaida.',
    why: 'KWA NINI',
    decision: 'Uamuzi ulifanywa {{date}} chini ya Miongozo yetu ya Jumuiya.',
    cantWhileLimited: 'UKIWA UMEZUILIWA HUWEZI',
    limits: {
      leaderboards: 'Kuonekana kwenye ubao wa viongozi',
      battles: 'Kuanzisha mapambano ya maswali na marafiki',
      invites: 'Kutuma mialiko na viungo vya rufaa',
      sharing: 'Kushiriki video na vifurushi vya kusoma',
      comments: 'Kuzungumza, kutoa maoni na kuchapisha kwenye madarasa',
    },
    stillWorks: 'Masomo, mwalimu wa AI, vifurushi vya kusoma na maendeleo yako vyote vinafanya kazi kama kawaida',
    canStillDo: 'UNACHOWEZA KUFANYA BADO',
    canDo: [
      'Kukata rufaa dhidi ya uamuzi',
      'Kuwasiliana na huduma kwa wateja',
      'Kupakua data yako',
      'Maendeleo, XP na vyeti vyako vimehifadhiwa salama',
    ],
    appealPending: 'Rufaa inakaguliwa',
    appealRejected: 'Rufaa haikukubaliwa',
    appealPendingBody: 'Ilitumwa {{date}}. Msimamizi mwingine huikagua ndani ya siku 3 za kazi.',
    appealRejectedBody: 'Uamuzi wa awali unabaki. Wasiliana na huduma kwa wateja ikiwa kuna kilichobadilika.',
    viewAppeal: 'Ona rufaa {{id}}',
    appealTitle: 'Kata rufaa dhidi ya uamuzi huu',
    appealIntro: 'Eleza kwa nini unadhani ni kosa, au nini kimebadilika. Msimamizi mwingine ataikagua.',
    appealLabel: 'Rufaa yako',
    sendAppeal: 'Tuma rufaa',
    continue: 'Endelea kwenye Knowzone',
    helpCentre: 'Kituo cha msaada',
    downloadData: 'Pakua data yangu',
    logOut: 'Toka',
  },
};

export default help;
