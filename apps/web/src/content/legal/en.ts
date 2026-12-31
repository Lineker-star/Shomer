import type { LegalDocs } from "./types";

/**
 * DRAFTS for legal review. They describe what the software does today; anything only the operator can decide or supply
 * (legal entity, address, governing law, contact email) is marked "To be completed" instead of being invented.
 */
export const en: LegalDocs = {
  about: {
    title: "About Shomerr",
    intro:
      "Shomerr is a Christian streaming platform: films, series, kids’ cartoons and worship music from Africa and around the world.",
    sections: [
      {
        h: "What we do",
        p: [
          "We bring together faith-building content that families can watch safely, on a phone, a tablet or a computer.",
          "Every title needs verified rights before it is published, and titles for children need a separate safety review.",
        ],
      },
      {
        h: "The name",
        p: [
          "“Shomer” is a Hebrew word for a guardian or watchman. That is the role we want to play in your home.",
        ],
      },
      {
        h: "Who runs Shomerr",
        p: ["To be completed: legal name, registration number and address of the operator."],
      },
    ],
  },
  contact: {
    title: "Contact",
    intro: "The quickest way to reach us is a support request from your account.",
    sections: [
      {
        h: "Help with your account or a title",
        p: [
          "Sign in, open Account, then Help and support. We answer on that page and you can follow the conversation there.",
        ],
      },
      {
        h: "Reporting a post or comment",
        p: [
          "Use the menu next to the post or comment and choose Report. This is faster than writing to us.",
        ],
      },
      {
        h: "Rights holders",
        p: ["See the Rights and takedown page for what to send."],
      },
      {
        h: "Email and postal address",
        p: ["To be completed: public contact email and postal address."],
      },
    ],
  },
  help: {
    title: "Help",
    intro: "Short answers to the most common questions.",
    sections: [
      {
        h: "I cannot sign in",
        li: [
          "Check the spelling of your email address.",
          "Use “Forgot password” to receive a code by email. Look in the spam folder too.",
          "Codes expire. Ask for a new one if yours no longer works.",
        ],
      },
      {
        h: "A video does not play or keeps stopping",
        li: [
          "Check your connection, then reload the page.",
          "Choose a lower quality in the player if several are offered.",
          "Stop playback on other devices: your plan limits how many screens can watch at once.",
          "Some titles are only available in certain countries.",
        ],
      },
      {
        h: "Downloads",
        p: [
          "Titles that allow it show a download button. Downloads are for personal viewing and may stop playing when their licence ends or a title is withdrawn.",
        ],
      },
      {
        h: "Kids profiles",
        p: [
          "Create a kids profile under Profiles. It shows only titles reviewed for children, and leaving it needs the parent PIN.",
        ],
      },
      {
        h: "Delete my account or get my data",
        p: [
          "Open Account. You can download your data and ask for deletion there. Deletion happens after 30 days, and you can cancel it until then.",
        ],
      },
      {
        h: "Still stuck?",
        p: [
          "Open Account, then Help and support, and tell us what happened, on which device, and at what time.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of use",
    intro: "These terms explain what you can expect from Shomerr and what we ask of you.",
    sections: [
      {
        h: "1. Who we are",
        p: [
          "To be completed: legal name, address and registration of the operator that provides Shomerr.",
        ],
      },
      {
        h: "2. Your account",
        li: [
          "Give a working email address and keep your password to yourself.",
          "You are responsible for what happens on your account, including on its profiles.",
          "Children use Shomerr only through a kids profile created by a parent or guardian.",
          "Tell us at once if you think someone else is using your account.",
        ],
      },
      {
        h: "3. Watching",
        li: [
          "Titles are for private, personal viewing. Showing them in public, for example in a church service, needs separate permission.",
          "You may not copy, re-upload, sell or share titles, or try to get around access limits or protection.",
          "Titles can differ by country and can be withdrawn when rights end.",
          "Your plan sets how many screens can watch at once and what can be downloaded.",
        ],
      },
      {
        h: "4. Plans and payment",
        p: [
          "The price, currency and duration are shown before you pay. A Mobile Money plan is paid for one period at a time and does not renew by itself; we remind you before it ends.",
          "Rentals, purchases, vouchers and gifts follow the conditions shown when you buy or use them.",
          "Refunds are covered by the Refund policy.",
        ],
      },
      {
        h: "5. What you post",
        p: [
          "You keep the rights to your comments and posts and allow us to show them on Shomerr.",
          "They must respect the Community guidelines. We may hide or remove content and limit accounts that break them.",
        ],
      },
      {
        h: "6. Availability",
        p: [
          "We work to keep Shomerr running but cannot promise it will never be interrupted. Nothing in these terms limits rights that the law of your country gives you and that cannot be waived.",
        ],
      },
      {
        h: "7. Ending",
        p: [
          "You can delete your account at any time from Account. We may suspend an account that seriously or repeatedly breaks these terms and will say why, unless the law prevents it.",
        ],
      },
      {
        h: "8. Changes and law",
        p: [
          "We will announce important changes before they apply.",
          "To be completed: governing law, courts and any mediation body.",
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy",
    intro: "This page describes the information Shomerr handles, why, and the choices you have.",
    sections: [
      {
        h: "Who is responsible",
        p: ["To be completed: legal name, address and privacy contact of the operator."],
      },
      {
        h: "What we keep",
        li: [
          "Account: email address, a protected form of your password, language, country and time zone if you set them.",
          "Profiles: name, picture choice, age setting and preferences.",
          "Viewing: what each profile watched, how far, lists, ratings and follows. This is how “Continue watching” and recommendations work.",
          "Devices: type, name, last use and, if you allow notifications, a notification address.",
          "Payments: plan, amount, status and the payment reference. Card or Mobile Money secrets are handled by the payment provider, not stored by us.",
          "What you write: posts, comments, live chat, reports and support requests.",
          "Statistics: pages opened and titles clicked, with a random browser number, a country code and, when you are signed in, your account. We do not store your IP address in these statistics. They are not recorded on kids profiles, or when your browser sends “Do Not Track”.",
          "Searches that found nothing, without your name, so we can improve the catalogue.",
        ],
      },
      {
        h: "Why we use it",
        li: [
          "To provide the service you asked for: sign-in, playback, downloads, payments, support.",
          "To keep accounts and the community safe.",
          "To meet accounting and other legal duties.",
          "To understand what is watched and improve Shomerr.",
        ],
        p: [
          "To be completed after legal review: the legal basis for each purpose. We do not sell personal data and show no advertising.",
        ],
      },
      {
        h: "Who processes it for us",
        li: [
          "Supabase: database and sign-in, hosted in the European Union (Frankfurt).",
          "Vercel: website hosting.",
          "Cloudflare: video storage and delivery.",
          "Resend: service emails such as sign-in codes.",
          "Expo and your phone’s notification service, if you allow notifications in the app.",
          "The payment provider shown at checkout.",
        ],
      },
      {
        h: "How long we keep it",
        p: [
          "We keep account information while your account exists. After you ask for deletion there is a 30-day period in which you can change your mind; then your account, profiles and viewing history are deleted. Payment records stay for accounting but are detached from you.",
        ],
      },
      {
        h: "Your choices and rights",
        li: [
          "See and correct your details, download your data and delete your account under Account.",
          "Hide items from your viewing history under History, so they stop shaping recommendations.",
          "Turn notifications off at any time.",
          "Depending on your country, you may also object, limit a use, or complain to your data protection authority.",
        ],
      },
      {
        h: "Browser storage",
        p: [
          "We use cookies and browser storage to keep you signed in, remember your profile, device, language and theme, make pages available offline, and hold the random number used for statistics. There are no advertising cookies.",
        ],
      },
    ],
  },
  "kids-privacy": {
    title: "Kids privacy",
    intro: "Kids profiles are made to show less, collect less and keep parents in charge.",
    sections: [
      {
        h: "Created by a parent",
        p: [
          "Only the account holder can create a kids profile, and must confirm being the parent or legal guardian. Children do not open their own accounts.",
        ],
      },
      {
        h: "What a kids profile keeps",
        p: [
          "The name you give it (a nickname is enough), its picture, its age setting, and what was watched, so that a child can continue an episode.",
        ],
      },
      {
        h: "What we do not do",
        li: [
          "No visit statistics are recorded on a kids profile.",
          "No advertising and no advertising trackers.",
          "No promotional notifications.",
          "No posting on the community wall, no commenting and no live chat.",
        ],
      },
      {
        h: "What parents can do",
        li: [
          "Set a PIN that is needed to leave the kids space.",
          "See what was watched and hide items from the history.",
          "Edit or delete the profile at any time, which also deletes its history.",
        ],
      },
      {
        h: "Questions",
        p: [
          "Write to us from Account, then Help and support. To be completed: a direct privacy contact for parents.",
        ],
      },
    ],
  },
  "content-policy": {
    title: "Content policy",
    intro: "What we publish, and what we refuse.",
    sections: [
      {
        h: "What belongs on Shomerr",
        p: [
          "Christian films, series, documentaries, teaching, music and children’s programmes that build faith, hope and family life.",
        ],
      },
      {
        h: "What we refuse",
        li: [
          "Content whose rights are not verified.",
          "Hatred or contempt for any person or group.",
          "Sexual content, and violence shown for its own sake.",
          "Anything that endangers or exploits children.",
          "False promises of healing or wealth in exchange for money, and other deception.",
        ],
      },
      {
        h: "Content for children",
        p: [
          "A title appears on kids profiles only after a person on our team has reviewed it as safe for children.",
        ],
      },
      {
        h: "Age ratings",
        p: ["Titles carry an age rating, and each profile shows only what fits its setting."],
      },
      {
        h: "Tell us",
        p: [
          "If a title does not respect this policy, send us a request from Account, then Help and support, with the name of the title and the moment concerned.",
        ],
      },
    ],
  },
  "community-guidelines": {
    title: "Community guidelines",
    intro:
      "The wall, comments and live chat are places to encourage one another. These rules keep them that way.",
    sections: [
      {
        h: "Please do",
        li: [
          "Speak with respect, also when you disagree.",
          "Share prayer requests and testimonies in your own words.",
          "Protect privacy: leave out other people’s names, addresses, phone numbers and health details unless they agreed.",
        ],
      },
      {
        h: "Not allowed",
        li: [
          "Insults, threats, harassment or hatred against a person, church, people or religion.",
          "Sexual content, or anything that endangers a child.",
          "Asking for money, selling, spam or repeated messages.",
          "False claims presented as fact that could harm someone, such as telling people to stop medical treatment.",
          "Pretending to be someone else.",
          "Links to pirated content.",
        ],
      },
      {
        h: "Report and block",
        p: [
          "Use the menu next to a post or comment to report it or to block its author. You will no longer see a blocked person’s posts, and they are not told.",
          "Content reported by several people can be hidden automatically until our team has looked at it.",
        ],
      },
      {
        h: "What we do",
        p: [
          "We can restore content, hide it, delete it, or stop an account from posting. If you think we made a mistake, write to us from Account, then Help and support.",
        ],
      },
      {
        h: "In danger or in crisis?",
        p: [
          "Shomerr is not an emergency service. If you or someone else is in danger, call your local emergency number or go to someone you trust near you.",
        ],
      },
    ],
  },
  takedown: {
    title: "Rights and takedown",
    intro:
      "If you believe a title on Shomerr uses your work without permission, tell us and we will look into it.",
    sections: [
      {
        h: "What to send",
        li: [
          "Your name, and the organisation you represent if any.",
          "The work concerned and proof that you hold the rights or act for the holder.",
          "The address of the page on Shomerr.",
          "How we can reach you.",
          "A statement that the information is accurate.",
        ],
      },
      {
        h: "Where to send it",
        p: [
          "To be completed: dedicated rights email and postal address. Until then, use Account, then Help and support.",
        ],
      },
      {
        h: "What happens next",
        li: [
          "We check the request and may ask for more details.",
          "We can take the title offline while we check.",
          "We tell the person who supplied the title, who may answer.",
          "We remove the title or put it back, and tell you the result.",
        ],
      },
      {
        h: "False claims",
        p: ["Knowingly false claims harm creators and can have legal consequences."],
      },
    ],
  },
  refund: {
    title: "Refund policy",
    intro: "Proposed rules for payments. They need legal review before payments open.",
    sections: [
      {
        h: "When we refund",
        li: [
          "You were charged twice for the same thing.",
          "You were charged but did not receive access, and we cannot fix it.",
          "A rented or bought title does not play because of a fault on our side that we cannot fix.",
        ],
      },
      {
        h: "When we normally do not",
        li: [
          "A plan period, rental or purchase that has already been used.",
          "Vouchers and gifts that have already been used.",
          "Problems caused by your connection or an unsupported device.",
        ],
      },
      {
        h: "How to ask",
        p: [
          "Open Account, then Help and support, and give the date, amount and payment reference from your billing history. Refunds go back by the payment method you used where that is possible.",
        ],
      },
      {
        h: "Your legal rights",
        p: [
          "This policy does not reduce any right to withdraw or be refunded that the law of your country gives you.",
          "To be completed after legal review: time limits for asking and for answering.",
        ],
      },
    ],
  },
};
