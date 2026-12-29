import { appLink } from '@/lib/paths';
﻿import type { RoleId } from '@/lib/palette';
import { asset } from '@/lib/paths';

export interface Testimonial {
  readonly role: RoleId;
  readonly quote: string;
  readonly name: string;
  readonly position: string;
  readonly school: string;
  readonly avatar: string;
  readonly avatarAlt: string;
  readonly credit: string;
}

/**
 * Sample quotes. These illustrate the three voices that matter most to a
 * school and are labelled as such on the page.
 */
export const TESTIMONIALS: readonly Testimonial[] = [
  {
    role: 'owner',
    quote:
      'Before GOV I was sending result screenshots on WhatsApp and losing them. Now every published result carries a code, and a parent can check it themselves without asking me.',
    name: 'Mrs. Adaeze Nwosu',
    position: 'Proprietor',
    school: 'Bright Horizon Academy, Lagos',
    avatar: asset('images/quote-owner.jpg'),
    avatarAlt: 'Portrait of a Nigerian school proprietor in a suit and headwrap',
    credit: 'Pexels contributor',
  },
  {
    role: 'teacher',
    quote:
      'I enter my scores once and submit. The owner signs them. I am not chasing anyone for a printed result slip, and I am not being asked to keep a second register.',
    name: 'Mr. Emeka Obi',
    position: 'Subject Teacher',
    school: 'Crownfield Secondary, Port Harcourt',
    avatar: asset('images/quote-teacher.jpg'),
    avatarAlt: 'Portrait of a Nigerian teacher in a blazer',
    credit: 'Pexels contributor',
  },
  {
    role: 'parent',
    quote:
      'I saw my son’s result on my phone in the evening. No queue at the school office, no missed notice, and the report showed the school seal and the class position.',
    name: 'Mrs. Fatima Bello',
    position: 'Parent',
    school: 'Bright Horizon Academy, Lagos',
    avatar: asset('images/quote-parent.jpg'),
    avatarAlt: 'Portrait of a Nigerian mother with her children',
    credit: 'Donviour Photography / Pexels',
  },
];

export interface NavLink {
  readonly label: string;
  readonly href: string;
}

export const NAV_LINKS: readonly NavLink[] = [
  { label: 'Platform', href: '#platform' },
  { label: 'Roles', href: '#roles' },
  { label: 'Workflow', href: '#workflow' },
  { label: 'Product', href: '#product' },
  { label: 'Contact', href: '#contact' },
  { label: 'Check student result', href: appLink('portal') },
];

export interface GalleryItem {
  readonly src: string;
  readonly alt: string;
  readonly caption: string;
  readonly credit: string;
}

export const GALLERY: readonly GalleryItem[] = [
  {
    src: asset('images/gallery-1.jpg'),
    alt: 'A teacher in a hijab explaining a diagram on a whiteboard in a Lagos classroom',
    caption: 'Teaching',
    credit: 'The Oluseyi / Pexels',
  },
  {
    src: asset('images/gallery-2.jpg'),
    alt: 'Students in uniform working together around a desk in a classroom',
    caption: 'Learning together',
    credit: 'Tosin Olowoleni / Pexels',
  },
  {
    src: asset('images/gallery-3.jpg'),
    alt: 'An instructor leading a training session with uniformed students',
    caption: 'Classrooms',
    credit: 'ARISTIDE OUEDRAOGO / Pexels',
  },
  {
    src: asset('images/gallery-4.jpg'),
    alt: 'High school girls in uniform moving through a classroom corridor',
    caption: 'Students',
    credit: 'Tosin Olowoleni / Pexels',
  },
  {
    src: asset('images/gallery-5.jpg'),
    alt: 'A mother walking with her children on a street',
    caption: 'Families',
    credit: 'Donviour Photography / Pexels',
  },
  {
    src: asset('images/gallery-6.jpg'),
    alt: 'Students concentrating on their studies in a classroom',
    caption: 'Results',
    credit: 'Tosin Olowoleni / Pexels',
  },
];

export interface SocialLink {
  readonly icon: 'facebook' | 'instagram' | 'x' | 'youtube' | 'whatsapp' | 'telegram';
  readonly label: string;
  readonly href: string;
}

export const SOCIALS: readonly SocialLink[] = [
  { icon: 'facebook', label: 'Facebook', href: 'https://facebook.com/' },
  { icon: 'instagram', label: 'Instagram', href: 'https://instagram.com/' },
  { icon: 'x', label: 'X', href: 'https://x.com/' },
  { icon: 'youtube', label: 'YouTube', href: 'https://youtube.com/' },
  { icon: 'whatsapp', label: 'WhatsApp', href: 'https://wa.me/2347030991845' },
  { icon: 'telegram', label: 'Telegram', href: 'https://t.me/' },
];

export interface FooterColumn {
  readonly heading: string;
  readonly links: readonly NavLink[];
}

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: 'Platform',
    links: [
      { label: 'Overview', href: '#platform' },
      { label: 'Capabilities', href: '#capabilities' },
      { label: 'Product tour', href: '#product' },
      { label: 'Security', href: '#security' },
    ],
  },
  {
    heading: 'For your school',
    links: [
      { label: 'School owners', href: '#roles' },
      { label: 'Teachers', href: '#roles' },
      { label: 'Bursars', href: '#roles' },
      { label: 'Public website', href: '#product' },
    ],
  },
  {
    heading: 'For families',
    links: [
      { label: 'Students', href: '#roles' },
      { label: 'Parents & guardians', href: '#roles' },
      { label: 'Result checker', href: '#roles' },
      { label: 'School directory', href: '#capabilities' },
    ],
  },
];

/** Photography credits, collected for the footer note. */
export const PHOTO_CREDITS: readonly string[] = [
  'Tosin Olowoleni',
  'The Oluseyi',
  'Ifeyinka Adeyemo',
  'Chidi Young',
  'Matazu multimedia',
  'Donviour Photography',
  'ARISTIDE OUEDRAOGO',
  'Monstera Production',
  'Pexels contributors',
];
