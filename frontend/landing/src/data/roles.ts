import type { RoleId } from '@/lib/palette';
import { asset } from '@/lib/paths';

/**
 * The six people a school platform has to serve.
 *
 * Every role owns exactly one palette shade (see `ROLE_SHADES`), assigned in
 * palette order: owner, teacher, bursar, student, parent, visitor. A role's
 * shade is used on that role's own surfaces only.
 */
export interface Role {
  readonly id: RoleId;
  /** Display name of the role. */
  readonly name: string;
  /** Small label above the name. */
  readonly kicker: string;
  /** One-line promise of the role's workspace. */
  readonly tagline: string;
  /** Where the role stands in the result flow. */
  readonly stage: string;
  /** Portrait of a real person who holds this role in a Nigerian school. */
  readonly portrait: string;
  readonly portraitAlt: string;
  readonly portraitCredit: string;
  /** What this role can actually do inside GOV. */
  readonly capabilities: readonly string[];
}

export const ROLES: readonly Role[] = [
  {
    id: 'owner',
    name: 'School Owner',
    kicker: 'The proprietor',
    tagline: 'The school, verified and in control.',
    stage: 'Approves and signs',
    portrait: asset('images/role-owner.jpg'),
    portraitAlt: 'Portrait of a Nigerian school proprietor in a dark suit',
    portraitCredit: 'Ifeyinka Adeyemo / Pexels',
    capabilities: [
      'Register classes, teachers and pupils',
      'Approve and sign every result',
      'Publish the public school website',
      'Verify CAC documents and school identity',
    ],
  },
  {
    id: 'teacher',
    name: 'Teacher',
    kicker: 'The class teacher',
    tagline: 'Enter scores once. Submit them cleanly.',
    stage: 'Enters and submits',
    portrait: asset('images/role-teacher.jpg'),
    portraitAlt: 'Portrait of a Nigerian teacher beside a classroom whiteboard',
    portraitCredit: 'The Oluseyi / Pexels',
    capabilities: [
      'Sees only the class assigned to them',
      'Records CA, exam and total scores',
      'Adds teacher comments and attendance',
      'Submits the sheet for owner approval',
    ],
  },
  {
    id: 'bursar',
    name: 'Bursar',
    kicker: 'The accounts desk',
    tagline: 'Fees, receipts and a ledger that balances.',
    stage: 'Records and receipts',
    portrait: asset('images/role-bursar.jpg'),
    portraitAlt: 'Portrait of a Nigerian bursar seated at an office desk',
    portraitCredit: 'Pexels contributor',
    capabilities: [
      'Records school fee payments',
      'Issues receipts to parents',
      'Tracks reminders and payment promises',
      'Keeps every student balance in view',
    ],
  },
  {
    id: 'student',
    name: 'Student',
    kicker: 'The pupil',
    tagline: 'Your own record, on your own phone.',
    stage: 'Reads published reports',
    portrait: asset('images/role-student.jpg'),
    portraitAlt: 'Portrait of a smiling Nigerian schoolboy in uniform',
    portraitCredit: 'Chidi Young / Pexels',
    capabilities: [
      'Signs in with name and guardian phone',
      'Opens every published report',
      'Sees class position and average',
      'Tracks days present and promotions',
    ],
  },
  {
    id: 'parent',
    name: 'Parent / Guardian',
    kicker: 'The family',
    tagline: 'One code. Every answer.',
    stage: 'Verifies and pays',
    portrait: asset('images/role-parent.jpg'),
    portraitAlt: 'Portrait of a Nigerian mother in traditional dress holding her baby',
    portraitCredit: 'Matazu multimedia / Pexels',
    capabilities: [
      'Looks up a result with the phone on file',
      'Confirms a report is genuinely published',
      'Pays securely through Paystack',
      'Reads notices about results and fees',
    ],
  },
  {
    id: 'visitor',
    name: 'Visitor',
    kicker: 'The public',
    tagline: 'Find the school. See the proof.',
    stage: 'Browses and checks',
    portrait: asset('images/role-visitor.jpg'),
    portraitAlt: 'Portrait of a Nigerian man in a white blazer',
    portraitCredit: 'Monstera Production / Pexels',
    capabilities: [
      'Browses verified schools on the map',
      "Opens a school's public website",
      'Checks a result code without an account',
      'Reads fees, admissions and events',
    ],
  },
];
