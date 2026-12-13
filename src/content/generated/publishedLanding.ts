import type { LandingContent } from "../types";

export const publishedLandingContent: LandingContent = {
  "courses": [
    {
      "boards": "ICSE, CBSE & West Bengal Board",
      "classes": "Class V-VIII",
      "ctaHref": "#enquiry",
      "ctaLabel": "Enquire about Class V-VIII",
      "description": "The entire school syllabus, subject by subject. Shaky fundamentals in middle school quietly turn into board exam struggles later, so these years emphasize conceptual grounding and problem-solving habits.",
      "id": "course-v-viii",
      "mediaKey": "foundation",
      "subjects": [
        {
          "name": "Mathematics",
          "verified": false
        },
        {
          "name": "General Science",
          "verified": false
        },
        {
          "name": "English Language & Literature",
          "verified": false
        },
        {
          "name": "Social Sciences",
          "verified": false
        }
      ],
      "title": "Foundation Years",
      "visible": true
    },
    {
      "boards": "ICSE, CBSE & West Bengal Board",
      "classes": "Class IX-X",
      "ctaHref": "#enquiry",
      "ctaLabel": "Enquire about Class IX-X",
      "description": "Comprehensive board syllabus coverage with scheduled monthly mock tests, past paper dissection, and structured revision rounds built into routine classes so the final months remain calm.",
      "id": "course-ix-x",
      "mediaKey": "secondaryScience",
      "subjects": [
        {
          "name": "Mathematics",
          "verified": true
        },
        {
          "name": "Physics",
          "verified": true
        },
        {
          "name": "Chemistry",
          "verified": true
        },
        {
          "name": "Biology",
          "verified": false
        },
        {
          "name": "English",
          "verified": false
        },
        {
          "name": "Vernacular",
          "verified": false
        }
      ],
      "title": "Board Intensive Preparation",
      "visible": true
    },
    {
      "boards": "ICSE, CBSE & West Bengal Board",
      "classes": "Class XI-XII",
      "ctaHref": "#enquiry",
      "ctaLabel": "Enquire about Class XI-XII",
      "description": "Specialized subject faculty for Commerce, Science, and Arts papers. Focuses on numerical clarity, ledger accuracy, conceptual theorems, and analytical long-answer decoding.",
      "id": "course-xi-xii",
      "mediaKey": "higherSecondaryStreams",
      "subjects": [
        {
          "name": "Accountancy",
          "verified": true
        },
        {
          "name": "Economics",
          "verified": true
        },
        {
          "name": "Mathematics",
          "verified": true
        },
        {
          "name": "Computer Science",
          "verified": false
        },
        {
          "name": "Humanities Papers",
          "verified": false
        }
      ],
      "title": "Higher Secondary Streams",
      "visible": true
    }
  ],
  "customSections": [],
  "enquiryForm": {
    "boardOptions": [
      "ICSE",
      "CBSE",
      "West Bengal Board"
    ],
    "classOptions": [
      "Class V",
      "Class VI",
      "Class VII",
      "Class VIII",
      "Class IX",
      "Class X",
      "Class XI",
      "Class XII"
    ],
    "contactNumberLabel": "Parent / Guardian Contact Number *",
    "contactNumberPlaceholder": "10-digit mobile number",
    "disabledMessage": "Online admissions enquiry is currently paused. Please call 098830 05641 or visit our Park Circus campus directly.",
    "emailLabel": "Email Address (Optional)",
    "emailPlaceholder": "parent@example.com",
    "enabled": true,
    "notesLabel": "Academic Focus / Notes (Optional)",
    "notesPlaceholder": "e.g. Focus needed in ICSE Mathematics and Physics",
    "offlineMessage": "Online inquiry submission could not be completed. Please contact our admissions desk directly at 098830 05641 or 82408 16226, or email aroushacademyazharsir@gmail.com.",
    "requireEmail": false,
    "showEmailField": false,
    "studentNameLabel": "Student Full Name *",
    "studentNamePlaceholder": "e.g. Farhan Ahmed",
    "submitButtonLabel": "Submit Admissions Enquiry",
    "submittingLabel": "Submitting...",
    "successMessage": "Thank you. Your inquiry has been received by our admissions desk. We will contact you shortly.",
    "successTitle": "Enquiry Received",
    "targetBoardLabel": "Board",
    "targetClassLabel": "Target Class"
  },
  "faculty": [
    {
      "bio": "Head instructor and founder of ArousH Academy at Samsul Huda Road, Park Circus. Renowned for conceptual clarity, patience with difficult chapters, and systematic question breakdown.",
      "id": "fac-azhar",
      "initials": "AS",
      "name": "Azhar Sir",
      "qualifications": "",
      "role": "Founder & Academic Director",
      "subjects": "Mathematics & Academic Strategy",
      "visible": true
    },
    {
      "bio": "Shares Class XI & XII mathematics modules with Azhar Sir, offering alternative conceptual perspectives so every student grasps multiple solution paths.",
      "id": "fac-maths2",
      "initials": "MF",
      "name": "Senior Mathematics Faculty",
      "qualifications": "",
      "role": "Co-Instructor (Dual Faculty System)",
      "subjects": "Advanced Mathematics & Geometry",
      "visible": true
    },
    {
      "bio": "Handles balance sheet analysis, ledger principles, and micro/macro economics for higher secondary board candidates with rigorous sectional practice.",
      "id": "fac-accounts",
      "initials": "AC",
      "name": "Commerce & Accounts Faculty",
      "qualifications": "",
      "role": "Senior Commerce Specialist",
      "subjects": "Accountancy & Business Economics",
      "visible": true
    },
    {
      "bio": "Directs laboratory diagram analysis, formula derivation, and monthly science mock papers for Class IX-X board aspirants across ICSE, CBSE, and WB Board.",
      "id": "fac-science",
      "initials": "SC",
      "name": "Science & Board Faculty",
      "qualifications": "",
      "role": "Department Lead (Physical & Life Sciences)",
      "subjects": "Physics, Chemistry & Biology",
      "visible": true
    }
  ],
  "faqs": [
    {
      "answer": "We offer comprehensive subject coaching for Class V through XII across ICSE, CBSE, and West Bengal Board curricula. Each board syllabus is covered strictly according to its official curriculum guidelines with separate batches.",
      "category": "Curriculum & Boards",
      "id": "faq-1",
      "question": "Which classes and boards are taught at ArousH Academy?",
      "showOnHomepage": true,
      "visible": true
    },
    {
      "answer": "Mathematics classes are scheduled three days a week and shared between two instructors, led by Azhar Sir. This dual-teacher approach ensures students receive multiple pedagogical angles on challenging concepts, rigorous formula derivations, and thorough question breakdown.",
      "category": "Teaching Methodology",
      "id": "faq-2",
      "question": "How does the dual-faculty mathematics coaching work?",
      "showOnHomepage": true,
      "visible": true
    },
    {
      "answer": "Yes. Full monthly mock tests strictly following board examination patterns are conducted to assess conceptual absorption. Weak areas are identified early so targeted revisions take place well before final board exams.",
      "category": "Assessments & Revision",
      "id": "faq-3",
      "question": "Are mock examinations conducted regularly?",
      "showOnHomepage": true,
      "visible": true
    },
    {
      "answer": "You can submit an inquiry through our admissions form, call Azhar Sir directly at 098830 05641 or 82408 16226, or visit our campus at 1/1 Samsul Huda Road, Park Circus (near Quest Mall) during operating hours.",
      "category": "Admissions & Campus",
      "id": "faq-4",
      "question": "How do I visit the Park Circus center or check batch availability?",
      "showOnHomepage": true,
      "visible": true
    }
  ],
  "features": [
    {
      "description": "Separate batches strictly mapped to ICSE, CBSE, and West Bengal Board curriculum standards, marking rubrics, and examination patterns.",
      "icon": "BookOpen",
      "id": "feat-boards",
      "title": "Rigorous Multi-Board Preparation",
      "visible": true
    },
    {
      "description": "No single teacher carries the entire syllabus. Sciences, Accounts, Economics, Mathematics, and Languages are led by individual subject specialists.",
      "icon": "Users",
      "id": "feat-faculty",
      "title": "Dedicated Subject Specialists",
      "visible": true
    },
    {
      "description": "Mathematics classes run three days a week with modules shared between two instructors, providing multiple pedagogical approaches to complex problem solving.",
      "icon": "Compass",
      "id": "feat-maths",
      "title": "Dual-Faculty Mathematics Routine",
      "visible": true
    },
    {
      "description": "Full monthly examinations designed around board question papers identify conceptual gaps early with ample time to correct them.",
      "icon": "CheckCircle2",
      "id": "feat-tests",
      "title": "Scheduled Monthly Mock Tests",
      "visible": true
    },
    {
      "description": "Structured doubt-clearing sessions give students time to revisit questions from earlier lectures.",
      "icon": "HelpCircle",
      "id": "feat-doubts",
      "title": "Dedicated In-Person Doubt Clearing",
      "visible": true
    },
    {
      "description": "Transparent attendance records, test score updates, and monthly fee receipts keep parents consistently informed of their ward's academic standing.",
      "icon": "ClipboardCheck",
      "id": "feat-transparency",
      "title": "Parent Transparency and Attendance Logs",
      "visible": true
    }
  ],
  "pillars": [
    {
      "id": "p-concept",
      "number": "01",
      "summary": "A chapter is opened up first - why the logic holds and how formulas originate. Only after deep conceptual absorption is the question paper taken apart.",
      "title": "Concept Before Question",
      "visible": true
    },
    {
      "id": "p-specialists",
      "number": "02",
      "summary": "No single teacher carries the whole syllabus. Science, Accounts, Economics, Mathematics, and Languages are handled by dedicated subject specialists.",
      "title": "Separate Teacher for Each Subject",
      "visible": true
    },
    {
      "id": "p-dual-maths",
      "number": "03",
      "summary": "Maths gets dedicated weekly slots shared between two faculty members, ensuring challenging concepts are explained from multiple pedagogical angles.",
      "title": "Maths 3 Days a Week (Dual Teachers)",
      "visible": true
    },
    {
      "id": "p-mock-tests",
      "number": "04",
      "summary": "Full monthly examinations identify weak areas while there is ample time to adjust. Finished chapters are actively revised rather than left behind.",
      "title": "Monthly Mock Tests and Revision",
      "visible": true
    },
    {
      "id": "p-doubt-classes",
      "number": "05",
      "summary": "Time is reserved specifically for student questions so unresolved points from earlier lessons never accumulate into exam anxiety.",
      "title": "Dedicated Doubt-Clearing Sessions",
      "visible": true
    },
    {
      "id": "p-three-boards",
      "number": "06",
      "summary": "ICSE, CBSE, and West Bengal Board learners sit in the same center, with every syllabus followed strictly according to its official curriculum guidelines.",
      "title": "Three Boards, One Cohesive Center",
      "visible": true
    }
  ],
  "reviews": [],
  "roles": [
    {
      "description": "Batch scheduling, enrollment oversight, fee collections, faculty allocation, and system-wide audit logging.",
      "href": "/login",
      "id": "role-admin",
      "role": "Academy Admin",
      "title": "Central Administration"
    },
    {
      "description": "Daily attendance recording, mock exam marks entry, lesson pacers, and student performance oversight.",
      "href": "/login",
      "id": "role-teacher",
      "role": "Teacher",
      "title": "Faculty Workspace"
    },
    {
      "description": "Weekly routine schedules, mock test results, report cards, digital ID passes, and syllabus roadmaps.",
      "href": "/login",
      "id": "role-student",
      "role": "Student",
      "title": "Student Portal"
    },
    {
      "description": "Real-time attendance percentages, monthly tuition fee payment receipts, and academic scorecards for enrolled wards.",
      "href": "/login",
      "id": "role-parent",
      "role": "Parent",
      "title": "Guardian Oversight"
    }
  ],
  "sectionHeaders": {
    "about": {
      "campusCaption": "In-person study environment at Park Circus center, equipped for focused batch instruction.",
      "campusMediaUrl": "https://images.unsplash.com/photo-1580582932707-520aed937b7b?auto=format&fit=crop&w=1200&h=800&q=80",
      "eyebrow": "Academic Ethos",
      "heading": "Mastering the underlying principle before tackling question papers.",
      "subtitle": "Quiet, structured classroom instruction at Park Circus built around direct mentorship and steady conceptual clarity."
    },
    "courses": {
      "eyebrow": "Academic Divisions",
      "heading": "Structured divisions tailored to official board standards.",
      "subtitle": "Three progressive learning tracks from middle-school fundamentals to Class X and Class XII board readiness."
    },
    "enquiry": {
      "eyebrow": "Admissions Enquiry",
      "heading": "Come and observe a lecture before making a decision.",
      "introText": "In-person academic consultations are held at our Park Circus campus with Azhar Sir to review syllabus requirements and discuss student goals.",
      "subtitle": "Speak with Azhar Sir in person or send an enquiry to arrange an assessment and trial lecture at Park Circus."
    },
    "faculty": {
      "eyebrow": "Academic Faculty",
      "heading": "Dedicated mentors with separate specialists for each paper.",
      "subtitle": "Led by Azhar Sir at our Park Circus center, with experienced specialists handling dedicated subjects."
    },
    "faqPreview": {
      "ctaHref": "/faq",
      "ctaLabel": "View full knowledge base and FAQ",
      "eyebrow": "Academic Questions",
      "heading": "Frequently Asked Questions",
      "subtitle": "Essential information on batch allocations, dual-faculty routines, and campus visits."
    },
    "finalCta": {
      "ctaHref": "#enquiry",
      "ctaLabel": "Inquire for admissions",
      "description": "Schedule a consultation at our Park Circus campus and observe a lecture before enrolling.",
      "heading": "Start with conceptual clarity this academic year."
    },
    "method": {
      "eyebrow": "Academic Framework",
      "heading": "Systematic teaching architecture designed for long-term retention.",
      "subtitle": "Separate subject specialists, three-day dual-teacher mathematics, and consistent parent reporting under one roof."
    },
    "mockTests": {
      "eyebrow": "Academic Trajectory",
      "heading": "A measured, four-stage progression from induction to examination.",
      "subtitle": "Every student moves through consultation, batch mapping, conceptual instruction, and monthly mock evaluations."
    },
    "reviews": {
      "eyebrow": "Student and Parent Feedback",
      "heading": "Verified perspectives from our learning community.",
      "subtitle": "Reflections shared by students and families across ICSE, CBSE, and West Bengal Board batches."
    },
    "whatWeTeach": {
      "emptySubjectLinkLabel": "Ask us about this class",
      "eyebrow": "Subject Directory",
      "heading": "What We Teach",
      "subtitle": "Explore specialized subject batches led by dedicated subject faculty across ICSE, CBSE, and West Bengal Board syllabi."
    }
  },
  "sectionOrder": [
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
    "final-cta"
  ],
  "sectionVisibility": {
    "about": true,
    "courses": true,
    "enquiry": true,
    "faculty": true,
    "faq-preview": true,
    "final-cta": false,
    "hero": true,
    "method": true,
    "mock-tests": true,
    "pricing": true,
    "reviews": true,
    "what-we-teach": true
  },
  "timeline": [
    {
      "description": "An in-person discussion with Azhar Sir evaluates current syllabus progress, school assessment scores, and board target areas.",
      "number": "01",
      "title": "Consultation & Assessment",
      "visible": true
    },
    {
      "description": "Students are placed into focused cohorts strictly partitioned by board curriculum standards: ICSE, CBSE, or West Bengal Board.",
      "number": "02",
      "title": "Subject & Batch Mapping",
      "visible": true
    },
    {
      "description": "Rigorous formula derivation, chapter understanding from subject specialists, and dual-instructor mathematics three days a week.",
      "number": "03",
      "title": "Conceptual Lectures & Dual Maths",
      "visible": true
    },
    {
      "description": "Full board-pattern mock examinations identify weak areas with detailed paper evaluations and timely revision rounds.",
      "number": "04",
      "title": "Monthly Mock Tests & Tracking",
      "visible": true
    }
  ]
};
