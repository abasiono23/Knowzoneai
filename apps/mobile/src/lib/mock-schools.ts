import type {
  Award,
  CourseNotes,
  CoursePage,
  CourseRow,
  CourseUpload,
  MatchedBook,
  MatchedVideo,
  MySchool,
  SchoolCard,
} from './schools';
import { storage } from './storage';

/**
 * Demo mode's schools: a few open universities with a handful of programmes and course codes, one set of
 * Knowzone notes, and some shared files, so every school screen can be seen without a server. The real
 * lists come from the server (apps/server/data/schools), read from each school's public catalogue.
 */
type DemoCourse = CourseRow & { url?: string; materialUrl?: string; materialSource?: string; outline?: string[] };
type DemoSchool = Omit<SchoolCard, 'programmes' | 'courses'> & {
  website: string;
  programmes: { id: string; name: string; award: Award; faculty?: string; courses: string[] }[];
  courses: DemoCourse[];
};

const NOUN: DemoSchool = {
  id: 'noun-ng',
  name: 'National Open University of Nigeria',
  short: 'NOUN',
  country: 'Nigeria',
  countryCode: 'NG',
  open: true,
  website: 'https://nou.edu.ng',
  programmes: [
    {
      id: 'bsc-computer-science',
      name: 'B.Sc. Computer Science',
      award: 'bachelor',
      faculty: 'Faculty of Sciences',
      courses: ['GST101', 'GST107', 'CIT101', 'CIT104', 'MTH101', 'PHY101', 'CIT102', 'MTH102', 'CIT211', 'CIT215', 'CIT212'],
    },
    {
      id: 'bsc-economics',
      name: 'B.Sc. Economics',
      award: 'bachelor',
      faculty: 'Faculty of Social Sciences',
      courses: ['GST101', 'GST107', 'ECO121', 'ECO122', 'MTH101', 'CIT101'],
    },
    {
      id: 'bsc-mathematics',
      name: 'B.Sc. Mathematics',
      award: 'bachelor',
      faculty: 'Faculty of Sciences',
      courses: ['GST101', 'MTH101', 'MTH102', 'PHY101', 'CIT101'],
    },
    {
      id: 'msc-information-technology',
      name: 'M.Sc. Information Technology',
      award: 'master',
      faculty: 'Faculty of Sciences',
      courses: ['CIT801', 'CIT802'],
    },
    {
      id: 'pgd-information-technology',
      name: 'PGD Information Technology',
      award: 'postgraduate-diploma',
      faculty: 'Faculty of Sciences',
      courses: ['CIT701', 'CIT801'],
    },
  ],
  courses: [
    {
      code: 'GST101',
      title: 'Use of English and Communication Skills I',
      credits: 2,
      level: 100,
      semester: 1,
      outline: ['Listening and note-taking', 'Reading for understanding', 'Writing clear paragraphs'],
    },
    { code: 'GST107', title: 'A Study Guide for the Distance Learner', credits: 2, level: 100, semester: 1 },
    {
      code: 'CIT101',
      title: 'Computers in Society',
      credits: 2,
      level: 100,
      semester: 1,
      url: 'https://nou.edu.ng',
      materialUrl: 'https://nou.edu.ng',
      materialSource: 'NOUN e-Courseware',
      outline: [
        'What a computer is and the parts it is made of',
        'How computers developed over time',
        'How computers are used at work, in schools and at home',
        'Privacy, safety and good conduct when using computers',
      ],
    },
    {
      code: 'CIT104',
      title: 'Introduction to Computer Science',
      credits: 2,
      level: 100,
      semester: 1,
      outline: ['Number systems', 'Hardware and software', 'Algorithms and flowcharts'],
    },
    { code: 'MTH101', title: 'Elementary Mathematics I', credits: 3, level: 100, semester: 1 },
    { code: 'PHY101', title: 'Elementary Mechanics, Heat and Properties of Matter', credits: 2, level: 100, semester: 1 },
    { code: 'CIT102', title: 'Software Application Skills', credits: 2, level: 100, semester: 2 },
    { code: 'MTH102', title: 'Elementary Mathematics II', credits: 3, level: 100, semester: 2 },
    {
      code: 'ECO121',
      title: 'Principles of Economics I',
      credits: 3,
      level: 100,
      semester: 1,
      outline: ['Scarcity and choice', 'Demand and supply', 'Elasticity'],
    },
    { code: 'ECO122', title: 'Principles of Economics II', credits: 3, level: 100, semester: 2 },
    { code: 'CIT211', title: 'Introduction to Operating Systems', credits: 3, level: 200, semester: 1 },
    { code: 'CIT215', title: 'Introduction to Programming Languages', credits: 3, level: 200, semester: 1 },
    { code: 'CIT212', title: 'Systems Analysis and Design', credits: 3, level: 200, semester: 2 },
    { code: 'CIT701', title: 'Foundations of Information Technology', credits: 3, level: 700 },
    { code: 'CIT801', title: 'Technology Management', credits: 3, level: 800 },
    { code: 'CIT802', title: 'Research Methods in Information Technology', credits: 3, level: 800 },
  ],
};

const DEMO_SCHOOLS: DemoSchool[] = [
  NOUN,
  {
    id: 'ou-gb',
    name: 'The Open University',
    short: 'OU',
    country: 'United Kingdom',
    countryCode: 'GB',
    open: true,
    website: 'https://www.open.ac.uk',
    programmes: [
      { id: 'bsc-computing-and-it', name: 'BSc (Honours) Computing and IT', award: 'bachelor', courses: ['TM111', 'TM112'] },
      { id: 'msc-computing', name: 'MSc in Computing', award: 'master', courses: ['M811'] },
    ],
    courses: [
      { code: 'TM111', title: 'Introduction to computing and information technology 1', credits: 30, level: 1 },
      { code: 'TM112', title: 'Introduction to computing and information technology 2', credits: 30, level: 1 },
      { code: 'M811', title: 'Information security', credits: 30 },
    ],
  },
  {
    id: 'unisa-za',
    name: 'University of South Africa',
    short: 'UNISA',
    country: 'South Africa',
    countryCode: 'ZA',
    open: true,
    website: 'https://www.unisa.ac.za',
    programmes: [
      { id: 'bsc-computing', name: 'Bachelor of Science in Computing', award: 'bachelor', courses: ['COS1501', 'COS1511'] },
      { id: 'dip-information-technology', name: 'Diploma in Information Technology', award: 'diploma', courses: ['ICT1511'] },
    ],
    courses: [
      { code: 'COS1501', title: 'Theoretical Computer Science I', credits: 12, level: 5 },
      { code: 'COS1511', title: 'Introduction to Programming I', credits: 12, level: 5 },
      { code: 'ICT1511', title: 'Introduction to Programming', credits: 12, level: 5 },
    ],
  },
  {
    id: 'ignou-in',
    name: 'Indira Gandhi National Open University',
    short: 'IGNOU',
    country: 'India',
    countryCode: 'IN',
    open: true,
    website: 'https://www.ignou.ac.in',
    programmes: [{ id: 'bca', name: 'Bachelor of Computer Applications', award: 'bachelor', courses: ['BCS011', 'BCS012'] }],
    courses: [
      { code: 'BCS011', title: 'Computer Basics and PC Software', credits: 3, semester: 1 },
      { code: 'BCS012', title: 'Basic Mathematics', credits: 4, semester: 1 },
    ],
  },
];

const NOTES: Record<string, CourseNotes> = {
  'noun-ng/CIT101': {
    summary:
      'CIT101 introduces what computers are, how they came to be, and how they have changed work, learning and daily life. It also covers using computers safely and fairly.',
    keyTopics: [
      {
        title: 'What a computer is',
        notes:
          'A computer is a machine that takes **input**, processes it by following stored instructions, and gives **output**. Its main parts are:\n\n- **Input devices**: keyboard, mouse, microphone, scanner\n- **The processor (CPU)**: carries out the instructions\n- **Memory and storage**: RAM holds work in progress; disks keep files for later\n- **Output devices**: screen, printer, speakers\n\nHardware is what you can touch. Software is the set of instructions that tells the hardware what to do.',
      },
      {
        title: 'Generations of computers',
        notes:
          'Computers are often grouped into generations by the technology inside them: vacuum tubes, then transistors, then integrated circuits, then microprocessors. Each step made computers smaller, faster, cheaper and more reliable, which is why a phone today does more than a room-sized machine of the 1950s.',
      },
      {
        title: 'Computers in everyday life',
        notes:
          'Banks use computers to keep accounts and move money. Schools use them for teaching, records and distance learning. Hospitals keep patient records and read scans with them. Knowing where computers are used, and what could go wrong, is a regular exam theme.',
      },
      {
        title: 'Privacy, safety and conduct',
        notes:
          'Using computers well means protecting personal data, using strong passwords, respecting copyright and not harming others online. A **virus** is a program that copies itself and damages files; antivirus software and careful habits reduce the risk.',
      },
    ],
    practice: [
      {
        q: 'Which part of a computer carries out instructions?',
        options: ['The monitor', 'The central processing unit', 'The keyboard', 'The printer'],
        answer: 1,
        why: 'The CPU fetches and carries out the instructions of a program. The others are input or output devices.',
      },
      {
        q: 'Which of these is software?',
        options: ['A hard disk', 'A mouse', 'A word processor', 'A memory chip'],
        answer: 2,
        why: 'A word processor is a program. The other three are hardware you can touch.',
      },
      {
        q: 'What did the second generation of computers use in place of vacuum tubes?',
        options: ['Transistors', 'Microprocessors', 'Punched cards', 'Integrated circuits'],
        answer: 0,
        why: 'Transistors replaced vacuum tubes, making computers smaller and more reliable.',
      },
    ],
    generated: '2026-11-27',
    checked: true,
    language: 'en',
  },
  // A study guide, the fuller shape: topics with worked examples and key terms, short-answer questions,
  // exam tips, readings and sources. (CIT101 above is the first shape, with no format, as an older server sends.)
  'noun-ng/ECO121': {
    format: 'guide',
    summary:
      'ECO121 is a first course in microeconomics. It starts from scarcity, the fact that wants are greater than the resources to meet them, and shows how people and firms choose. It then builds the model of demand and supply, uses it to find the price and quantity a market settles at, and measures how strongly buyers and sellers respond to a change in price.',
    // What the server sends alongside a guide; the app reads the topics below instead.
    keyTopics: [],
    topics: [
      {
        title: 'Scarcity, choice and opportunity cost',
        explanation:
          'Economics begins with **scarcity**: people want more goods and services than the available land, labour, capital and time can produce. Because resources are limited, every person, firm and government has to choose, and every choice means giving something up.\n\nThe **opportunity cost** of a choice is the value of the next best alternative you gave up to get it. It is not the total of everything you could have done, only the best one. A student who spends an evening at a paid job gives up an evening of study; a government that builds a road gives up the clinic the same money could have built.\n\nA **production possibility frontier** (PPF) shows the combinations of two goods an economy can produce when it uses all its resources well.\n\n- Points on the curve are efficient.\n- Points inside it waste resources, for example through unemployment.\n- Points outside it cannot be reached with today’s resources and technology.\n\nThe curve slopes downward because making more of one good means making less of the other. It usually bows outward because resources are not equally good at producing both goods, so the opportunity cost of a good rises as more of it is produced. Economic growth shifts the whole curve outward.',
        workedExample:
          'A farmer has 10 hectares. Each hectare can grow 4 tonnes of maize or 2 tonnes of rice.\n\n**Question:** What is the opportunity cost of 1 tonne of rice?\n\n**Step 1.** One hectare gives 4 tonnes of maize or 2 tonnes of rice.\n\n**Step 2.** So 2 tonnes of rice cost 4 tonnes of maize given up.\n\n**Step 3.** Divide: 4 ÷ 2 = 2.\n\n**Answer:** Each tonne of rice costs 2 tonnes of maize. Growing 6 tonnes of rice uses 3 hectares and gives up 12 tonnes of maize.',
        keyTerms: [
          { term: 'Scarcity', definition: 'Wants are greater than the resources available to satisfy them.' },
          { term: 'Opportunity cost', definition: 'The value of the next best alternative given up when a choice is made.' },
          { term: 'Production possibility frontier', definition: 'A curve showing the most of two goods an economy can produce with its resources.' },
        ],
      },
      {
        title: 'Demand',
        explanation:
          '**Demand** is the amount of a good that buyers are willing and able to buy at each price over a period of time. Wanting a good is not enough; the buyer must also be able to pay.\n\nThe **law of demand** says that, with other things unchanged, a higher price leads to a lower quantity demanded. That is why a demand curve slopes downward from left to right.\n\nExaminers test one distinction again and again:\n\n- A **movement along** the demand curve happens only when the good’s own price changes. This is a change in quantity demanded.\n- A **shift** of the whole curve happens when something else changes. This is a change in demand.\n\nThe main causes of a shift are income, the prices of related goods (substitutes and complements), tastes, expectations about future prices and the number of buyers. For a **normal good**, demand rises when income rises; for an **inferior good**, it falls.',
        workedExample: null,
        keyTerms: [
          { term: 'Quantity demanded', definition: 'The amount buyers will buy at one particular price.' },
          { term: 'Substitutes', definition: 'Goods used in place of each other, such as tea and coffee.' },
          { term: 'Complements', definition: 'Goods used together, such as phones and airtime.' },
        ],
      },
      {
        title: 'Supply',
        explanation:
          '**Supply** is the amount of a good that sellers are willing and able to offer for sale at each price over a period of time.\n\nThe **law of supply** says that, with other things unchanged, a higher price leads to a higher quantity supplied, because a higher price makes it worth producing more. A supply curve therefore slopes upward.\n\nAs with demand, a change in the good’s own price causes a movement along the curve. The whole curve shifts when one of these changes:\n\n- the cost of inputs such as wages, fuel or raw materials\n- technology\n- taxes and subsidies\n- the number of sellers\n- weather, for farm goods\n\nA rise in costs shifts supply to the left: less is offered at every price. Better technology or a subsidy shifts it to the right.',
        workedExample: null,
        keyTerms: [
          { term: 'Quantity supplied', definition: 'The amount sellers will offer at one particular price.' },
          { term: 'Subsidy', definition: 'A payment from government to producers that lowers their costs.' },
        ],
      },
      {
        title: 'Market equilibrium',
        explanation:
          'A market is in **equilibrium** at the price where quantity demanded equals quantity supplied. On a diagram it is the point where the two curves cross.\n\n- Above that price there is a **surplus**: sellers offer more than buyers want, so sellers cut prices.\n- Below it there is a **shortage**: buyers want more than is on offer, so the price is bid up.\n\nEither way the price moves back towards equilibrium, unless something holds it in place.\n\nTo predict what happens after an event, work in three steps: decide which curve the event shifts, decide the direction, then read off the new equilibrium. A rise in demand raises both price and quantity. A rise in supply lowers price and raises quantity.\n\nA **price ceiling** set below equilibrium (for example a rent control) causes a lasting shortage. A **price floor** set above equilibrium (for example a minimum wage) causes a lasting surplus.',
        workedExample:
          'Demand for bread in a town is Qd = 100 − 2P and supply is Qs = 20 + 2P, where P is the price in naira and Q is loaves per day.\n\n**Step 1.** Set quantity demanded equal to quantity supplied: 100 − 2P = 20 + 2P.\n\n**Step 2.** Collect terms: 80 = 4P, so P = 20.\n\n**Step 3.** Put P = 20 into either equation: Q = 100 − 2 × 20 = 60.\n\n**Answer:** The equilibrium price is 20 naira and 60 loaves are sold each day.\n\n**Check with a ceiling:** if the price is capped at 15, Qd = 70 and Qs = 50, a shortage of 20 loaves.',
        keyTerms: [
          { term: 'Equilibrium price', definition: 'The price at which quantity demanded equals quantity supplied.' },
          { term: 'Shortage', definition: 'Quantity demanded is greater than quantity supplied at the current price.' },
          { term: 'Surplus', definition: 'Quantity supplied is greater than quantity demanded at the current price.' },
        ],
      },
      {
        title: 'Elasticity',
        explanation:
          '**Elasticity** measures how strongly one quantity responds to a change in another.\n\n**Price elasticity of demand** (PED) is the percentage change in quantity demanded divided by the percentage change in price. It is negative, so economists usually quote its size.\n\n- Greater than 1: demand is **elastic**. Buyers respond strongly.\n- Less than 1: demand is **inelastic**. Buyers respond weakly.\n- Exactly 1: unit elastic.\n\nDemand is more elastic when a good has close substitutes, takes a large share of income, is a luxury, or when buyers have more time to adjust.\n\nElasticity tells a seller what a price change does to **total revenue** (price × quantity). If demand is elastic, a price rise lowers revenue. If demand is inelastic, a price rise increases revenue. This is why taxes are often placed on goods with inelastic demand, such as fuel.\n\n**Income elasticity** uses a change in income in place of price, and **cross elasticity** uses the price of another good: positive for substitutes, negative for complements.',
        workedExample:
          'The price of a bus ticket rises from 200 to 220 naira, and daily tickets sold fall from 1,000 to 950.\n\n**Step 1.** Percentage change in price: 20 ÷ 200 = 10%.\n\n**Step 2.** Percentage change in quantity: −50 ÷ 1,000 = −5%.\n\n**Step 3.** PED = −5% ÷ 10% = −0.5.\n\n**Answer:** The size is 0.5, less than 1, so demand is inelastic. Revenue rises from 200,000 to 209,000 naira.',
        keyTerms: [
          { term: 'Price elasticity of demand', definition: 'Percentage change in quantity demanded divided by percentage change in price.' },
          { term: 'Inelastic demand', definition: 'Quantity demanded changes by a smaller percentage than price.' },
          { term: 'Total revenue', definition: 'Price multiplied by the quantity sold.' },
        ],
      },
    ],
    practice: [
      {
        q: 'What is the basic economic problem?',
        options: ['Inflation', 'Scarcity', 'Unemployment', 'Poverty'],
        answer: 1,
        why: 'Scarcity, wants greater than resources, is what forces every choice. The others are problems economics studies, not its starting point.',
      },
      {
        q: 'The opportunity cost of a choice is',
        options: ['The money spent on it', 'All the alternatives given up', 'The next best alternative given up', 'The profit it earns'],
        answer: 2,
        why: 'Only the single best alternative counts, not every alternative added together.',
      },
      {
        q: 'A point inside the production possibility frontier shows',
        options: ['Resources not fully or well used', 'An output that cannot be reached', 'Economic growth', 'Efficient production'],
        answer: 0,
        why: 'Inside the curve the economy could make more of both goods, so some resources are idle or badly used.',
      },
      {
        q: 'Which of these shifts the demand curve for rice?',
        options: ['A fall in the price of rice', 'A rise in the price of rice', 'A rise in consumers’ incomes', 'A fall in the cost of growing rice'],
        answer: 2,
        why: 'A change in income shifts demand. A change in the price of rice is a movement along the curve, and growing costs affect supply.',
      },
      {
        q: 'Tea and coffee are substitutes. If the price of coffee rises, the demand for tea will',
        options: ['Rise', 'Fall', 'Stay the same', 'Become zero'],
        answer: 0,
        why: 'Some buyers switch from the dearer coffee to tea, so the demand curve for tea shifts to the right.',
      },
      {
        q: 'A rise in the cost of flour will shift the supply curve of bread',
        options: ['To the right', 'To the left', 'Not at all', 'Upward along the demand curve only'],
        answer: 1,
        why: 'Higher input costs mean less is offered at every price, a leftward shift.',
      },
      {
        q: 'At a price above equilibrium there is',
        options: ['A shortage', 'A surplus', 'No trade', 'Excess demand'],
        answer: 1,
        why: 'Above equilibrium, quantity supplied is greater than quantity demanded: a surplus, which pushes the price down.',
      },
      {
        q: 'Price rises by 10% and quantity demanded falls by 20%. Demand is',
        options: ['Inelastic', 'Unit elastic', 'Elastic', 'Perfectly inelastic'],
        answer: 2,
        why: '20% ÷ 10% = 2, which is greater than 1, so demand is elastic.',
      },
    ],
    written: [
      {
        q: 'Explain the difference between a change in quantity demanded and a change in demand. Give one example of each.',
        modelAnswer:
          'A **change in quantity demanded** is a movement along the same demand curve, caused only by a change in the good’s own price. Example: bread becomes cheaper, so people buy more loaves.\n\nA **change in demand** is a shift of the whole curve, caused by something other than the good’s own price, such as income, tastes or the price of a related good. Example: incomes rise, so people buy more bread at every price.',
        why: 'Full marks need both the cause (own price against other factors) and the effect on the diagram (movement against shift), with an example of each.',
      },
      {
        q: 'A government sets a maximum price for petrol below the market equilibrium. Explain what you expect to happen.',
        modelAnswer:
          'At the lower price buyers want more petrol and sellers offer less, so there is a **shortage**: quantity demanded is greater than quantity supplied. The price cannot rise to clear it, so the shortage lasts.\n\nPetrol then has to be shared out some other way:\n\n- queues at filling stations\n- rationing\n- an illegal market where it sells above the maximum price',
        why: 'A good answer names the shortage, says why the price cannot remove it, and gives at least one consequence.',
      },
    ],
    examTips: [
      'Draw and label every diagram: price on the vertical axis, quantity on the horizontal, and both the old and the new equilibrium.',
      'Say **movement along** when the good’s own price changes and **shift** for anything else. Mixing them up loses marks.',
      'In calculations, show each step and state the units.',
      'For elasticity, give the number and then say what it means: elastic or inelastic, and what happens to revenue.',
      'Define the key term in your first sentence before you explain or apply it.',
    ],
    readings: [
      {
        title: 'Demand, Supply, and Equilibrium in Markets for Goods and Services',
        url: 'https://openstax.org/books/principles-economics-3e/pages/3-1-demand-supply-and-equilibrium-in-markets-for-goods-and-services',
        kind: 'chapter',
        by: 'OpenStax',
        licence: 'CC BY 4.0',
      },
      {
        title: 'Principles of Economics 3e',
        url: 'https://openstax.org/details/books/principles-economics-3e',
        kind: 'book',
        by: 'Steven A. Greenlaw, David Shapiro and Daniel MacDonald',
        licence: 'CC BY 4.0',
      },
      {
        title: 'Supply, demand and market equilibrium',
        url: 'https://www.khanacademy.org/economics-finance-domain/microeconomics/supply-demand-equilibrium',
        kind: 'video',
        by: 'Khan Academy',
      },
    ],
    sources: [
      { title: 'OpenStax, Principles of Economics 3e', url: 'https://openstax.org/books/principles-economics-3e/pages/1-introduction', licence: 'CC BY 4.0' },
      { title: 'Wikibooks, Microeconomics', url: 'https://en.wikibooks.org/wiki/Microeconomics', licence: 'CC BY-SA 4.0' },
    ],
    licence: 'CC BY-SA 4.0',
    generated: '2026-12-02',
    checked: true,
    basis: 'outline+open',
    language: 'en',
  },
};

const BOOKS: Record<string, MatchedBook[]> = {
  'noun-ng/CIT101': [
    {
      id: 'introduction-to-computer-science',
      title: 'Introduction to Computer Science',
      authors: ['Jean-Claude Franchitti'],
      cover: null,
      free: true,
      readUrl: 'https://openstax.org/books/introduction-computer-science/pages/1-introduction',
      provider: 'OpenStax',
      license: 'CC BY 4.0',
      shelf: '/books/subject/computer-science?stage=undergraduate',
    },
    {
      id: 'workplace-software-and-skills',
      title: 'Workplace Software and Skills',
      authors: ['Tammie Bolling', 'Angela Mitchell'],
      cover: null,
      free: true,
      readUrl: 'https://openstax.org/books/workplace-software-skills/pages/1-chapter-scenario',
      provider: 'OpenStax',
      license: 'CC BY 4.0',
      shelf: '/books/subject/computer-science?stage=undergraduate',
    },
  ],
};

/** Demo mode's answer to "where is this book read?": the demo's own free books, on the one site they are on. */
export function demoReaderBook(id: string) {
  const book = Object.values(BOOKS)
    .flat()
    .find((b) => b.id === id && b.readUrl);
  return book?.readUrl ? { book: { id: book.id, title: book.title, readUrl: book.readUrl }, hosts: ['openstax.org'] } : null;
}

const DEMO_LIBRARY = 'demo-computing';
const DEMO_TOPIC = 'computers-in-society';
const VIDEOS: Record<string, MatchedVideo[]> = {
  'noun-ng/CIT101': [
    ['QXjU9qTsYCc', 'How do computers read code?', 'Frame of Essence', 721],
    ['MwxMsaFFycg', 'IP addresses and DNS | Internet 101 | Computer Science | Khan Academy', 'Khan Academy', 405],
    ['rL8X2mlNHPM', 'Intro to Algorithms: Crash Course Computer Science #13', 'CrashCourse', 704],
  ].map(([youtubeId, title, channel, seconds]) => ({
    youtubeId: youtubeId as string,
    title: title as string,
    channel: channel as string,
    seconds: seconds as number,
    library: DEMO_LIBRARY,
    topic: DEMO_TOPIC,
    where: 'Computer Science · Computers and society',
  })),
};

const DAY = 86_400_000;
const seedUploads = (): StoredUpload[] => [
  {
    id: 'demo-upload-1',
    key: 'noun-ng/CIT101',
    title: 'CIT101 summary notes, units 1 to 5',
    kind: 'notes',
    fileName: 'cit101-units-1-5.pdf',
    mimeType: 'application/pdf',
    size: 1_420_000,
    by: 'Chidi O.',
    lecturer: false,
    createdAt: Date.now() - 2 * DAY,
    owner: 'someone-else',
    status: 'live',
    reportedBy: [],
  },
  {
    id: 'demo-upload-2',
    key: 'noun-ng/CIT101',
    title: 'Tutor-marked assignment 1 (2026)',
    kind: 'assignment',
    fileName: 'tma1-2026.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: 86_000,
    by: 'Dr Bello A.',
    lecturer: true,
    createdAt: Date.now() - 5 * DAY,
    owner: 'someone-else',
    status: 'live',
    reportedBy: [],
  },
  {
    id: 'demo-upload-3',
    key: 'noun-ng/CIT101',
    title: 'Past questions I wrote down after the 2025 exam',
    kind: 'past-questions',
    fileName: 'cit101-2025.jpg',
    mimeType: 'image/jpeg',
    size: 640_000,
    by: 'Zainab M.',
    lecturer: false,
    createdAt: Date.now() - 12 * DAY,
    owner: 'someone-else',
    status: 'live',
    reportedBy: [],
  },
];

type StoredUpload = Omit<CourseUpload, 'mine' | 'reported' | 'url'> & { key: string; owner: string; reportedBy: string[] };
type Store = { mine: Record<string, { school: string; programme?: string }>; uploads: StoredUpload[] };

const KEY = 'knowzone.mock.schools';
async function load(): Promise<Store> {
  try {
    const raw = await storage.get(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {
    // Start again from the demo files.
  }
  return { mine: {}, uploads: seedUploads() };
}
const save = (store: Store) => storage.set(KEY, JSON.stringify(store));

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/**
 * The in-app reader for official course material is off in demo mode too, as on the server by default.
 * To look at it, set `knowzone.mock.courseware` to `on` in the browser's storage.
 */
let coursewareInApp = false;
const card = (s: DemoSchool): SchoolCard => ({
  id: s.id,
  name: s.name,
  short: s.short,
  country: s.country,
  countryCode: s.countryCode,
  open: s.open,
  programmes: s.programmes.length,
  courses: s.courses.length,
  inAppMaterial: coursewareInApp && s.id === 'noun-ng',
});
const row = ({ url: _u, materialUrl: _m, materialSource: _s, outline: _o, ...c }: DemoCourse): CourseRow => c;
const AWARD_ORDER: Award[] = ['bachelor', 'master', 'postgraduate-diploma', 'doctorate', 'diploma', 'certificate', 'foundation'];

type Fail = (status: number, message: string, reason?: string) => never;
type Me = { id: string; name: string; role?: string; institution?: string } | null;

/**
 * Answers the school requests in demo mode, or `undefined` for a path that isn't one of them.
 * `fail` throws the mock API's error, so the screens see what the server would send.
 */
export async function schoolsMock(path: string, init: RequestInit, me: Me, fail: Fail): Promise<unknown> {
  const [route, query = ''] = path.split('?');
  const method = init.method ?? 'GET';
  const params = new URLSearchParams(query);
  const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  const parts = route!.split('/').filter(Boolean).map(decodeURIComponent);
  const needMe = () => me ?? fail(401, 'Please sign in');
  coursewareInApp = (await storage.get('knowzone.mock.courseware')) === 'on';

  // The demo videos open like the real ones.
  if (route === `/books/videos/${DEMO_LIBRARY}/${DEMO_TOPIC}`)
    return {
      topic: {
        library: DEMO_LIBRARY,
        libraryName: 'Computer Science',
        id: DEMO_TOPIC,
        title: 'Computers and society',
        videos: VIDEOS['noun-ng/CIT101']!.map(({ youtubeId, title, channel, seconds }) => ({ youtubeId, title, channel, seconds })),
        hasSummary: false,
      },
    };

  if (route === '/me/school') {
    const user = needMe();
    const store = await load();
    if (method === 'POST') {
      const school = DEMO_SCHOOLS.find((s) => s.id === body.school) ?? fail(404, 'School not found');
      const before = store.mine[user.id];
      const programme = (body.programme as string | undefined) ?? (before?.school === school.id ? before.programme : undefined);
      store.mine[user.id] = { school: school.id, ...(programme && { programme }) };
      await save(store);
    } else if (method === 'DELETE') {
      delete store.mine[user.id];
      await save(store);
    }
    const saved = store.mine[user.id];
    const school = DEMO_SCHOOLS.find((s) => s.id === saved?.school);
    const programme = school?.programmes.find((p) => p.id === saved?.programme);
    const typed = fold(user.institution ?? '').trim();
    const suggested = !school && typed ? DEMO_SCHOOLS.find((s) => fold(s.name) === typed || fold(s.short) === typed) : null;
    return {
      school: school ? card(school) : null,
      programme: programme ? { id: programme.id, name: programme.name, award: programme.award } : null,
      suggestion: suggested ? card(suggested) : null,
    } satisfies MySchool;
  }

  if (parts[0] !== 'schools') return undefined;

  if (parts.length === 1) {
    const words = fold(params.get('q') ?? '').split(/\s+/).filter(Boolean);
    const country = params.get('country')?.toUpperCase();
    const found = DEMO_SCHOOLS.filter(
      (s) => (!country || s.countryCode === country) && words.every((w) => fold(`${s.name} ${s.short} ${s.country}`).includes(w)),
    );
    return {
      schools: found.map(card),
      total: found.length,
      countries: DEMO_SCHOOLS.map((s) => ({ code: s.countryCode, name: s.country, schools: 1 })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  if (parts[1] === 'search') {
    const q = params.get('q') ?? '';
    const words = fold(q).split(/\s+/).filter(Boolean);
    const code = q.replace(/\s+/g, '').toUpperCase();
    if (words.join('').length < 2) return { schools: [], courses: [] };
    return {
      schools: DEMO_SCHOOLS.filter((s) => words.every((w) => fold(`${s.name} ${s.short} ${s.country}`).includes(w))).map(card),
      courses: DEMO_SCHOOLS.flatMap((s) =>
        s.courses
          .filter((c) => c.code === code || words.every((w) => fold(c.title).includes(w)))
          .map((c) => ({ school: s.id, schoolName: s.short, code: c.code, title: c.title })),
      ).slice(0, 12),
    };
  }

  // Shared files: reporting and taking back.
  if (parts[1] === 'uploads') {
    const user = needMe();
    const store = await load();
    const upload = store.uploads.find((u) => u.id === parts[2]) ?? fail(404, 'Upload not found');
    if (method === 'DELETE') {
      if (upload.owner !== user.id) fail(404, 'Upload not found');
      store.uploads = store.uploads.filter((u) => u !== upload);
    } else if (parts[3] === 'report') {
      if (upload.owner === user.id) fail(400, 'This is your own upload. You can delete it instead.', 'own');
      upload.reportedBy = [...new Set([...upload.reportedBy, user.id])];
    }
    await save(store);
    return { ok: true };
  }

  const school = DEMO_SCHOOLS.find((s) => s.id === parts[1]) ?? fail(404, 'School not found');

  if (parts.length === 2)
    return {
      school: { ...card(school), website: school.website, catalogueUrl: null, updated: '2026-11-27', source: 'Demo data' },
      awards: AWARD_ORDER.map((award) => ({
        award,
        programmes: school.programmes
          .filter((p) => p.award === award)
          .map((p) => ({ id: p.id, name: p.name, faculty: p.faculty ?? null, courses: p.courses.length })),
      })).filter((g) => g.programmes.length),
    };

  if (parts[2] === 'programmes') {
    const p = school.programmes.find((x) => x.id === parts[3]) ?? fail(404, 'Programme not found');
    return {
      school: card(school),
      programme: { id: p.id, name: p.name, award: p.award, faculty: p.faculty ?? null, url: null },
      courses: p.courses.map((code) => {
        const c = school.courses.find((x) => x.code === code);
        return c ? row(c) : { code, title: '' };
      }),
    };
  }

  if (parts[2] === 'courses' && parts.length === 3) {
    const q = params.get('q') ?? '';
    const words = fold(q).split(/\s+/).filter(Boolean);
    const code = q.replace(/\s+/g, '').toUpperCase();
    const found = words.length
      ? school.courses.filter((c) => c.code.includes(code) || words.every((w) => fold(`${c.code} ${c.title}`).includes(w)))
      : [];
    return { courses: found.map(row), total: found.length };
  }

  if (parts[2] === 'courses') {
    const code = (parts[3] ?? '').replace(/\s+/g, '').toUpperCase();
    const course = school.courses.find((c) => c.code === code) ?? fail(404, 'Course not found');
    const key = `${school.id}/${course.code}`;

    if (parts[4] === 'uploads') {
      const store = await load();
      if (method === 'POST') {
        const user = needMe();
        const form = init.body as FormData;
        const file = form.get('file') as unknown as { name?: string; type?: string; size?: number } | null;
        if (form.get('rights') !== 'true') fail(400, 'Confirm that you created this or have permission to share it', 'invalid');
        const name = file?.name ?? String(form.get('fileName') ?? 'file.pdf');
        const made: StoredUpload = {
          id: `demo-upload-${Date.now()}`,
          key,
          title: String(form.get('title') ?? ''),
          kind: String(form.get('kind') ?? 'notes') as CourseUpload['kind'],
          fileName: name,
          mimeType: file?.type || (/\.(jpe?g|png|webp)$/i.test(name) ? 'image/jpeg' : /\.docx?$/i.test(name) ? 'application/msword' : 'application/pdf'),
          size: file?.size ?? 0,
          by: user.name,
          lecturer: user.role === 'teacher',
          createdAt: Date.now(),
          owner: user.id,
          status: 'live',
          reportedBy: [],
        };
        store.uploads.unshift(made);
        await save(store);
        return { upload: { ...made, url: null, mine: true, reported: false } };
      }
      return {
        uploads: store.uploads
          .filter((u) => u.key === key)
          .map(({ key: _k, owner, reportedBy, ...u }) => ({
            ...u,
            // Demo files have nothing behind them.
            url: null,
            mine: owner === me?.id,
            reported: !!me && reportedBy.includes(me.id),
          })),
        limits: { maxBytes: 20 * 1024 * 1024, perDay: 10 },
      };
    }

    return {
      school: card(school),
      course: {
        ...row(course),
        url: course.url ?? null,
        materialUrl: course.materialUrl ?? null,
        materialSource: course.materialSource ?? null,
        outline: course.outline ?? [],
      },
      programmes: school.programmes.filter((p) => p.courses.includes(course.code)).map((p) => ({ id: p.id, name: p.name, award: p.award })),
      notes: NOTES[key] ?? null,
      books: BOOKS[key] ?? [],
      videos: VIDEOS[key] ?? [],
    } satisfies CoursePage;
  }

  return undefined;
}
