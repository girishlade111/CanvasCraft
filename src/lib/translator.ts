import type { EditorComponent, SiteProject } from './editor-types';

export const supportedLanguages: { code: string; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'mr', name: 'Marathi' },
  { code: 'hi', name: 'Hindi' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
];

const dictionary: Record<string, Record<string, string>> = {
  mr: {
    'Get in touch': 'संपर्क साधा',
    'Send message': 'मेसेज पाठवा',
    'See the collection': 'संग्रह पहा',
    'Read our story': 'आमची कथा वाचा',
    'Objects for daily use': 'दररोजच्या वापरासाठी वस्तू',
    'Join the studio dispatch': 'आमच्या न्यूजलेटरमध्ये सामील व्हा',
    'Subscribe': 'सबस्क्राईब करा',
    'Featured Collection': 'विशेष संग्रह',
    'Journal & Stories': 'ब्लॉग आणि लेख',
    'Book a Studio Session': 'अपॉइंटमेंट बुक करा',
    'Member Access': 'मेंबर पोर्टल',
    'Home': 'मुख्यपृष्ठ',
    'Shop': 'दुकान',
    'Blog': 'ब्लॉग',
    'About': 'आमच्याबद्दल',
    'Contact': 'संपर्क',
  },
  hi: {
    'Get in touch': 'संपर्क करें',
    'Send message': 'संदेश भेजें',
    'See the collection': 'संग्रह देखें',
    'Read our story': 'हमारी कहानी पढ़ें',
    'Objects for daily use': 'दैनिक उपयोग की वस्तुएं',
    'Join the studio dispatch': 'न्यूज़लेटर से जुड़ें',
    'Subscribe': 'सब्सक्राइब करें',
    'Featured Collection': 'विशेष संग्रह',
    'Journal & Stories': 'ब्लॉग और कहानियां',
    'Book a Studio Session': 'अपॉइंटमेंट बुक करें',
    'Member Access': 'सदस्य पोर्टल',
    'Home': 'होम',
    'Shop': 'शॉप',
    'Blog': 'ब्लॉग',
    'About': 'हमारे बारे में',
    'Contact': 'संपर्क',
  },
  es: {
    'Get in touch': 'Contáctanos',
    'Send message': 'Enviar mensaje',
    'See the collection': 'Ver la colección',
    'Read our story': 'Nuestra historia',
    'Objects for daily use': 'Objetos para el uso diario',
    'Subscribe': 'Suscribirse',
    'Featured Collection': 'Colección Destacada',
    'Book a Studio Session': 'Reservar cita',
  },
  fr: {
    'Get in touch': 'Contactez-nous',
    'Send message': 'Envoyer le message',
    'See the collection': 'Voir la collection',
    'Read our story': 'Notre histoire',
    'Subscribe': "S'abonner",
    'Featured Collection': 'Collection Vedette',
  },
  de: {
    'Get in touch': 'Kontakt aufnehmen',
    'Send message': 'Nachricht senden',
    'See the collection': 'Kollektion ansehen',
    'Subscribe': 'Abonnieren',
  },
};

const TRANSLATABLE_KEYS = ['title', 'subtitle', 'text', 'label', 'buttonLabel', 'secondaryLabel', 'quote', 'brand', 'triggerLabel', 'ctaLabel'];

export function autoTranslateProject(project: SiteProject, targetLang: string): SiteProject {
  if (targetLang === project.languages.defaultLang) return project;
  const dict = dictionary[targetLang] || {};
  const existing = project.languages.translations[targetLang] || {};
  const nextMap: Record<string, string> = { ...existing };

  const translateStr = (val: string): string => {
    if (dict[val]) return dict[val];
    let result = val;
    Object.entries(dict).forEach(([src, dst]) => {
      if (src.length > 3 && result.includes(src)) {
        result = result.replaceAll(src, dst);
      }
    });
    if (result === val) {
      return `[${targetLang.toUpperCase()}] ${val}`;
    }
    return result;
  };

  const walk = (blocks: EditorComponent[]) => {
    for (const block of blocks) {
      TRANSLATABLE_KEYS.forEach((propKey) => {
        const val = block.props[propKey];
        const mapKey = `${block.id}:${propKey}`;
        if (typeof val === 'string' && val.trim() && !nextMap[mapKey]) {
          nextMap[mapKey] = translateStr(val);
        }
      });
      if (block.children?.length) walk(block.children);
    }
  };

  project.pages.forEach((p) => walk(p.blocks));

  const enabledLangs = project.languages.enabledLangs.includes(targetLang)
    ? project.languages.enabledLangs
    : [...project.languages.enabledLangs, targetLang];

  return {
    ...project,
    languages: {
      ...project.languages,
      enabledLangs,
      translations: {
        ...project.languages.translations,
        [targetLang]: nextMap,
      },
    },
  };
}

export function applyLanguageToBlock(
  block: EditorComponent,
  project: SiteProject,
  lang: string
): EditorComponent {
  if (!lang || lang === project.languages.defaultLang) return block;
  const map = project.languages.translations[lang];
  if (!map) return block;

  const props = { ...block.props };
  TRANSLATABLE_KEYS.forEach((propKey) => {
    const translated = map[`${block.id}:${propKey}`];
    if (translated) props[propKey] = translated;
  });

  return {
    ...block,
    props,
    children: block.children?.map((child) => applyLanguageToBlock(child, project, lang)),
  };
}
