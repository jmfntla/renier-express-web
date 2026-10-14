// Help, guidelines, privacy, terms and contact text, copied from renier-express
// mobile/lib/screens/common/support_screens.dart and terms_of_service_screen.dart.
// Changes from the app, each kept deliberately:
// - Website wording ("Orders page", "Profile", "notification") instead of app tabs.
// - The delivery fee and daily cutoff are admin settings, so the booking form
//   shows the current values instead of the app's fixed "PHP 100" and "8:00 PM".
// - Password reset and same-day pickup describe what the backend does (emailed
//   code; a nearby rider has 10 minutes to accept).
// - The app's support email and phone numbers are not published: the
//   renierexpress.com domain does not exist and the numbers are placeholders.
//   See docs/PLAN.md, findings.

/** Text, or a link inside a sentence. */
export type Part = string | { href: string; label: string };

export type Question = { question: string; answer: Part[] };
export type FaqSection = { heading: string; questions: Question[] };
export type TermsSection = { heading: string; paragraphs?: Part[][]; list?: string[] };

const contactSupport = { href: "/contact-support", label: "Contact support" };

export const helpSections: FaqSection[] = [
  {
    heading: "Getting started",
    questions: [
      {
        question: "Can I use my existing account?",
        answer: ["Yes. Sign in with the email and password you use for Renier Express."],
      },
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
          "Yes. Fragile items must be clearly labelled “FRAGILE” and have enough internal padding (bubble wrap, foam and similar) to absorb impact. Tick Fragile when you book.",
        ],
      },
      {
        question: "Can I send liquids?",
        answer: [
          "Liquids are accepted only if sealed in leak-proof, airtight containers and wrapped in absorbent material inside the outer packaging.",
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
          "Parcels must not exceed 30 kg. Heavier items may be declined or need a separate arrangement.",
        ],
      },
      {
        question: "What are the maximum dimensions?",
        answer: [
          "The maximum parcel size is 60 cm × 60 cm × 60 cm. Oversized items may be declined at the rider’s discretion.",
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
          "We do not accept hazardous materials (flammable, explosive or corrosive), illegal or controlled substances, firearms or ammunition, cash in envelopes, and perishables without proper cold packaging.",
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
          " with your booking reference.",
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
        question: "Location data",
        answer: [
          "Rider accounts share their location during active deliveries so deliveries can be tracked. Member accounts do not share background location.",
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
    heading: "Your rights",
    questions: [
      {
        question: "Access and correction",
        answer: ["You can view and update your profile information at any time in Profile."],
      },
      {
        question: "Account deletion",
        answer: [
          "To request deletion of your account and its data, ",
          { href: "/contact-support", label: "contact support" },
          ". We will process your request within 30 days.",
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
          "We use industry-standard encryption for data in transit (HTTPS) and at rest. Passwords are stored using one-way hashing and are never visible to staff.",
        ],
      },
      {
        question: "Policy updates",
        answer: [
          "This Privacy Policy may be updated from time to time. Significant changes will be announced in a notification.",
        ],
      },
    ],
  },
];

export const termsSections: TermsSection[] = [
  {
    heading: "Acceptance of terms",
    paragraphs: [
      [
        "By using Renier Express, through this website or the mobile app, you agree to be bound by these Terms of Service. If you do not agree to these terms, stop using the service.",
      ],
    ],
  },
  {
    heading: "Eligibility",
    paragraphs: [
      [
        "Renier Express is a delivery service for DCPH (Dachshund Club of the Philippines) members and their approved contacts. A valid, administrator-approved account is required to place bookings. New accounts go through an approval process that typically takes 1–2 business days.",
      ],
    ],
  },
  {
    heading: "Booking policy",
    list: [
      "All bookings are subject to daily capacity limits and delivery area coverage.",
      "Bookings for next-day delivery must be placed before the daily cutoff time shown on the booking form (Philippine time).",
      "Same-day bookings are accepted subject to rider availability.",
      "Bookings outside our service area will not be accepted.",
      "Once a booking is assigned to a batch or picked up by a rider, cancellation is no longer possible.",
    ],
  },
  {
    heading: "Payments and fees",
    paragraphs: [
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
    paragraphs: [["As a sender, you are responsible for:"]],
    list: [
      "Making sure the item is properly packaged and within our size and weight limits.",
      "Giving accurate pickup and delivery addresses, and making sure someone is available.",
      "Not sending prohibited items (see the Delivery guidelines).",
      "Making sure the recipient’s contact details are correct.",
    ],
  },
  {
    heading: "Limitation of liability",
    paragraphs: [["Renier Express is not liable for:"]],
    list: [
      "Loss or damage resulting from inaccurate address or contact information given by the sender.",
      "Items that are prohibited, improperly packaged or over our size and weight limits.",
      "Delays caused by force majeure events (weather, traffic, emergencies).",
      "Claims for lost or damaged goods raised later than 24 hours after the expected delivery date.",
    ],
  },
  {
    heading: "Account suspension and termination",
    paragraphs: [
      [
        "Renier Express may suspend or permanently close accounts that violate these Terms of Service, engage in fraudulent activity, abuse the platform or harass staff or riders, or repeatedly give false information in bookings.",
      ],
    ],
  },
  {
    heading: "Changes to terms",
    paragraphs: [
      [
        "Renier Express may update these Terms of Service at any time. Continued use of the service after a change means you accept the revised terms. Significant changes will be announced in a notification.",
      ],
    ],
  },
  {
    heading: "Contact",
    paragraphs: [["For questions about these Terms of Service, see ", contactSupport, "."]],
  },
];

export const supportTips = [
  "Your booking reference",
  "Your registered name or email",
  "A clear description of the issue",
];
