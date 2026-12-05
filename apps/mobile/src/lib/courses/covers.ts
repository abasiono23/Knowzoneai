import type { ImageSourcePropType } from 'react-native';

import type { Course } from './types';

const mathematics = require('../../../assets/courses/mathematics.jpg');
const english = require('../../../assets/courses/english.jpg');
const economics = require('../../../assets/courses/economics.jpg');

/**
 * Bundled cover photos, keyed by subject id, so built-in courses, courses from the server and future ones
 * all get a cover whatever their own id is. require() needs static paths, so each subject is listed here.
 * Sources and licences are recorded in assets/courses/CREDITS.md.
 */
const COVERS: Record<string, ImageSourcePropType> = {
  biology: require('../../../assets/courses/biology.jpg'),
  chemistry: require('../../../assets/courses/chemistry.jpg'),
  physics: require('../../../assets/courses/physics.jpg'),
  mathematics,
  statistics: mathematics,
  economics,
  accounting: economics,
  'computer-science': require('../../../assets/courses/computer-science.jpg'),
  english,
  writing: english,
  literature: english,
  'ai-literacy': require('../../../assets/courses/ai-literacy.jpg'),
  entrepreneurship: require('../../../assets/courses/entrepreneurship.jpg'),
  government: require('../../../assets/courses/government.jpg'),
  history: require('../../../assets/courses/history.jpg'),
  sociology: require('../../../assets/courses/sociology.jpg'),
  psychology: require('../../../assets/courses/psychology.jpg'),
  microbiology: require('../../../assets/courses/microbiology.jpg'),
  astronomy: require('../../../assets/courses/astronomy.jpg'),
  anatomy: require('../../../assets/courses/anatomy.jpg'),
  management: require('../../../assets/courses/management.jpg'),
  marketing: require('../../../assets/courses/marketing.jpg'),
};

/** The course's cover photo, or undefined when its subject has none (the card then falls back to gradient + emoji). */
export const courseCover = (course: Pick<Course, 'subjectId' | 'cover'>): ImageSourcePropType | undefined =>
  course.cover ?? COVERS[course.subjectId];
