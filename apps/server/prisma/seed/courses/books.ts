/**
 * The openly licensed textbooks Knowzone courses are built from. Each is pinned to a commit whose
 * licence is CC BY 4.0, which allows commercial reuse with attribution. (Newer editions of several
 * of these books moved to CC BY-NC-SA, which a paid app can't use; a licence granted for a published
 * version still applies to that version.) Check the licence again before changing a pin.
 */
export type Book = {
  /** Course id in the app. */
  id: string;
  repo: string;
  /** Commit whose collection file says CC BY 4.0. */
  sha: string;
  collection: string;
  /** Where readers can find the book online. */
  url: string;
  course: {
    title: string;
    subtitle: string;
    subjectId: string;
    level: 'Beginner' | 'Intermediate' | 'Advanced';
    emoji: string;
    colors: [string, string];
    description: string;
    requirements: string[];
    exams: string[];
    tags: string[];
    featured?: boolean;
  };
  /** Words added to YouTube searches so results match the subject. */
  videoHint: string;
};

export const BOOKS: Book[] = [
  {
    id: 'biology',
    repo: 'osbooks-biology-bundle',
    sha: '6a02bc26a2e72702c1f96c41f2d98026b8127c4f',
    collection: 'biology-2e.collection.xml',
    url: 'https://openstax.org/details/books/biology-2e',
    course: {
      title: 'Biology',
      subtitle: 'From cells and genetics to evolution, ecology and the human body',
      subjectId: 'biology',
      level: 'Intermediate',
      emoji: '🧬',
      colors: ['#2DD4BF', '#0E7C66'],
      description:
        'A complete biology course built on the open textbook Biology 2e. Learn how life works, from the chemistry of cells and how genes are inherited, through evolution and the diversity of life, to plants, animals, the human body and ecosystems. Each chapter has readings with diagrams, a video, an interactive practice and a quiz.',
      requirements: ['Basic reading and arithmetic', 'No prior biology needed'],
      exams: ['WAEC', 'NECO', 'JAMB'],
      tags: ['cells', 'genetics', 'evolution', 'ecology', 'human body'],
      featured: true,
    },
    videoHint: 'biology',
  },
  {
    id: 'chemistry',
    repo: 'osbooks-chemistry-bundle',
    sha: '7d41ed008e9b83a6690c09c26a16f63f96046ec0',
    collection: 'chemistry-2e.collection.xml',
    url: 'https://openstax.org/details/books/chemistry-2e',
    course: {
      title: 'Chemistry',
      subtitle: 'Atoms, bonding, reactions, stoichiometry, acids and bases, and more',
      subjectId: 'chemistry',
      level: 'Intermediate',
      emoji: '🧪',
      colors: ['#FF7A93', '#B04CFF'],
      description:
        'A complete chemistry course built on the open textbook Chemistry 2e. Start with matter and atoms, then master the mole, chemical bonding, gases, thermochemistry, equilibrium, acids and bases, electrochemistry and organic chemistry. Each chapter has readings with worked examples, a video, an interactive practice and a quiz.',
      requirements: ['Comfortable with basic algebra', 'No prior chemistry needed'],
      exams: ['WAEC', 'NECO', 'JAMB'],
      tags: ['atoms', 'mole concept', 'bonding', 'reactions', 'organic chemistry'],
      featured: true,
    },
    videoHint: 'chemistry',
  },
  {
    id: 'physics',
    repo: 'osbooks-physics',
    sha: '56e71824e73e371c0d20eb68a77611aa438b5f89',
    collection: 'physics.collection.xml',
    url: 'https://openstax.org/details/books/physics',
    course: {
      title: 'Physics',
      subtitle: 'Motion, forces, energy, waves, electricity and modern physics',
      subjectId: 'physics',
      level: 'Beginner',
      emoji: '⚛️',
      colors: ['#4CC9FF', '#3B2DBF'],
      description:
        'A complete secondary-school physics course built on the open textbook Physics. Learn how things move and why, then explore energy, heat, waves, light, electricity, magnetism and the physics of atoms. Each chapter has readings with worked examples, a video, an interactive practice and a quiz.',
      requirements: ['Basic algebra'],
      exams: ['WAEC', 'NECO', 'JAMB'],
      tags: ['motion', 'forces', 'energy', 'waves', 'electricity'],
      featured: true,
    },
    videoHint: 'physics',
  },
  {
    id: 'algebra',
    repo: 'osbooks-college-algebra-bundle',
    sha: '2cd7155f580057eb210b4872a360d4b1013f42e2',
    collection: 'college-algebra-2e.collection.xml',
    url: 'https://openstax.org/details/books/college-algebra-2e',
    course: {
      title: 'Algebra',
      subtitle: 'Equations, functions, polynomials, exponentials and logarithms',
      subjectId: 'mathematics',
      level: 'Intermediate',
      emoji: '➗',
      colors: ['#9B82FF', '#5A3FD9'],
      description:
        'A complete algebra course built on the open textbook College Algebra 2e. Build strong foundations in expressions and equations, then work with functions, linear and quadratic models, polynomials, exponential and logarithmic functions, systems of equations and sequences. Each chapter has readings with worked examples, a video, an interactive practice and a quiz.',
      requirements: ['Arithmetic with fractions and negative numbers'],
      exams: ['WAEC', 'NECO', 'JAMB'],
      tags: ['equations', 'functions', 'quadratics', 'logarithms', 'sequences'],
    },
    videoHint: 'algebra',
  },
  {
    id: 'statistics',
    repo: 'osbooks-statistics',
    sha: '7dea80ae2800386d470b11f6528962f9c4992d15',
    collection: 'statistics.collection.xml',
    url: 'https://openstax.org/details/books/statistics',
    course: {
      title: 'Statistics',
      subtitle: 'Collecting data, averages, probability, distributions and hypothesis testing',
      subjectId: 'mathematics',
      level: 'Beginner',
      emoji: '📊',
      colors: ['#FFC857', '#FF9F43'],
      description:
        'A complete introductory statistics course built on the open textbook Statistics. Learn to describe data with charts and averages, understand probability, work with the normal distribution, and draw conclusions with confidence intervals and hypothesis tests. Each chapter has readings with worked examples, a video, an interactive practice and a quiz.',
      requirements: ['Basic algebra'],
      exams: ['WAEC', 'NECO'],
      tags: ['data', 'probability', 'normal distribution', 'hypothesis testing'],
    },
    videoHint: 'statistics',
  },
  {
    id: 'economics',
    repo: 'osbooks-principles-economics-bundle',
    sha: '8a7204788c947135c8567d3ad26e6db07ce90adf',
    collection: 'principles-economics-3e.collection.xml',
    url: 'https://openstax.org/details/books/principles-economics-3e',
    course: {
      title: 'Economics',
      subtitle: 'Demand and supply, markets, money, inflation and international trade',
      subjectId: 'economics',
      level: 'Beginner',
      emoji: '📈',
      colors: ['#2DD4BF', '#4CC9FF'],
      description:
        'A complete economics course built on the open textbook Principles of Economics 3e. Understand how markets work through demand and supply, then study firms and competition, labour, the role of government, national income, unemployment, inflation, money, banking and international trade. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No prior economics needed'],
      exams: ['WAEC', 'NECO', 'JAMB'],
      tags: ['demand and supply', 'markets', 'inflation', 'money', 'trade'],
    },
    videoHint: 'economics',
  },
  {
    id: 'python',
    repo: 'osbooks-introduction-python-programming',
    sha: 'a3f0ad346e0d77f8ed94440d7c39059d0c4d927c',
    collection: 'introduction-python-programming.collection.xml',
    url: 'https://openstax.org/details/books/introduction-python-programming',
    course: {
      title: 'Python Programming',
      subtitle: 'Write real programs: variables, decisions, loops, functions, files and data',
      subjectId: 'computer-science',
      level: 'Beginner',
      emoji: '🐍',
      colors: ['#4CC9FF', '#FFC857'],
      description:
        'A complete beginner programming course built on the open textbook Introduction to Python Programming. Learn to write Python step by step: expressions and types, decisions, loops, functions, strings, lists, dictionaries, classes, modules and files, with code examples throughout. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['A phone or computer', 'No programming experience needed'],
      exams: [],
      tags: ['python', 'coding', 'programming', 'loops', 'functions'],
    },
    videoHint: 'python programming',
  },
  {
    id: 'entrepreneurship',
    repo: 'osbooks-entrepreneurship',
    sha: '4fd385dc7b75e5e7cbdccb59c4149b4af220a88b',
    collection: 'entrepreneurship.collection.xml',
    url: 'https://openstax.org/details/books/entrepreneurship',
    course: {
      title: 'Entrepreneurship',
      subtitle: 'From an idea to a business: opportunity, planning, marketing and money',
      subjectId: 'entrepreneurship',
      level: 'Beginner',
      emoji: '🚀',
      colors: ['#FF5A7A', '#FFC857'],
      description:
        'A complete entrepreneurship course built on the open textbook Entrepreneurship. Learn to spot opportunities, test ideas, understand customers, plan a business model, market and sell, manage money and grow, with real stories from entrepreneurs. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No business experience needed'],
      exams: ['WAEC', 'NECO'],
      tags: ['business ideas', 'business plan', 'marketing', 'finance', 'startups'],
    },
    videoHint: 'entrepreneurship',
  },
  {
    id: 'american-government',
    repo: 'osbooks-american-government',
    sha: '4554ab5e147f84e161b6dc720654c1cc87ad21ff',
    collection: 'american-government-4e.collection.xml',
    url: 'https://openstax.org/details/books/american-government-4e',
    course: {
      title: 'American Government',
      subtitle: 'Constitutions, rights, elections, the branches of government and public policy',
      subjectId: 'government',
      level: 'Beginner',
      emoji: '🏛️',
      colors: ['#9C6B1E', '#FFC857'],
      description:
        'An introduction to government and civics built on the open textbook American Government 4e. Learn how constitutions, rights and federalism work, how citizens take part through elections, parties and the media, and how the legislature, executive, courts and bureaucracy make and carry out policy. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No prior knowledge needed'],
      exams: [],
      tags: ['government', 'civics', 'constitution', 'elections', 'public policy'],
    },
    videoHint: 'american government politics',
  },
  {
    id: 'world-history-1',
    repo: 'osbooks-world-history',
    sha: 'c21881a4efaa1b6a5db5171a484c572d3bfa7000',
    collection: 'world-history-volume-1.collection.xml',
    url: 'https://openstax.org/details/books/world-history-volume-1',
    course: {
      title: 'World History I: to 1500',
      subtitle: 'Early humans, ancient empires and the medieval world across every continent',
      subjectId: 'history',
      level: 'Beginner',
      emoji: '🏺',
      colors: ['#8A4B2A', '#FF9F43'],
      description:
        'A global history course built on the open textbook World History, Volume 1, to 1500. Travel from early humans and the first cities through the great empires of Asia, Africa, the Americas and Europe to the connected medieval world on the eve of 1500. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No prior history needed'],
      exams: [],
      tags: ['world history', 'ancient civilizations', 'empires', 'medieval', 'trade'],
    },
    videoHint: 'world history ancient',
  },
  {
    id: 'world-history-2',
    repo: 'osbooks-world-history',
    sha: 'a5d667b8d63545057b8c503fe670e8fdd2764a5b',
    collection: 'world-history-volume-2.collection.xml',
    url: 'https://openstax.org/details/books/world-history-volume-2',
    course: {
      title: 'World History II: from 1400',
      subtitle: 'Exploration, revolutions, empire, the world wars and the modern world',
      subjectId: 'history',
      level: 'Intermediate',
      emoji: '🌍',
      colors: ['#8A4B2A', '#FFC857'],
      description:
        'A modern world history course built on the open textbook World History, Volume 2, from 1400. Follow the age of exploration and global trade, political and industrial revolutions, empire and nationalism, the two world wars, the Cold War and the shaping of the world today. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No prior history needed'],
      exams: [],
      tags: ['world history', 'revolutions', 'empire', 'world wars', 'modern world'],
    },
    videoHint: 'world history modern',
  },
  {
    id: 'sociology',
    repo: 'osbooks-introduction-sociology',
    sha: '33361f91a372cb19c986f217a8bf7d2da8355229',
    collection: 'introduction-sociology-3e.collection.xml',
    url: 'https://openstax.org/details/books/introduction-sociology-3e',
    course: {
      title: 'Sociology',
      subtitle: 'Culture, groups, inequality and how society shapes our lives',
      subjectId: 'sociology',
      level: 'Beginner',
      emoji: '👥',
      colors: ['#9C6B1E', '#FF7A93'],
      description:
        'An introduction to sociology built on the open textbook Introduction to Sociology 3e. Learn how sociologists study society, then explore culture, socialization, groups and organizations, deviance, class, race, gender, family, religion, health and social change. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No prior knowledge needed'],
      exams: [],
      tags: ['sociology', 'culture', 'society', 'inequality', 'social change'],
    },
    videoHint: 'sociology',
  },
  {
    id: 'psychology',
    repo: 'osbooks-psychology',
    sha: 'c1b218bc1552e452c7be4d5da60c52a9ae49af0d',
    collection: 'psychology-2e.collection.xml',
    url: 'https://openstax.org/details/books/psychology-2e',
    course: {
      title: 'Psychology',
      subtitle: 'The brain, memory, learning, development, personality and mental health',
      subjectId: 'psychology',
      level: 'Beginner',
      emoji: '🧠',
      colors: ['#6A45FF', '#4CC9FF'],
      description:
        'A complete introductory psychology course built on the open textbook Psychology 2e. Understand how psychologists study the mind, the biology of the brain, sensation and perception, learning and memory, thinking and intelligence, human development, emotion, personality, stress and psychological disorders and their treatment. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No prior psychology needed'],
      exams: [],
      tags: ['psychology', 'brain', 'memory', 'development', 'mental health'],
    },
    videoHint: 'psychology',
  },
  {
    id: 'writing',
    repo: 'osbooks-writing-guide',
    sha: '33df4b0b714cf2b831050cb05f8a06ec3e3e9707',
    collection: 'writing-guide.collection.xml',
    url: 'https://openstax.org/details/books/writing-guide',
    course: {
      title: 'Writing & Composition',
      subtitle: 'Write with purpose: essays, argument, research, rhetoric and style',
      subjectId: 'writing',
      level: 'Beginner',
      emoji: '✍️',
      colors: ['#0F7C9C', '#7C5CFF'],
      description:
        'A complete writing and composition course built on the open textbook Writing Guide with Handbook. Work through the writing process across real genres — personal narrative, argument, analysis, research and more — and build your skills in rhetoric, reasoning, revision, grammar and style. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['Able to read and write in English'],
      exams: [],
      tags: ['writing', 'composition', 'essays', 'argument', 'grammar'],
    },
    videoHint: 'essay writing composition',
  },
  {
    id: 'microbiology',
    repo: 'osbooks-microbiology',
    sha: '195e304d43b988de2b33bd798e59c030a3d84902',
    collection: 'microbiology.collection.xml',
    url: 'https://openstax.org/details/books/microbiology',
    course: {
      title: 'Microbiology',
      subtitle: 'Microbes, metabolism, genetics, immunity and infectious disease',
      subjectId: 'microbiology',
      level: 'Intermediate',
      emoji: '🦠',
      colors: ['#0E8F6E', '#4CC9FF'],
      description:
        'A complete microbiology course built on the open textbook Microbiology. Explore the unseen world of bacteria, viruses, fungi and parasites: their structure, metabolism and genetics, how they grow and are controlled, how the immune system defends the body, and how microbes cause and how we treat disease. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['Basic biology and chemistry help', 'No prior microbiology needed'],
      exams: [],
      tags: ['microbiology', 'bacteria', 'viruses', 'immunity', 'infection'],
    },
    videoHint: 'microbiology',
  },
  {
    id: 'astronomy',
    repo: 'osbooks-astronomy',
    sha: '0c021fb283a7dccabe09b08f49dacdb5f50a20b5',
    collection: 'astronomy-2e.collection.xml',
    url: 'https://openstax.org/details/books/astronomy-2e',
    course: {
      title: 'Astronomy',
      subtitle: 'The solar system, stars, galaxies and the history of the universe',
      subjectId: 'astronomy',
      level: 'Beginner',
      emoji: '🔭',
      colors: ['#1E3A8A', '#9B82FF'],
      description:
        'A complete astronomy course built on the open textbook Astronomy 2e. Learn how we observe the sky and how gravity and light work, tour the planets and moons of the solar system, then journey out to the life cycle of stars, black holes, galaxies and the origin and fate of the universe. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['Basic arithmetic', 'No prior astronomy needed'],
      exams: [],
      tags: ['astronomy', 'solar system', 'stars', 'galaxies', 'cosmology'],
    },
    videoHint: 'astronomy',
  },
  {
    id: 'anatomy',
    repo: 'osbooks-anatomy-physiology',
    sha: '60d362eb253096cb9b4c2e169ce8cb8b688af426',
    collection: 'anatomy-and-physiology-2e.collection.xml',
    url: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
    course: {
      title: 'Anatomy & Physiology',
      subtitle: 'The human body: cells, tissues and every major organ system',
      subjectId: 'anatomy',
      level: 'Intermediate',
      emoji: '🫀',
      colors: ['#B8326A', '#FF9F43'],
      description:
        'A complete anatomy and physiology course built on the open textbook Anatomy and Physiology 2e. Build up from cells and tissues to every major system of the human body — skin, bones, muscles, nerves, the senses, hormones, blood, heart, lungs, digestion, kidneys and reproduction — and how they keep the body in balance. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['Basic biology helps', 'No prior anatomy needed'],
      exams: [],
      tags: ['anatomy', 'physiology', 'human body', 'organ systems', 'homeostasis'],
    },
    videoHint: 'anatomy and physiology',
  },
  {
    id: 'management',
    repo: 'osbooks-principles-of-management',
    sha: '2998a122d720154c13a1827a549bf454b9926ae5',
    collection: 'principles-management.collection.xml',
    url: 'https://openstax.org/details/books/principles-management',
    course: {
      title: 'Principles of Management',
      subtitle: 'Leading people and organisations: planning, teams, decisions and strategy',
      subjectId: 'management',
      level: 'Beginner',
      emoji: '🧭',
      colors: ['#B35C00', '#FF9F43'],
      description:
        'A complete management course built on the open textbook Principles of Management. Learn what managers do, then build skills in planning and strategy, organising, leadership and motivation, teamwork and communication, decision making, managing change and working across cultures. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No business experience needed'],
      exams: [],
      tags: ['management', 'leadership', 'strategy', 'teams', 'decision making'],
    },
    videoHint: 'principles of management',
  },
  {
    id: 'marketing',
    repo: 'osbooks-principles-marketing',
    sha: 'f5df2ee448b77164d786ede39a5050efcdb89bc7',
    collection: 'principles-marketing.collection.xml',
    url: 'https://openstax.org/details/books/principles-marketing',
    course: {
      title: 'Principles of Marketing',
      subtitle: 'Understanding customers and bringing products to market',
      subjectId: 'marketing',
      level: 'Beginner',
      emoji: '📣',
      colors: ['#C2410C', '#FFC857'],
      description:
        'A complete marketing course built on the open textbook Principles of Marketing. Understand customers and markets, then work through the marketing mix: products and brands, pricing, distribution and promotion, along with market research, segmentation, consumer behaviour and digital and global marketing. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['No business experience needed'],
      exams: [],
      tags: ['marketing', 'customers', 'branding', 'pricing', 'digital marketing'],
    },
    videoHint: 'principles of marketing',
  },
  {
    id: 'contemporary-math',
    repo: 'osbooks-contemporary-mathematics',
    sha: '88805f451d07f2a4f65fa729cdfc0bcbdebfbbc5',
    collection: 'contemporary-mathematics.collection.xml',
    url: 'https://openstax.org/details/books/contemporary-mathematics',
    course: {
      title: 'Contemporary Mathematics',
      subtitle: 'Everyday maths: money, probability, statistics, logic and more',
      subjectId: 'mathematics',
      level: 'Beginner',
      emoji: '🧮',
      colors: ['#5B2BB8', '#C26BFF'],
      description:
        'A practical mathematics course built on the open textbook Contemporary Mathematics. Build real-world number skills: personal finance and interest, probability and statistics, sets and logic, voting and apportionment, graphs and simple geometry, and the maths behind everyday decisions. Each chapter has readings, a video, an interactive practice and a quiz.',
      requirements: ['Basic arithmetic'],
      exams: [],
      tags: ['mathematics', 'money', 'probability', 'statistics', 'logic'],
    },
    videoHint: 'mathematics',
  },
];

export const LICENSE = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' };
