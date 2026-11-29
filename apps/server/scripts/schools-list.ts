/**
 * The open and distance-learning universities in the Knowzone directory (see scripts/schools-build.ts).
 * `id` is `<short>-<country code>` in lower case and never changes once published. `catalogueUrl` is the
 * public page a learner would open to see the university's programmes or courses.
 */
export type SchoolInfo = {
  id: string;
  name: string;
  short: string;
  country: string;
  countryCode: string;
  website: string;
  catalogueUrl: string;
  /** Whether a course is one a first-year student takes (decides which notes are written first). */
  firstYear?: (course: { code: string; level?: number }) => boolean;
};

const s = (id: string, name: string, short: string, country: string, website: string, catalogueUrl = website, firstYear?: SchoolInfo['firstYear']): SchoolInfo => ({
  id,
  name,
  short,
  country,
  countryCode: id.slice(-2).toUpperCase(),
  website,
  catalogueUrl,
  ...(firstYear && { firstYear }),
});

export const SCHOOLS: SchoolInfo[] = [
  // Africa
  s('noun-ng', 'National Open University of Nigeria', 'NOUN', 'Nigeria', 'https://nou.edu.ng', 'https://nou.edu.ng/e-courseware/', (c) => (c.level ?? 999) <= 100),
  s('unisa-za', 'University of South Africa', 'UNISA', 'South Africa', 'https://www.unisa.ac.za', 'https://www.unisa.ac.za/sites/corporate/default/Register-to-study-through-Unisa/Subjects-&-modules/All-subjects'),
  s('out-tz', 'The Open University of Tanzania', 'OUT', 'Tanzania', 'https://www.out.ac.tz', 'https://www.out.ac.tz'),
  s('zou-zw', 'Zimbabwe Open University', 'ZOU', 'Zimbabwe', 'https://www.zou.ac.zw', 'https://www.zou.ac.zw'),
  s('ouk-ke', 'Open University of Kenya', 'OUK', 'Kenya', 'https://ouk.ac.ke', 'https://ouk.ac.ke'),
  s('bou-bw', 'Botswana Open University', 'BOU', 'Botswana', 'https://www.bou.ac.bw', 'https://www.bou.ac.bw'),
  s('oum-mu', 'Open University of Mauritius', 'OUM', 'Mauritius', 'https://open.ac.mu', 'https://open.ac.mu'),
  s('zaou-zm', 'Zambian Open University', 'ZAOU', 'Zambia', 'https://zaou.ac.zm'),
  s('ous-sd', 'Open University of Sudan', 'OUS', 'Sudan', 'https://ous.edu.sd'),
  s('uvt-tn', 'Université Virtuelle de Tunis', 'UVT', 'Tunisia', 'https://www.uvt.rnu.tn'),
  s('unchk-sn', 'Université Numérique Cheikh Hamidou Kane', 'UNCHK', 'Senegal', 'https://www.unchk.sn'),
  s('uvci-ci', "Université Virtuelle de Côte d'Ivoire", 'UVCI', "Côte d'Ivoire", 'https://uvci.online'),
  // Europe
  s('ou-gb', 'The Open University', 'OU', 'United Kingdom', 'https://www.open.ac.uk', 'https://www.open.ac.uk/courses'),
  s('fernuni-de', 'FernUniversität in Hagen', 'FernUni', 'Germany', 'https://www.fernuni-hagen.de', 'https://www.fernuni-hagen.de/studium/studienangebot/'),
  s('uned-es', 'Universidad Nacional de Educación a Distancia', 'UNED', 'Spain', 'https://www.uned.es', 'https://www.uned.es/universidad/inicio/estudios.html'),
  s('uoc-es', 'Universitat Oberta de Catalunya', 'UOC', 'Spain', 'https://www.uoc.edu', 'https://www.uoc.edu/en/studies'),
  s('uab-pt', 'Universidade Aberta', 'UAb', 'Portugal', 'https://portal.uab.pt', 'https://guiadoscursos.uab.pt'),
  s('ou-nl', 'Open Universiteit', 'OU', 'Netherlands', 'https://www.ou.nl', 'https://www.ou.nl/opleidingen'),
  s('eap-gr', 'Hellenic Open University', 'EAP', 'Greece', 'https://www.eap.gr', 'https://www.eap.gr/en/programmes/'),
  s('ouc-cy', 'Open University of Cyprus', 'OUC', 'Cyprus', 'https://www.ouc.ac.cy', 'https://www.ouc.ac.cy/index.php/en/studies'),
  s('anadolu-tr', 'Anadolu University (Open Education System)', 'Anadolu', 'Türkiye', 'https://www.anadolu.edu.tr', 'https://www.anadolu.edu.tr/acikogretim'),
  s('uninettuno-it', 'Università Telematica Internazionale UNINETTUNO', 'UNINETTUNO', 'Italy', 'https://www.uninettunouniversity.net'),
  s('unidistance-ch', 'UniDistance Suisse', 'UniDistance', 'Switzerland', 'https://unidistance.ch'),
  // Asia and the Middle East
  s('ignou-in', 'Indira Gandhi National Open University', 'IGNOU', 'India', 'https://www.ignou.ac.in', 'https://www.ignou.ac.in/pages/8'),
  s('braou-in', 'Dr. B.R. Ambedkar Open University', 'BRAOU', 'India', 'https://www.braou.ac.in'),
  s('ycmou-in', 'Yashwantrao Chavan Maharashtra Open University', 'YCMOU', 'India', 'https://ycmou.ac.in'),
  s('aiou-pk', 'Allama Iqbal Open University', 'AIOU', 'Pakistan', 'https://www.aiou.edu.pk', 'https://www.aiou.edu.pk'),
  s('vu-pk', 'Virtual University of Pakistan', 'VU', 'Pakistan', 'https://www.vu.edu.pk', 'https://www.vu.edu.pk/Courses/CoursesHome.aspx'),
  s('ousl-lk', 'The Open University of Sri Lanka', 'OUSL', 'Sri Lanka', 'https://ou.ac.lk', 'https://ou.ac.lk'),
  s('bou-bd', 'Bangladesh Open University', 'BOU', 'Bangladesh', 'https://www.bou.ac.bd'),
  s('nou-np', 'Nepal Open University', 'NOU', 'Nepal', 'https://nou.edu.np'),
  s('ut-id', 'Universitas Terbuka', 'UT', 'Indonesia', 'https://www.ut.ac.id', 'https://www.ut.ac.id/katalog/'),
  s('oum-my', 'Open University Malaysia', 'OUM', 'Malaysia', 'https://www.oum.edu.my', 'https://www.oum.edu.my/programmes/'),
  s('wou-my', 'Wawasan Open University', 'WOU', 'Malaysia', 'https://www.wou.edu.my', 'https://www.wou.edu.my/programmes/'),
  s('stou-th', 'Sukhothai Thammathirat Open University', 'STOU', 'Thailand', 'https://www.stou.ac.th'),
  s('upou-ph', 'University of the Philippines Open University', 'UPOU', 'Philippines', 'https://www.upou.edu.ph', 'https://www.upou.edu.ph/academics/'),
  s('hou-vn', 'Hanoi Open University', 'HOU', 'Vietnam', 'https://hou.edu.vn'),
  s('knou-kr', 'Korea National Open University', 'KNOU', 'South Korea', 'https://www.knou.ac.kr'),
  s('ouj-jp', 'The Open University of Japan', 'OUJ', 'Japan', 'https://www.ouj.ac.jp', 'https://www.ouj.ac.jp/kamoku/'),
  s('ouc-cn', 'The Open University of China', 'OUC', 'China', 'https://www.ouchn.edu.cn'),
  s('nou-tw', 'National Open University', 'NOU', 'Taiwan', 'https://www.nou.edu.tw'),
  s('hkmu-hk', 'Hong Kong Metropolitan University', 'HKMU', 'Hong Kong', 'https://www.hkmu.edu.hk', 'https://www.hkmu.edu.hk/programmes/'),
  s('oui-il', 'The Open University of Israel', 'OUI', 'Israel', 'https://www.openu.ac.il', 'https://www.openu.ac.il/en/academicstudies/'),
  s('aou-kw', 'Arab Open University', 'AOU', 'Kuwait', 'https://www.arabou.edu.kw'),
  s('pnu-ir', 'Payame Noor University', 'PNU', 'Iran', 'https://www.pnu.ac.ir'),
  // The Americas and Oceania
  s('au-ca', 'Athabasca University', 'AU', 'Canada', 'https://www.athabascau.ca', 'https://www.athabascau.ca/course/index.html'),
  s('teluq-ca', 'Université TÉLUQ', 'TÉLUQ', 'Canada', 'https://www.teluq.ca', 'https://www.teluq.ca/site/etudes/offre/'),
  s('uopeople-us', 'University of the People', 'UoPeople', 'United States', 'https://www.uopeople.edu', 'https://catalog.uopeople.edu'),
  s('uwi-jm', 'The University of the West Indies Global Campus', 'UWI Global', 'Jamaica', 'https://global.uwi.edu', 'https://global.uwi.edu/programmes'),
  s('unad-co', 'Universidad Nacional Abierta y a Distancia', 'UNAD', 'Colombia', 'https://www.unad.edu.co'),
  s('uned-cr', 'Universidad Estatal a Distancia', 'UNED', 'Costa Rica', 'https://www.uned.ac.cr'),
  s('unadm-mx', 'Universidad Abierta y a Distancia de México', 'UnADM', 'Mexico', 'https://www.unadmexico.mx'),
  s('una-ve', 'Universidad Nacional Abierta', 'UNA', 'Venezuela', 'https://una.edu.ve'),
  s('oua-au', 'Open Universities Australia', 'OUA', 'Australia', 'https://www.open.edu.au', 'https://www.open.edu.au/explore'),
  s('op-nz', 'Open Polytechnic of New Zealand', 'Open Polytechnic', 'New Zealand', 'https://www.openpolytechnic.ac.nz', 'https://www.openpolytechnic.ac.nz/qualifications-and-courses/'),
];
