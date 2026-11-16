import type { CourseProfile } from '../course/profile';

/**
 * A course that arrived from another app ("Open with" / Share) and is waiting to become a new plan.
 * Plain module state (not React state) so it survives the redirect through the welcome screen.
 */
let pending: CourseProfile | null = null;

export const setPendingCourse = (c: CourseProfile | null) => {
  pending = c;
};
export const peekPendingCourse = () => pending;
export const clearPendingCourse = () => {
  pending = null;
};
