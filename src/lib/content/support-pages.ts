// Help, guidelines, privacy, terms and contact text, copied from renier-express
// mobile/lib/screens/common/support_screens.dart and terms_of_service_screen.dart
// (origin/main be24679, terms version 2026-11-11 in ./legal.ts).
// Changes from the app, each kept deliberately:
// - Website wording ("Orders page", "Profile page", "Contact support page")
//   instead of app tabs and screens, and "this website or the mobile app"
//   where the app says "this app".
// - "Can I use my existing account?" is left out: it compares the website with
//   the app (ui-structure/shell-and-public.md §4.4).
// - The app's support email and phone numbers are not published: the
//   renierexpress.com domain does not exist and the numbers are placeholders.
//   See docs/PLAN.md, findings.

/** Text, or a link inside a sentence. */
export type Part = string | { href: string; label: string };

export type Question = { question: string; answer: Part[] };
export type FaqSection = { heading: string; questions: Question[] };
/** A paragraph, or a bulleted list of items. */
export type TermsBlock = Part[] | { list: Part[][] };
export type TermsSection = { heading: string; blocks: TermsBlock[] };

const contactSupport = { href: "/contact-support", label: "Contact support" };

export const helpSections: FaqSection[] = [
  {
    heading: "Getting started",
    questions: [
      {
        question: "How do I place a booking?",
        answer: [
          "Select Book a delivery on Home. Enter the pickup address, delivery address and recipient details, review the fee, then confirm your booking.",
        ],
      },
      {
        question: "Why is my account pending?",
        answer: [
          "New accounts need administrator approval, which typically takes 1–2 business days. You will get a notification when your account is approved. You can update your name and mobile number in Profile while you wait.",
        ],
      },
      {
        question: "Can I book a same-day pickup?",
        answer: [
          "Yes, before the daily cutoff shown on the booking form, when a rider on a route today is near your pickup address. The rider has 10 minutes to accept. If the rider declines or does not answer, your pickup moves to the next day.",
        ],
      },
    ],
  },
  {
    heading: "Deliveries",
    questions: [
      {
        question: "What areas do you serve?",
        answer: [
          "We currently serve Metro Manila and select nearby areas. The booking form tells you if an address is outside the service area.",
        ],
      },
      {
        question: "How do I track my delivery?",
        answer: [
          "Open the order from the Orders page to see its status updates. While it is out for delivery, the order shows your rider and their last recorded location.",
        ],
      },
      {
        question: "What if nobody is home at delivery?",
        answer: [
          "Your rider will attempt delivery. If it is unsuccessful after the maximum attempts, the order is marked as failed. ",
          contactSupport,
          " to arrange a re-delivery.",
        ],
      },
      {
        question: "Can I cancel a booking?",
        answer: [
          "Bookings can be cancelled before they are assigned to a batch. Once a rider has picked up your package, cancellation is no longer possible.",
        ],
      },
      {
        question: "Where are my orders?",
        answer: [
          "Sign in and open the Orders page. Search by booking reference, recipient or delivery address.",
        ],
      },
    ],
  },
  {
    heading: "Payments and fees",
    questions: [
      {
        question: "What is the delivery fee?",
        answer: [
          "A flat delivery fee applies to each booking, regardless of distance within the service area. The booking form shows the current fee before you confirm.",
        ],
      },
      {
        question: "How does cash on delivery (COD) work?",
        answer: [
          "If you choose COD, your recipient pays the item amount plus the delivery fee on receipt. Enter the correct item amount when you book.",
        ],
      },
    ],
  },
  {
    heading: "Account and security",
    questions: [
      {
        question: "How do I change my account details?",
        answer: [
          "Open Profile from the account menu to edit your name and mobile number, or change your email and password. You need your current password. A new email is confirmed with a 6-digit code sent to it. Changing your password signs out your other devices.",
        ],
      },
      {
        question: "I forgot my password.",
        answer: [
          { href: "/forgot-password", label: "Request a password reset" },
          ". We email a 6-digit code to your account email. Enter it with your new password within 10 minutes. If the code does not arrive, request a new one after a minute.",
        ],
      },
    ],
  },
];

export const guidelineSections: FaqSection[] = [
  {
    heading: "Packaging requirements",
    questions: [
      {
        question: "How should I package my item?",
        answer: [
          "Items must be securely packaged to prevent damage in transit. Use a properly sized box and avoid overpacking that causes bulging or overhanging contents.",
        ],
      },
      {
        question: "Do I need special packaging for fragile items?",
        answer: [
          "Yes. Fragile items must be clearly labelled “FRAGILE” and have adequate internal padding (bubble wrap, foam and similar) to absorb impact.",
        ],
      },
      {
        question: "What can I send?",
        answer: [
          "Toy collectibles only: diecast cars, Hot Wheels, Tomica, figures and similar items. We do not carry general parcels.",
        ],
      },
    ],
  },
  {
    heading: "Size and weight limits",
    questions: [
      {
        question: "What is the maximum parcel weight?",
        answer: [
          "Parcels can weigh at most 2 kg. The booking form does not accept a heavier parcel.",
        ],
      },
      {
        question: "What are the maximum dimensions?",
        answer: [
          "Each side (length, width and height) can be at most 100 cm. The booking form does not accept a larger parcel. A rider may decline a parcel at pickup if it is bigger or heavier than what was booked.",
        ],
      },
    ],
  },
  {
    heading: "Prohibited items",
    questions: [
      {
        question: "What items are not accepted?",
        answer: [
          "We do not accept hazardous materials (flammable, explosive or corrosive), illegal or controlled substances, firearms or ammunition, cash in envelopes, and food or other perishables.",
        ],
      },
    ],
  },
  {
    heading: "Pickup preparation",
    questions: [
      {
        question: "What should I prepare for pickup?",
        answer: [
          "Have your package sealed, labelled and ready at the pickup address before the rider arrives. Make sure your contact number is reachable so the rider can coordinate.",
        ],
      },
      {
        question: "What if my rider does not arrive?",
        answer: [
          "Check the booking status on the Orders page. If your pickup is past the expected window, ",
          { href: "/contact-support", label: "contact support" },
          " immediately with your booking reference number.",
        ],
      },
    ],
  },
];

export const privacySections: FaqSection[] = [
  {
    heading: "Information we collect",
    questions: [
      {
        question: "Account information",
        answer: [
          "We collect the name, email address and contact number you give at registration and when you update your profile.",
        ],
      },
      {
        question: "Booking and order data",
        answer: [
          "We store pickup addresses, delivery addresses, recipient details and order history to carry out and manage your deliveries.",
        ],
      },
      {
        question: "Device and usage data",
        answer: [
          "We collect device identifiers and usage logs to improve the service and diagnose problems.",
        ],
      },
      {
        question: "Photos and signatures",
        answer: [
          "We store photos you or your rider take: your DCPH ID photo (for account approval), profile photo, item photos, pickup and delivery photos, and the recipient’s signature.",
        ],
      },
      {
        question: "Recipient details",
        answer: [
          "When you book, you give us your recipient’s name, contact number and address. Please share them only with your recipient’s permission.",
        ],
      },
      {
        question: "Location data",
        answer: [
          "Rider accounts share their location during active deliveries so deliveries can be tracked. Member accounts do not share background location. Rider location history is deleted after 48 hours.",
        ],
      },
    ],
  },
  {
    heading: "How we use your data",
    questions: [
      {
        question: "Service delivery",
        answer: [
          "Your data is used to process bookings, assign riders and send you notifications about status updates.",
        ],
      },
      {
        question: "Service improvement",
        answer: [
          "Aggregated, anonymised usage data helps us improve routing and service features.",
        ],
      },
      {
        question: "Legal compliance",
        answer: [
          "We may keep and share data as required to comply with applicable Philippine laws and regulations.",
        ],
      },
    ],
  },
  {
    heading: "Data sharing",
    questions: [
      {
        question: "Do you sell my data?",
        answer: ["No. We do not sell, rent or trade your personal data to any third party."],
      },
      {
        question: "Who can see my booking details?",
        answer: [
          "Your assigned rider can see the pickup and delivery addresses for active deliveries only. Administrators can access booking records for operational purposes.",
        ],
      },
    ],
  },
  {
    heading: "Service providers",
    questions: [
      {
        question: "Who processes data for us",
        answer: [
          "We use Railway (servers and database), Cloudflare R2 (photo storage), Brevo (email), Firebase Cloud Messaging (notifications) and Google Maps Platform (address search and maps in the app and on this website). Route lines may also be requested from the public OSRM routing service. Some of these providers store data outside the Philippines; we use them only to run the service.",
        ],
      },
    ],
  },
  {
    heading: "How long we keep data",
    questions: [
      {
        question: "Retention",
        answer: [
          "We keep personal data only as long as we need it to deliver your bookings and to meet legal, tax and accounting requirements. Booking and payment records are kept as Philippine tax rules require. When an older completed booking is cleaned up, the recipient’s name, contact number, addresses, item description and notes are removed from it and kept in an encrypted archive with no end date, so we can handle disputes and legal requests. Only administrators can open the archive, one booking at a time, and every opening is recorded. Delivery photos and signatures are deleted, not archived. Rider location history is deleted after 48 hours.",
        ],
      },
    ],
  },
  {
    heading: "Your rights",
    questions: [
      {
        question: "Access and correction",
        answer: [
          "You can view and update your profile information at any time on the Profile page.",
        ],
      },
      {
        question: "A copy of your data",
        answer: [
          "Download a copy of your data at any time from Download my data on the Profile page.",
        ],
      },
      {
        question: "Questions and complaints",
        answer: [
          "Contact our Data Protection Officer through the ",
          contactSupport,
          " page. You may also file a complaint with the National Privacy Commission.",
        ],
      },
      {
        question: "Account deletion",
        answer: [
          "You can ask for your account to be deleted from Delete account on the Profile page. An administrator reviews each request within 30 days. Your personal details are then removed; booking records are kept as required by law.",
        ],
      },
    ],
  },
  {
    heading: "Security and updates",
    questions: [
      {
        question: "How is my data secured?",
        answer: [
          "Data is encrypted in transit (HTTPS) and passwords are stored with one-way hashing; staff never see them. If a data breach puts your information at risk, we will notify you and the National Privacy Commission as the Data Privacy Act requires.",
        ],
      },
      {
        question: "Policy updates",
        answer: [
          "This Privacy Policy may be updated from time to time. Significant changes will be shown in the app and on this website for acceptance.",
        ],
      },
    ],
  },
];

export const termsSections: TermsSection[] = [
  {
    heading: "Acceptance of terms",
    blocks: [
      [
        "By using Renier Express, through this website or the mobile app, you agree to be bound by these Terms of Service. If you do not agree to these terms, stop using the service.",
      ],
    ],
  },
  {
    heading: "Eligibility",
    blocks: [
      [
        "Renier Express is a delivery service for DCPH (Diecast Philippines) members and their approved contacts. A valid, administrator-approved account is required to place bookings. New accounts go through an approval process that typically takes 1–2 business days.",
      ],
    ],
  },
  {
    heading: "Booking policy",
    blocks: [
      ["All bookings are subject to daily capacity limits and delivery area coverage."],
      {
        list: [
          [
            "Bookings for next-day delivery must be placed before the daily cutoff time shown on the booking form (Philippine time).",
          ],
          ["Same-day bookings are accepted subject to rider availability."],
          ["Bookings outside our service area will not be accepted."],
          [
            "Once a booking is assigned to a batch or picked up by a rider, cancellation is no longer possible.",
          ],
        ],
      },
    ],
  },
  {
    heading: "Payments and fees",
    blocks: [
      [
        "A flat delivery fee applies to each booking regardless of distance within the service area. The booking form shows the current fee before you confirm.",
      ],
      [
        "For cash on delivery (COD) orders, the recipient pays the declared item amount plus the delivery fee on receipt. Renier Express is not responsible for incorrect item amounts entered by the sender. Disputes about COD collection must be raised within 24 hours of delivery.",
      ],
    ],
  },
  {
    heading: "Sender responsibilities",
    blocks: [
      ["As a sender, you are responsible for:"],
      {
        list: [
          [
            "Making sure the item is properly packaged and within our size and weight limits: at most 100 cm on each side and 2 kg.",
          ],
          ["Giving accurate pickup and delivery addresses, and making sure someone is available."],
          [
            "Not sending prohibited items (see the ",
            { href: "/delivery-guidelines", label: "Delivery guidelines" },
            ").",
          ],
          ["Making sure the recipient’s contact details are correct."],
        ],
      },
    ],
  },
  {
    heading: "Limitation of liability",
    blocks: [
      ["Renier Express is not liable for:"],
      {
        list: [
          [
            "Loss or damage resulting from inaccurate address or contact information given by the sender.",
          ],
          [
            "Items that are prohibited, improperly packaged or over our size and weight limits (100 cm on each side, 2 kg).",
          ],
          ["Delays caused by force majeure events (weather, traffic, emergencies)."],
        ],
      },
      [
        "Renier Express is not liable for claims for lost or damaged goods raised later than 24 hours after the expected delivery date. Raise claims through the ",
        contactSupport,
        " page.",
      ],
    ],
  },
  {
    heading: "Account suspension and termination",
    blocks: [
      ["Renier Express may suspend or permanently close accounts that:"],
      {
        list: [
          ["Violate these Terms of Service."],
          ["Engage in fraudulent activity."],
          ["Abuse the platform or harass staff or riders."],
          ["Repeatedly give false information in bookings."],
        ],
      },
    ],
  },
  {
    heading: "Your account and data",
    blocks: [
      {
        list: [
          ["You can download a copy of your data from Download my data on the Profile page."],
          [
            "You can ask for your account to be deleted from Delete account on the Profile page. An administrator reviews each request within 30 days.",
          ],
          [
            "How we collect, use and keep personal data is explained in the ",
            { href: "/privacy-policy", label: "Privacy Policy" },
            ".",
          ],
        ],
      },
    ],
  },
  {
    heading: "Changes to terms",
    blocks: [
      [
        "We may update these Terms of Service. When the changes are significant, the app and this website will ask you to read and accept the new version before you continue.",
      ],
    ],
  },
  {
    heading: "Contact",
    blocks: [["For questions about these Terms of Service, see the ", contactSupport, " page."]],
  },
];
