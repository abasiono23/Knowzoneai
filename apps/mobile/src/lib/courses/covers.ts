import type { ImageSourcePropType } from 'react-native';

import type { Course } from './types';

/**
 * Bundled cover photos, keyed by course id. require() needs static paths, so each course is listed here.
 * Sources and licences are recorded in assets/courses/CREDITS.md.
 */
const COVERS: Record<string, ImageSourcePropType> = {
  'bio-cells': require('../../../assets/courses/bio-cells.jpg'),
  'python-101': require('../../../assets/courses/python-101.jpg'),
  'waec-maths': require('../../../assets/courses/waec-maths.jpg'),
  'chem-foundations': require('../../../assets/courses/chem-foundations.jpg'),
  'ai-literacy': require('../../../assets/courses/ai-literacy.jpg'),
  'physics-core': require('../../../assets/courses/physics-core.jpg'),
  'money-smart': require('../../../assets/courses/money-smart.jpg'),
  'write-to-score': require('../../../assets/courses/write-to-score.jpg'),
};

/** The course's cover photo, or undefined when it has none (the card then falls back to gradient + emoji). */
export const courseCover = (course: Pick<Course, 'id' | 'cover'>): ImageSourcePropType | undefined =>
  course.cover ?? COVERS[course.id];
