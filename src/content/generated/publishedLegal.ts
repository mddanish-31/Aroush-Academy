import type { CmsPageData, LegalDoc } from "../types";

export const publishedPrivacyDoc: LegalDoc = {
  "lastUpdated": "November 15, 2026",
  "sections": [
    {
      "heading": "Information entered into the portal",
      "id": "information",
      "paragraphs": [
        "Student registration asks for student and guardian details. An academy administrator reviews registrations before creating active accounts. Account and session information is used to provide role-specific access.",
        "When the corresponding portal feature is enabled, the system may store enrollment, attendance, academic and fee records. The information visible to a signed-in user depends on their account and linked student records."
      ]
    },
    {
      "heading": "Payment references",
      "id": "payments",
      "paragraphs": [
        "A submitted UPI reference remains pending until an academy administrator manually records settlement verification. The portal does not treat an app return or screenshot as proof of payment."
      ]
    },
    {
      "heading": "Storage and access",
      "id": "storage",
      "paragraphs": [
        "The account portal uses a session cookie. Signed-in student, parent, teacher and administrator views have different access rules. The academy has not yet published an approved retention schedule, privacy contact or hosted backup and monitoring arrangements.",
        "Do not enter sensitive information into a feature marked unavailable. Private file uploads are unavailable until authorized storage is configured."
      ]
    },
    {
      "heading": "Questions and corrections",
      "id": "contact",
      "paragraphs": [
        "Use the contact information on the website to ask the academy about access to, or correction of, account information. A formal request process and complete privacy terms require academy approval before production launch."
      ]
    }
  ],
  "slug": "privacy",
  "summary": "How the current website and account portal handle information. The academy must review and approve a complete privacy policy before launch.",
  "title": "Privacy Notice"
};

export const publishedTermsDoc: LegalDoc = {
  "lastUpdated": "November 15, 2026",
  "sections": [
    {
      "heading": "Accounts",
      "id": "accounts",
      "paragraphs": [
        "Students may request registration. An academy administrator reviews a request before an account becomes active. Parents and teachers receive access only after the academy creates or links their accounts.",
        "Keep account credentials private and contact the academy if you suspect that someone else has access to your account."
      ]
    },
    {
      "heading": "Fees and payment status",
      "id": "fees",
      "paragraphs": [
        "Fee amounts and due dates are entered by an authorized administrator for individual enrollments. The portal does not publish a general fee schedule, refund policy or proration rule.",
        "Cash payments are recorded by an administrator. UPI references are submitted for manual review and do not reduce a balance until an administrator records settlement verification. Ask the academy to resolve a disputed or mistaken entry."
      ]
    },
    {
      "heading": "Academic information",
      "id": "academic",
      "paragraphs": [
        "Portal academic records reflect information entered by authorized academy users. Contact the academy about a correction. A feature marked unavailable does not provide a live academy record."
      ]
    },
    {
      "heading": "Academy terms",
      "id": "approved-terms",
      "paragraphs": [
        "The academy must supply and approve its legal entity details, enrollment terms, fee and refund policy, grievance contact and any required privacy notices before production publication. This page does not replace those agreed terms."
      ]
    },
    {
      "heading": "Photography attributions",
      "id": "media-attributions",
      "paragraphs": [
        "Representative stock campus and learning photographs used prior to full academy photography replacement are provided under open photography licences from Unsplash contributors: CDC, Charles Deluvio, Chokniti Khongchum, Element5 Digital, Green Chameleon, Hans Reniers, Jeswin Thomas, Kimberly Farmer, MChe Lee, Nguyen Dang Hoang Nhu, Roman Mager, and the Unsplash community."
      ]
    }
  ],
  "slug": "terms",
  "summary": "Current account and payment portal behaviour. Academy-approved enrollment, fee, refund and legal terms remain to be published.",
  "title": "Portal Use Information"
};

export const publishedPages: CmsPageData[] = [
  {
    "eyebrow": "Admissions and Academic Guidance",
    "id": "sys-faq",
    "isSystem": true,
    "lastUpdatedLabel": "November 2026",
    "navGroupId": "admissions",
    "sections": [],
    "seo": {
      "description": "Comprehensive FAQ covering admissions, curriculum, dual-faculty maths, mock tests, and parent oversight at ArousH Academy, Park Circus.",
      "noIndex": false,
      "ogImageUrl": "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&h=630&q=80",
      "title": "Frequently Asked Questions - ArousH Academy"
    },
    "showInNav": true,
    "slug": "faq",
    "status": "published",
    "summary": "Clear answers about our coaching programs, board syllabi, faculty structure, monthly mock testing, and admissions at Park Circus.",
    "title": "Frequently Asked Questions"
  },
  {
    "eyebrow": "Student and Parent Privacy",
    "id": "sys-privacy",
    "isSystem": true,
    "lastUpdatedLabel": "November 15, 2026",
    "navGroupId": "admissions",
    "sections": [
      {
        "heading": "Information entered into the portal",
        "id": "information",
        "paragraphs": [
          "Student registration asks for student and guardian details. An academy administrator reviews registrations before creating active accounts. Account and session information is used to provide role-specific access.",
          "When the corresponding portal feature is enabled, the system may store enrollment, attendance, academic and fee records. The information visible to a signed-in user depends on their account and linked student records."
        ]
      },
      {
        "heading": "Payment references",
        "id": "payments",
        "paragraphs": [
          "A submitted UPI reference remains pending until an academy administrator manually records settlement verification. The portal does not treat an app return or screenshot as proof of payment."
        ]
      },
      {
        "heading": "Storage and access",
        "id": "storage",
        "paragraphs": [
          "The account portal uses a session cookie. Signed-in student, parent, teacher and administrator views have different access rules. The academy has not yet published an approved retention schedule, privacy contact or hosted backup and monitoring arrangements.",
          "Do not enter sensitive information into a feature marked unavailable. Private file uploads are unavailable until authorized storage is configured."
        ]
      },
      {
        "heading": "Questions and corrections",
        "id": "contact",
        "paragraphs": [
          "Use the contact information on the website to ask the academy about access to, or correction of, account information. A formal request process and complete privacy terms require academy approval before production launch."
        ]
      }
    ],
    "seo": {
      "description": "Current privacy notice for the ArousH Academy website and account portal.",
      "noIndex": false,
      "ogImageUrl": "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&h=630&q=80",
      "title": "Privacy Policy"
    },
    "showInNav": false,
    "slug": "privacy",
    "status": "published",
    "summary": "How the current website and account portal handle information. The academy must review and approve a complete privacy policy before launch.",
    "title": "Privacy Notice"
  },
  {
    "eyebrow": "Legal and Governance",
    "id": "sys-terms",
    "isSystem": true,
    "lastUpdatedLabel": "November 15, 2026",
    "navGroupId": "admissions",
    "sections": [
      {
        "heading": "Accounts",
        "id": "accounts",
        "paragraphs": [
          "Students may request registration. An academy administrator reviews a request before an account becomes active. Parents and teachers receive access only after the academy creates or links their accounts.",
          "Keep account credentials private and contact the academy if you suspect that someone else has access to your account."
        ]
      },
      {
        "heading": "Fees and payment status",
        "id": "fees",
        "paragraphs": [
          "Fee amounts and due dates are entered by an authorized administrator for individual enrollments. The portal does not publish a general fee schedule, refund policy or proration rule.",
          "Cash payments are recorded by an administrator. UPI references are submitted for manual review and do not reduce a balance until an administrator records settlement verification. Ask the academy to resolve a disputed or mistaken entry."
        ]
      },
      {
        "heading": "Academic information",
        "id": "academic",
        "paragraphs": [
          "Portal academic records reflect information entered by authorized academy users. Contact the academy about a correction. A feature marked unavailable does not provide a live academy record."
        ]
      },
      {
        "heading": "Academy terms",
        "id": "approved-terms",
        "paragraphs": [
          "The academy must supply and approve its legal entity details, enrollment terms, fee and refund policy, grievance contact and any required privacy notices before production publication. This page does not replace those agreed terms."
        ]
      },
      {
        "heading": "Photography attributions",
        "id": "media-attributions",
        "paragraphs": [
          "Representative stock campus and learning photographs used prior to full academy photography replacement are provided under open photography licences from Unsplash contributors: CDC, Charles Deluvio, Chokniti Khongchum, Element5 Digital, Green Chameleon, Hans Reniers, Jeswin Thomas, Kimberly Farmer, MChe Lee, Nguyen Dang Hoang Nhu, Roman Mager, and the Unsplash community."
        ]
      }
    ],
    "seo": {
      "description": "Current portal use information for ArousH Academy. Academy-approved legal terms are pending.",
      "noIndex": false,
      "ogImageUrl": "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&h=630&q=80",
      "title": "Terms of Use and Conditions"
    },
    "showInNav": false,
    "slug": "terms",
    "status": "published",
    "summary": "Current account and payment portal behaviour. Academy-approved enrollment, fee, refund and legal terms remain to be published.",
    "title": "Portal Use Information"
  }
];
