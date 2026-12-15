import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      "welcome": "Welcome to YojanaTrace",
      "check_eligibility": "Check Eligibility",
      "pii_vault": "PII Vault",
      "age": "Age",
      "state": "State",
      "income": "Annual Income",
      "occupation": "Occupation",
      "analyze": "Analyzing Schemes...",
      "eligible": "ELIGIBLE",
      "benefit": "Benefit"
    }
  },
  hi: {
    translation: {
      "welcome": "योजनाट्रेस में आपका स्वागत है",
      "check_eligibility": "पात्रता जांचें",
      "pii_vault": "पीआईआई वॉल्ट",
      "age": "आयु",
      "state": "राज्य",
      "income": "वार्षिक आय",
      "occupation": "व्यवसाय",
      "analyze": "योजनाओं का विश्लेषण...",
      "eligible": "पात्र",
      "benefit": "लाभ"
    }
  },
  mr: {
    translation: {
      "welcome": "योजनाट्रेस मध्ये आपले स्वागत आहे",
      "check_eligibility": "पात्रता तपासा",
      "pii_vault": "पीआईआई वॉल्ट",
      "age": "वय",
      "state": "राज्य",
      "income": "वार्षिक उत्पन्न",
      "occupation": "व्यवसाय",
      "analyze": "योजनांचे विश्लेषण...",
      "eligible": "पात्र",
      "benefit": "फायदा"
    }
  }
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: "en",
    interpolation: {
      escapeValue: false
    }
  });

export default i18n;
