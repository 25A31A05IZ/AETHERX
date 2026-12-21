export interface LanguageOption {
  code: string;
  bcp47: string;
  englishName: string;
  nativeName: string;
  rtl?: boolean;
  /** Whether major browsers typically expose native SpeechRecognition support */
  browserSttLikely: boolean;
  /** Quick note for low-resource scripts when voice availability varies */
  voiceNote?: string;
}

/**
 * English + all 22 scheduled Indian languages (Eighth Schedule of India),
 * including every language requested for FieldVision AI.
 */
export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'en',
    bcp47: 'en-IN',
    englishName: 'English',
    nativeName: 'English',
    browserSttLikely: true,
  },
  {
    code: 'te',
    bcp47: 'te-IN',
    englishName: 'Telugu',
    nativeName: 'తెలుగు',
    browserSttLikely: true,
  },
  {
    code: 'hi',
    bcp47: 'hi-IN',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    browserSttLikely: true,
  },
  {
    code: 'ta',
    bcp47: 'ta-IN',
    englishName: 'Tamil',
    nativeName: 'தமிழ்',
    browserSttLikely: true,
  },
  {
    code: 'kn',
    bcp47: 'kn-IN',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    browserSttLikely: true,
  },
  {
    code: 'ml',
    bcp47: 'ml-IN',
    englishName: 'Malayalam',
    nativeName: 'മലയാളം',
    browserSttLikely: true,
  },
  {
    code: 'bn',
    bcp47: 'bn-IN',
    englishName: 'Bengali',
    nativeName: 'বাংলা',
    browserSttLikely: true,
  },
  {
    code: 'mr',
    bcp47: 'mr-IN',
    englishName: 'Marathi',
    nativeName: 'मराठी',
    browserSttLikely: true,
  },
  {
    code: 'gu',
    bcp47: 'gu-IN',
    englishName: 'Gujarati',
    nativeName: 'ગુજરાતી',
    browserSttLikely: true,
  },
  {
    code: 'pa',
    bcp47: 'pa-IN',
    englishName: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    browserSttLikely: true,
  },
  {
    code: 'or',
    bcp47: 'or-IN',
    englishName: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    browserSttLikely: false,
    voiceNote: 'If browser microphone recognition is unavailable, tap Record Audio to transcribe securely.',
  },
  {
    code: 'as',
    bcp47: 'as-IN',
    englishName: 'Assamese',
    nativeName: 'অসমীয়া',
    browserSttLikely: false,
    voiceNote: 'If browser microphone recognition is unavailable, tap Record Audio to transcribe securely.',
  },
  {
    code: 'ur',
    bcp47: 'ur-IN',
    englishName: 'Urdu',
    nativeName: 'اردو',
    rtl: true,
    browserSttLikely: true,
  },
  {
    code: 'sa',
    bcp47: 'sa-IN',
    englishName: 'Sanskrit',
    nativeName: 'संस्कृतम्',
    browserSttLikely: false,
    voiceNote: 'Speech support varies by browser; audio recording fallback is available.',
  },
  {
    code: 'ks',
    bcp47: 'ks-IN',
    englishName: 'Kashmiri',
    nativeName: 'कॉशुर / کٲشُر',
    rtl: true,
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Kashmiri; you can type or record audio.',
  },
  {
    code: 'kok',
    bcp47: 'kok-IN',
    englishName: 'Konkani',
    nativeName: 'कोंकणी',
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Konkani; you can type or record audio.',
  },
  {
    code: 'mni',
    bcp47: 'mni-IN',
    englishName: 'Manipuri',
    nativeName: 'মৈতৈলোন্',
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Manipuri; you can type or record audio.',
  },
  {
    code: 'ne',
    bcp47: 'ne-NP',
    englishName: 'Nepali',
    nativeName: 'नेपाली',
    browserSttLikely: true,
  },
  {
    code: 'brx',
    bcp47: 'brx-IN',
    englishName: 'Bodo',
    nativeName: 'बड़ो',
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Bodo; you can type or record audio.',
  },
  {
    code: 'doi',
    bcp47: 'doi-IN',
    englishName: 'Dogri',
    nativeName: 'डोगरी',
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Dogri; you can type or record audio.',
  },
  {
    code: 'sat',
    bcp47: 'sat-IN',
    englishName: 'Santali',
    nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ',
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Santali; you can type or record audio.',
  },
  {
    code: 'sd',
    bcp47: 'sd-IN',
    englishName: 'Sindhi',
    nativeName: 'سنڌي',
    rtl: true,
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Sindhi; you can type or record audio.',
  },
  {
    code: 'mai',
    bcp47: 'mai-IN',
    englishName: 'Maithili',
    nativeName: 'मैथिली',
    browserSttLikely: false,
    voiceNote: 'Browser voice support is limited for Maithili; you can type or record audio.',
  },
];

export function getLanguageByCode(code: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((lang) => lang.code === code) ?? SUPPORTED_LANGUAGES[0]
  );
}
