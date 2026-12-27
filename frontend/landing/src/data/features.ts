import type { IconName } from '@/components/icons/registry';
import type { RoleId } from '@/lib/palette';

export interface Capability {
  readonly icon: IconName;
  readonly title: string;
  readonly body: string;
}

/** What the platform actually does - each tile is backed by a shipped feature. */
export const CAPABILITIES: readonly Capability[] = [
  {
    icon: 'googleclassroom',
    title: 'Classes & registers',
    body: 'Pupils, subjects, terms and sessions kept per class, per term — never in a parallel spreadsheet.',
  },
  {
    icon: 'googlesheets',
    title: 'Structured score entry',
    body: 'Continuous assessment, exam and total scores entered once by the class teacher, then locked for review.',
  },
  {
    icon: 'ilovepdf',
    title: 'Signed transcripts',
    body: 'Owner approval, signature and school stamp on every transcript, exported as PDF, SVG or print.',
  },
  {
    icon: 'whatsapp',
    title: 'Reaching the family',
    body: 'One-time SMS codes for sign-in and result lookups, so a parent can confirm a report in minutes.',
  },
  {
    icon: 'openstreetmap',
    title: 'A public school directory',
    body: 'Verified schools on an open map, each with its own public website, admissions page and fees.',
  },
  {
    icon: 'firebase',
    title: 'Secure, scoped sign-in',
    body: 'Phone and email sign-in where a teacher sees one class, an owner sees one school, and no more.',
  },
];

export interface WorkflowStep {
  readonly number: string;
  readonly role: RoleId;
  readonly title: string;
  readonly body: string;
}

/** The result flow, straight from how GOV actually works. */
export const WORKFLOW: readonly WorkflowStep[] = [
  {
    number: '01',
    role: 'teacher',
    title: 'The teacher enters the scores',
    body: 'The class teacher records continuous assessment and exam scores for the class they own, then submits the sheet for approval.',
  },
  {
    number: '02',
    role: 'owner',
    title: 'The owner approves and signs',
    body: 'The owner reviews each submission, corrects anything outstanding, and signs the result with their signature and school stamp.',
  },
  {
    number: '03',
    role: 'parent',
    title: 'The parent verifies and pays',
    body: 'Published results carry a code and a QR. A parent confirms the report is genuine, or pays through Paystack for access.',
  },
];

export interface TrustItem {
  readonly icon: IconName;
  readonly label: string;
  readonly detail: string;
}

/** The engineering story behind the product. */
export const TRUST_RAIL: readonly TrustItem[] = [
  {
    icon: 'sentry',
    label: 'Monitored',
    detail: 'API failures and exceptions are tracked, not guessed at.',
  },
  {
    icon: 'cloudflare',
    label: 'Edge secured',
    detail: 'WAF rules and rate limiting in front of every request.',
  },
  {
    icon: 'docker',
    label: 'Reproducible',
    detail: 'Containerised deploys with versioned infrastructure.',
  },
  {
    icon: 'typescript',
    label: 'Fully typed',
    detail: 'The same types from database document to screen.',
  },
];

export interface Stat {
  readonly value: number;
  readonly suffix: string;
  readonly label: string;
  readonly detail: string;
}

/** Headline numbers. Every one is a fact about the product, not a marketing claim. */
export const STATS: readonly Stat[] = [
  {
    value: 6,
    suffix: '',
    label: 'Roles on one platform',
    detail: 'Owner, teacher, bursar, student, parent and visitor each get their own view.',
  },
  {
    value: 3,
    suffix: '',
    label: 'Steps to a published result',
    detail: 'Enter, approve and sign, then verify with a code or a QR.',
  },
  {
    value: 1,
    suffix: '',
    label: 'Source of truth',
    detail: 'One record per school, kept separate from every other school on GOV.',
  },
];
