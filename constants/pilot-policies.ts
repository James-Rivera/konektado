type PolicySection = {
  heading: string;
  paragraphs: string[];
};

export type PilotPolicy = {
  title: string;
  introduction: string;
  sections: PolicySection[];
};

export const pilotContactEmail = 'jamescarlorivera52@gmail.com';
export const pilotPolicyEffectiveDate = '29 November 2026';

export const termsOfService: PilotPolicy = {
  title: 'Terms of Service',
  introduction:
    'Konektado is a jobs and services marketplace for adults who live in Barangay San Pedro, City of Sto. Tomas, Batangas. The Konektado capstone team and Barangay San Pedro jointly operate the pilot.',
  sections: [
    {
      heading: 'Your account',
      paragraphs: [
        'You must be at least 18 years old and currently live in Barangay San Pedro to use a pilot account. Provide accurate information, use your own account, and keep your password and verification codes private.',
        'You can browse eligible listings before barangay verification. Posting, messaging, saving, hiring, and reviewing require verification and, where applicable, a completed Work Profile or Hiring Profile.',
        'If you choose to verify, submit your own current documents and selfie. Authorized barangay reviewers check identity and residency. Check a resident’s qualifications and any required licences before agreeing to work.',
      ],
    },
    {
      heading: 'Jobs, services, and payments',
      paragraphs: [
        'Describe work, pricing, availability, and qualifications accurately. Offer services permitted by Konektado and applicable law. Before starting work, agree directly with the other resident on the scope, timing, price, payment, and how you will handle cancellation.',
        'Residents choose whom to work with and are responsible for the agreements they make. Use Messages to coordinate and Mark Hired when you select a worker for a job. Residents handle payments, refunds, and work disagreements directly. Konektado has no in-app payment, escrow, or refund service.',
      ],
    },
    {
      heading: 'Conduct and reporting',
      paragraphs: [
        'Use the app respectfully and lawfully. Impersonation, fraud, harassment, discrimination, spam, and misleading listings or reviews are prohibited. Share material you have permission to share. Keep IDs, passwords, verification codes, and other private information out of public posts and reviews.',
        'Use the in-app reporting tools where available to report unsafe behavior or misleading content. Authorized barangay administrators review platform complaints and decide what action to take within the app.',
      ],
    },
    {
      heading: 'Privacy and changes',
      paragraphs: [
        'The Privacy Policy explains how Konektado handles account details, marketplace activity, and verification information.',
        'Konektado may update these Terms as the pilot changes. Your rights under applicable Philippine law remain available.',
      ],
    },
  ],
};

export const privacyPolicy: PilotPolicy = {
  title: 'Privacy Policy',
  introduction:
    'The Konektado capstone team and Barangay San Pedro jointly operate the pilot for adult residents of Barangay San Pedro, City of Sto. Tomas, Batangas, and oversee how pilot data is handled.',
  sections: [
    {
      heading: 'What we collect and why',
      paragraphs: [
        'Account and profile information includes your email, name, date of birth, address or area, and the services you offer or need. We use this information to manage your account, check eligibility, send signup or recovery codes, build your profile, and show relevant listings. Your service preferences help order content on Home.',
        'If you choose to verify, we collect your contact number, identity or residency documents, and a selfie. We use the number to confirm your contact details. Authorized barangay reviewers use the documents and selfie to check your identity and residency. You can defer verification and continue browsing.',
        'We process listings, profile content, photos, saved listings, messages and images, hiring activity, reviews, and reports to show listings, support coordination, deliver updates, and review reports or misuse.',
      ],
    },
    {
      heading: 'Who can see your data',
      paragraphs: [
        'Other residents can see information you make visible on profiles and listings, such as your display name, approximate location, services, and applicable photos and ratings. Birthdates, exact address details, IDs, and verification selfies are kept out of public profiles.',
        'Conversation participants can see the messages and images shared in their conversation. Authorized staff can access relevant information within their verification or report review roles. Verification files are stored privately. Your verification selfie is kept separate from your public profile photo.',
        'Service providers support account authentication, data hosting, private file storage, and message delivery for verification and account updates. Information may also be disclosed where required by law.',
      ],
    },
    {
      heading: 'Verification file retention',
      paragraphs: [
        'We keep barangay certificates, IDs, and selfies for up to one year after your verification request is approved, receives a final rejection, or is withdrawn. If your request is still pending when your account closes or the pilot ends, the period starts on that date. We may keep files longer if required by law.',
        'At the end of that period, the capstone team’s designated data custodian is responsible for securely deleting the files and recording the deletion. A designated Barangay San Pedro representative reviews the record.',
      ],
    },
    {
      heading: 'Your privacy rights',
      paragraphs: [
        'Under the Philippine Data Privacy Act, you may request access to or correction of your data, or request erasure or blocking where available. You may object to certain uses or request data portability where applicable. Where processing relies on consent, you may withdraw it.',
        'Contact us using the email below to exercise your rights. We may need to verify your identity. You can also file a complaint with the Philippine National Privacy Commission.',
      ],
    },
  ],
};
