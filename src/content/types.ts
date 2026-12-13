export type MediaKind = "image" | "video";

export interface VideoSource {
  src: string;
  type: string;
}

export interface MediaItem {
  id: string;
  kind: MediaKind;
  url: string;
  posterUrl?: string;
  alt: string;
  width: number;
  height: number;
  credit?: string;
  creditUrl?: string;
  isStock: boolean;
  caption?: string;
  video?: VideoSource;
}

export interface NavItem {
  title: string;
  description: string;
  href: string;
  icon: string;
}

export interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

export interface FooterLinkItem {
  id: string;
  label: string;
  href: string;
  enabled?: boolean;
}

export type FooterBadgeIcon =
  | "GraduationCap"
  | "Award"
  | "BookOpen"
  | "ShieldCheck"
  | "Sparkles";

export interface FooterDesignConfig {
  bgColor: string;
  illustrationBgColor: string;
  textColor: string;
  secondaryTextColor: string;
  socialBgColor: string;
  socialFgColor: string;
  buttonBgColor: string;
  buttonTextColor: string;
  borderColor: string;
  typography: "default" | "sans" | "serif";
  spacing: "compact" | "default" | "spacious";
  alignment: "default" | "centered";
}

export type FooterWordmarkFont = "besley" | "fraunces" | "manrope";

export interface FooterConfig {
  footerHomeVisible?: boolean;
  footerPublicPagesVisible?: boolean;
  illustrationUrl?: string;
  illustrationVisible?: boolean;
  illustrationWidthPx?: number;
  illustrationHeightPx?: number;
  illustrationAlign?: "left" | "center" | "right";
  wordmarkVisible?: boolean;
  wordmarkText?: string;
  wordmarkFontFamily?: FooterWordmarkFont;
  wordmarkFontSizePx?: number;
  wordmarkMaxWidthPx?: number;
  wordmarkFontSizeScale?: number;
  wordmarkFontWeight?: 700 | 800 | 900;
  wordmarkLetterSpacingEm?: number;
  wordmarkAlign?: "left" | "center" | "right";
  wordmarkDesktopSizePx?: number;
  wordmarkTabletSizePx?: number;
  wordmarkMobileSizePx?: number;
  admissionsHeadingVisible?: boolean;
  admissionsTextVisible?: boolean;
  admissionsCtaVisible?: boolean;
  socialVisible?: boolean;
  socialHeading?: string;
  copyrightVisible?: boolean;
  copyrightAutoYear?: boolean;
  copyrightYear?: string;
  badgeVisible?: boolean;
  badgeIcon?: FooterBadgeIcon;
  design?: FooterDesignConfig;
}

export interface FooterColumn {
  id: string;
  title: string;
  links: FooterLinkItem[];
}

export interface SocialLink {
  platform: string;
  url: string;
  label: string;
  enabled?: boolean;
}

export interface SiteFeatureFlags {
  showPricing: boolean;
  showSampleReviews: boolean;
}

export interface OpeningHourRow {
  id: string;
  dayLabel: string;
  hours: string;
  note?: string;
  closed: boolean;
}

export interface OpeningHoursConfig {
  enabled: boolean;
  heading: string;
  timezone: string;
  note: string;
  items: OpeningHourRow[];
}

export interface DesignTokensConfig {
  limestoneLight: string;
  limestone: string;
  limestoneMuted: string;
  surface: string;
  ink: string;
  inkMuted: string;
  brick: string;
  brickHover: string;
  brickDark: string;
  sage: string;
  sageDark: string;
  sageDeep: string;
  sageLight: string;
  displayFont: "fraunces" | "georgia" | "manrope";
  bodyFont: "manrope" | "system" | "georgia";
  fontScale: "compact" | "default" | "comfortable";
}

export interface SeoConfig {
  titleTemplate: string;
  defaultTitle: string;
  defaultDescription: string;
  keywords: string;
  canonicalBaseUrl: string;
  ogImageUrl: string;
  robotsAllowIndexing: boolean;
  disallowPaths: string[];
}

export interface GeneralSettingsConfig {
  legalName: string;
  academicSession: string;
  maintenanceEnabled: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
}

export interface SiteSettings {
  siteName: string;
  headerSubtitle?: string;
  tagline: string;
  logoUrl?: string;
  logoMark?: string;
  faviconUrl?: string;
  address: string;
  phone: string;
  phoneSecondary?: string;
  email: string;
  whatsappNumber?: string;
  googleMapsUrl?: string;
  footerDescription?: string;
  footerVisible?: boolean;
  footerAdmissionsHeading?: string;
  footerAdmissionsText?: string;
  footerCtaLabel?: string;
  footerCtaHref?: string;
  footerBadgeText?: string;
  footer?: FooterConfig;
  copyrightText?: string;
  showPhotoCredits?: boolean;
  footerColumns?: FooterColumn[];
  openingHours?: OpeningHoursConfig;
  design?: DesignTokensConfig;
  seo?: SeoConfig;
  general?: GeneralSettingsConfig;
  socialLinks: SocialLink[];
  featureFlags: SiteFeatureFlags;
  navGroups: NavGroup[];
}

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  listItems?: string[];
  imageUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export interface LegalDoc {
  slug: string;
  title: string;
  lastUpdated: string;
  summary: string;
  sections: LegalSection[];
}

export interface CmsPageSeo {
  title: string;
  description: string;
  ogImageUrl?: string;
  noIndex?: boolean;
}

export interface CmsPageData {
  id: string;
  slug: string;
  title: string;
  eyebrow: string;
  summary: string;
  sections: LegalSection[];
  seo: CmsPageSeo;
  status: "draft" | "published";
  isSystem: boolean;
  showInNav: boolean;
  navGroupId: string;
  lastUpdatedLabel: string;
}

export interface HeroCta {
  label: string;
  href: string;
}

export interface HeroContent {
  headline: string;
  subheadline: string;
  primaryCta: HeroCta;
  secondaryCta: HeroCta;
  showSubjectSummary?: boolean;
  gallery: MediaItem[];
}

export interface TeachingPillar {
  id: string;
  number: string;
  title: string;
  summary: string;
  visible?: boolean;
}

export interface CourseSubject {
  name: string;
  verified: boolean;
  focus?: string;
}

export interface CourseDivision {
  id: string;
  classes: string;
  title: string;
  description: string;
  boards: string;
  programBadge?: string;
  highlights?: string[];
  subjects: CourseSubject[];
  mediaKey: "foundation" | "secondaryScience" | "higherSecondaryStreams";
  mediaUrl?: string;
  mediaAlt?: string;
  ctaLabel: string;
  ctaHref?: string;
  visible?: boolean;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  visible?: boolean;
}

export interface FacultyItem {
  id: string;
  name: string;
  role: string;
  qualifications?: string;
  subjects: string;
  bio: string;
  initials: string;
  photoUrl?: string;
  visible?: boolean;
}

export interface RoleItem {
  id: string;
  role: string;
  title: string;
  description: string;
  href: string;
}

export interface ProcessStep {
  number: string;
  title: string;
  description: string;
  durationLabel?: string;
  visible?: boolean;
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  visible?: boolean;
  showOnHomepage?: boolean;
}

export interface ReviewItem {
  id: string;
  authorName: string;
  authorRole: string;
  batchLabel: string;
  rating: number;
  quote: string;
  featured?: boolean;
  visible?: boolean;
}

export interface CustomSectionBlock {
  id: string;
  eyebrow: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  tone: "surface" | "limestone" | "sage";
  visible: boolean;
}

export interface SectionHeadersConfig {
  whatWeTeach: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
    emptySubjectLinkLabel: string;
  };
  about: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
    campusCaption: string;
    campusMediaUrl: string;
  };
  courses: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
  };
  method: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
  };
  faculty: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
  };
  mockTests: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
  };
  reviews: {
    eyebrow: string;
    heading: string;
    subtitle: string;
  };
  enquiry: {
    eyebrow: string;
    heading: string;
    subtitle?: string;
    introText: string;
  };
  faqPreview: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    ctaLabel: string;
    ctaHref: string;
  };
  finalCta: {
    heading: string;
    description: string;
    ctaLabel: string;
    ctaHref: string;
  };
}

export interface EnquiryFormConfig {
  enabled: boolean;
  disabledMessage: string;
  studentNameLabel: string;
  studentNamePlaceholder: string;
  contactNumberLabel: string;
  contactNumberPlaceholder: string;
  showEmailField: boolean;
  emailLabel: string;
  emailPlaceholder: string;
  requireEmail: boolean;
  targetClassLabel: string;
  classOptions: string[];
  targetBoardLabel: string;
  boardOptions: string[];
  notesLabel: string;
  notesPlaceholder: string;
  submitButtonLabel: string;
  submittingLabel: string;
  successTitle: string;
  successMessage: string;
  offlineMessage: string;
}

export type BuiltInSectionId =
  | "hero"
  | "what-we-teach"
  | "about"
  | "courses"
  | "method"
  | "faculty"
  | "mock-tests"
  | "reviews"
  | "enquiry"
  | "faq-preview"
  | "pricing"
  | "final-cta";

export interface LandingContent {
  pillars: TeachingPillar[];
  courses: CourseDivision[];
  features: FeatureItem[];
  faculty: FacultyItem[];
  roles: RoleItem[];
  timeline: ProcessStep[];
  faqs: FaqItem[];
  reviews?: ReviewItem[];
  customSections?: CustomSectionBlock[];
  sectionOrder?: string[];
  sectionVisibility?: Record<string, boolean>;
  sectionHeaders?: SectionHeadersConfig;
  enquiryForm?: EnquiryFormConfig;
}
