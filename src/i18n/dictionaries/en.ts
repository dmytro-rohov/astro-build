/**
 * English UI texts. This file defines the dictionary shape —
 * every other language must provide the same keys.
 *
 * Placeholders like {name} are filled with `format()` from "@/i18n".
 */
export const en = {
  meta: {
    /** Open Graph locale, e.g. "en_US". */
    ogLocale: "en_US",
    /** Text direction: "ltr" or "rtl" (Arabic, Hebrew…). */
    dir: "ltr",
    titleTemplate: "{title} | {siteName}",
  },

  /** `on` completes the hours status "opens {day} at 9:00" (Polish: "w poniedziałek", "we wtorek"). */
  days: {
    mo: { short: "Mon", long: "Monday", on: "on Monday" },
    tu: { short: "Tue", long: "Tuesday", on: "on Tuesday" },
    we: { short: "Wed", long: "Wednesday", on: "on Wednesday" },
    th: { short: "Thu", long: "Thursday", on: "on Thursday" },
    fr: { short: "Fri", long: "Friday", on: "on Friday" },
    sa: { short: "Sat", long: "Saturday", on: "on Saturday" },
    su: { short: "Sun", long: "Sunday", on: "on Sunday" },
  },

  sections: {
    hoursTitle: "Opening hours",
    closed: "Closed",
    address: "Address",
    phone: "Phone",
    email: "Email",
    openInMaps: "Open in maps",
    directions: "Get directions",
    /** Live status of the opening hours (computed in the browser): "Open now · until 18:00". */
    openNow: "Open now",
    openUntil: "until {time}",
    opensToday: "opens today at {time}",
    opensTomorrow: "opens tomorrow at {time}",
    opensOn: "opens {day} at {time}",
    today: "Today",
    mapLoad: "Show the map",
    mapTitle: "Map: {place}",
    popularPlan: "Most popular",
    planPrice: "Price",
    planIncluded: "Included",
    planExcluded: "Not included",
    rating: "Rating: {value} out of 5",
    contactBar: "Contact details",
    scheduleTime: "Time",
    scheduleClass: "Class",
    scheduleInstructor: "Instructor",
    scheduleLevel: "Level",
    scheduleRoom: "Room",
    scheduleDay: "Day",
    embedLoad: "Show content from {provider}",
    embedNotice: "This content is loaded from {provider}. After you click, {provider} may set cookies and receive your IP address.",
    embedRemember: "Show external content on this site without asking",
    embedOpen: "Open in {provider}",
    step: "Step {number}",
    gallery: "Gallery",
    /** Review count under an overall rating, by plural category (Intl.PluralRules). */
    reviews: { one: "{count} review", few: "{count} reviews", many: "{count} reviews", other: "{count} reviews" },
    /** Title of the contact card in the about "bio" layout. */
    letsTalk: "Let's talk",
  },

  /** faq variants: split-contact card, categories, search. */
  faq: {
    contactTitle: "Still have a question?",
    contactText: "We will gladly answer it. Get in touch.",
    /** Questions without a category when the others have one. */
    other: "Other",
    searchLabel: "Search the questions",
    searchPlaceholder: "What are you looking for?",
    filters: "Question topics",
    all: "All",
    /** Result count while searching, by plural category (Intl.PluralRules). */
    results: { one: "{count} question found", few: "{count} questions found", many: "{count} questions found", other: "{count} questions found" },
    noResults: "No question matches “{query}”.",
    askLead: "Didn't find your question?",
    ask: "Ask us",
  },

  slider: {
    previous: "Previous",
    next: "Next",
    label: "Scrollable list",
    page: "Show {number} of {count}",
    /** Toggle of a moving band of logos (pressed = stopped). */
    pause: "Pause scrolling",
  },

  // v3.13: before/after comparison (components/widgets/Compare.astro); the slider is named "<label>: <before> / <after>".
  compare: {
    before: "Before",
    after: "After",
    label: "Comparison",
  },

  lightbox: {
    label: "Photo viewer",
    close: "Close",
    previous: "Previous photo",
    next: "Next photo",
    status: "Photo {number} of {count}",
    /** v3.12: a gallery photo without a description, named by its gallery. */
    item: "{title}: photo {number} of {count}",
  },

  common: {
    skipToContent: "Skip to content",
    backToHome: "Back to home page",
    /** v3.12: after a link that opens a new tab, for screen readers. */
    newTab: "(opens in a new tab)",
  },

  nav: {
    label: "Main navigation",
    menu: "Menu",
    home: "Home",
    features: "Features",
    components: "Components",
    contact: "Contact",
    /** v3.10: the menu words of the section types (a one-page site's menu, src/site/menu.ts). */
    sections: {
      about: "About",
      services: "Services",
      features: "Features",
      pricing: "Pricing",
      process: "How it works",
      team: "Team",
      testimonials: "Reviews",
      gallery: "Gallery",
      faq: "FAQ",
      schedule: "Schedule",
      posts: "Blog",
      "hours-location": "Location",
      contact: "Contact",
    },
  },

  footer: {
    product: "Product",
    legal: "Legal",
    privacyPolicy: "Privacy policy",
    cookieSettings: "Cookie settings",
    copyright: "© {year} {siteName}. All rights reserved.",
    contact: "Contact",
    ctaTitle: "Questions? We're happy to help.",
    getInTouch: "Get in touch",
    follow: "Follow us",
  },

  // v3.7: the Factory easter eggs (src/site/signature.ts), v3.34 its marks (src/site/branding.ts). "Mytko Factory" is a
  // brand name, not translated.
  signature: {
    comment: "{siteName} was built with Mytko Website Factory: {url}",
    commentHint: "Curious how it works? Open the browser console (F12), something is waiting for you there.",
    console: "This website was built with Mytko Website Factory. Want one like it for your business? {url}",
    consoleHint: "Psst… the next secret is waiting at {url}",
    /** v3.34: the strip under the footer, "Made with ♥ | Mytko Factory" ({heart} is the heart icon). */
    made: "Made with {heart}",
    /** v3.34: what a screen reader says for the strip and the tab (the heart in words). */
    sentence: "Made with love by Mytko Factory.",
    /** v3.34: the tab at the right edge, shown when it opens. */
    cta: "Want a website like this?",
    /** v3.34: the line of the Factory's welcome screen. */
    loading: "We build websites with {heart}",
    /** v3.18: the footer's link to the Factory's form for reporting illegal content (EU DSA). */
    report: "Report content",
    humans: {
      team: "TEAM",
      owner: "Website owner",
      website: "Website",
      madeWith: "Built with",
      studio: "Studio",
      site: "SITE",
      language: "Language",
      updated: "Last update",
      technology: "Technology",
    },
  },

  // v3.9: blog lists (posts section) and post pages (layout.article).
  blog: {
    empty: "The first posts are coming soon.",
    readMore: "Read more",
    allPosts: "All posts",
    showMore: "Show more posts",
    filterLabel: "Categories",
    filterAll: "All",
    published: "Published {date}",
    updated: "Updated {date}",
    readingTime: "{minutes} min read",
    toc: "Contents",
    related: "Read also",
    newer: "Newer post",
    older: "Older post",
    share: "Share",
    copyLink: "Copy link",
    copied: "Link copied",
    shareEmail: "E-mail",
    tags: "Tags",
    progress: "Reading progress",
    author: "Author",
    ctaTitle: "Have a question? We are happy to help.",
    ctaText: "Write or call us, we will reply as soon as we can.",
    ctaButton: "Contact us",
    photos: "Photos",
    breadcrumb: "Breadcrumb",
    rss: "RSS feed",
    feedDescription: "Posts from {siteName}.",
  },

  cookies: {
    title: "Optional analytics",
    description:
      "We use optional Google Analytics cookies to understand how visitors use this website. Analytics stays disabled unless you accept it.",
    privacyLink: "Privacy policy",
    reject: "Reject",
    accept: "Accept analytics",
    acceptAll: "Accept all",
    customize: "Choose",
    save: "Save my choice",
    titleMany: "Your privacy choices",
    descriptionMany: "This website can use optional technologies: they stay off until you allow them. You can change your choice at any time under Cookie settings.",
    /** v3.28.1: the banner's text when the only optional use is Mytko Factory Analytics (no cookies, no Google). */
    descriptionFactory: "With your consent we count visits to this website (Mytko Factory statistics, without cookies). Nothing starts until you accept.",
    categories: "Categories",
    necessary: "Necessary (always on)",
    necessaryText: "What the website needs to work, like remembering this choice. They cannot be switched off.",
    functional: "External content",
    functionalText: "Maps, videos and booking from {providers} load without a click. Their providers receive your IP address and may set cookies.",
    analytics: "Analytics",
    analyticsText: "Visit statistics ({providers}) help us understand how the website is used.",
    marketing: "Marketing",
    marketingText: "Advertising and remarketing tools ({providers}).",
  },

  contactForm: {
    eyebrow: "Contact",
    title: "Let’s build something together.",
    description: "Send a message and we will get back to you as soon as possible.",
    descriptionNoForm: "Call or write to us, and we will get back to you as soon as possible.",
    detailsTitle: "Contact details",
    nameLabel: "Name",
    emailLabel: "Email",
    emailHint: "We will use this email only to reply to your message.",
    phoneLabel: "Phone",
    addressLabel: "Address",
    callTitle: "Call us",
    writeTitle: "Send an email",
    visitTitle: "Visit us",
    directions: "Get directions",
    mapTitle: "Map: {place}",
    subjectLabel: "Subject",
    messageLabel: "Message",
    /** v3.27.2: the label of the hidden field only a bot fills in (the honeypot): no autofill takes it for a website field. */
    honeypotLabel: "Leave this field empty",
    selectPlaceholder: "Choose…",
    privacyBefore: "I accept the",
    privacyLink: "privacy policy",
    privacyAfter: ".",
    /** v3.12: above the form, explains the mark of required fields. */
    requiredNote: "Fields marked * are required.",
    submit: "Send message",
    sending: "Sending message…",
    success: "Your message has been sent successfully.",
    correctFields: "Please correct the highlighted fields.",
    invalidSubmission: "Invalid form submission.",
    genericError: "Something went wrong. Please try again later.",
    rateLimited: "Too many messages. Please try again in a few minutes.",
    methodNotAllowed: "Method not allowed.",
    errors: {
      nameRequired: "Name is required.",
      nameTooShort: "Name must be at least {min} characters.",
      nameTooLong: "Name can be at most {max} characters.",
      emailRequired: "Email is required.",
      emailInvalid: "Enter a valid email address.",
      emailTooLong: "Email can be at most {max} characters.",
      subjectTooLong: "Subject can be at most {max} characters.",
      messageRequired: "Message is required.",
      messageTooShort: "Message must be at least {min} characters.",
      messageTooLong: "Message can be at most {max} characters.",
      privacyRequired: "You need to accept the privacy policy.",
      fieldRequired: "{label}: this field is required.",
      fieldTooShort: "{label}: at least {min} characters.",
      fieldTooLong: "{label}: at most {max} characters.",
      checkboxRequired: "Tick this box to send the message.",
      telInvalid: "Enter a valid phone number.",
      optionInvalid: "Choose one of the options.",
      dateInvalid: "Enter a valid date.",
      numberInvalid: "Enter a number.",
    },
  },

  email: {
    heading: "New message from {siteName}",
    subjectWithTopic: "{siteName} contact: {subject}",
    subjectFromName: "{siteName} contact from {name}",
    name: "Name",
    email: "Email",
    subject: "Subject",
    noSubject: "No subject",
    checked: "yes",
    message: "Message",
  },

  pages: {
    notFound: {
      title: "Page not found",
      heading: "Page not found",
      description: "The page you are looking for does not exist or has been moved.",
    },
    serverError: {
      title: "Server error",
      heading: "Something went wrong",
      description: "An unexpected error occurred. Please try again in a moment.",
    },
    privacy: {
      title: "Privacy policy",
      heading: "Privacy policy",
      description: "How {name} processes personal data and uses cookies.",
      controllerHeading: "Data controller",
      controllerText: "The controller of your personal data is {name}{address}.",
      contactText: "For any questions about your data, write to {email}.",
      dataHeading: "What data we process",
      formDataText: "When you use the contact form, we process the data you enter in it:",
      noFormText: "This website has no contact form. When you write to us or call us, we process only the data you give us.",
      serverLogsText: "Our hosting provider also records technical data (IP address, date and time of the request) for security reasons.",
      /** v3.28.1: site.privacy.ipOnTheFly: the host uses visitors' IP addresses only on the fly, it keeps no visit logs. */
      ipText: "The server that displays this website processes your IP address only on the fly, to deliver the page and protect it against abuse (request limits). We do not store the address. The legal basis is our legitimate interest in the website's security (Art. 6(1)(f) GDPR).",
      /** v3.30: site.privacy.basicStats: the host counts page views on the server, without cookies or IP addresses. */
      basicStatsText: "The server of this website also counts page views for its owner, without cookies and without storing your IP address: which page was opened, where the visit came from (only the referring site's name, such as google.com, or campaign parameters) and the type of device. Only daily totals are kept, with no identifier, so nobody can be recognised or followed with them. Mytko Factory (Dmytro Rohov, Wrocław, Poland) keeps these statistics on the owner's behalf on servers in the EU for 25 months; encrypted backups may keep them up to 6 months longer. The legal basis is the owner's legitimate interest in knowing how the website is used (Art. 6(1)(f) GDPR).",
      purposeHeading: "Purpose and legal basis",
      purposeText: "We use the data to reply to your message and to keep the website secure, on the basis of our legitimate interest (Art. 6(1)(f) GDPR) and of taking steps at your request before entering into a contract (Art. 6(1)(b) GDPR).",
      processorsHeading: "Who processes the data on our behalf",
      processorsText: "To run this website, these providers process the data on our behalf:",
      retentionHeading: "How long we keep the data",
      retentionText: "Messages from the form go to the site owner's mailbox. They are kept there for as long as needed to handle your request, and then for up to 12 months in case of follow-up questions.",
      retentionNoFormText: "Messages are kept in the site owner's mailbox for as long as needed to handle your request, and then for up to 12 months in case of follow-up questions.",
      serverLogsRetentionText: "Server logs are kept for up to {days}.",
      rightsHeading: "Your rights",
      rightsText: "You have the right to access, rectify, erase and restrict the processing of your data, to object to processing, to data portability and to lodge a complaint with the data protection authority.",
      cookiesHeading: "Cookies and analytics",
      cookiesText: "Optional analytics cookies (Google Analytics) are used only after you give consent. You can change or withdraw your consent at any time.",
      noCookiesText: "This website does not use analytics or advertising cookies. A small entry in your browser storage may remember your cookie choice.",
      /** v3.34: the Factory's welcome screen and tab remember in sessionStorage that they were shown (src/site/branding.ts). */
      preloaderStorageText: "Until you close the tab, your browser also remembers (with no data about you) that the welcome screen has been shown.",
      tabStorageText: "Until you close the tab, your browser also remembers (with no data about you) that the Mytko Factory tab at the edge of the screen has already slid out once.",
      factoryAnalyticsText: "With your consent, this website counts visits for its owner using Mytko Factory Analytics: the pages viewed, where the visit came from (referring site, campaign parameters), device type and clicks, e.g. on the phone number or a form submission (without the message content). No cookies are stored: a random identifier kept only in this browser tab links the pages of one visit and disappears when the tab is closed. Your IP address and full browser data are not stored, and nothing links your visits across different websites. The legal basis is your consent (Art. 6(1)(a) GDPR and Art. 399 of the Polish Electronic Communications Law); you can withdraw it at any time in the cookie settings, without affecting earlier processing. Mytko Factory (Dmytro Rohov, Wrocław, Poland) processes this data on behalf of the website owner on servers in the EU. We keep detailed records for 180 days and daily summary statistics, without any identifier, for 25 months; in encrypted backups the data may remain up to 6 months longer. Because the statistics do not let us recognise you, a request about your data should say when you visited and which pages.",
      /** v3.35: the owner's own tools of one category (site.analytics.own), named. */
      ownToolsText: "With your consent in the “{category}” category, this website also uses tools chosen by its owner: {providers}. Their providers may set cookies and process your data (such as your IP address) under their own privacy policies. You can change or withdraw your consent at any time in the cookie settings.",
      embedsText: "Some pages show content from {providers} (maps, booking or video). It loads only after you click it or once you allow external content; from then on the provider receives your IP address and may set its own cookies under its own privacy policy.",
      aiText: "The texts and layout of this website were prepared with the help of artificial intelligence in Mytko Factory.",
      updated: "Last updated: {date}",
    },
    contactSent: {
      title: "Message sent",
      heading: "Thank you for your message",
      description: "We have received your message and will reply as soon as possible.",
    },
    contactFailed: {
      title: "Message not sent",
      heading: "Your message could not be sent",
      description: "Please check the form and try again in a few minutes.",
      back: "Back to the contact form",
    },
    contact: {
      title: "Contact",
      description: "Get in touch using the contact form.",
    },
  },
  /** v3.19: the preview in its own tab, for its owner: the round button and the editor's panel it slides in. */
  editorPanel: {
    open: "Edit the site",
    close: "Close the editing panel",
    panel: "Mytko Factory editing panel",
    attach: "Bring the editing panel back to the page",
    drag: "Drag the panel",
    save: "Save",
    cancel: "Cancel",
    bold: "Bold",
    italic: "Italic",
    undo: "Undo",
    redo: "Redo",
    clear: "Clear formatting",
    plainOnly: "This field holds data (a number, price or time): no bold or italic.",
    done: "Done",
    resize: "Drag to change the panel's width",
    addIcon: "Add an icon",
    /** v3.27.3: the second half of a slot's name while a new section is placed ("Put it here: after About us"). */
    placeAfter: "after {section}",
  },
};

export default en;

type DictionaryShape<T> = {
  [Key in keyof T]: T[Key] extends string ? string : DictionaryShape<T[Key]>;
};

export type Dictionary = DictionaryShape<typeof en>;
