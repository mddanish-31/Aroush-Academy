import { MEDIA } from "@/content/media";
import { privacyDoc, termsDoc } from "@/content/legal";
import type {
  CmsPageData,
  CustomSectionBlock,
  DesignTokensConfig,
  EnquiryFormConfig,
  FaqItem,
  FooterColumn,
  FooterConfig,
  FooterDesignConfig,
  GeneralSettingsConfig,
  OpeningHoursConfig,
  ReviewItem,
  SectionHeadersConfig,
  SeoConfig,
} from "@/content/types";

export const DEFAULT_DESIGN_TOKENS: DesignTokensConfig = {
  limestoneLight: "#F6F2EA",
  limestone: "#D8CCB8",
  limestoneMuted: "#EDE6D8",
  surface: "#FDFBF7",
  ink: "#2C241E",
  inkMuted: "#594D43",
  brick: "#A0523D",
  brickHover: "#87422F",
  brickDark: "#823F2D",
  sage: "#8E9382",
  sageDark: "#595E4F",
  sageDeep: "#3E4337",
  sageLight: "#E7EAE1",
  displayFont: "fraunces",
  bodyFont: "manrope",
  fontScale: "default",
};

export const LEGACY_DEFAULT_FOOTER_COLUMNS: FooterColumn[] = [
  {
    id: "programs",
    title: "Programs",
    links: [
      { id: "p-1", label: "Class V-VIII (Foundation)", href: "/#course-v-viii" },
      { id: "p-2", label: "Class IX-X (Board Intensive)", href: "/#course-ix-x" },
      { id: "p-3", label: "Class XI-XII (Commerce & Science)", href: "/#course-xi-xii" },
      { id: "p-4", label: "Class XI-XII (Humanities & Arts)", href: "/#course-xi-xii" },
    ],
  },
  {
    id: "academy",
    title: "Academy",
    links: [
      { id: "a-1", label: "About ArousH Academy", href: "/#about" },
      { id: "a-2", label: "Teaching Methodology", href: "/#method" },
      { id: "a-3", label: "Faculty Specialists", href: "/#faculty" },
      { id: "a-4", label: "Admission Enquiries", href: "/#enquiry" },
      { id: "a-5", label: "Frequently Asked Questions", href: "/faq" },
    ],
  },
];

export const LEGACY_V2_FOOTER_COLUMNS: FooterColumn[] = [
  {
    id: "navigation",
    title: "Navigation",
    links: [
      { id: "nav-about", label: "About the Academy", href: "/#about" },
      { id: "nav-programs", label: "Programs", href: "/#courses" },
      { id: "nav-methodology", label: "Teaching Methodology", href: "/#mock-tests" },
      { id: "nav-faculty", label: "Faculty", href: "/#faculty" },
      { id: "nav-faqs", label: "FAQs", href: "/faq" },
    ],
  },
];

export const LEGACY_FOOTER_COLUMN_PRESETS: FooterColumn[][] = [
  LEGACY_DEFAULT_FOOTER_COLUMNS,
  LEGACY_V2_FOOTER_COLUMNS,
];

export const DEFAULT_FOOTER_COLUMNS: FooterColumn[] = [
  {
    id: "navigation",
    title: "Navigation",
    links: [
      { id: "nav-about", label: "About Academy", href: "/#about" },
      { id: "nav-programs", label: "Programs", href: "/#courses" },
      { id: "nav-faculty", label: "Faculty", href: "/#faculty" },
      { id: "nav-faqs", label: "FAQs", href: "/faq" },
    ],
  },
];

export const DEFAULT_OPENING_HOURS: OpeningHoursConfig = {
  enabled: false,
  heading: "Opening Hours",
  timezone: "IST (Asia/Kolkata)",
  note: "Open throughout the week with weekday evening and weekend batches by schedule.",
  items: [
    { id: "mon-fri", dayLabel: "Monday - Friday", hours: "4:00 PM - 8:30 PM", note: "Evening school batches", closed: false },
    { id: "sat", dayLabel: "Saturday", hours: "2:00 PM - 8:00 PM", note: "Mock tests and doubt clearing", closed: false },
    { id: "sun", dayLabel: "Sunday", hours: "10:00 AM - 6:00 PM", note: "Foundation and senior sessions", closed: false },
  ],
};

export const DEFAULT_SEO_CONFIG: SeoConfig = {
  titleTemplate: "%s | ArousH Academy",
  defaultTitle: "ArousH Academy",
  defaultDescription: "Coaching for Class V to XII in Park Circus, Kolkata. ICSE, CBSE and West Bengal Board.",
  keywords: "ArousH Academy, Park Circus coaching, ICSE tuition Kolkata, CBSE coaching, Azhar Sir Mathematics",
  canonicalBaseUrl: "",
  ogImageUrl: MEDIA.og.url,
  robotsAllowIndexing: true,
  disallowPaths: [
    "/dashboard",
    "/dashboard/",
    "/cms",
    "/cms/",
    "/developer",
    "/developer/",
    "/login",
    "/register",
    "/activate",
    "/verify",
    "/verify/",
    "/api",
    "/api/",
  ],
};

export const DEFAULT_GENERAL_CONFIG: GeneralSettingsConfig = {
  legalName: "ArousH Academy (Azhar Sir)",
  academicSession: "2026-27",
  maintenanceEnabled: false,
  maintenanceTitle: "Scheduled Website Update",
  maintenanceMessage: "We are updating our academy information. For immediate admissions assistance, call 098830 05641 or email aroushacademyazharsir@gmail.com.",
};

export const DEFAULT_FOOTER_DESCRIPTION =
  "Premier academic coaching for Class V-XII across ICSE, CBSE, and West Bengal Board curricula. Concept-first teaching with dedicated subject specialists and intensive mathematics under Azhar Sir.";

export const DEFAULT_FOOTER_ADMISSIONS_HEADING = "Admissions Desk";

export const DEFAULT_FOOTER_ADMISSIONS_TEXT = "Interested in joining Aroush Academy?";

export const DEFAULT_FOOTER_CTA_LABEL = "Enquire Now!";

export const DEFAULT_FOOTER_CTA_HREF = "/#enquiry";

export const DEFAULT_FOOTER_BADGE_TEXT = "Premier Coaching by Azhar Sir";

export const LEGACY_COPYRIGHT_TEXT = "2026 ArousH Academy (Azhar Sir). All rights reserved.";

export const DEFAULT_COPYRIGHT_TEXT = "2026 Aroush Academy";

export const DEFAULT_FOOTER_DESIGN: FooterDesignConfig = {
  bgColor: "#A9573B",
  illustrationBgColor: "#F5F1E8",
  textColor: "#F5F1E8",
  secondaryTextColor: "#F5F1E8",
  socialBgColor: "#F5F1E8",
  socialFgColor: "#321B12",
  buttonBgColor: "#DCCDBB",
  buttonTextColor: "#321B12",
  borderColor: "#DCCDBB",
  typography: "default",
  spacing: "default",
  alignment: "default",
};

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  footerHomeVisible: true,
  footerPublicPagesVisible: true,
  illustrationUrl: "",
  illustrationVisible: true,
  illustrationWidthPx: 1200,
  illustrationHeightPx: 0,
  illustrationAlign: "center",
  wordmarkVisible: true,
  wordmarkText: "",
  wordmarkFontFamily: "besley",
  wordmarkFontSizePx: 100,
  wordmarkMaxWidthPx: 1280,
  wordmarkFontSizeScale: 100,
  wordmarkFontWeight: 900,
  wordmarkLetterSpacingEm: -0.045,
  wordmarkAlign: "center",
  wordmarkDesktopSizePx: 102,
  wordmarkTabletSizePx: 60,
  wordmarkMobileSizePx: 30,
  admissionsHeadingVisible: true,
  admissionsTextVisible: true,
  admissionsCtaVisible: true,
  socialVisible: true,
  socialHeading: "Connect",
  copyrightVisible: true,
  copyrightAutoYear: false,
  copyrightYear: "2026",
  badgeVisible: true,
  badgeIcon: "GraduationCap",
  design: DEFAULT_FOOTER_DESIGN,
};

export const LEGACY_DEFAULT_SECTION_ORDER: string[] = [
  "hero",
  "what-we-teach",
  "about",
  "courses",
  "method",
  "faculty",
  "mock-tests",
  "reviews",
  "enquiry",
  "faq-preview",
  "pricing",
  "final-cta",
];

export const DEFAULT_SECTION_ORDER: string[] = [
  "hero",
  "courses",
  "what-we-teach",
  "mock-tests",
  "method",
  "faculty",
  "about",
  "reviews",
  "faq-preview",
  "enquiry",
  "pricing",
  "final-cta",
];

export const DEFAULT_SECTION_VISIBILITY: Record<string, boolean> = {
  hero: true,
  courses: true,
  "what-we-teach": true,
  "mock-tests": true,
  method: true,
  faculty: true,
  about: true,
  reviews: true,
  "faq-preview": true,
  enquiry: true,
  pricing: true,
  "final-cta": false,
};

export const DEFAULT_SECTION_HEADERS: SectionHeadersConfig = {
  whatWeTeach: {
    eyebrow: "Subject Directory",
    heading: "What We Teach Across Classes & Boards",
    subtitle: "Explore specialized subject batches led by dedicated subject faculty across ICSE, CBSE, and West Bengal Board syllabi.",
    emptySubjectLinkLabel: "Ask us about this class",
  },
  about: {
    eyebrow: "Academy Experience",
    heading: "Mastering the underlying principle before tackling question papers.",
    subtitle: "Quiet, structured classroom instruction at Park Circus built around direct mentorship and steady conceptual clarity.",
    campusCaption: "In-person study environment at Park Circus center, equipped for focused batch instruction.",
    campusMediaUrl: MEDIA.campus[0].url,
  },
  courses: {
    eyebrow: "Academic Programs",
    heading: "Structured divisions tailored to official board standards.",
    subtitle: "Three progressive learning tracks from middle-school fundamentals to Class X and Class XII board readiness.",
  },
  method: {
    eyebrow: "Why Choose Us",
    heading: "Systematic teaching architecture designed for long-term retention.",
    subtitle: "Separate subject specialists, three-day dual-teacher mathematics, and consistent parent reporting under one roof.",
  },
  faculty: {
    eyebrow: "Academic Faculty",
    heading: "Dedicated mentors with separate specialists for each paper.",
    subtitle: "Led by Azhar Sir at our Park Circus center, with experienced specialists handling dedicated subjects.",
  },
  mockTests: {
    eyebrow: "Teaching Methodology",
    heading: "A measured, four-stage progression from induction to examination.",
    subtitle: "Every student moves through consultation, batch mapping, conceptual instruction, and monthly mock evaluations.",
  },
  reviews: {
    eyebrow: "Student and Parent Feedback",
    heading: "Verified perspectives from our learning community.",
    subtitle: "Reflections shared by students and families across ICSE, CBSE, and West Bengal Board batches.",
  },
  enquiry: {
    eyebrow: "Admissions Enquiry",
    heading: "Come and observe a lecture before making a decision.",
    subtitle: "Speak with Azhar Sir in person or send an enquiry to arrange an assessment and trial lecture at Park Circus.",
    introText: "In-person academic consultations are held at our Park Circus campus with Azhar Sir to review syllabus requirements and discuss student goals.",
  },
  faqPreview: {
    eyebrow: "Academic Questions",
    heading: "Frequently Asked Questions",
    subtitle: "Essential information on batch allocations, dual-faculty routines, and campus visits.",
    ctaLabel: "View full knowledge base and FAQ",
    ctaHref: "/faq",
  },
  finalCta: {
    heading: "Start with conceptual clarity this academic year.",
    description: "Schedule a consultation at our Park Circus campus and observe a lecture before enrolling.",
    ctaLabel: "Inquire for admissions",
    ctaHref: "#enquiry",
  },
};

export const DEFAULT_ENQUIRY_FORM: EnquiryFormConfig = {
  enabled: true,
  disabledMessage: "Online admissions enquiry is currently paused. Please call 098830 05641 or visit our Park Circus campus directly.",
  studentNameLabel: "Student Full Name *",
  studentNamePlaceholder: "e.g. Farhan Ahmed",
  contactNumberLabel: "Parent / Guardian Contact Number *",
  contactNumberPlaceholder: "10-digit mobile number",
  showEmailField: false,
  emailLabel: "Email Address (Optional)",
  emailPlaceholder: "parent@example.com",
  requireEmail: false,
  targetClassLabel: "Target Class",
  classOptions: ["Class V", "Class VI", "Class VII", "Class VIII", "Class IX", "Class X", "Class XI", "Class XII"],
  targetBoardLabel: "Board",
  boardOptions: ["ICSE", "CBSE", "West Bengal Board"],
  notesLabel: "Academic Focus / Notes (Optional)",
  notesPlaceholder: "e.g. Focus needed in ICSE Mathematics and Physics",
  submitButtonLabel: "Submit Admissions Enquiry",
  submittingLabel: "Submitting...",
  successTitle: "Enquiry Received",
  successMessage: "Thank you. Your inquiry has been received by our admissions desk. We will contact you shortly.",
  offlineMessage: "Online inquiry submission could not be completed. Please contact our admissions desk directly at 098830 05641 or 82408 16226, or email aroushacademyazharsir@gmail.com.",
};

export const DEFAULT_FULL_FAQS: FaqItem[] = [
  {
    id: "faq-1",
    category: "Curriculum & Boards",
    question: "Which classes and boards are taught at ArousH Academy?",
    answer: "We offer comprehensive subject coaching for Class V through XII across ICSE, CBSE, and West Bengal Board curricula. Each board syllabus is covered strictly according to its official curriculum guidelines with separate batches.",
    visible: true,
    showOnHomepage: true,
  },
  {
    id: "faq-2",
    category: "Teaching Methodology",
    question: "How does the dual-faculty mathematics coaching work?",
    answer: "Mathematics classes are scheduled three days a week and shared between two instructors, led by Azhar Sir. This dual-teacher approach ensures students receive multiple pedagogical angles on challenging concepts, rigorous formula derivations, and thorough question breakdown.",
    visible: true,
    showOnHomepage: true,
  },
  {
    id: "faq-3",
    category: "Assessments & Revision",
    question: "Are mock examinations conducted regularly?",
    answer: "Yes. Full monthly mock tests strictly following board examination patterns are conducted to assess conceptual absorption. Weak areas are identified early so targeted revisions take place well before final board exams.",
    visible: true,
    showOnHomepage: true,
  },
  {
    id: "faq-4",
    category: "Admissions & Campus",
    question: "How do I visit the Park Circus center or check batch availability?",
    answer: "You can submit an inquiry through our admissions form, call Azhar Sir directly at 098830 05641 or 82408 16226, or visit our campus at 1/1 Samsul Huda Road, Park Circus (near Quest Mall) during operating hours.",
    visible: true,
    showOnHomepage: true,
  },
  {
    id: "admissions-1",
    category: "Admissions & Accounts",
    question: "How do admissions and batch placements work at ArousH Academy?",
    answer: "Admissions begin with an academic consultation with Azhar Sir to assess the student's current school syllabus, board requirements, and focus areas. Students are then enrolled into Class V-XII batches strictly matched to their board curriculum.",
    visible: true,
    showOnHomepage: false,
  },
  {
    id: "classes-2",
    category: "Courses & Online Classes",
    question: "Which subjects are covered for Higher Secondary (Class XI & XII)?",
    answer: "For Classes XI & XII, we provide specialized coaching in Accountancy, Economics, Mathematics, Computer Science, and Humanities papers with dedicated subject specialists for each discipline.",
    visible: true,
    showOnHomepage: false,
  },
  {
    id: "tests-2",
    category: "Assessments & Revision",
    question: "Are doubt-clearing sessions held separately from regular lectures?",
    answer: "Yes. Time is reserved specifically each week for student questions and revision so that unresolved conceptual points from earlier chapters never accumulate into board exam anxiety.",
    visible: true,
    showOnHomepage: false,
  },
  {
    id: "fees-1",
    category: "Fees & Payments",
    question: "How are fee schedules and tuition receipts handled?",
    answer: "Tuition fees are structured transparently per enrolled subject. Enrolled parents receive clear monthly receipts and ledger updates accessible directly through the portal.",
    visible: true,
    showOnHomepage: false,
  },
  {
    id: "ids-1",
    category: "Digital IDs & Support",
    question: "How do students and parents access batch schedules and scorecards?",
    answer: "Enrolled families receive secure portal access to view weekly timetables, monthly mock exam marks, attendance records, study materials, and digital student passes.",
    visible: true,
    showOnHomepage: false,
  },
];

export const DEFAULT_REVIEWS: ReviewItem[] = [];
export const DEFAULT_CUSTOM_SECTIONS: CustomSectionBlock[] = [];

export const DEFAULT_SYSTEM_PAGES: CmsPageData[] = [
  {
    id: "sys-faq",
    slug: "faq",
    title: "Frequently Asked Questions",
    eyebrow: "Admissions and Academic Guidance",
    summary: "Clear answers about our coaching programs, board syllabi, faculty structure, monthly mock testing, and admissions at Park Circus.",
    sections: [],
    seo: {
      title: "Frequently Asked Questions",
      description: "Comprehensive FAQ covering admissions, curriculum, dual-faculty maths, mock tests, and parent oversight at ArousH Academy, Park Circus.",
      ogImageUrl: MEDIA.og.url,
      noIndex: false,
    },
    status: "published",
    isSystem: true,
    showInNav: true,
    navGroupId: "admissions",
    lastUpdatedLabel: "November 2026",
  },
  {
    id: "sys-privacy",
    slug: "privacy",
    title: privacyDoc.title,
    eyebrow: "Student and Parent Privacy",
    summary: privacyDoc.summary,
    sections: privacyDoc.sections,
    seo: {
      title: "Privacy Policy",
      description: "Current privacy notice for the ArousH Academy website and account portal.",
      ogImageUrl: MEDIA.og.url,
      noIndex: false,
    },
    status: "published",
    isSystem: true,
    showInNav: false,
    navGroupId: "admissions",
    lastUpdatedLabel: privacyDoc.lastUpdated,
  },
  {
    id: "sys-terms",
    slug: "terms",
    title: termsDoc.title,
    eyebrow: "Legal and Governance",
    summary: termsDoc.summary,
    sections: termsDoc.sections,
    seo: {
      title: "Terms of Use and Conditions",
      description: "Current portal use information for ArousH Academy. Academy-approved legal terms are pending.",
      ogImageUrl: MEDIA.og.url,
      noIndex: false,
    },
    status: "published",
    isSystem: true,
    showInNav: false,
    navGroupId: "admissions",
    lastUpdatedLabel: termsDoc.lastUpdated,
  },
];
