import type { Question } from '../studio/types';
import type { Block } from '../tutor/types';
import type { Course, CourseLesson, Interaction, LessonContent } from './types';

/**
 * Starter course catalogue. Mirrors the JSON the content service will return: modules of
 * lessons, each with authored content or a link to a catalogue lesson to derive it from.
 */

const p = (text: string): Block => ({ type: 'p', text });
const list = (...items: string[]): Block => ({ type: 'list', items });
const formula = (text: string): Block => ({ type: 'formula', text });
const tip = (text: string): Block => ({ type: 'tip', text });
const warn = (text: string): Block => ({ type: 'warning', text });

let qn = 0;
function q(
  question: string,
  options: string[],
  correctIndex: number,
  explanation: string,
  concept: string,
  difficulty: Question['difficulty'] = 'medium',
): Question {
  qn += 1;
  return {
    id: `cq${qn}`,
    type: options.length === 2 && options[0] === 'True' ? 'tf' : 'mcq',
    question,
    options,
    correctIndex,
    explanation,
    concept,
    difficulty,
  };
}
const tf = (statement: string, isTrue: boolean, explanation: string, concept: string) =>
  q(statement, ['True', 'False'], isTrue ? 0 : 1, explanation, concept, 'easy');

const lesson = (
  id: string,
  title: string,
  kind: CourseLesson['kind'],
  minutes: number,
  summary: string,
  extra: { catalogId?: string; content?: LessonContent } = {},
): CourseLesson => ({ id, title, kind, minutes, summary, ...extra });

// ─── Biology ─────────────────────────────────────────────────────────────────

const CELL_BUILD: Interaction[] = [
  {
    kind: 'match',
    prompt: 'Match each organelle to its job.',
    pairs: [
      ['Nucleus', 'Holds DNA and controls the cell'],
      ['Mitochondrion', 'Releases energy by respiration'],
      ['Ribosome', 'Makes proteins'],
      ['Cell membrane', 'Controls what enters and leaves'],
    ],
    feedback: 'Remember the job, not just the name. Examiners ask “state the function of…” far more than “label…”.',
  },
  {
    kind: 'choice',
    prompt: 'A cell has a cell wall, chloroplasts and a large permanent vacuole. What is it?',
    options: ['An animal cell', 'A plant cell', 'A bacterium', 'A red blood cell'],
    correctIndex: 1,
    feedback: 'Cell wall + chloroplasts + large vacuole is the classic plant-cell trio.',
  },
  {
    kind: 'fill',
    prompt: 'Complete the sentence.',
    before: 'Water moves into a cell by',
    after: 'through its partially permeable membrane.',
    options: ['osmosis', 'active transport', 'photosynthesis'],
    correctIndex: 0,
    feedback: 'Osmosis is the diffusion of water across a partially permeable membrane.',
  },
  {
    kind: 'order',
    prompt: 'Put these levels of organisation in order, smallest first.',
    items: ['Cell', 'Tissue', 'Organ', 'Organ system', 'Organism'],
    feedback: 'Cells → tissues → organs → organ systems → organism. A favourite one-mark question.',
  },
  {
    kind: 'reveal',
    prompt: 'Why do muscle cells contain lots of mitochondria?',
    answer:
      'Muscles need a lot of energy to contract, and mitochondria release that energy through aerobic respiration.',
  },
];

const PUNNETT: Interaction[] = [
  {
    kind: 'reveal',
    prompt: 'In pea plants, tall (T) is dominant over short (t). What does a plant with genotype Tt look like?',
    answer: 'Tall. One dominant allele is enough to show the dominant trait.',
  },
  {
    kind: 'choice',
    prompt: 'Two Tt plants are crossed. What fraction of the offspring will be short?',
    options: ['None', '1 in 4', '1 in 2', '3 in 4'],
    correctIndex: 1,
    feedback: 'TT, Tt, Tt, tt: only tt is short, so 1 in 4 (25%). The ratio is 3 tall : 1 short.',
  },
  {
    kind: 'match',
    prompt: 'Match each word to its meaning.',
    pairs: [
      ['Genotype', 'The alleles an organism has, e.g. Tt'],
      ['Phenotype', 'The trait you can see, e.g. tall'],
      ['Homozygous', 'Two identical alleles, e.g. TT or tt'],
      ['Heterozygous', 'Two different alleles, e.g. Tt'],
    ],
    feedback: 'Geno = genes, pheno = physical. Homo = same, hetero = different.',
  },
  {
    kind: 'fill',
    prompt: 'Complete the sentence.',
    before: 'A recessive trait only shows when the organism is',
    after: 'recessive.',
    options: ['heterozygous', 'homozygous', 'dominant'],
    correctIndex: 1,
    feedback: 'Recessive traits need two copies, e.g. tt.',
  },
];

const BIOLOGY: Course = {
  id: 'bio-cells',
  title: 'Biology: From Cells to Systems',
  subtitle: 'Everything WAEC and JAMB ask about cells, genetics and the body',
  subjectId: 'biology',
  level: 'Beginner',
  instructorId: 'ngozi',
  emoji: '🧬',
  colors: ['#0E8F6E', '#2DD4BF'],
  rating: 4.9,
  ratingCount: 3140,
  learners: 28400,
  description:
    'Start with a single cell and finish with whole body systems. Short readings, animated videos and hands-on activities build each idea, and a checkpoint quiz after every module tells you exactly what to revise.',
  outcomes: [
    'Name every organelle and explain its function',
    'Explain respiration and why cells need energy',
    'Solve genetics questions with Punnett squares',
    'Describe how blood circulates through the heart',
    'Answer WAEC-style theory questions with confidence',
  ],
  requirements: ['No prior biology needed', 'About 20 minutes a day'],
  exams: ['WAEC', 'NECO', 'JAMB'],
  tags: ['Cells', 'Genetics', 'Human biology', 'Ecology'],
  featured: true,
  updated: 'September 2026',
  modules: [
    {
      id: 'm1',
      title: 'The living cell',
      summary: 'What cells are made of and how they get energy.',
      lessons: [
        lesson(
          'b1',
          'What is a cell?',
          'reading',
          6,
          'Cell theory, organelles and the difference between plant and animal cells.',
          {
            content: {
              objectives: [
                'State the three ideas of cell theory',
                'Name the main organelles and their functions',
                'List three differences between plant and animal cells',
              ],
              reading: [
                {
                  heading: 'The smallest unit of life',
                  blocks: [
                    p(
                      'Every living thing, from a mango tree to you, is made of cells. A cell is the smallest unit that can carry out all the processes of life: feeding, respiring, growing, responding and reproducing.',
                    ),
                    p('Cell theory sums this up in three statements, and examiners love to ask for them:'),
                    list(
                      'All living things are made of one or more cells.',
                      'The cell is the basic unit of structure and function in living things.',
                      'All cells come from pre-existing cells.',
                    ),
                  ],
                },
                {
                  heading: 'Inside a cell',
                  blocks: [
                    p(
                      'A cell is a little factory. Each organelle has a job, and the cell only works because they work together.',
                    ),
                    list(
                      'Nucleus: contains DNA and controls the activities of the cell.',
                      'Cytoplasm: jelly-like fluid where most chemical reactions happen.',
                      'Cell membrane: partially permeable; controls what enters and leaves.',
                      'Mitochondria: release energy from food by aerobic respiration.',
                      'Ribosomes: where proteins are made.',
                    ),
                    tip(
                      'Learn each organelle as a pair: name + function. “Mitochondria release energy” earns the mark; “mitochondria are the powerhouse” usually does not.',
                    ),
                  ],
                },
                {
                  heading: 'Plant cells vs animal cells',
                  blocks: [
                    p('Plant cells have everything an animal cell has, plus three extra structures:'),
                    list(
                      'A cellulose cell wall that gives a fixed shape and support.',
                      'Chloroplasts containing chlorophyll for photosynthesis.',
                      'A large permanent vacuole filled with cell sap.',
                    ),
                    warn(
                      'Animal cells do NOT have a cell wall. Writing “animal cells have a cell membrane and a cell wall” loses the mark.',
                    ),
                  ],
                },
              ],
              keyPoints: [
                'All living things are made of cells, and all cells come from other cells',
                'Each organelle has one main job; learn the name and function together',
                'Plant cells have a cell wall, chloroplasts and a large vacuole',
              ],
            },
          },
        ),
        lesson('b2', 'How cells make energy', 'video', 5, 'Respiration in the mitochondria, aerobic and anaerobic.', {
          catalogId: 'l1',
        }),
        lesson(
          'b3',
          'Build a cell',
          'interactive',
          7,
          'Match organelles, sort structures and test your cell knowledge.',
          {
            content: { interactive: CELL_BUILD },
          },
        ),
        lesson('b4', 'Checkpoint: cells', 'quiz', 6, 'Five questions on module 1. Score 60% to pass.', {
          content: {
            quiz: [
              q(
                'Which organelle releases energy from glucose?',
                ['Nucleus', 'Ribosome', 'Mitochondrion', 'Vacuole'],
                2,
                'Aerobic respiration happens in the mitochondria and releases energy as ATP.',
                'Organelles',
                'easy',
              ),
              q(
                'Which structure is found in plant cells but NOT animal cells?',
                ['Cell membrane', 'Cell wall', 'Nucleus', 'Cytoplasm'],
                1,
                'Only plant cells (and some microbes) have a cellulose cell wall.',
                'Plant vs animal',
              ),
              tf(
                'All cells come from pre-existing cells.',
                true,
                'This is the third statement of cell theory.',
                'Cell theory',
              ),
              q(
                'What is the word equation for aerobic respiration?',
                [
                  'Glucose + oxygen → carbon dioxide + water + energy',
                  'Carbon dioxide + water → glucose + oxygen',
                  'Glucose → lactic acid + energy',
                  'Oxygen + water → glucose',
                ],
                0,
                'Aerobic respiration uses oxygen. The second option is photosynthesis; the third is anaerobic respiration in muscles.',
                'Respiration',
              ),
              q(
                'Where are proteins made?',
                ['Ribosomes', 'Chloroplasts', 'Cell wall', 'Vacuole'],
                0,
                'Ribosomes assemble proteins from amino acids.',
                'Organelles',
                'easy',
              ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Genetics',
      summary: 'How traits pass from parents to children.',
      lessons: [
        lesson(
          'b5',
          'Genes, alleles and DNA',
          'reading',
          7,
          'The language of inheritance, explained without the jargon headache.',
          {
            content: {
              objectives: [
                'Explain what genes and alleles are',
                'Use genotype and phenotype correctly',
                'Tell dominant and recessive alleles apart',
              ],
              reading: [
                {
                  heading: 'From DNA to traits',
                  blocks: [
                    p(
                      'DNA is a long molecule in the nucleus that carries instructions for building you. A gene is a section of DNA that codes for one characteristic, such as blood group or the ability to roll your tongue.',
                    ),
                    p(
                      'Genes come in different versions called alleles. You inherit one allele for each gene from your mother and one from your father.',
                    ),
                  ],
                },
                {
                  heading: 'Dominant and recessive',
                  blocks: [
                    p(
                      'A dominant allele shows its effect even if only one copy is present. We write it with a capital letter, like T for tall. A recessive allele only shows when both copies are recessive, like tt for short.',
                    ),
                    list(
                      'TT: homozygous dominant → tall',
                      'Tt: heterozygous → tall',
                      'tt: homozygous recessive → short',
                    ),
                    tip(
                      'Genotype is the letters (Tt). Phenotype is what you see (tall). Mixing them up is the most common mistake in genetics answers.',
                    ),
                  ],
                },
                {
                  heading: 'Why siblings look different',
                  blocks: [
                    p(
                      'Each child receives a random mix of alleles from each parent, so brothers and sisters inherit different combinations. That is why two brown-eyed parents can have a blue-eyed child: both can carry a hidden recessive allele.',
                    ),
                  ],
                },
              ],
              keyPoints: [
                'A gene codes for one characteristic; alleles are its versions',
                'Dominant alleles show with one copy; recessive need two',
                'Genotype = alleles, phenotype = observable trait',
              ],
            },
          },
        ),
        lesson(
          'b6',
          'Dominant vs recessive',
          'video',
          6,
          'Alleles, genotypes and Punnett squares in one short explainer.',
          { catalogId: 'l2' },
        ),
        lesson('b7', 'Punnett square lab', 'interactive', 8, 'Predict offspring and decode genetics vocabulary.', {
          content: { interactive: PUNNETT },
        }),
        lesson('b8', 'Checkpoint: genetics', 'quiz', 6, 'Five questions on module 2.', {
          content: {
            quiz: [
              q(
                'A plant has genotype Tt. Tall (T) is dominant. What is its phenotype?',
                ['Short', 'Tall', 'Medium', 'Cannot tell'],
                1,
                'One dominant allele is enough, so the plant is tall.',
                'Dominance',
                'easy',
              ),
              q(
                'Two heterozygous parents (Tt × Tt) are crossed. What is the expected phenotype ratio?',
                ['1 : 1', '3 : 1', '1 : 2 : 1', 'All tall'],
                1,
                'TT, Tt, Tt, tt gives 3 tall : 1 short. 1 : 2 : 1 is the genotype ratio.',
                'Punnett squares',
                'hard',
              ),
              tf(
                'Genotype describes the trait you can see.',
                false,
                'That is phenotype. Genotype is the combination of alleles.',
                'Vocabulary',
              ),
              q(
                'What is an allele?',
                ['A type of cell', 'A different version of a gene', 'A chromosome pair', 'A protein'],
                1,
                'Alleles are alternative forms of the same gene.',
                'Vocabulary',
                'easy',
              ),
              q(
                'Which genotype is homozygous recessive?',
                ['TT', 'Tt', 'tt', 'tT'],
                2,
                'Homozygous means two identical alleles; recessive means lowercase.',
                'Vocabulary',
              ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Body systems and ecology',
      summary: 'Blood, the heart, and how energy flows through nature.',
      lessons: [
        lesson(
          'b9',
          'The heart and circulation',
          'video',
          6,
          'Follow one drop of blood around the double circulation.',
          { catalogId: 'l31' },
        ),
        lesson('b10', 'Food chains and energy flow', 'reading', 5, 'Producers, consumers and the 10% rule.', {
          catalogId: 'l3',
        }),
        lesson(
          'b11',
          'Final exam',
          'quiz',
          10,
          'Eight questions across the whole course. Pass to finish the course.',
          {
            content: {
              quiz: [
                q(
                  'Which organelle controls the activities of the cell?',
                  ['Nucleus', 'Cytoplasm', 'Vacuole', 'Ribosome'],
                  0,
                  'The nucleus contains DNA, the cell’s instructions.',
                  'Organelles',
                  'easy',
                ),
                q(
                  'Muscles with too little oxygen produce…',
                  ['Glucose', 'Lactic acid', 'Starch', 'Chlorophyll'],
                  1,
                  'Anaerobic respiration in muscles produces lactic acid, causing cramp and fatigue.',
                  'Respiration',
                ),
                q(
                  'Which chamber of the heart pumps blood to the body?',
                  ['Right atrium', 'Right ventricle', 'Left atrium', 'Left ventricle'],
                  3,
                  'The left ventricle has the thickest wall because it pumps blood all around the body.',
                  'Circulation',
                  'hard',
                ),
                tf(
                  'Arteries carry blood away from the heart.',
                  true,
                  'Arteries = away. Veins carry blood back to the heart.',
                  'Circulation',
                ),
                q(
                  'About how much energy passes from one trophic level to the next?',
                  ['1%', '10%', '50%', '90%'],
                  1,
                  'Most energy is lost as heat, movement and waste, so only about 10% passes on.',
                  'Ecology',
                ),
                q(
                  'What do decomposers do?',
                  [
                    'Make food by photosynthesis',
                    'Hunt other consumers',
                    'Break down dead matter and recycle nutrients',
                    'Pump blood',
                  ],
                  2,
                  'Bacteria and fungi break down dead organisms and return nutrients to the soil.',
                  'Ecology',
                  'easy',
                ),
                q(
                  'Tt × tt. What fraction of offspring are short (tt)?',
                  ['None', '1/4', '1/2', 'All'],
                  2,
                  'Tt × tt gives Tt, Tt, tt, tt, so half are short.',
                  'Punnett squares',
                  'hard',
                ),
                tf(
                  'Animal cells have a cellulose cell wall.',
                  false,
                  'Only plant cells have a cellulose cell wall.',
                  'Plant vs animal',
                ),
              ],
            },
          },
        ),
      ],
    },
  ],
};

// ─── Python ──────────────────────────────────────────────────────────────────

const PY_PREDICT: Interaction[] = [
  {
    kind: 'choice',
    prompt: 'What does this print?\n\nname = "Ada"\nprint("Hello, " + name)',
    options: ['Hello, name', 'Hello, Ada', 'Hello, "Ada"', 'An error'],
    correctIndex: 1,
    feedback: 'The variable name holds "Ada", and + joins the two strings.',
  },
  {
    kind: 'choice',
    prompt: 'What does this print?\n\nx = 5\nx = x + 3\nprint(x)',
    options: ['5', '3', '8', 'x + 3'],
    correctIndex: 2,
    feedback: 'The right side is worked out first (5 + 3 = 8), then stored back in x.',
  },
  {
    kind: 'fill',
    prompt: 'Fill in the blank to ask the user for their name.',
    before: 'name =',
    after: '("What is your name? ")',
    options: ['print', 'input', 'ask'],
    correctIndex: 1,
    feedback: 'input() shows a prompt and returns what the user types, as a string.',
  },
  {
    kind: 'order',
    prompt: 'Put these lines in the right order to greet the user.',
    items: ['name = input("Name? ")', 'greeting = "Hi " + name', 'print(greeting)'],
    feedback: 'You must create a variable before you can use it. Python runs top to bottom.',
  },
  {
    kind: 'reveal',
    prompt: 'Why does print("2" + "3") show 23 and not 5?',
    answer: 'The quotes make them strings (text). + joins strings end to end. To add numbers, use print(2 + 3).',
  },
];

const PY_IF: Interaction[] = [
  {
    kind: 'choice',
    prompt: 'score = 72\nif score >= 50:\n    print("Pass")\nelse:\n    print("Try again")\n\nWhat prints?',
    options: ['Pass', 'Try again', 'Both', 'Nothing'],
    correctIndex: 0,
    feedback: '72 >= 50 is True, so only the if-block runs.',
  },
  {
    kind: 'match',
    prompt: 'Match each operator to its meaning.',
    pairs: [
      ['==', 'is equal to'],
      ['!=', 'is not equal to'],
      ['>=', 'greater than or equal to'],
      ['=', 'store a value in a variable'],
    ],
    feedback: 'One = stores a value; two == compares. Mixing them up is the number-one beginner bug.',
  },
  {
    kind: 'fill',
    prompt: 'Complete the check for an even number.',
    before: 'if n % 2',
    after: '0: print("even")',
    options: ['=', '==', '!='],
    correctIndex: 1,
    feedback: 'n % 2 is the remainder after dividing by 2. Even numbers leave 0.',
  },
  {
    kind: 'reveal',
    prompt: 'What is wrong with this code?\n\nif age > 18\n    print("Adult")',
    answer: 'It is missing the colon. It should be  if age > 18:  Python needs the colon to start the indented block.',
  },
];

const PYTHON: Course = {
  id: 'python-101',
  title: 'Python for Absolute Beginners',
  subtitle: 'Write real programs from your phone in two weeks',
  subjectId: 'computer-science',
  level: 'Beginner',
  instructorId: 'tobi',
  emoji: '🐍',
  colors: ['#1663C7', '#4CC9FF'],
  rating: 4.8,
  ratingCount: 2210,
  learners: 19300,
  description:
    'Never coded before? Perfect. You will learn how programs think, write your first lines of Python, and build small tools that make decisions. Every lesson includes a “predict the output” activity so you learn to read code, not just copy it.',
  outcomes: [
    'Write and run Python programs that use input and output',
    'Store and change data with variables',
    'Make decisions with if, elif and else',
    'Read short programs and predict what they do',
  ],
  requirements: ['A phone or computer', 'Curiosity. No maths beyond basic arithmetic'],
  tags: ['Coding', 'Python', 'Problem solving'],
  featured: true,
  updated: 'October 2026',
  modules: [
    {
      id: 'm1',
      title: 'First steps',
      summary: 'What programming is, and your first program.',
      lessons: [
        lesson(
          'p1',
          'What is programming?',
          'reading',
          5,
          'Programs are recipes for computers. Here’s how to write one.',
          {
            content: {
              objectives: [
                'Explain what a program is',
                'Know why Python is a great first language',
                'Understand the idea of an algorithm',
              ],
              reading: [
                {
                  heading: 'Programs are recipes',
                  blocks: [
                    p(
                      'A program is a list of instructions a computer follows exactly, in order. Like a recipe for jollof rice, it only works if the steps are clear and in the right order. Computers never guess what you meant.',
                    ),
                    p(
                      'The steps behind a program are called an algorithm. You already use algorithms every day: getting ready for school, finding the shortest route home, or deciding what to buy with ₦2,000.',
                    ),
                  ],
                },
                {
                  heading: 'Why Python?',
                  blocks: [
                    list(
                      'It reads almost like English: print("Hello") prints Hello.',
                      'It is used by Google, Instagram, NASA and Nigerian fintechs.',
                      'It runs on phones, laptops and in the browser.',
                    ),
                    tip('You can practise every example in this course with a free Python app on your phone.'),
                  ],
                },
                {
                  heading: 'How Python runs your code',
                  blocks: [
                    p(
                      'Python reads your program from top to bottom, one line at a time. If a line has a mistake, Python stops and shows an error message telling you which line went wrong. Errors are normal. Every programmer sees dozens a day.',
                    ),
                  ],
                },
              ],
              keyPoints: [
                'A program is a precise list of instructions',
                'An algorithm is the step-by-step plan behind it',
                'Python runs code top to bottom, one line at a time',
              ],
            },
          },
        ),
        lesson('p2', 'Your first Python program', 'video', 5, 'print, variables and input in one minute.', {
          catalogId: 'l24',
        }),
        lesson('p3', 'Predict the output', 'interactive', 8, 'Read code, guess what it does, then check.', {
          content: { interactive: PY_PREDICT },
        }),
        lesson('p4', 'Checkpoint: first steps', 'quiz', 5, 'Five quick questions on module 1.', {
          content: {
            quiz: [
              q(
                'What does print("Hi") do?',
                ['Stores Hi in a variable', 'Shows Hi on the screen', 'Asks the user for Hi', 'Nothing'],
                1,
                'print() displays output.',
                'Output',
                'easy',
              ),
              q(
                'Which line stores 10 in a variable called score?',
                ['score == 10', '10 = score', 'score = 10', 'print(score, 10)'],
                2,
                'The variable name goes on the left of a single =.',
                'Variables',
              ),
              tf(
                'input() always returns text (a string), even if the user types a number.',
                true,
                'Use int(input()) to turn it into a whole number.',
                'Input',
              ),
              q(
                'What does print(3 + 4) show?',
                ['3 + 4', '7', '34', 'An error'],
                1,
                'Without quotes these are numbers, so Python adds them.',
                'Output',
                'easy',
              ),
              q(
                'In what order does Python run lines of code?',
                ['Bottom to top', 'Randomly', 'Top to bottom', 'Shortest line first'],
                2,
                'Python runs one line at a time, from the top.',
                'Execution',
              ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Thinking like a programmer',
      summary: 'Data types, algorithms and decisions.',
      lessons: [
        lesson(
          'p5',
          'Variables and data types',
          'reading',
          6,
          'Strings, integers, floats and booleans, and why types matter.',
          {
            content: {
              objectives: [
                'Name four basic data types',
                'Convert between text and numbers',
                'Avoid the most common type errors',
              ],
              reading: [
                {
                  heading: 'Four types to know',
                  blocks: [
                    list(
                      'str (string): text in quotes, e.g. "Lagos"',
                      'int (integer): whole numbers, e.g. 42',
                      'float: decimals, e.g. 3.5',
                      'bool (boolean): True or False',
                    ),
                    p('Python decides the type from the value you store. You can check it with type(x).'),
                  ],
                },
                {
                  heading: 'Converting types',
                  blocks: [
                    p('input() always gives you a string. To do maths with it, convert it first:'),
                    formula('age = int(input("Age? "))'),
                    p('Going the other way, str(42) turns a number into text so you can join it to other text.'),
                    warn('"Score: " + 42 causes a TypeError. Use "Score: " + str(42), or print("Score:", 42).'),
                  ],
                },
              ],
              keyPoints: [
                'str, int, float and bool are the core types',
                'input() returns a string; convert with int() or float()',
                'You cannot join text and numbers without converting',
              ],
            },
          },
        ),
        lesson('p6', 'Algorithms in everyday life', 'video', 5, 'Spot the algorithms hiding in your day.', {
          catalogId: 'l25',
        }),
        lesson(
          'p7',
          'Making decisions with if',
          'interactive',
          8,
          'Conditions, comparisons and the colon that trips everyone up.',
          { content: { interactive: PY_IF } },
        ),
        lesson('p8', 'Final project quiz', 'quiz', 8, 'Six questions. Pass to finish the course.', {
          content: {
            quiz: [
              q(
                'What is the type of 3.14?',
                ['int', 'str', 'float', 'bool'],
                2,
                'Numbers with a decimal point are floats.',
                'Types',
                'easy',
              ),
              q(
                'Which operator checks whether two values are equal?',
                ['=', '==', '!=', '=>'],
                1,
                'A single = assigns; == compares.',
                'Conditions',
              ),
              q(
                'age = input("Age? ") and the user types 15. What is age?',
                ['The number 15', 'The string "15"', 'True', 'An error'],
                1,
                'input() always returns a string.',
                'Types',
                'hard',
              ),
              tf('Every if line must end with a colon.', true, 'The colon starts the indented block.', 'Syntax'),
              q(
                'What does 17 % 5 give?',
                ['3', '2', '3.4', '12'],
                1,
                '% gives the remainder: 17 = 3 × 5 + 2.',
                'Operators',
                'hard',
              ),
              q(
                'Which is a valid boolean?',
                ['"True"', 'true', 'True', 'YES'],
                2,
                'Python booleans are True and False with a capital letter, no quotes.',
                'Types',
              ),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Maths ───────────────────────────────────────────────────────────────────

const SOLVE_IT: Interaction[] = [
  {
    kind: 'order',
    prompt: 'Put the steps for solving x² − 5x + 6 = 0 in order.',
    items: [
      'Find two numbers that multiply to 6 and add to −5',
      'Write (x − 2)(x − 3) = 0',
      'Set each bracket to zero',
      'x = 2 or x = 3',
    ],
    feedback: 'Factorise, set each bracket to zero, solve. The same four steps every time.',
  },
  {
    kind: 'choice',
    prompt: 'Factorise x² + 7x + 12.',
    options: ['(x + 3)(x + 4)', '(x + 2)(x + 6)', '(x − 3)(x − 4)', '(x + 12)(x + 1)'],
    correctIndex: 0,
    feedback: '3 × 4 = 12 and 3 + 4 = 7.',
  },
  {
    kind: 'fill',
    prompt: 'Complete the quadratic formula.',
    before: 'x = (−b ± √(b² −',
    after: ')) ÷ 2a',
    options: ['4ac', '2ac', 'ac'],
    correctIndex: 0,
    feedback: 'b² − 4ac is called the discriminant.',
  },
  {
    kind: 'reveal',
    prompt: 'The discriminant b² − 4ac is negative. What does that tell you?',
    answer: 'The equation has no real roots. The graph never crosses the x-axis.',
  },
];

const STATS_LAB: Interaction[] = [
  {
    kind: 'choice',
    prompt: 'Scores: 4, 7, 7, 9, 13. What is the median?',
    options: ['7', '8', '9', '4'],
    correctIndex: 0,
    feedback: 'The numbers are already in order; the middle one is 7.',
  },
  {
    kind: 'choice',
    prompt: 'Same scores: 4, 7, 7, 9, 13. What is the mean?',
    options: ['7', '8', '9', '40'],
    correctIndex: 1,
    feedback: 'Sum = 40, count = 5, so the mean is 40 ÷ 5 = 8.',
  },
  {
    kind: 'match',
    prompt: 'Match each average to how you find it.',
    pairs: [
      ['Mean', 'Add them all, divide by how many'],
      ['Median', 'The middle value when in order'],
      ['Mode', 'The value that appears most often'],
      ['Range', 'Largest minus smallest'],
    ],
    feedback: 'Range is not an average, but it is often asked in the same question.',
  },
  {
    kind: 'reveal',
    prompt: 'House prices in an area: most are ₦20m, one is ₦900m. Which average best describes a typical house?',
    answer: 'The median. One extreme value drags the mean up, but barely moves the median.',
  },
];

const MATHS: Course = {
  id: 'waec-maths',
  title: 'WAEC Maths: Algebra, Trig & Statistics',
  subtitle: 'The high-scoring topics, taught the way examiners mark',
  subjectId: 'mathematics',
  level: 'Intermediate',
  instructorId: 'funmi',
  emoji: '📐',
  colors: ['#5B2BB8', '#C26BFF'],
  rating: 4.9,
  ratingCount: 4870,
  learners: 41200,
  description:
    'Three topics appear on almost every WAEC Mathematics paper: quadratic equations, trigonometry and statistics. This course teaches each one with a worked method, a practice activity and an exam-style checkpoint.',
  outcomes: [
    'Solve quadratics by factorising and by formula',
    'Use SOH CAH TOA to find missing sides and angles',
    'Apply circle theorems to angle questions',
    'Calculate mean, median, mode and range, and know which to use',
  ],
  requirements: ['Comfortable with basic algebra (expanding brackets)', 'A calculator'],
  exams: ['WAEC', 'NECO', 'JAMB'],
  tags: ['Algebra', 'Trigonometry', 'Statistics', 'Exam prep'],
  featured: true,
  updated: 'October 2026',
  modules: [
    {
      id: 'm1',
      title: 'Quadratic equations',
      summary: 'Factorising and the formula.',
      lessons: [
        lesson('m1', 'Solving quadratic equations', 'video', 6, 'Three methods, one short explainer.', {
          catalogId: 'l10',
        }),
        lesson(
          'm2',
          'Factorising, step by step',
          'reading',
          7,
          'The method that solves most WAEC quadratics in under a minute.',
          {
            content: {
              objectives: [
                'Factorise x² + bx + c',
                'Solve by setting each bracket to zero',
                'Know when to switch to the formula',
              ],
              reading: [
                {
                  heading: 'The idea',
                  blocks: [
                    p(
                      'A quadratic equation has an x² term, like x² − 5x + 6 = 0. Factorising rewrites it as two brackets multiplied together. If two things multiply to make zero, one of them must be zero. That is the whole trick.',
                    ),
                  ],
                },
                {
                  heading: 'Worked example',
                  blocks: [
                    formula('x² − 5x + 6 = 0'),
                    list(
                      'Find two numbers that multiply to +6 and add to −5: they are −2 and −3.',
                      'Write the brackets: (x − 2)(x − 3) = 0.',
                      'Set each bracket to zero: x − 2 = 0 or x − 3 = 0.',
                      'Solve: x = 2 or x = 3.',
                    ),
                    tip('Always check by substituting back. 2² − 5(2) + 6 = 0 ✓'),
                  ],
                },
                {
                  heading: 'When factorising fails',
                  blocks: [
                    p(
                      'If you cannot find whole numbers that work in about 30 seconds, use the quadratic formula instead:',
                    ),
                    formula('x = (−b ± √(b² − 4ac)) ÷ 2a'),
                    warn('Bracket negative values of b when substituting. −(−5) is +5, a classic place to lose marks.'),
                  ],
                },
              ],
              keyPoints: [
                'If two brackets multiply to zero, one bracket is zero',
                'Find numbers that multiply to c and add to b',
                'Use the formula when factorising takes too long',
              ],
            },
          },
        ),
        lesson('m3', 'Solve it', 'interactive', 8, 'Order the steps, factorise and complete the formula.', {
          content: { interactive: SOLVE_IT },
        }),
        lesson('m4', 'Checkpoint: quadratics', 'quiz', 6, 'Exam-style questions on quadratics.', {
          content: {
            quiz: [
              q(
                'Solve x² − 9 = 0.',
                ['x = 9', 'x = ±3', 'x = 3 only', 'x = ±9'],
                1,
                'x² = 9, so x = 3 or x = −3.',
                'Quadratics',
                'easy',
              ),
              q(
                'Factorise x² + 5x + 6.',
                ['(x + 1)(x + 6)', '(x + 2)(x + 3)', '(x − 2)(x − 3)', '(x + 5)(x + 1)'],
                1,
                '2 × 3 = 6 and 2 + 3 = 5.',
                'Factorising',
              ),
              q(
                'What are the roots of (x − 4)(x + 1) = 0?',
                ['4 and −1', '−4 and 1', '4 and 1', '−4 and −1'],
                0,
                'Set each bracket to zero: x = 4 or x = −1.',
                'Roots',
              ),
              tf(
                'If b² − 4ac < 0, the equation has two real roots.',
                false,
                'A negative discriminant means no real roots.',
                'Discriminant',
              ),
              q(
                'For 2x² + 3x − 2 = 0, what is a?',
                ['3', '−2', '2', '1'],
                2,
                'a is the coefficient of x².',
                'Formula',
                'easy',
              ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Trigonometry and circles',
      summary: 'Right-angled triangles and circle theorems.',
      lessons: [
        lesson('m5', 'Trigonometry: SOH CAH TOA', 'video', 6, 'Find any side or angle in a right-angled triangle.', {
          catalogId: 'l11',
        }),
        lesson('m6', 'Angles in circles', 'reading', 6, 'The circle theorems that come up every year.', {
          catalogId: 'l32',
        }),
        lesson('m7', 'Checkpoint: trigonometry', 'quiz', 6, 'Five questions on module 2.', {
          content: {
            quiz: [
              q(
                'In a right-angled triangle, sin θ = …',
                ['adjacent ÷ hypotenuse', 'opposite ÷ hypotenuse', 'opposite ÷ adjacent', 'hypotenuse ÷ opposite'],
                1,
                'SOH: sin = opposite ÷ hypotenuse.',
                'SOH CAH TOA',
                'easy',
              ),
              q(
                'The hypotenuse is 10 cm and θ = 30°. What is the opposite side? (sin 30° = 0.5)',
                ['5 cm', '20 cm', '8.66 cm', '10 cm'],
                0,
                'opposite = 10 × sin 30° = 5 cm.',
                'SOH CAH TOA',
              ),
              q(
                'The angle at the centre is ___ the angle at the circumference on the same arc.',
                ['equal to', 'half', 'twice', 'three times'],
                2,
                'Angle at centre = 2 × angle at circumference.',
                'Circle theorems',
              ),
              tf(
                'The angle in a semicircle is 90°.',
                true,
                'Any angle subtended by a diameter at the circumference is a right angle.',
                'Circle theorems',
              ),
              q(
                'Opposite angles in a cyclic quadrilateral add up to…',
                ['90°', '180°', '270°', '360°'],
                1,
                'They are supplementary: they add to 180°.',
                'Circle theorems',
                'hard',
              ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Statistics',
      summary: 'Averages, spread and choosing the right one.',
      lessons: [
        lesson('m8', 'Mean, median and mode', 'reading', 5, 'Three averages and when each one tells the truth.', {
          catalogId: 'l12',
        }),
        lesson('m9', 'Statistics lab', 'interactive', 7, 'Work out averages and pick the best one.', {
          content: { interactive: STATS_LAB },
        }),
        lesson('m10', 'Final exam', 'quiz', 10, 'Eight questions across the course. Pass to finish the course.', {
          content: {
            quiz: [
              q('Find the mean of 2, 4, 6, 8.', ['4', '5', '6', '20'], 1, 'Sum 20 ÷ 4 = 5.', 'Statistics', 'easy'),
              q(
                'Find the mode of 3, 5, 5, 7, 9.',
                ['5', '7', '3', '5.8'],
                0,
                '5 appears most often.',
                'Statistics',
                'easy',
              ),
              q(
                'Solve x² − 7x + 10 = 0.',
                ['2 and 5', '−2 and −5', '1 and 10', '7 and 10'],
                0,
                '(x − 2)(x − 5) = 0.',
                'Quadratics',
              ),
              q(
                'tan θ = …',
                ['opposite ÷ adjacent', 'adjacent ÷ opposite', 'opposite ÷ hypotenuse', 'adjacent ÷ hypotenuse'],
                0,
                'TOA: tan = opposite ÷ adjacent.',
                'SOH CAH TOA',
                'easy',
              ),
              q('The range of 12, 4, 19, 7 is…', ['15', '12', '19', '10.5'], 0, '19 − 4 = 15.', 'Statistics'),
              tf(
                'The median is affected more by one extreme value than the mean is.',
                false,
                'It is the other way round. The mean is pulled by extreme values.',
                'Statistics',
              ),
              q(
                'An angle at the circumference is 40°. What is the angle at the centre on the same arc?',
                ['20°', '40°', '80°', '140°'],
                2,
                'Angle at centre = 2 × 40° = 80°.',
                'Circle theorems',
                'hard',
              ),
              q(
                'What is the discriminant of x² + 4x + 4?',
                ['0', '8', '16', '−16'],
                0,
                '4² − 4(1)(4) = 0, so there is one repeated root.',
                'Discriminant',
                'hard',
              ),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Shorter courses (content derived from catalogue lessons, with authored quizzes) ──────

const CHEMISTRY: Course = {
  id: 'chem-foundations',
  title: 'Chemistry Foundations',
  subtitle: 'Moles, bonding, organic chemistry and electrolysis',
  subjectId: 'chemistry',
  level: 'Intermediate',
  instructorId: 'emeka',
  emoji: '⚗️',
  colors: ['#3B2DBF', '#7C5CFF'],
  rating: 4.7,
  ratingCount: 1320,
  learners: 12600,
  description:
    'The four chemistry topics students find hardest, made visual. Each lesson builds on the last, and the checkpoints mirror WAEC objective questions.',
  outcomes: [
    'Convert between mass, moles and particles',
    'Tell ionic and covalent bonds apart',
    'Name simple alkanes',
    'Explain what happens at each electrode in electrolysis',
  ],
  requirements: ['Basic idea of atoms and elements'],
  exams: ['WAEC', 'JAMB'],
  tags: ['Mole concept', 'Bonding', 'Organic', 'Electrolysis'],
  updated: 'August 2026',
  modules: [
    {
      id: 'm1',
      title: 'Amounts and bonds',
      summary: 'Counting particles and how atoms join.',
      lessons: [
        lesson('c1', 'The mole concept', 'video', 5, 'Avogadro’s number and the moles triangle.', { catalogId: 'l4' }),
        lesson('c2', 'Ionic vs covalent bonding', 'reading', 6, 'Giving electrons away vs sharing them.', {
          catalogId: 'l5',
        }),
        lesson('c3', 'Checkpoint: moles and bonds', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q(
                'How many particles are in one mole?',
                ['6.02 × 10²³', '6.02 × 10²²', '1 × 10²³', '12'],
                0,
                'Avogadro’s constant is 6.02 × 10²³.',
                'Moles',
                'easy',
              ),
              q(
                'How many moles are in 36 g of water (Mr = 18)?',
                ['0.5', '2', '18', '648'],
                1,
                'moles = mass ÷ Mr = 36 ÷ 18 = 2.',
                'Moles',
              ),
              q(
                'Sodium chloride is held together by…',
                ['Covalent bonds', 'Ionic bonds', 'Metallic bonds', 'Hydrogen bonds'],
                1,
                'A metal and a non-metal transfer electrons to form ions.',
                'Bonding',
                'easy',
              ),
              tf(
                'Covalent bonds form when atoms share electrons.',
                true,
                'Non-metal atoms share pairs of electrons.',
                'Bonding',
              ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Reactions in action',
      summary: 'Organic naming and electrolysis.',
      lessons: [
        lesson('c4', 'Naming alkanes', 'reading', 6, 'IUPAC rules in four steps.', { catalogId: 'l6' }),
        lesson('c5', 'Electrolysis step by step', 'video', 6, 'Ions, electrodes and what forms where.', {
          catalogId: 'l30',
        }),
        lesson('c6', 'Final exam', 'quiz', 8, 'Six questions. Pass to finish the course.', {
          content: {
            quiz: [
              q(
                'What is the name of the alkane with 3 carbon atoms?',
                ['Methane', 'Ethane', 'Propane', 'Butane'],
                2,
                'Meth 1, eth 2, prop 3, but 4.',
                'Organic',
                'easy',
              ),
              q(
                'In electrolysis, positive ions move to the…',
                ['Anode', 'Cathode', 'Electrolyte', 'Salt bridge'],
                1,
                'Positive ions (cations) are attracted to the negative cathode.',
                'Electrolysis',
              ),
              q(
                'Which is ionic?',
                ['CH₄', 'H₂O', 'MgO', 'CO₂'],
                2,
                'Magnesium (metal) and oxygen (non-metal) form ions.',
                'Bonding',
              ),
              tf(
                'Ionic compounds conduct electricity when molten.',
                true,
                'Melting frees the ions to move.',
                'Bonding',
              ),
              q(
                'Moles of 8 g of oxygen gas, O₂ (Mr = 32)?',
                ['0.25', '4', '0.5', '256'],
                0,
                '8 ÷ 32 = 0.25.',
                'Moles',
                'hard',
              ),
              q(
                'When naming alkanes, number the chain from the end…',
                ['furthest from a branch', 'nearest a branch', 'with the most hydrogens', 'on the left'],
                1,
                'This gives branches the lowest possible numbers.',
                'Organic',
              ),
            ],
          },
        }),
      ],
    },
  ],
};

const AI_SPOT: Interaction[] = [
  {
    kind: 'choice',
    prompt: 'Which of these uses AI?',
    options: [
      'A calculator adding 2 + 2',
      'A phone unlocking when it recognises your face',
      'A light switch',
      'A printed timetable',
    ],
    correctIndex: 1,
    feedback: 'Face unlock learned patterns from many examples; the others follow fixed rules.',
  },
  {
    kind: 'reveal',
    prompt: 'An AI chatbot confidently tells you a fact. Should you trust it?',
    answer:
      'Not automatically. AI can “hallucinate”: produce fluent answers that are wrong. Check important facts against a textbook or trusted source.',
  },
  {
    kind: 'match',
    prompt: 'Match each term to its meaning.',
    pairs: [
      ['Training data', 'The examples an AI learns from'],
      ['Model', 'What the AI learned, used to make predictions'],
      ['Bias', 'Unfair patterns copied from the data'],
      ['Prompt', 'The instruction you give an AI tool'],
    ],
    feedback: 'Good data in, good model out. Biased data in, biased model out.',
  },
];

const AI_PROMPT: Interaction[] = [
  {
    kind: 'choice',
    prompt: 'Which prompt will get the most useful answer?',
    options: [
      'photosynthesis',
      'Explain photosynthesis',
      'Explain photosynthesis to an SS2 student in 5 bullet points, with one exam tip',
      'Tell me everything',
    ],
    correctIndex: 2,
    feedback: 'Great prompts say who it is for, the format you want and the goal.',
  },
  {
    kind: 'order',
    prompt: 'Order the parts of a strong prompt.',
    items: [
      'Role: “You are a patient maths tutor.”',
      'Task: “Explain how to factorise x² + 5x + 6.”',
      'Format: “Use numbered steps.”',
      'Check: “Then give me one practice question.”',
    ],
    feedback: 'Role, task, format, check. RTFC.',
  },
  {
    kind: 'reveal',
    prompt: 'Is it OK to paste an AI answer straight into your homework?',
    answer:
      'No. Use AI to understand, then write in your own words. Teachers can tell, and you lose the learning that the homework was for.',
  },
];

const AI_LITERACY: Course = {
  id: 'ai-literacy',
  title: 'AI Literacy for Students',
  subtitle: 'Understand AI, use it well and spot when it’s wrong',
  subjectId: 'ai-literacy',
  level: 'Beginner',
  instructorId: 'zainab',
  emoji: '🤖',
  colors: ['#6A45FF', '#FF7A93'],
  rating: 4.8,
  ratingCount: 980,
  learners: 9800,
  description:
    'AI is in your phone, your feed and your homework. Learn how it actually works, write prompts that get great answers, and build the judgement to know when not to trust it.',
  outcomes: [
    'Explain how AI learns from data',
    'Write clear, specific prompts',
    'Spot hallucinations and bias',
    'Use AI honestly for schoolwork',
  ],
  requirements: ['None'],
  tags: ['AI', 'Digital skills', 'Future skills'],
  featured: true,
  updated: 'October 2026',
  modules: [
    {
      id: 'm1',
      title: 'How AI works',
      summary: 'Data, patterns and predictions.',
      lessons: [
        lesson('a1', 'What is AI, really?', 'video', 5, 'No robots. Just patterns learned from data.', {
          catalogId: 'l26',
        }),
        lesson('a2', 'How machines learn', 'reading', 6, 'Training data, models and why bias happens.', {
          content: {
            objectives: [
              'Describe how AI learns from examples',
              'Explain what a model is',
              'Give an example of AI bias',
            ],
            reading: [
              {
                heading: 'Learning from examples',
                blocks: [
                  p(
                    'Traditional programs follow rules a person wrote. Machine learning flips that: you show the computer thousands of examples, and it finds the patterns itself. Show it 10,000 photos labelled “cat” or “dog” and it learns what makes a cat look like a cat.',
                  ),
                  p(
                    'What it learns is called a model. When you give the model something new, it makes a prediction based on the patterns it found.',
                  ),
                ],
              },
              {
                heading: 'Why AI gets things wrong',
                blocks: [
                  list(
                    'It only knows what was in its training data.',
                    'It predicts what sounds likely, not what is true.',
                    'If the data was unfair, the model copies that unfairness. This is bias.',
                  ),
                  warn(
                    'A face-recognition model trained mostly on lighter-skinned faces may perform worse on darker-skinned faces. Data choices are human choices.',
                  ),
                ],
              },
            ],
            keyPoints: [
              'AI finds patterns in example data',
              'A model makes predictions from those patterns',
              'Biased data produces biased AI',
            ],
          },
        }),
        lesson('a3', 'AI or not?', 'interactive', 5, 'Spot AI around you and learn the key words.', {
          content: { interactive: AI_SPOT },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Using AI well',
      summary: 'Prompting and honest use.',
      lessons: [
        lesson('a4', 'Prompting like a pro', 'video', 5, 'Role, task, format, check.', { catalogId: 'l27' }),
        lesson('a5', 'Fix the prompt', 'interactive', 6, 'Turn weak prompts into great ones.', {
          content: { interactive: AI_PROMPT },
        }),
        lesson('a6', 'Final quiz', 'quiz', 6, 'Five questions. Pass to finish the course.', {
          content: {
            quiz: [
              q(
                'How does machine learning mainly learn?',
                [
                  'From rules typed by a programmer',
                  'From patterns in example data',
                  'By reading minds',
                  'From the internet speed',
                ],
                1,
                'It finds patterns in training data.',
                'How AI works',
                'easy',
              ),
              tf(
                'If an AI sounds confident, its answer must be correct.',
                false,
                'AI can produce fluent but false answers (hallucinations).',
                'Hallucination',
              ),
              q(
                'What is AI bias?',
                ['A faster processor', 'Unfair patterns learned from data', 'A type of prompt', 'A virus'],
                1,
                'Models copy patterns, including unfair ones, from their data.',
                'Bias',
              ),
              q(
                'Which is the strongest prompt?',
                ['Maths', 'Help', 'Explain SOH CAH TOA for a JSS3 student with one worked example', 'Answer'],
                2,
                'It gives audience, task and format.',
                'Prompting',
              ),
              q(
                'The best way to use AI for homework is to…',
                [
                  'Copy its answer',
                  'Use it to understand, then write your own answer',
                  'Never use it',
                  'Ask it to pretend to be you',
                ],
                1,
                'Use AI as a tutor, not a ghost-writer.',
                'Ethics',
              ),
            ],
          },
        }),
      ],
    },
  ],
};

const PHYSICS: Course = {
  id: 'physics-core',
  title: 'Physics: Forces, Circuits & Waves',
  subtitle: 'Three core topics with everyday examples',
  subjectId: 'physics',
  level: 'Beginner',
  instructorId: 'emeka',
  emoji: '⚡',
  colors: ['#1663C7', '#7C5CFF'],
  rating: 4.7,
  ratingCount: 860,
  learners: 8700,
  description:
    'From why you jerk forward when a danfo brakes to how your phone charger works. A short, visual tour of the physics in the WAEC syllabus.',
  outcomes: [
    'State and apply Newton’s three laws',
    'Use V = IR in simple circuits',
    'Relate wave speed, frequency and wavelength',
  ],
  requirements: ['Basic algebra'],
  exams: ['WAEC', 'JAMB'],
  tags: ['Forces', 'Electricity', 'Waves'],
  updated: 'July 2026',
  modules: [
    {
      id: 'm1',
      title: 'Forces and electricity',
      summary: 'Newton’s laws and Ohm’s law.',
      lessons: [
        lesson('f1', 'Newton’s three laws', 'video', 5, 'Inertia, F = ma and action–reaction.', { catalogId: 'l7' }),
        lesson('f2', 'Ohm’s law and circuits', 'reading', 6, 'Voltage, current and resistance.', { catalogId: 'l8' }),
        lesson('f3', 'Waves', 'video', 5, 'Frequency, wavelength and speed.', { catalogId: 'l9' }),
        lesson('f4', 'Final quiz', 'quiz', 6, 'Five questions. Pass to finish the course.', {
          content: {
            quiz: [
              q(
                'F = ma. A 2 kg ball accelerates at 3 m/s². What is the force?',
                ['5 N', '6 N', '1.5 N', '0.67 N'],
                1,
                '2 × 3 = 6 N.',
                'Forces',
                'easy',
              ),
              q(
                'Passengers jerk forward when a bus brakes suddenly. Which law explains this?',
                ['First law (inertia)', 'Second law', 'Third law', 'Ohm’s law'],
                0,
                'Their bodies keep moving forward: inertia.',
                'Forces',
              ),
              q(
                'V = IR. A 12 V battery drives 2 A through a resistor. What is R?',
                ['24 Ω', '6 Ω', '10 Ω', '0.17 Ω'],
                1,
                'R = V ÷ I = 12 ÷ 2 = 6 Ω.',
                'Electricity',
              ),
              q(
                'Wave speed = …',
                ['frequency × wavelength', 'frequency ÷ wavelength', 'wavelength ÷ time²', 'amplitude × frequency'],
                0,
                'v = fλ.',
                'Waves',
                'easy',
              ),
              tf('Every action has an equal and opposite reaction.', true, 'Newton’s third law.', 'Forces'),
            ],
          },
        }),
      ],
    },
  ],
};

const MONEY: Course = {
  id: 'money-smart',
  title: 'Money Smart: Economics & Business',
  subtitle: 'Prices, inflation, pricing and bookkeeping for real life',
  subjectId: 'economics',
  level: 'Beginner',
  instructorId: 'amaka',
  emoji: '💰',
  colors: ['#9C6B1E', '#FFC857'],
  rating: 4.7,
  ratingCount: 640,
  learners: 6100,
  description:
    'Why does the price of tomatoes jump? How do you price your first product? Learn the economics and business basics that matter in the market and in your exams.',
  outcomes: [
    'Explain demand and supply',
    'Describe causes and effects of inflation',
    'Price a product for profit',
    'Record transactions with double entry',
  ],
  requirements: ['None'],
  exams: ['WAEC'],
  tags: ['Economics', 'Business', 'Money'],
  updated: 'September 2026',
  modules: [
    {
      id: 'm1',
      title: 'How markets work',
      summary: 'Prices and inflation.',
      lessons: [
        lesson('e1', 'Demand and supply', 'video', 5, 'Why prices rise and fall.', { catalogId: 'l18' }),
        lesson('e2', 'Inflation explained', 'reading', 5, 'Why prices keep rising and who it hurts.', {
          catalogId: 'l19',
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Running a small business',
      summary: 'Pricing and bookkeeping.',
      lessons: [
        lesson('e3', 'Pricing your first product', 'video', 5, 'Cost, margin and what customers will pay.', {
          catalogId: 'l28',
        }),
        lesson('e4', 'Double entry bookkeeping', 'reading', 6, 'Every transaction, recorded twice.', {
          catalogId: 'l20',
        }),
        lesson('e5', 'Final quiz', 'quiz', 6, 'Five questions. Pass to finish the course.', {
          content: {
            quiz: [
              q(
                'If demand rises and supply stays the same, price usually…',
                ['Falls', 'Rises', 'Stays the same', 'Becomes zero'],
                1,
                'More buyers competing for the same goods pushes prices up.',
                'Demand and supply',
                'easy',
              ),
              q(
                'Inflation means…',
                ['Prices are falling', 'A general rise in prices over time', 'More jobs', 'Lower taxes'],
                1,
                'Money buys less as prices rise.',
                'Inflation',
                'easy',
              ),
              q(
                'A bag costs you ₦4,000 to make. You sell it for ₦5,000. What is your profit margin?',
                ['₦1,000 (20% of the price)', '₦9,000', '₦5,000', '₦4,000'],
                0,
                '₦1,000 profit ÷ ₦5,000 price = 20%.',
                'Pricing',
              ),
              tf(
                'In double entry, every transaction is recorded as a debit in one account and a credit in another.',
                true,
                'That is the double in double entry.',
                'Bookkeeping',
              ),
              q(
                'Who is hurt most by high inflation?',
                ['People on fixed incomes', 'Nobody', 'Only the government', 'Only exporters'],
                0,
                'Their income stays the same while prices rise.',
                'Inflation',
              ),
            ],
          },
        }),
      ],
    },
  ],
};

const ENGLISH: Course = {
  id: 'write-to-score',
  title: 'Write to Score: English Language',
  subtitle: 'Essays, summaries and lexis that examiners reward',
  subjectId: 'english',
  level: 'Intermediate',
  instructorId: 'chidi',
  emoji: '✍️',
  colors: ['#0F7C9C', '#7CEBDD'],
  rating: 4.8,
  ratingCount: 1510,
  learners: 15800,
  description:
    'Writing is where most English marks are won or lost. Learn to open an essay strongly, write summaries that score, and handle lexis and structure, then apply it to a set text.',
  outcomes: [
    'Write a strong essay introduction',
    'Write summaries in your own words',
    'Answer lexis and structure questions',
    'Discuss themes in Things Fall Apart',
  ],
  requirements: ['None'],
  exams: ['WAEC', 'NECO', 'JAMB'],
  tags: ['Essay writing', 'Summary', 'Literature'],
  updated: 'September 2026',
  modules: [
    {
      id: 'm1',
      title: 'Writing that scores',
      summary: 'Essays and summaries.',
      lessons: [
        lesson('w1', 'Writing a strong introduction', 'video', 5, 'Hook, context, thesis.', { catalogId: 'l14' }),
        lesson('w2', 'Summary writing that scores', 'reading', 6, 'One point per sentence, in your own words.', {
          catalogId: 'l15',
        }),
        lesson('w3', 'Lexis and structure practice', 'reading', 6, 'Synonyms, antonyms and sentence structure.', {
          catalogId: 'l16',
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Literature',
      summary: 'Reading a set text closely.',
      lessons: [
        lesson('w4', 'Things Fall Apart: themes', 'video', 6, 'Tradition, change and masculinity.', {
          catalogId: 'l17',
        }),
        lesson('w5', 'Final quiz', 'quiz', 6, 'Five questions. Pass to finish the course.', {
          content: {
            quiz: [
              q(
                'What should an essay introduction end with?',
                ['A joke', 'Your thesis: the main point you will argue', 'A list of quotes', 'Your name'],
                1,
                'The thesis tells the examiner where the essay is going.',
                'Essays',
                'easy',
              ),
              q(
                'In summary writing, you should…',
                [
                  'Copy sentences from the passage',
                  'Write one point per sentence in your own words',
                  'Add your opinion',
                  'Write as much as possible',
                ],
                1,
                'Examiners reward clear points in your own words.',
                'Summary',
              ),
              tf(
                'Lifting whole sentences from the passage earns full marks in summary.',
                false,
                'Lifting is penalised. Rephrase.',
                'Summary',
              ),
              q(
                'Who is the protagonist of Things Fall Apart?',
                ['Obierika', 'Okonkwo', 'Nwoye', 'Ezinma'],
                1,
                'The novel follows Okonkwo’s rise and fall.',
                'Literature',
                'easy',
              ),
              q(
                'A major theme of Things Fall Apart is…',
                ['Space travel', 'Tradition versus change', 'Online banking', 'Football'],
                1,
                'The arrival of missionaries and colonial rule clashes with Igbo tradition.',
                'Literature',
              ),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── New exam-neutral, global courses ─────────────────────────────────────────
// Video lessons point to real, embeddable YouTube videos (verified to exist). The displayed title is
// a clean, global label; the youtubeId, channel and length are the real video's.

const V = (
  id: string,
  title: string,
  youtubeId: string,
  channel: string,
  seconds: number,
  summary: string,
  keyPoints: string[],
): CourseLesson =>
  lesson(id, title, 'video', Math.max(1, Math.round(seconds / 60)), summary, {
    content: { video: { youtubeId, title, channel, seconds }, keyPoints },
  });

// ─── Government & Civics ───────────────────────────────────────────────────────

const GOVERNMENT: Course = {
  id: 'government-civics',
  title: 'Government & Civics',
  subtitle: 'How countries are run, and the part citizens play',
  subjectId: 'government',
  level: 'Beginner',
  instructorId: 'kwame',
  emoji: '🏛️',
  colors: ['#8A5A12', '#FFCF6B'],
  rating: 4.8,
  ratingCount: 720,
  learners: 7200,
  description:
    'What is a government, and why do we need one? Learn how power is divided, what a constitution does, and the rights and responsibilities that come with being a citizen. Clear videos, short readings and a checkpoint after every module.',
  outcomes: [
    'Explain what government is and the services it provides',
    'Describe the three arms of government and the separation of powers',
    'Compare unitary, federal and confederal systems',
    'Explain what a constitution and the rule of law mean',
    'List key rights and responsibilities of a citizen',
  ],
  requirements: ['No prior knowledge needed'],
  tags: ['Government', 'Civics', 'Citizenship', 'Rights'],
  featured: true,
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'What government is and does',
      summary: 'The purpose of government and how power is shared.',
      lessons: [
        V(
          'gov1',
          'What is government?',
          'bdp4_a9cv0g',
          'Reel Class',
          658,
          'The meaning and purpose of government: why every society has one.',
          ['Government makes and enforces the rules of a society', 'It provides services like security, roads and schools', 'Its authority comes from the people it serves'],
        ),
        V(
          'gov2',
          'Separation of powers: the three branches',
          '0bf3CwYCxXw',
          'CrashCourse',
          511,
          'Why power is split between branches, and how checks and balances work.',
          ['Power is divided so no one can misuse it', 'Each branch can check the others', 'Checks and balances protect citizens'],
        ),
        lesson('gov3', 'The three arms of government', 'reading', 6, 'Legislature, executive and judiciary: who does what.', {
          content: {
            objectives: ['Name the three arms of government', 'State the main job of each', 'Explain why their jobs are kept separate'],
            reading: [
              {
                heading: 'Three jobs, three arms',
                blocks: [
                  p('Running a country is a big job, so it is shared between three arms of government. Each has its own role, and keeping them separate stops any one group from holding all the power.'),
                  list(
                    'The legislature makes the laws (for example, a parliament, congress or national assembly).',
                    'The executive carries out the laws and runs the country day to day (the president or prime minister and their ministers).',
                    'The judiciary interprets the laws and settles disputes (the courts and judges).',
                  ),
                ],
              },
              {
                heading: 'Checks and balances',
                blocks: [
                  p('The arms watch over one another. Courts can strike down a law that breaks the constitution; the legislature can question or remove members of the executive. This is called the separation of powers.'),
                  tip('A quick way to remember: legislature = make, executive = do, judiciary = judge.'),
                ],
              },
            ],
            keyPoints: ['Legislature makes laws', 'Executive carries them out', 'Judiciary interprets them and settles disputes'],
          },
        }),
        lesson('gov4', 'Checkpoint: government basics', 'quiz', 5, 'Five questions on module 1.', {
          content: {
            quiz: [
              q('Which arm of government makes the laws?', ['The judiciary', 'The legislature', 'The executive', 'The police'], 1, 'The legislature (parliament, congress or assembly) makes laws.', 'Arms of government', 'easy'),
              q('Which arm carries out and enforces the laws?', ['The legislature', 'The judiciary', 'The executive', 'The press'], 2, 'The executive runs the country and enforces the laws.', 'Arms of government'),
              q('The “separation of powers” exists mainly to…', ['Make government faster', 'Stop any one group holding all the power', 'Save money', 'Reduce the number of laws'], 1, 'Dividing power protects citizens from its misuse.', 'Separation of powers'),
              tf('The judiciary interprets the law and settles disputes.', true, 'That is the courts’ role.', 'Arms of government'),
              q('A key service most governments provide is…', ['Selling phones', 'Security and public order', 'Writing novels', 'Running football clubs'], 1, 'Security, order and public services are core jobs of government.', 'Role of government', 'easy'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Systems and constitutions',
      summary: 'How power is arranged, and the supreme rule book.',
      lessons: [
        V(
          'gov5',
          'Unitary, federal and confederal systems',
          'Zu3dHmFMQBw',
          'Brad Cartwright',
          549,
          'Three ways countries share power between central and regional governments.',
          ['Unitary: power is held centrally', 'Federal: power is shared between central and state governments', 'Confederal: states keep most power and join loosely'],
        ),
        V(
          'gov6',
          'What is a constitution?',
          'GyUgCC0BlCc',
          'Civic Education Minds',
          230,
          'The supreme set of rules that says how a country is governed.',
          ['A constitution is a country’s highest law', 'It sets out how government works and its limits', 'Under the rule of law, everyone is bound by the law'],
        ),
        lesson('gov7', 'Checkpoint: systems', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('In a federal system, power is…', ['Held only by the centre', 'Shared between central and regional governments', 'Held only by regions', 'Held by the courts'], 1, 'Federalism shares power between central and state governments.', 'Systems of government'),
              q('A unitary system means…', ['Many equal states', 'Power concentrated in a central government', 'No government at all', 'Rule by judges'], 1, 'In a unitary state the central government holds power.', 'Systems of government', 'easy'),
              q('A constitution is best described as…', ['A political party', 'The supreme law of the land', 'A type of election', 'A tax'], 1, 'It is the highest law and others must agree with it.', 'Constitution'),
              tf('Under the rule of law, leaders are also bound by the law.', true, 'No one is above the law.', 'Rule of law'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Citizens, rights and the wider world',
      summary: 'Your rights, your duties and the organisations that connect nations.',
      lessons: [
        V(
          'gov8',
          'The Universal Declaration of Human Rights',
          'qfzJ7NjP5tA',
          'Preston International School',
          289,
          'The rights every human being has, agreed by countries around the world.',
          ['Human rights belong to everyone, everywhere', 'The UDHR was adopted by the United Nations in 1948', 'Rights include life, education, and freedom from discrimination'],
        ),
        lesson('gov9', 'Rights and responsibilities of a citizen', 'reading', 6, 'What you can expect, and what is expected of you.', {
          content: {
            objectives: ['Give examples of citizens’ rights', 'Give examples of citizens’ responsibilities', 'Explain why rights and duties go together'],
            reading: [
              {
                heading: 'Two sides of citizenship',
                blocks: [
                  p('Being a citizen comes with both rights and responsibilities. Rights are what you are entitled to; responsibilities are what you owe to your community in return.'),
                  list(
                    'Common rights: life, education, a fair trial, freedom of speech, and to vote.',
                    'Common responsibilities: obeying the law, paying taxes, respecting others’ rights, and voting.',
                  ),
                ],
              },
              {
                heading: 'Why they go together',
                blocks: [
                  p('Rights work only when everyone also meets their responsibilities. Your right to a clean street depends on others not littering; your right to a fair vote depends on everyone respecting the result.'),
                  tip('A right for you is usually a responsibility for everyone else to respect.'),
                ],
              },
            ],
            keyPoints: ['Rights are what you are entitled to', 'Responsibilities are what you owe your community', 'Rights and duties depend on each other'],
          },
        }),
        lesson('gov10', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('The UDHR was adopted by…', ['A single country', 'The United Nations', 'A football body', 'A bank'], 1, 'The UN General Assembly adopted it in 1948.', 'Human rights'),
              tf('Human rights belong only to adults.', false, 'Human rights belong to every person.', 'Human rights'),
              q('Which is a responsibility of a citizen?', ['Breaking the law when convenient', 'Paying taxes', 'Ignoring elections', 'Refusing a fair trial to others'], 1, 'Paying taxes funds public services.', 'Citizenship', 'easy'),
              q('Voting is best described as both a…', ['Right and a responsibility', 'Crime', 'Tax', 'Branch of government'], 0, 'Citizens have the right to vote and a responsibility to take part.', 'Citizenship'),
              q('Which arm would decide if a new law breaks the constitution?', ['The legislature', 'The executive', 'The judiciary', 'The army'], 2, 'Courts interpret the constitution.', 'Arms of government', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── World History ───────────────────────────────────────────────────────────

const HISTORY: Course = {
  id: 'world-history',
  title: 'World History',
  subtitle: 'From early civilisations to the modern world',
  subjectId: 'history',
  level: 'Beginner',
  instructorId: 'kwame',
  emoji: '🏺',
  colors: ['#8A4B2A', '#FF9F43'],
  rating: 4.8,
  ratingCount: 910,
  learners: 9400,
  description:
    'A tour through the human story: how we know about the past, the great empires of Africa and the world, the revolutions and wars that reshaped it, and how colonised nations won their independence. Short, vivid videos with a checkpoint after each module.',
  outcomes: [
    'Tell primary and secondary sources apart',
    'Describe the great West African empires and world civilisations',
    'Explain the causes and effects of the Industrial Revolution',
    'Outline the two World Wars and why they mattered',
    'Explain how colonised nations gained independence',
  ],
  requirements: ['No prior knowledge needed'],
  tags: ['History', 'Empires', 'World wars', 'Independence'],
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'Reading the past and the ancient world',
      summary: 'How we know history, and early civilisations.',
      lessons: [
        V(
          'his1',
          'Primary and secondary sources',
          'XU0fAhss-yg',
          'The Medieval Historian',
          223,
          'How historians work out what really happened, and how reliable sources are.',
          ['A primary source comes from the time studied', 'A secondary source is written later, about that time', 'Historians weigh sources for bias and reliability'],
        ),
        V(
          'his2',
          'Mansa Musa and the empires of West Africa',
          'O3YJMaL55TM',
          'TED-Ed',
          235,
          'The staggering wealth of Mali and the great trading empires of West Africa.',
          ['Mali was one of history’s richest empires', 'Trade in gold and salt built its wealth', 'West African empires were centres of learning'],
        ),
        lesson('his3', 'Checkpoint: the past and empires', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('A diary written during a war is a…', ['Secondary source', 'Primary source', 'Fiction', 'Textbook'], 1, 'It comes from the time being studied.', 'Sources', 'easy'),
              q('A history textbook written today about ancient Rome is a…', ['Primary source', 'Secondary source', 'Artefact', 'Map'], 1, 'It was written much later, about the period.', 'Sources'),
              q('Mansa Musa ruled the empire of…', ['Songhai', 'Mali', 'Rome', 'Egypt'], 1, 'Mansa Musa was emperor of Mali.', 'African empires'),
              q('West African empires grew rich mainly by trading…', ['Oil and gas', 'Gold and salt', 'Cars', 'Cotton only'], 1, 'Gold and salt were the key trade goods.', 'African empires', 'easy'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'A world remade',
      summary: 'The slave trade and the Industrial Revolution.',
      lessons: [
        V(
          'his4',
          'The transatlantic slave trade',
          'S72vvfBTQws',
          'CrashCourse',
          788,
          'The forced movement of millions of Africans, and its lasting impact.',
          ['Millions of Africans were enslaved and shipped across the Atlantic', 'It was part of a triangular trade', 'Its effects still shape the world today'],
        ),
        V(
          'his5',
          'The Industrial Revolution',
          'zjK7PWmRRyg',
          'CrashCourse',
          1026,
          'How machines, factories and steam power changed how people lived and worked.',
          ['Machines and factories replaced hand-made goods', 'People moved from farms to industrial towns', 'It transformed work, travel and daily life'],
        ),
        lesson('his6', 'Checkpoint: a changing world', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('The transatlantic slave trade forcibly moved people from…', ['Europe to Asia', 'Africa to the Americas', 'America to Africa', 'Asia to Europe'], 1, 'Enslaved Africans were taken across the Atlantic to the Americas.', 'Slave trade'),
              tf('The Industrial Revolution began the shift from hand-made goods to factory production.', true, 'Machines and factories changed how goods were made.', 'Industrial Revolution'),
              q('During the Industrial Revolution many people moved from…', ['Cities to farms', 'Farms to industrial towns', 'Country to country only', 'Nowhere', ], 1, 'Urbanisation drew people to industrial towns.', 'Industrial Revolution', 'easy'),
              q('A major power source of the Industrial Revolution was…', ['Solar panels', 'Steam', 'Wind turbines', 'Nuclear'], 1, 'Steam engines powered factories and trains.', 'Industrial Revolution'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'The twentieth century',
      summary: 'Two world wars and the end of empire.',
      lessons: [
        V(
          'his7',
          'The road to World War I',
          'KGlmlSTn-eM',
          'CrashCourse',
          901,
          'The alliances, tensions and spark that led to the first global war.',
          ['Alliances pulled many nations into war', 'Nationalism and militarism raised tensions', 'An assassination triggered the outbreak in 1914'],
        ),
        V(
          'his8',
          'World War II',
          'Hs_JMydrxZM',
          'CrashCourse',
          975,
          'The deadliest conflict in history, and how it reshaped the world.',
          ['It was the deadliest war in history', 'It was fought across many continents', 'It reshaped borders and global power'],
        ),
        V(
          'his9',
          'Decolonisation and independence',
          'T_sGTspaF4Y',
          'CrashCourse',
          769,
          'How colonised nations across Africa and Asia won their independence.',
          ['After 1945 many colonies demanded independence', 'Nationalist movements led the struggle', 'Dozens of new nations were born'],
        ),
        lesson('his10', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('World War I broke out in…', ['1914', '1939', '1960', '1850'], 0, 'The war began in 1914.', 'World War I', 'easy'),
              q('A system of ___ helped turn a local crisis into a world war in 1914.', ['alliances', 'elections', 'taxes', 'festivals'], 0, 'Interlocking alliances dragged nations in.', 'World War I'),
              tf('World War II was the deadliest conflict in human history.', true, 'It caused tens of millions of deaths.', 'World War II'),
              q('Decolonisation refers to…', ['Building new colonies', 'Colonised nations gaining independence', 'A type of trade', 'A war between empires'], 1, 'It is the process of colonies becoming independent.', 'Independence'),
              q('Many African and Asian nations gained independence…', ['Before 1800', 'Mostly after 1945', 'In ancient times', 'They never did'], 1, 'The wave of independence came after World War II.', 'Independence', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Geography ─────────────────────────────────────────────────────────────────

const GEOGRAPHY: Course = {
  id: 'geography-planet-people',
  title: 'Geography: Our Planet & People',
  subtitle: 'Maps, landforms, weather and the people who share the Earth',
  subjectId: 'geography',
  level: 'Beginner',
  instructorId: 'kwame',
  emoji: '🌍',
  colors: ['#0B6E4F', '#4CC9FF'],
  rating: 4.8,
  ratingCount: 680,
  learners: 7600,
  description:
    'Learn to read a map, understand how mountains, rivers and coasts are shaped, follow the weather, and explore how populations grow and cities spread. Finishes with the biggest story of our time: climate change.',
  outcomes: [
    'Read maps, scales and contour lines',
    'Explain plate tectonics and how landforms are made',
    'Describe how rivers and coasts shape the land',
    'Interpret population growth and the demographic transition',
    'Explain what climate change is and why it matters',
  ],
  requirements: ['No prior knowledge needed'],
  tags: ['Maps', 'Landforms', 'Weather', 'Population', 'Climate'],
  featured: true,
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'Reading the Earth',
      summary: 'Maps, contours and the moving plates beneath us.',
      lessons: [
        V('geo1', 'What is a map?', 'iHEMOdRo5u8', 'CrashCourse', 630, 'How maps shrink the world onto paper, and what they can and cannot show.', ['Maps represent the real world at a smaller scale', 'Every map makes choices about what to show', 'Scale, symbols and direction unlock a map']),
        V('geo2', 'Reading contour maps', 'pvw5ZM1OKcY', 'Mike Sammartano', 392, 'Contour lines turn flat maps into 3D landscapes.', ['Contour lines join points of equal height', 'Lines close together mean a steep slope', 'Lines far apart mean gentle ground']),
        V('geo3', 'Plate tectonics', '7CPv0NSIG2M', 'CrashCourse', 658, 'The giant plates whose movement builds mountains and causes earthquakes.', ['Earth’s surface is broken into moving plates', 'Plates collide, pull apart and slide past each other', 'Their movement causes earthquakes and volcanoes']),
        lesson('geo4', 'Checkpoint: the Earth', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('On a map, the scale tells you…', ['The temperature', 'How real distances relate to map distances', 'The population', 'The time'], 1, 'Scale links map distance to real distance.', 'Maps', 'easy'),
              q('Contour lines close together show…', ['Flat land', 'A steep slope', 'A river', 'A city'], 1, 'Tightly packed contours mean steep ground.', 'Contours'),
              tf('Contour lines join points of equal height.', true, 'That is the definition of a contour.', 'Contours'),
              q('Earthquakes and volcanoes are mostly caused by…', ['The weather', 'Moving tectonic plates', 'Rivers', 'Trees'], 1, 'Plate movement drives both.', 'Plate tectonics'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Weather, water and landforms',
      summary: 'How the weather, rivers and coasts shape the land.',
      lessons: [
        V('geo5', 'Weather instruments', 'ySSyT44nma4', 'Mike Sammartano', 165, 'The tools that measure temperature, rainfall, wind and pressure.', ['A thermometer measures temperature', 'A rain gauge measures rainfall', 'An anemometer measures wind speed']),
        V('geo6', 'Rivers: erosion, transport and deposition', 'D_W9BTBYAAI', 'GCSEGEOGRAPHYTUBE', 857, 'How rivers wear down, carry and drop material to shape valleys.', ['Rivers erode (wear away) the land', 'They transport material downstream', 'They deposit it to build new landforms']),
        V('geo7', 'How the Earth makes landforms', '1gMU7zfDqfg', 'CrashCourse', 781, 'The forces that build and wear down mountains, valleys and coasts.', ['Internal forces build land up', 'External forces (water, wind, ice) wear it down', 'Landforms are the result of both over time']),
        lesson('geo8', 'Checkpoint: land and water', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('A rain gauge measures…', ['Wind speed', 'Rainfall', 'Temperature', 'Pressure'], 1, 'It collects and measures rainfall.', 'Weather', 'easy'),
              q('Which river process wears away the land?', ['Deposition', 'Erosion', 'Evaporation', 'Condensation'], 1, 'Erosion wears material away.', 'Rivers'),
              q('When a river drops the material it carries, this is…', ['Erosion', 'Transport', 'Deposition', 'Melting'], 2, 'Deposition builds features like beaches and deltas.', 'Rivers'),
              tf('Wind, water and ice can wear landforms down over time.', true, 'These external forces shape the surface.', 'Landforms'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'People and the planet',
      summary: 'Population, cities and climate change.',
      lessons: [
        V('geo9', 'Population and the demographic transition', 'cre5wwEKiDQ', 'Mr. Sinn', 759, 'How and why populations grow, stall and age as countries develop.', ['Birth and death rates drive population change', 'The demographic transition has clear stages', 'Development usually lowers birth rates over time']),
        V('geo10', 'Urbanisation', '2yXCtIamjPM', 'BBC Bitesize for Teachers', 145, 'Why cities are growing fast, and the challenges that brings.', ['Urbanisation means more people living in cities', 'Many move to cities for work and services', 'Rapid growth strains housing and services']),
        V('geo11', 'What is climate change?', '9PFhrpyWV-w', 'CrashCourse', 783, 'What is warming the planet, the evidence, and why it matters.', ['Greenhouse gases trap heat in the atmosphere', 'Human activity is raising global temperatures', 'The effects include extreme weather and rising seas']),
        lesson('geo12', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('Urbanisation means…', ['People moving to the countryside', 'A rising share of people living in cities', 'Fewer people overall', 'More farms'], 1, 'It is the growth of the urban population.', 'Population', 'easy'),
              q('As countries develop, birth rates usually…', ['Rise sharply', 'Fall over time', 'Stay exactly the same', 'Disappear'], 1, 'The demographic transition shows falling birth rates with development.', 'Population'),
              q('The main cause of recent climate change is…', ['The Sun switching off', 'Human-made greenhouse gases', 'More maps', 'Ocean colour'], 1, 'Human emissions of greenhouse gases trap heat.', 'Climate change'),
              tf('Greenhouse gases trap heat in the atmosphere.', true, 'That is the greenhouse effect.', 'Climate change'),
              q('A likely effect of climate change is…', ['Fewer extreme weather events', 'Rising sea levels', 'Colder summers everywhere', 'No change at all'], 1, 'Warming raises sea levels and extreme weather.', 'Climate change', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Literature ────────────────────────────────────────────────────────────────

const LITERATURE: Course = {
  id: 'literature-reading-texts',
  title: 'Literature: Reading & Analysing Texts',
  subtitle: 'Read poems, stories and plays, and write about them well',
  subjectId: 'literature',
  level: 'Beginner',
  instructorId: 'chidi',
  emoji: '📖',
  colors: ['#7A3E9D', '#D38CFF'],
  rating: 4.8,
  ratingCount: 840,
  learners: 8900,
  description:
    'Literature is more than reading, it is noticing how writers work. Learn the three great genres, the devices writers use, and how to read a poem, a story and a play closely, then turn what you notice into a strong essay.',
  outcomes: [
    'Tell prose, poetry and drama apart',
    'Spot literary devices like metaphor, imagery and irony',
    'Read a poem, a story and a play closely',
    'Analyse theme, character and setting',
    'Plan and write a clear literature essay',
  ],
  requirements: ['Enjoy reading, or want to'],
  tags: ['Poetry', 'Prose', 'Drama', 'Analysis', 'Essays'],
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'The world of literature',
      summary: 'The three genres and the devices writers use.',
      lessons: [
        V('lit1', 'Genres: poetry, prose and drama', 'dbJHOgvh7ik', 'Learn With Me Mrs. Sullivan', 362, 'The three big families of literature, and how to tell them apart.', ['Prose is written in sentences and paragraphs', 'Poetry is written in lines and verses', 'Drama is written to be performed']),
        lesson('lit2', 'Literary devices you need to know', 'reading', 7, 'The tools writers use to create meaning and feeling.', {
          content: {
            objectives: ['Define common literary devices', 'Spot them in a line of text', 'Explain their effect, not just their name'],
            reading: [
              {
                heading: 'Comparisons',
                blocks: [
                  list(
                    'Simile: a comparison using “like” or “as” — “as brave as a lion”.',
                    'Metaphor: a direct comparison — “the classroom was a zoo”.',
                    'Personification: giving human qualities to non-human things — “the wind whispered”.',
                  ),
                ],
              },
              {
                heading: 'Sound and image',
                blocks: [
                  list(
                    'Imagery: language that paints a picture for the senses.',
                    'Alliteration: repeated starting sounds — “wild and windy”.',
                    'Irony: a gap between what is said and what is meant, or expected and what happens.',
                  ),
                  tip('In an exam, never just name a device. Always say what effect it has on the reader.'),
                ],
              },
            ],
            keyPoints: ['A simile uses “like” or “as”; a metaphor says one thing is another', 'Personification gives human traits to things', 'Always explain a device’s effect, not just its name'],
          },
        }),
        lesson('lit3', 'Checkpoint: genres and devices', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('A novel is an example of…', ['Poetry', 'Prose', 'Drama', 'An essay'], 1, 'Novels and short stories are prose.', 'Genres', 'easy'),
              q('“Her smile was sunshine” is a…', ['Simile', 'Metaphor', 'Alliteration', 'Rhyme'], 1, 'It says one thing is another, with no “like/as”.', 'Devices'),
              q('“As quiet as a mouse” is a…', ['Metaphor', 'Simile', 'Personification', 'Irony'], 1, 'It compares using “as”.', 'Devices', 'easy'),
              tf('Drama is written mainly to be performed.', true, 'Plays are meant for the stage.', 'Genres'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Reading closely',
      summary: 'How to read a poem, a story and a play.',
      lessons: [
        V('lit4', 'What makes a poem a poem?', 'JwhouCNq-Fc', 'TED-Ed', 320, 'The features that set poetry apart, and how to approach one.', ['Poems use lines, rhythm and sound', 'Form and layout carry meaning', 'Read a poem more than once']),
        V('lit5', 'The elements of prose fiction', '8BUZSQpFkbg', 'Datasync Educational Services', 1077, 'Plot, character, setting, theme and point of view in stories.', ['Plot is the sequence of events', 'Character and setting ground the story', 'Theme is the big idea underneath']),
        V('lit6', 'The elements of drama', 'imlwmNO9xlY', 'Khan Academy', 194, 'How plays are built: acts, scenes, dialogue and stage directions.', ['Plays are told through dialogue and action', 'They are divided into acts and scenes', 'Stage directions guide the performance']),
        lesson('lit7', 'Checkpoint: reading texts', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('The “theme” of a story is…', ['The list of characters', 'Its underlying big idea or message', 'The front cover', 'The page count'], 1, 'Theme is the deeper idea a text explores.', 'Prose'),
              q('The sequence of events in a story is the…', ['Setting', 'Plot', 'Theme', 'Rhyme'], 1, 'Plot is what happens, in order.', 'Prose', 'easy'),
              q('A play is divided into…', ['Chapters', 'Acts and scenes', 'Verses only', 'Paragraphs'], 1, 'Drama is structured in acts and scenes.', 'Drama'),
              tf('It is a good idea to read a poem more than once.', true, 'Re-reading reveals rhythm, sound and meaning.', 'Poetry'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Analysing and writing about texts',
      summary: 'Analyse character and theme, then write it up.',
      lessons: [
        V('lit8', 'Analysing a character', 'NmMAO82R8Cg', 'Mr Bruff', 549, 'How to build a character analysis from what they say, do and change.', ['Look at what a character says and does', 'Notice how they change across the text', 'Support every point with a short quotation']),
        V('lit9', 'Writing a literature essay', 'N0TREyAkAN8', 'Mr Bruff', 344, 'How to plan and structure an essay that answers the question.', ['Answer the question that was asked', 'Make a point, give evidence, then explain', 'Use short, well-chosen quotations']),
        lesson('lit10', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('A strong analytical paragraph usually…', ['Only retells the story', 'Makes a point, gives evidence, and explains', 'Lists characters', 'Copies the whole text'], 1, 'Point–evidence–explanation is the backbone of analysis.', 'Essays'),
              q('The best evidence in a literature essay is…', ['A long paragraph copied out', 'A short, well-chosen quotation', 'Your opinion only', 'A summary of the plot'], 1, 'Short quotations keep the focus on analysis.', 'Essays', 'easy'),
              tf('You should answer the exact question that was asked.', true, 'Staying on the question is essential.', 'Essays'),
              q('To analyse a character, look at…', ['Only their name', 'What they say, do and how they change', 'The book’s price', 'The cover art'], 1, 'Words, actions and change reveal character.', 'Analysis'),
              q('“The wind whispered” is an example of…', ['Simile', 'Personification', 'Rhyme', 'Irony'], 1, 'The wind is given a human action.', 'Devices', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── French for Beginners ────────────────────────────────────────────────────

const FRENCH: Course = {
  id: 'french-beginners',
  title: 'French for Beginners',
  subtitle: 'Speak your first French from day one',
  subjectId: 'french',
  level: 'Beginner',
  instructorId: 'mariam',
  emoji: '🇫🇷',
  colors: ['#2B4C9B', '#7C9CFF'],
  rating: 4.9,
  ratingCount: 760,
  learners: 8200,
  description:
    'Start speaking French today. Learn to greet people, say your name, sound out the alphabet, build simple sentences and read your first short texts, with a friendly checkpoint after every module.',
  outcomes: [
    'Greet people and introduce yourself in French',
    'Pronounce the French alphabet and common sounds',
    'Use present-tense verbs in simple sentences',
    'Write a short, simple message',
    'Read a short French text for beginners',
  ],
  requirements: ['No French needed to start'],
  tags: ['French', 'Languages', 'Speaking', 'Beginner'],
  featured: true,
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'Your first words',
      summary: 'Greetings, names and the sounds of French.',
      lessons: [
        V('frn1', 'Greetings and introductions', 'hd0_GZHHWeE', 'Learn French With Alexa', 594, 'Say hello, ask how someone is, and give your name.', ['Bonjour = hello; Bonsoir = good evening', 'Je m’appelle… = my name is…', 'Comment ça va? = how are you?']),
        V('frn2', 'The alphabet and pronunciation', 'OXPPuCnLyz8', 'Easy French', 920, 'The French alphabet and the sounds that make French sound French.', ['French has the same 26 letters as English', 'Accents change how a letter sounds', 'Many final consonants are silent']),
        lesson('frn3', 'Essential first phrases', 'reading', 5, 'A pocketful of phrases you can use right away.', {
          content: {
            objectives: ['Use polite words and basic phrases', 'Ask a simple question', 'Count to ten'],
            reading: [
              {
                heading: 'Politeness goes a long way',
                blocks: [
                  list(
                    's’il vous plaît — please',
                    'merci — thank you',
                    'pardon / excusez-moi — sorry / excuse me',
                    'oui / non — yes / no',
                  ),
                ],
              },
              {
                heading: 'Handy questions and numbers',
                blocks: [
                  list(
                    'Comment vous appelez-vous? — what is your name?',
                    'Où est…? — where is…?',
                    'un, deux, trois, quatre, cinq, six, sept, huit, neuf, dix — 1 to 10',
                  ),
                  tip('Say phrases out loud. Your mouth needs to practise the sounds, not just your eyes.'),
                ],
              },
            ],
            keyPoints: ['s’il vous plaît = please; merci = thank you', 'Comment vous appelez-vous? = what is your name?', 'un to dix = one to ten'],
          },
        }),
        lesson('frn4', 'Checkpoint: first words', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('“Bonjour” means…', ['Goodbye', 'Hello', 'Thank you', 'Please'], 1, 'Bonjour is the everyday greeting for hello.', 'Greetings', 'easy'),
              q('How do you say “my name is…”?', ['Comment ça va', 'Je m’appelle…', 'Merci', 'Au revoir'], 1, 'Je m’appelle… introduces your name.', 'Greetings'),
              q('“Merci” means…', ['Please', 'Sorry', 'Thank you', 'Hello'], 2, 'Merci is thank you.', 'Phrases', 'easy'),
              q('Which list counts 1 to 3 correctly?', ['un, deux, trois', 'trois, deux, un', 'deux, un, trois', 'un, trois, deux'], 0, 'un (1), deux (2), trois (3).', 'Numbers'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Building sentences',
      summary: 'Verbs in the present tense, and writing a short message.',
      lessons: [
        V('frn5', 'Verbs in the present tense', 'fQwrmVu2ODg', 'BBC Bitesize for Teachers', 187, 'How French verbs change their endings to say who is doing what.', ['Verbs change ending with the subject', 'Regular -er verbs follow a clear pattern', 'je parle = I speak; tu parles = you speak']),
        V('frn6', 'Writing a short message', 'k64cfWcPTog', 'VCE French - Pierrick Hubert', 595, 'How to write a short, friendly note in French.', ['Start with a greeting', 'Keep sentences short and simple', 'End with a polite sign-off']),
        lesson('frn7', 'Checkpoint: sentences', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('In “je parle”, the verb ending -e tells you the subject is…', ['you (tu)', 'I (je)', 'they', 'we'], 1, 'je parle = I speak.', 'Verbs'),
              q('Regular verbs ending in -er, like “parler”, follow a…', ['random pattern', 'clear, regular pattern', 'silent rule', 'number rule'], 1, 'Regular -er verbs share the same endings.', 'Verbs', 'easy'),
              tf('French verb endings change depending on who is doing the action.', true, 'Endings agree with the subject.', 'Verbs'),
              q('A short French message should usually start with a…', ['Full stop', 'Greeting', 'Number', 'Silence'], 1, 'Begin with Bonjour or Salut.', 'Writing', 'easy'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Reading and culture',
      summary: 'Read a short text, and meet everyday French life.',
      lessons: [
        V('frn8', 'Learn to read French', '2jWFEQSu8Ic', 'Learn French With Alexa', 800, 'Read a simple French text and understand it, step by step.', ['Look for words that resemble English', 'Read for the gist first, then details', 'Don’t translate every word']),
        V('frn9', 'Everyday life and culture in France', 'nZFGQGgwjL8', 'Easy French', 590, 'A friendly look at daily life and culture in France.', ['Language and culture go together', 'Everyday customs differ from place to place', 'Listening to real French trains your ear']),
        lesson('frn10', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('“Je m’appelle Ama” means…', ['I am hungry', 'My name is Ama', 'I speak French', 'Goodbye, Ama'], 1, 'Je m’appelle… = my name is…', 'Greetings', 'easy'),
              q('When reading French, a good first step is to…', ['Translate every single word', 'Read for the gist and spot familiar words', 'Give up', 'Read only the last line'], 1, 'Get the overall meaning first.', 'Reading'),
              q('“s’il vous plaît” means…', ['Thank you', 'Please', 'Hello', 'Sorry'], 1, 'It is the polite word for please.', 'Phrases', 'easy'),
              tf('Many final consonants in French are silent.', true, 'French often does not pronounce final consonants.', 'Pronunciation'),
              q('In “tu parles”, who is speaking about whom?', ['I speak', 'You speak', 'They speak', 'We speak'], 1, 'tu parles = you speak.', 'Verbs', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Statistics & Data ───────────────────────────────────────────────────────

const STATISTICS: Course = {
  id: 'statistics-data',
  title: 'Statistics & Data',
  subtitle: 'Make sense of numbers: averages, charts and probability',
  subjectId: 'statistics',
  level: 'Beginner',
  instructorId: 'funmi',
  emoji: '📊',
  colors: ['#2E2A86', '#6C8CFF'],
  rating: 4.8,
  ratingCount: 1120,
  learners: 13200,
  description:
    'Data is everywhere, from sports scores to the news. Learn to describe data with averages, measure how spread out it is, read charts without being fooled, and work out the chance of things happening.',
  outcomes: [
    'Find the mean, median and mode, and choose the right one',
    'Measure spread with the range',
    'Read bar charts, pie charts and line graphs',
    'Work out simple probabilities',
    'Use the AND and OR rules and tree diagrams',
  ],
  requirements: ['Comfortable with basic arithmetic'],
  tags: ['Statistics', 'Data', 'Averages', 'Probability'],
  featured: true,
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'Describing data',
      summary: 'The three averages and when to use each.',
      lessons: [
        V('sta1', 'Mean, median and mode', 'B1HEzNTGeZ4', 'mathantics', 664, 'Three ways to find the “middle” of a set of data.', ['Mean: add them all, divide by how many', 'Median: the middle value when in order', 'Mode: the most frequent value']),
        V('sta2', 'The median from a frequency table', 'uerCZNl1RdU', 'FuseSchool - Global Education', 329, 'Find the median when data is grouped in a frequency table.', ['Frequency tables count how often each value occurs', 'Running totals help locate the middle', 'The median splits the data in half']),
        lesson('sta3', 'Which average should you use?', 'reading', 5, 'Each average tells a different story, and one can mislead.', {
          content: {
            objectives: ['Pick the best average for a data set', 'Explain how an outlier affects the mean', 'Match an average to a situation'],
            reading: [
              {
                heading: 'Three averages, three jobs',
                blocks: [
                  list(
                    'Use the mean for data with no extreme values, like test scores.',
                    'Use the median when there are outliers, like house prices or incomes.',
                    'Use the mode for the most popular choice, like the most common shoe size.',
                  ),
                ],
              },
              {
                heading: 'Watch out for outliers',
                blocks: [
                  p('One very large or very small value (an outlier) can drag the mean up or down, making it misleading. The median barely moves, so it is often the fairer “typical” value.'),
                  tip('If someone quotes an average, ask which one, and whether an outlier is hiding in the data.'),
                ],
              },
            ],
            keyPoints: ['Mean is best with no extremes', 'Median resists outliers', 'Mode gives the most common value'],
          },
        }),
        lesson('sta4', 'Checkpoint: averages', 'quiz', 5, 'Five questions on module 1.', {
          content: {
            quiz: [
              q('Find the mean of 2, 4, 9.', ['5', '4', '9', '15'], 0, '(2+4+9) ÷ 3 = 15 ÷ 3 = 5.', 'Averages', 'easy'),
              q('Find the median of 3, 8, 8, 9, 20.', ['8', '9', '48', '20'], 0, 'The middle value, in order, is 8.', 'Averages'),
              q('Find the mode of 5, 7, 7, 7, 9.', ['7', '5', '9', '35'], 0, '7 appears most often.', 'Averages', 'easy'),
              q('Which average is least affected by one very large value?', ['Mean', 'Median', 'Total', 'Range'], 1, 'The median resists outliers.', 'Averages'),
              tf('An outlier can make the mean misleading.', true, 'Extreme values drag the mean.', 'Averages'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Spread and charts',
      summary: 'How spread out data is, and how to read charts.',
      lessons: [
        V('sta5', 'The range', 'HnCMTcyxTQc', 'FuseSchool - Global Education', 154, 'The simplest way to measure how spread out data is.', ['Range = largest value − smallest value', 'A big range means widely spread data', 'The range is affected by outliers']),
        lesson('sta6', 'Reading charts and graphs', 'reading', 6, 'Bar charts, pie charts and line graphs, and how to read them honestly.', {
          content: {
            objectives: ['Match a chart type to the data', 'Read values off a chart', 'Spot a misleading chart'],
            reading: [
              {
                heading: 'Pick the right chart',
                blocks: [
                  list(
                    'Bar chart: compare amounts across categories.',
                    'Pie chart: show parts of a whole (percentages that add to 100%).',
                    'Line graph: show how something changes over time.',
                  ),
                ],
              },
              {
                heading: 'Don’t be fooled',
                blocks: [
                  p('Always check the axes. A bar chart whose vertical axis does not start at zero can make a tiny difference look huge. A pie chart only makes sense if the slices add up to the whole.'),
                  warn('A chart with no labels, no scale, or a cut-off axis is a red flag. Read the numbers, not just the picture.'),
                ],
              },
            ],
            keyPoints: ['Bar charts compare categories', 'Pie charts show parts of a whole', 'Line graphs show change over time'],
          },
        }),
        lesson('sta7', 'Checkpoint: spread and charts', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('The range of 4, 9, 2, 15 is…', ['13', '15', '2', '30'], 0, '15 − 2 = 13.', 'Spread', 'easy'),
              q('To show how sales change month by month, use a…', ['Pie chart', 'Line graph', 'Single bar', 'Table of names'], 1, 'Line graphs show change over time.', 'Charts'),
              q('A pie chart is best for showing…', ['Change over time', 'Parts of a whole', 'A single number', 'Exact timestamps'], 1, 'Pie slices are parts of 100%.', 'Charts'),
              tf('A bar chart whose axis does not start at zero can mislead you.', true, 'It can exaggerate small differences.', 'Charts'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Probability',
      summary: 'Measuring the chance of things happening.',
      lessons: [
        V('sta8', 'Probability and Venn diagrams', 'nSyTD8GgfKk', 'FuseSchool - Global Education', 418, 'How to measure chance, and show overlapping groups with Venn diagrams.', ['Probability runs from 0 (impossible) to 1 (certain)', 'P(event) = favourable outcomes ÷ total outcomes', 'Venn diagrams show overlap between groups']),
        V('sta9', 'The AND and OR rules', '5m8-5pm_KT8', 'FuseSchool - Global Education', 348, 'How to combine probabilities for two events.', ['AND usually means multiply the probabilities', 'OR usually means add them', 'Watch for events that can’t happen together']),
        V('sta10', 'Tree diagrams', 'nfXKfQFKv4Y', 'FuseSchool - Global Education', 362, 'A clear way to map out the outcomes of two or more events.', ['Branches show each possible outcome', 'Multiply along branches', 'Add across the final outcomes']),
        lesson('sta11', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('A probability of 0 means an event is…', ['Certain', 'Impossible', 'Likely', 'A half chance'], 1, '0 means it cannot happen.', 'Probability', 'easy'),
              q('The probability of rolling a 3 on a fair six-sided die is…', ['1/2', '1/3', '1/6', '3'], 2, 'One favourable outcome out of six.', 'Probability'),
              q('For two independent events, “AND” usually means you…', ['add', 'multiply', 'subtract', 'divide'], 1, 'Multiply the probabilities along the path.', 'Rules'),
              q('“OR” for mutually exclusive events usually means you…', ['multiply', 'add', 'ignore one', 'square'], 1, 'Add the separate probabilities.', 'Rules'),
              tf('On a tree diagram, you multiply along the branches.', true, 'Multiplying along a path gives its probability.', 'Tree diagrams', ),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Agricultural Science Basics ───────────────────────────────────────────────

const AGRICULTURE: Course = {
  id: 'agric-basics',
  title: 'Agricultural Science Basics',
  subtitle: 'The science of soil, crops and farm animals',
  subjectId: 'agric',
  level: 'Beginner',
  instructorId: 'grace',
  emoji: '🌾',
  colors: ['#4C7A1F', '#A3D65C'],
  rating: 4.8,
  ratingCount: 560,
  learners: 6400,
  description:
    'Where does our food come from? Learn why agriculture matters, the systems farmers use, how soil forms and feeds crops, how crops are classified and protected, and how farm animals are kept and fed.',
  outcomes: [
    'Explain why agriculture matters and name its branches',
    'Compare different farming systems',
    'Describe how soil forms and why it matters',
    'Classify crops and explain basic pest control',
    'Describe the main farm animals and how they are fed',
  ],
  requirements: ['No prior knowledge needed'],
  tags: ['Agriculture', 'Soil', 'Crops', 'Livestock'],
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'Why we farm',
      summary: 'The importance of agriculture and how farming is done.',
      lessons: [
        V('agr1', 'What is agriculture and why it matters', 'eH3Di5IYwKM', 'EDricoolture', 343, 'The meaning and importance of agriculture to people and economies.', ['Agriculture provides food, raw materials and jobs', 'It covers crops, livestock, forestry and fisheries', 'It is the backbone of many economies']),
        V('agr2', 'Types of farming systems', 'zgdIQyM__w4', 'Plufo', 162, 'Subsistence, commercial, intensive and extensive farming compared.', ['Subsistence farming feeds the farmer’s family', 'Commercial farming produces for sale', 'Intensive uses small land hard; extensive uses large land lightly']),
        lesson('agr3', 'Checkpoint: farming basics', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('Subsistence farming mainly aims to…', ['Export crops', 'Feed the farmer’s own family', 'Build factories', 'Make fuel'], 1, 'Subsistence farmers grow food to eat, not to sell.', 'Farming systems', 'easy'),
              q('Commercial farming produces mainly for…', ['The family only', 'Sale and profit', 'Decoration', 'Nothing'], 1, 'Commercial farming sells its produce.', 'Farming systems'),
              tf('Agriculture provides food, raw materials and jobs.', true, 'These are its core contributions.', 'Importance'),
              q('Which is a branch of agriculture?', ['Fisheries', 'Banking', 'Cinema', 'Athletics'], 0, 'Fisheries, forestry, crops and livestock are all agriculture.', 'Importance', 'easy'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Soil and crops',
      summary: 'How soil forms, and how crops are classified and protected.',
      lessons: [
        V('agr4', 'How soil forms', 'mrtxC2Ev7Qw', 'Future Hub Academy', 379, 'The factors that turn rock into the soil crops grow in.', ['Soil forms from weathered rock and organic matter', 'Climate, organisms and time shape it', 'Healthy soil holds water, air and nutrients']),
        V('agr5', 'Classifying crops', 'zb8NG1vvt8U', 'Examhood', 99, 'Grouping crops by their life cycle: annual, biennial and perennial.', ['Annuals live for one season', 'Biennials take two years', 'Perennials live for many years']),
        V('agr6', 'Protecting crops: pest management', 'ISFzRXvCS7s', 'LSU College of Agriculture', 242, 'How farmers keep pests in check without harming the land.', ['Pests reduce crop yield and quality', 'Integrated pest management combines methods', 'Chemicals are a last resort, used safely']),
        lesson('agr7', 'Checkpoint: soil and crops', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('Soil forms mainly from…', ['Plastic', 'Weathered rock and organic matter', 'Pure water', 'Metal'], 1, 'Weathering of rock plus decayed matter makes soil.', 'Soil'),
              q('A crop that lives for only one growing season is…', ['Perennial', 'Annual', 'Biennial', 'Evergreen'], 1, 'Annual crops complete their cycle in one season.', 'Crops', 'easy'),
              q('A perennial crop…', ['dies after one season', 'lives for many years', 'never flowers', 'grows only indoors'], 1, 'Perennials live for several years.', 'Crops'),
              tf('Integrated pest management uses chemicals only as a last resort.', true, 'IPM combines methods and limits chemical use.', 'Pests'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Farm animals',
      summary: 'The main livestock, and how they are fed.',
      lessons: [
        V('agr8', 'Classes and uses of farm animals', 'W_cU5XK3epE', 'Leading Brain School', 416, 'The main farm animals and what we keep them for.', ['Cattle, sheep, goats, poultry and pigs are common livestock', 'Animals give meat, milk, eggs, hides and labour', 'Different animals suit different climates']),
        V('agr9', 'Feeding livestock: animal nutrition', 'LEIqMKvtFcI', 'StudyHub', 504, 'What farm animals eat, and why a balanced diet matters.', ['Animals need energy, protein, minerals and water', 'A balanced diet improves growth and health', 'Ruminants digest grass that humans can’t']),
        lesson('agr10', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('Which animals are kept mainly for eggs?', ['Cattle', 'Poultry', 'Goats', 'Fish'], 1, 'Poultry (chickens) are kept for eggs and meat.', 'Livestock', 'easy'),
              q('A balanced animal diet should include…', ['Only water', 'Energy, protein, minerals and water', 'Only grass', 'Only salt'], 1, 'Animals need a mix of nutrients.', 'Nutrition'),
              q('Cattle can digest grass because they are…', ['reptiles', 'ruminants', 'insects', 'birds'], 1, 'Ruminants ferment and digest grass.', 'Nutrition', 'hard'),
              tf('Farm animals can provide meat, milk, eggs and hides.', true, 'These are common animal products.', 'Livestock'),
              q('Subsistence farming is best described as farming to…', ['sell abroad', 'feed your own family', 'build roads', 'make steel'], 1, 'It feeds the household first.', 'Farming systems'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Financial Accounting Basics ───────────────────────────────────────────────

const ACCOUNTING: Course = {
  id: 'accounting-basics',
  title: 'Financial Accounting Basics',
  subtitle: 'Debits, credits and the statements that tell a business’s story',
  subjectId: 'accounting',
  level: 'Beginner',
  instructorId: 'daniel',
  emoji: '🧾',
  colors: ['#7A5C00', '#FFDE99'],
  rating: 4.8,
  ratingCount: 780,
  learners: 8700,
  description:
    'Every business runs on its books. Learn the accounting equation, how double entry keeps the books balanced, how a trial balance checks your work, and how the income statement and balance sheet reveal how a business is doing.',
  outcomes: [
    'State and use the accounting equation',
    'Record transactions with double entry',
    'Prepare and check a trial balance',
    'Read an income statement (profit and loss)',
    'Read a balance sheet',
  ],
  requirements: ['Comfortable with basic arithmetic'],
  tags: ['Accounting', 'Bookkeeping', 'Finance', 'Business'],
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'The language of accounting',
      summary: 'What accounting is, and the equation behind it.',
      lessons: [
        V('acc1', 'Accounting basics', 'yYX4bvQSqbo', 'Accounting Stuff', 853, 'What accounting is, and the words every beginner needs.', ['Accounting records and reports money', 'Assets, liabilities and capital are the building blocks', 'Every transaction affects at least two accounts']),
        V('acc2', 'The accounting equation', '56xscQ4viWE', 'Accounting Stuff', 298, 'The one equation that must always balance.', ['Assets = Liabilities + Capital', 'It must always balance', 'Every transaction keeps it in balance']),
        lesson('acc3', 'Checkpoint: the equation', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('The accounting equation is…', ['Assets = Liabilities − Capital', 'Assets = Liabilities + Capital', 'Assets + Capital = 0', 'Profit = Sales'], 1, 'Assets = Liabilities + Capital.', 'Equation'),
              q('A delivery van owned by a business is a(n)…', ['Liability', 'Asset', 'Expense only', 'Capital withdrawal'], 1, 'Things a business owns are assets.', 'Accounts', 'easy'),
              q('Money the business owes to a supplier is a(n)…', ['Asset', 'Liability', 'Capital', 'Sale'], 1, 'Amounts owed are liabilities.', 'Accounts'),
              tf('The accounting equation must always balance.', true, 'That balance is the foundation of accounting.', 'Equation', ),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Recording transactions',
      summary: 'Double entry, source documents and the trial balance.',
      lessons: [
        V('acc4', 'Double-entry bookkeeping', 'cjO8qHM5Wjg', 'Accounting Stuff', 211, 'Why every transaction is recorded twice.', ['Every debit has a matching credit', 'Totals of debits and credits are equal', 'This keeps the equation in balance']),
        lesson('acc5', 'Source documents and books of prime entry', 'reading', 6, 'Where the numbers come from before they reach the ledger.', {
          content: {
            objectives: ['Name common source documents', 'Explain what a book of prime entry is', 'Trace a transaction from document to ledger'],
            reading: [
              {
                heading: 'Proof first',
                blocks: [
                  p('Accounting starts with evidence. A source document proves a transaction happened before it is recorded.'),
                  list(
                    'Invoice: a request for payment for goods sold on credit.',
                    'Receipt: proof that money was paid.',
                    'Credit note: issued when goods are returned.',
                  ),
                ],
              },
              {
                heading: 'From document to ledger',
                blocks: [
                  p('Source documents are first listed in books of prime entry (day books), such as the sales day book or the cash book. From there, totals are posted into the ledger accounts.'),
                  tip('The order is: document → book of prime entry → ledger → trial balance.'),
                ],
              },
            ],
            keyPoints: ['A source document proves a transaction', 'Books of prime entry list them first', 'Totals are then posted to the ledger'],
          },
        }),
        V('acc6', 'The trial balance', '3_PfoTzSCQE', 'Accounting Stuff', 456, 'A check that total debits equal total credits.', ['It lists every account balance', 'Total debits should equal total credits', 'If they don’t, there is an error to find']),
        lesson('acc7', 'Checkpoint: recording', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('In double entry, every debit has a matching…', ['tax', 'credit', 'invoice', 'profit'], 1, 'Debits and credits always match.', 'Double entry', 'easy'),
              q('A trial balance checks that…', ['sales are high', 'total debits equal total credits', 'the business is profitable', 'taxes are paid'], 1, 'It tests the arithmetic balance of the books.', 'Trial balance'),
              q('An invoice is a source document for a…', ['cash purchase of a building', 'credit sale of goods', 'pay rise', 'holiday'], 1, 'Invoices record credit sales/purchases.', 'Documents'),
              tf('Source documents are recorded in books of prime entry before the ledger.', true, 'Document → day book → ledger.', 'Documents'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Financial statements',
      summary: 'The income statement and the balance sheet.',
      lessons: [
        V('acc8', 'The income statement', '0--AvwZabIQ', 'Accounting Stuff', 309, 'How a business works out its profit or loss over a period.', ['Revenue − expenses = profit (or loss)', 'It covers a period of time', 'Also called the profit and loss account']),
        V('acc9', 'The balance sheet', 'CMv1zlZhb4Q', 'Accounting Stuff', 419, 'A snapshot of what a business owns and owes.', ['It shows assets, liabilities and capital', 'It is a snapshot at one date', 'It reflects the accounting equation']),
        lesson('acc10', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('Profit is worked out as…', ['Revenue + expenses', 'Revenue − expenses', 'Assets − cash', 'Capital × 2'], 1, 'Profit = revenue − expenses.', 'Income statement', 'easy'),
              q('The balance sheet is best described as…', ['A film over a period', 'A snapshot at one date', 'A to-do list', 'A sales advert'], 1, 'It shows the position at a point in time.', 'Balance sheet'),
              q('The income statement covers…', ['a single moment', 'a period of time', 'only the future', 'nothing'], 1, 'It reports over a period, e.g. a year.', 'Income statement'),
              tf('A balance sheet reflects the accounting equation.', true, 'Assets = liabilities + capital appears on it.', 'Balance sheet'),
              q('If total debits do not equal total credits, you have…', ['a profit', 'an error to find', 'more assets', 'a tax refund'], 1, 'The trial balance has failed; find the error.', 'Trial balance', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Entrepreneurship 101 ──────────────────────────────────────────────────────

const ENTREPRENEURSHIP: Course = {
  id: 'entrepreneurship-101',
  title: 'Entrepreneurship 101',
  subtitle: 'Turn an idea into a business that works',
  subjectId: 'entrepreneurship',
  level: 'Beginner',
  instructorId: 'amaka',
  emoji: '🚀',
  colors: ['#C2410C', '#FF7A93'],
  rating: 4.8,
  ratingCount: 690,
  learners: 7800,
  description:
    'Got an idea? Learn what entrepreneurs really do, how to turn an idea into a plan, find and understand your customers, market with the 4 Ps, fund your business and work out when it starts to make money.',
  outcomes: [
    'Explain the role and risks of entrepreneurship',
    'Turn an idea into a simple business plan',
    'Carry out basic market research',
    'Apply the marketing mix (the 4 Ps)',
    'Compare sources of finance and find the break-even point',
  ],
  requirements: ['An idea, or the curiosity to find one'],
  tags: ['Entrepreneurship', 'Business', 'Marketing', 'Finance'],
  featured: true,
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'The entrepreneur',
      summary: 'What entrepreneurs do, and from idea to plan.',
      lessons: [
        V('ent1', 'The role of enterprise and entrepreneurs', '1zk_uSuLt_8', 'Two Teachers', 781, 'What entrepreneurs do, the risks they take and the value they create.', ['Entrepreneurs spot opportunities and take risks', 'They combine resources to create value', 'Reward comes with the risk of loss']),
        V('ent2', 'From idea to business', 'iywvlUk2Wfg', 'CrashCourse', 741, 'How to develop a raw idea into something a customer will pay for.', ['A good idea solves a real problem', 'Test the idea before you build it big', 'A plan turns an idea into action']),
        lesson('ent3', 'Checkpoint: the entrepreneur', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('An entrepreneur is someone who…', ['avoids all risk', 'spots an opportunity and takes a risk to pursue it', 'only works for a salary', 'never plans'], 1, 'Entrepreneurs take calculated risks on opportunities.', 'Enterprise', 'easy'),
              q('A strong business idea usually…', ['copies everything exactly', 'solves a real problem for customers', 'ignores customers', 'avoids testing'], 1, 'Solving a real need is the heart of a good idea.', 'Ideas'),
              tf('With the chance of reward comes the risk of loss.', true, 'Risk and reward go together in business.', 'Enterprise'),
              q('Before building big, a smart founder will…', ['spend all their money', 'test the idea in a small way', 'ignore feedback', 'hide the product'], 1, 'Testing reduces risk.', 'Ideas', 'easy'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Finding customers',
      summary: 'Market research and the marketing mix.',
      lessons: [
        V('ent4', 'Market research', 'NSavcu-cIs0', 'Two Teachers', 575, 'How to find out what customers actually want.', ['Market research reduces guesswork', 'Primary research is new data you gather', 'Secondary research uses existing data']),
        V('ent5', 'The marketing mix: the 4 Ps', 'M8nC4dgKB9g', 'Two Teachers', 472, 'Product, price, place and promotion, working together.', ['Product: what you sell', 'Price: what you charge', 'Place and promotion: where and how you reach buyers']),
        lesson('ent6', 'Checkpoint: customers', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('The 4 Ps of the marketing mix are…', ['Product, Price, Place, Promotion', 'People, Profit, Price, Plan', 'Product, Profit, Place, People', 'Price, Plan, Pay, Push'], 0, 'Product, Price, Place and Promotion.', 'Marketing mix'),
              q('Carrying out a survey of customers is an example of…', ['secondary research', 'primary research', 'accounting', 'production'], 1, 'Primary research is data you gather yourself.', 'Market research'),
              q('Using a government report you found is…', ['primary research', 'secondary research', 'a product', 'a price'], 1, 'Secondary research uses existing data.', 'Market research', 'easy'),
              tf('Market research helps reduce guesswork before you launch.', true, 'It tells you what customers want.', 'Market research'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Money and growth',
      summary: 'Funding your business and breaking even.',
      lessons: [
        V('ent7', 'Sources of finance', 'DAZi6XcTZzE', 'Two Teachers', 1032, 'Where the money to start and grow a business comes from.', ['Internal finance comes from within (savings, retained profit)', 'External finance comes from outside (loans, investors)', 'Each source has a cost and a trade-off']),
        V('ent8', 'Costs and break-even', '7RocdGhTd6Q', 'Two Teachers', 542, 'When a business stops losing money and starts making it.', ['Fixed costs stay the same; variable costs change with output', 'Break-even is where total revenue = total costs', 'Beyond break-even, you make a profit']),
        lesson('ent9', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('Retained profit is an example of ___ finance.', ['external', 'internal', 'illegal', 'foreign'], 1, 'It comes from within the business.', 'Finance'),
              q('A bank loan is an example of ___ finance.', ['internal', 'external', 'free', 'retained'], 1, 'It comes from outside the business.', 'Finance', 'easy'),
              q('Break-even is the point where…', ['revenue is zero', 'total revenue equals total costs', 'costs are zero', 'profit is highest'], 1, 'At break-even, revenue exactly covers costs.', 'Break-even'),
              q('A cost that stays the same whatever the output is a…', ['variable cost', 'fixed cost', 'profit', 'tax refund'], 1, 'Rent is a classic fixed cost.', 'Costs'),
              tf('Selling beyond the break-even point produces a profit.', true, 'Once costs are covered, extra sales add profit.', 'Break-even', ),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Web Development Foundations ───────────────────────────────────────────────

const WEB_DEV: Course = {
  id: 'web-dev-foundations',
  title: 'Web Development Foundations',
  subtitle: 'Build web pages with HTML, CSS and JavaScript',
  subjectId: 'web-dev',
  level: 'Beginner',
  instructorId: 'tobi',
  emoji: '🌐',
  colors: ['#0B5FA5', '#36C5F0'],
  rating: 4.8,
  ratingCount: 1340,
  learners: 16200,
  description:
    'Every website is built from three languages. Learn HTML to structure a page, CSS to style it, and JavaScript to make it do things, then put them together into pages you build yourself.',
  outcomes: [
    'Explain how HTML, CSS and JavaScript work together',
    'Structure a page with HTML tags',
    'Style and lay out a page with CSS',
    'Use variables, functions and loops in JavaScript',
    'Build a simple web page from scratch',
  ],
  requirements: ['A computer with a web browser', 'No coding experience needed'],
  tags: ['Web development', 'HTML', 'CSS', 'JavaScript', 'Coding'],
  featured: true,
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'HTML: the structure',
      summary: 'The language that gives a page its content and shape.',
      lessons: [
        V('web1', 'How the web works: HTML, CSS and JavaScript', 'k3hW_A7I_ds', 'Computer Science Lessons', 122, 'The three languages of the web, and what each one does.', ['HTML = structure, CSS = style, JavaScript = behaviour', 'Browsers turn these into the pages you see', 'They work together on every website']),
        V('web2', 'HTML tags and elements', 'Gy5P0-CY6Bo', 'Computer Science Lessons', 461, 'How tags mark up headings, paragraphs, links and images.', ['Tags come in pairs: <p> … </p>', 'Elements structure the content of a page', 'Headings, paragraphs, links and images each have tags']),
        V('web3', 'Build a simple website with HTML', 'PlxWf493en4', 'freeCodeCamp.org', 2004, 'Follow along to build your first real web page with HTML.', ['A page starts with a basic HTML skeleton', 'Content goes inside the body', 'You can open your page in any browser']),
        lesson('web4', 'Checkpoint: HTML', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('HTML is used for a page’s…', ['colours', 'structure and content', 'speed', 'password'], 1, 'HTML provides structure and content.', 'HTML', 'easy'),
              q('Which is a valid HTML tag for a paragraph?', ['<para>', '<p>', '<text>', '<pg>'], 1, 'The <p> tag marks a paragraph.', 'HTML'),
              q('Most HTML tags come in…', ['threes', 'opening and closing pairs', 'single letters', 'numbers'], 1, 'Like <h1> … </h1>.', 'HTML'),
              tf('HTML, CSS and JavaScript work together to build web pages.', true, 'Structure, style and behaviour.', 'Web'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'CSS: the style',
      summary: 'Making pages look good and lay out well.',
      lessons: [
        V('web5', 'Styling a page with CSS', 'tKClafJa_ZA', 'Computer Science Lessons', 678, 'How CSS changes colours, fonts, spacing and more.', ['CSS controls how a page looks', 'A rule targets a selector and sets properties', 'Colour, font and spacing are all CSS']),
        V('web6', 'Layouts with CSS Flexbox', 'tXIhdp5R7sc', 'freeCodeCamp.org', 2153, 'Arrange elements in rows and columns with Flexbox.', ['Flexbox lays elements out in rows or columns', 'It makes responsive layouts easier', 'Items can grow, shrink and align']),
        lesson('web7', 'Checkpoint: CSS', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('CSS is mainly used to…', ['store data', 'style and lay out a page', 'send email', 'speed up the internet'], 1, 'CSS handles the look of a page.', 'CSS', 'easy'),
              q('A CSS rule applies properties to a…', ['selector', 'browser', 'server', 'file name'], 0, 'Selectors say which elements a rule targets.', 'CSS'),
              q('Flexbox helps you…', ['write HTML', 'arrange elements in rows or columns', 'back up files', 'encrypt data'], 1, 'Flexbox is a layout tool.', 'CSS'),
              tf('CSS can change colours, fonts and spacing.', true, 'These are common CSS properties.', 'CSS'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'JavaScript: the behaviour',
      summary: 'Making pages interactive with code.',
      lessons: [
        V('web8', 'Variables in JavaScript', 'le-URjBhevE', 'freeCodeCamp.org', 246, 'How to store and reuse values in your code.', ['Variables store values you can reuse', 'Use let and const to declare them', 'Values can be text, numbers or more']),
        V('web9', 'Functions in JavaScript', 'R8SjM4DKK80', 'freeCodeCamp.org', 438, 'Reusable blocks of code that do a job.', ['A function is a reusable block of code', 'It can take inputs (parameters)', 'It can return a result']),
        V('web10', 'Loops in JavaScript', '24Wpg6njlYI', 'freeCodeCamp.org', 397, 'Repeat actions without repeating yourself.', ['Loops repeat a block of code', 'A for loop runs a set number of times', 'Loops save you writing the same thing again and again']),
        lesson('web11', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('In JavaScript, a variable is used to…', ['style a page', 'store a value', 'print paper', 'open a browser'], 1, 'Variables hold values for reuse.', 'JavaScript', 'easy'),
              q('A function is…', ['a colour', 'a reusable block of code that does a job', 'an image', 'a web address'], 1, 'Functions package reusable logic.', 'JavaScript'),
              q('A for loop is used to…', ['style text', 'repeat code a set number of times', 'save a file', 'send email'], 1, 'Loops repeat actions.', 'JavaScript'),
              tf('JavaScript adds behaviour and interactivity to a page.', true, 'It is the behaviour layer of the web.', 'Web'),
              q('Which language structures the content of a page?', ['CSS', 'JavaScript', 'HTML', 'SQL'], 2, 'HTML provides structure.', 'Web', 'hard'),
            ],
          },
        }),
      ],
    },
  ],
};

// ─── Spreadsheets ──────────────────────────────────────────────────────────────

const SPREADSHEETS: Course = {
  id: 'spreadsheets-excel-sheets',
  title: 'Spreadsheets: Excel & Google Sheets',
  subtitle: 'Organise, calculate and analyse data like a pro',
  subjectId: 'spreadsheets',
  level: 'Beginner',
  instructorId: 'zainab',
  emoji: '📈',
  colors: ['#157347', '#34D399'],
  rating: 4.8,
  ratingCount: 1010,
  learners: 12800,
  description:
    'Spreadsheets are the most useful tool you can learn for school, work and money. Master the layout, write formulas and functions, make decisions with IF, and do it all in both Excel and Google Sheets.',
  outcomes: [
    'Find your way around cells, rows and columns',
    'Write formulas to calculate automatically',
    'Use key functions like SUM, COUNT, MAX and IF',
    'Work confidently in Google Sheets',
    'Summarise data with lookups and pivot tables',
  ],
  requirements: ['A computer with Excel or a free Google account'],
  tags: ['Spreadsheets', 'Excel', 'Google Sheets', 'Data'],
  updated: 'December 2026',
  modules: [
    {
      id: 'm1',
      title: 'Spreadsheet basics',
      summary: 'Finding your way around a spreadsheet.',
      lessons: [
        V('sht1', 'The anatomy of a spreadsheet', '8tHzppXayik', 'Technology for Teachers and Students', 724, 'Cells, rows, columns and how a spreadsheet is laid out.', ['Data lives in cells, named by column and row (e.g. B3)', 'Columns are letters, rows are numbers', 'Everything starts from the cell']),
        V('sht2', 'Excel for beginners', 'Ai0MV7twEBE', 'Kevin Stratvert', 493, 'A quick, hands-on tour of Excel for a complete beginner.', ['Type data straight into cells', 'A formula starts with =', 'You can format, sort and total your data']),
        lesson('sht3', 'Checkpoint: the basics', 'quiz', 5, 'Four questions on module 1.', {
          content: {
            quiz: [
              q('A single box in a spreadsheet is called a…', ['tab', 'cell', 'file', 'chart'], 1, 'Data is entered into cells.', 'Basics', 'easy'),
              q('Cell “C5” means…', ['column 5, row C', 'column C, row 5', 'the 5th sheet', 'a formula'], 1, 'Column letter first, then row number.', 'Basics'),
              q('Every formula in a spreadsheet starts with…', ['a letter', 'the = sign', 'a space', 'the word SUM'], 1, 'Formulas begin with =.', 'Formulas', 'easy'),
              tf('Columns are labelled with letters and rows with numbers.', true, 'A, B, C… across; 1, 2, 3… down.', 'Basics'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm2',
      title: 'Formulas and functions',
      summary: 'Making the spreadsheet do the work.',
      lessons: [
        V('sht4', 'Essential functions: SUM, COUNT, MAX and more', 'S0T3PHlhesY', 'Excel Junction', 1005, 'The handful of functions that do most of the work.', ['SUM adds a range of cells', 'COUNT counts how many have numbers', 'MAX and MIN find the largest and smallest']),
        V('sht5', 'The IF function', 'rHvwsYL9vhk', 'Kenji Explains', 676, 'Make your spreadsheet decide, with IF.', ['IF checks a condition and returns one of two results', 'Great for pass/fail, yes/no decisions', 'You can combine IF with other functions']),
        lesson('sht6', 'Checkpoint: functions', 'quiz', 5, 'Four questions on module 2.', {
          content: {
            quiz: [
              q('=SUM(A1:A10) will…', ['count the cells', 'add the values in A1 to A10', 'find the biggest', 'delete them'], 1, 'SUM adds a range.', 'Functions', 'easy'),
              q('To find the largest value in a range, use…', ['SUM', 'MAX', 'COUNT', 'IF'], 1, 'MAX returns the largest value.', 'Functions'),
              q('The IF function returns…', ['always the same answer', 'one of two results based on a condition', 'a chart', 'a new sheet'], 1, 'IF chooses between two outcomes.', 'Functions'),
              tf('COUNT tells you how many cells contain numbers.', true, 'COUNT counts numeric entries.', 'Functions'),
            ],
          },
        }),
      ],
    },
    {
      id: 'm3',
      title: 'Google Sheets',
      summary: 'The same skills, free and in your browser.',
      lessons: [
        V('sht7', 'Getting started with Google Sheets', 'uRQV0onUzvc', 'Teachings in Education', 861, 'How to use Google Sheets, the free spreadsheet in your browser.', ['Google Sheets works free in a browser', 'It shares the same formulas as Excel', 'Files save and share automatically']),
        V('sht8', 'Pivot tables and lookup functions', 'oFQ7nVBOqTw', 'Teachings in Education', 1002, 'Summarise and look up data with pivot tables and lookups.', ['Pivot tables summarise large tables fast', 'Lookups find a matching value in a table', 'These turn raw data into answers']),
        lesson('sht9', 'Final quiz', 'quiz', 6, 'Five questions across the course. Pass to finish.', {
          content: {
            quiz: [
              q('Google Sheets runs…', ['only on paper', 'free in a web browser', 'only offline', 'on a calculator'], 1, 'It is a free, browser-based spreadsheet.', 'Google Sheets', 'easy'),
              q('A pivot table is used to…', ['change colours', 'summarise large amounts of data quickly', 'delete a sheet', 'write HTML'], 1, 'Pivot tables summarise data.', 'Google Sheets'),
              q('The formulas in Google Sheets are…', ['completely different from Excel', 'largely the same as in Excel', 'not allowed', 'only for charts'], 1, 'Most functions carry across.', 'Google Sheets'),
              q('=MAX(B2:B9) returns the…', ['sum', 'largest value', 'count', 'average only'], 1, 'MAX gives the largest value.', 'Functions'),
              tf('A lookup function can find a matching value in a table.', true, 'Lookups search a table for a value.', 'Functions', ),
            ],
          },
        }),
      ],
    },
  ],
};

export const COURSES: Course[] = [
  BIOLOGY,
  MATHS,
  PYTHON,
  AI_LITERACY,
  CHEMISTRY,
  ENGLISH,
  PHYSICS,
  MONEY,
  GOVERNMENT,
  HISTORY,
  GEOGRAPHY,
  LITERATURE,
  FRENCH,
  STATISTICS,
  AGRICULTURE,
  ACCOUNTING,
  ENTREPRENEURSHIP,
  WEB_DEV,
  SPREADSHEETS,
];
