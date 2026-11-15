// Contact Support in renier-express mobile/lib/screens/common/support_screens.dart
// (ContactSupportScreen, origin/main be24679). The app lists these two Facebook
// contacts in place of the old placeholder email and phone numbers.
export const supportContacts = [
  { name: "Renier Alvarez", href: "https://www.facebook.com/renier.alvarez.1" },
  { name: "Nette Flores", href: "https://www.facebook.com/borjnethe" },
] as const;

export const supportIntro = {
  heading: "We’re here to help",
  text: "Reach us through any of the channels below. Our support team is available Monday to Saturday, 8:00 AM to 8:00 PM (Philippine Time).",
};

export const supportHours = [
  { day: "Monday to Friday", hours: "8:00 AM to 8:00 PM" },
  { day: "Saturday", hours: "8:00 AM to 5:00 PM" },
  { day: "Sunday and holidays", hours: "Closed" },
] as const;

export const supportTips = [
  "Include your booking reference number",
  "Provide your registered name or email",
  "Describe the issue as clearly as possible",
] as const;
