// Year in school and "Rats" (college caddies), as Leo described them (see PLAN.md):
// - A caddie's year in school is stored as their high school graduation year, so it never needs updating.
// - The summer right after high school graduation still counts as high school.
// - From the summer after their first year of college, a caddie is a Rat: still on the roster and still sent out
//   by the caddie master, but with no number, no rating cards, and no points.

/** The grades a caddie can pick, with how many years after the current school year ends they finish high school. */
export const GRADE_OPTIONS = [
  { label: "7th grade", yearsToGraduation: 5 },
  { label: "8th grade", yearsToGraduation: 4 },
  { label: "Freshman in high school", yearsToGraduation: 3 },
  { label: "Sophomore in high school", yearsToGraduation: 2 },
  { label: "Junior in high school", yearsToGraduation: 1 },
  { label: "Senior in high school", yearsToGraduation: 0 },
  { label: "Freshman in college", yearsToGraduation: -1 },
  { label: "Sophomore in college or later", yearsToGraduation: -2 },
] as const;

export type GradeLabel = (typeof GRADE_OPTIONS)[number]["label"];

// From June on, caddies pick the grade they're going into, so the school year counts as the next one.
const FIRST_MONTH_OF_NEXT_SCHOOL_YEAR = 5; // June (months count from 0)

/** The calendar year the current school year ends in: 2027 for the 2026-27 school year. */
function schoolYearEnd(now: Date): number {
  return now.getMonth() >= FIRST_MONTH_OF_NEXT_SCHOOL_YEAR ? now.getFullYear() + 1 : now.getFullYear();
}

/** Turns a grade picked today into the year that caddie graduates (or graduated) from high school. */
export function graduationYearFor(grade: GradeLabel, now: Date): number {
  const option = GRADE_OPTIONS.find((candidate) => candidate.label === grade)!;
  return schoolYearEnd(now) + option.yearsToGraduation;
}

/** The grade a caddie is in today, from their graduation year. Anyone past the list counts as the last option. */
export function gradeFor(graduationYear: number, now: Date): GradeLabel {
  const yearsToGraduation = graduationYear - schoolYearEnd(now);
  const option =
    GRADE_OPTIONS.find((candidate) => candidate.yearsToGraduation === yearsToGraduation) ??
    (yearsToGraduation > 0 ? GRADE_OPTIONS[0] : GRADE_OPTIONS[GRADE_OPTIONS.length - 1]);
  return option.label;
}

/** True if a caddie is a Rat in the summer of `summerYear`: they finished high school before that summer. */
export function isRatInSummer(graduationYear: number | undefined, summerYear: number): boolean {
  return graduationYear !== undefined && graduationYear < summerYear;
}

// After August the season is over, so "this summer" means next summer.
const LAST_MONTH_OF_SEASON = 7; // August

/** The summer that matters right now: this one through August, then next year's. */
export function upcomingSummer(now: Date): number {
  return now.getMonth() > LAST_MONTH_OF_SEASON ? now.getFullYear() + 1 : now.getFullYear();
}

/** True if the caddie is (or will be) a Rat in the coming summer. */
export function isRatNow(graduationYear: number | undefined, now: Date): boolean {
  return isRatInSummer(graduationYear, upcomingSummer(now));
}
