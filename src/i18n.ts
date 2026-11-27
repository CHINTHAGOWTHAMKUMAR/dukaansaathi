import type { LanguageCode } from './types';

export interface UIStrings {
  appName: string;
  tagline: string;
  nav: {
    dashboard: string;
    voice: string;
    sales: string;
    inventory: string;
    udhar: string;
    expenses: string;
    reports: string;
    settings: string;
  };
  mobileNav: {
    home: string;
    voice: string;
    sales: string;
    more: string;
  };
  actions: {
    speakNow: string;
    tapToSpeak: string;
    listening: string;
    recordingAudio: string;
    processing: string;
    newBill: string;
    addExpense: string;
    receiveUdhar: string;
    addProduct: string;
    addCustomer: string;
    confirmSave: string;
    cancel: string;
    save: string;
    edit: string;
    delete: string;
    downloadCsv: string;
    printInvoice: string;
    generateInsights: string;
    syncOffline: string;
    signOut: string;
  };
  dashboard: {
    todaySales: string;
    estimatedProfit: string;
    todayExpenses: string;
    pendingUdhar: string;
    lowStockAlerts: string;
    sevenDayTrend: string;
    recentTransactions: string;
    quickActions: string;
    allStockHealthy: string;
  };
  voice: {
    title: string;
    subtitle: string;
    inputPlaceholder: string;
    sampleHeading: string;
    liveMode: string;
    geminiAudioMode: string;
    confirmPrompt: string;
    duplicateTitle: string;
    duplicateDesc: string;
    saveAnyway: string;
    offlineNotice: string;
    successSaved: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, UIStrings> = {
  en: {
    appName: 'DukaanSaathi',
    tagline: 'Multilingual Retail Companion',
    nav: {
      dashboard: 'Dashboard',
      voice: 'Voice AI',
      sales: 'Sales & Billing',
      inventory: 'Inventory',
      udhar: 'Udhar & Customers',
      expenses: 'Expenses',
      reports: 'Reports & Insights',
      settings: 'Settings',
    },
    mobileNav: {
      home: 'Home',
      voice: 'Voice AI',
      sales: 'Bills',
      more: 'Khata & More',
    },
    actions: {
      speakNow: 'Speak Command',
      tapToSpeak: 'Tap Mic to Speak',
      listening: 'Listening...',
      recordingAudio: 'Recording Audio...',
      processing: 'Understanding...',
      newBill: 'New Sale / Bill',
      addExpense: 'Add Expense',
      receiveUdhar: 'Receive Udhar',
      addProduct: 'Add Product',
      addCustomer: 'Add Customer',
      confirmSave: 'Confirm & Save',
      cancel: 'Cancel',
      save: 'Save',
      edit: 'Edit',
      delete: 'Delete',
      downloadCsv: 'Download CSV',
      printInvoice: 'Print Invoice',
      generateInsights: 'Refresh AI Insights',
      syncOffline: 'Sync Pending',
      signOut: 'Sign Out',
    },
    dashboard: {
      todaySales: "Today's Sales",
      estimatedProfit: 'Estimated Profit',
      todayExpenses: "Today's Expenses",
      pendingUdhar: 'Pending Udhar',
      lowStockAlerts: 'Low Stock Alerts',
      sevenDayTrend: '7-Day Sales & Expenses',
      recentTransactions: 'Recent Transactions',
      quickActions: 'Quick Actions',
      allStockHealthy: 'All products are well stocked.',
    },
    voice: {
      title: 'DukaanSaathi Voice Assistant',
      subtitle: 'Speak naturally in Telugu, Hindi, English, or mixed speech',
      inputPlaceholder: 'Type or speak a command (e.g., "5 kg rice sold for ₹250")...',
      sampleHeading: 'Try a sample command',
      liveMode: 'Live Speech',
      geminiAudioMode: 'Gemini Audio',
      confirmPrompt: 'Please verify extracted amounts before saving',
      duplicateTitle: 'Possible Duplicate Transaction',
      duplicateDesc: 'A matching entry was recorded within the last 3 minutes.',
      saveAnyway: 'Save Anyway',
      offlineNotice: 'Offline mode active. Voice AI requires internet; manual billing is queued locally.',
      successSaved: 'Transaction saved and verified.',
    },
  },
  te: {
    appName: 'DukaanSaathi',
    tagline: 'మీ దుకాణం డిజిటల్ సహాయకుడు',
    nav: {
      dashboard: 'డాష్‌బోర్డ్',
      voice: 'వాయిస్ AI',
      sales: 'అమ్మకాలు & బిల్లు',
      inventory: 'సరుకు నిల్వ',
      udhar: 'ఉధార్ & కస్టమర్లు',
      expenses: 'ఖర్చులు',
      reports: 'రిపోర్టులు & సలహాలు',
      settings: 'సెట్టింగులు',
    },
    mobileNav: {
      home: 'హోమ్',
      voice: 'వాయిస్ AI',
      sales: 'బిల్లులు',
      more: 'ఖాతా & మరిన్ని',
    },
    actions: {
      speakNow: 'మాట్లాడండి',
      tapToSpeak: 'మైక్ నొక్కి మాట్లాడండి',
      listening: 'వింటోంది...',
      recordingAudio: 'ఆడియో రికార్డ్ అవుతోంది...',
      processing: 'అర్థం చేసుకుంటోంది...',
      newBill: 'కొత్త బిల్లు',
      addExpense: 'ఖర్చు రాయండి',
      receiveUdhar: 'ఉధార్ వసూలు',
      addProduct: 'కొత్త సరుకు',
      addCustomer: 'కొత్త కస్టమర్',
      confirmSave: 'నిర్ధారించి సేవ్ చేయండి',
      cancel: 'రద్దు చేయండి',
      save: 'సేవ్ చేయండి',
      edit: 'మార్చండి',
      delete: 'తొలగించండి',
      downloadCsv: 'CSV డౌన్‌లోడ్',
      printInvoice: 'బిల్లు ప్రింట్',
      generateInsights: 'AI సలహాలు పొందండి',
      syncOffline: 'సింక్ చేయండి',
      signOut: 'లాగ్ అవుట్',
    },
    dashboard: {
      todaySales: 'ఈరోజు అమ్మకాలు',
      estimatedProfit: 'అంచనా లాభం',
      todayExpenses: 'ఈరోజు ఖర్చులు',
      pendingUdhar: 'రావాల్సిన ఉధార్',
      lowStockAlerts: 'తక్కువ నిల్వ హెచ్చరికలు',
      sevenDayTrend: '7 రోజుల అమ్మకాలు & ఖర్చులు',
      recentTransactions: 'ఇటీవలి లావాదేవీలు',
      quickActions: 'త్వరిత పనులు',
      allStockHealthy: 'అన్ని సరుకులు తగినంత నిల్వలో ఉన్నాయి.',
    },
    voice: {
      title: 'DukaanSaathi వాయిస్ అసిస్టెంట్',
      subtitle: 'తెలుగు, హిందీ లేదా ఇంగ్లీష్‌లో సహజంగా మాట్లాడండి',
      inputPlaceholder: 'మాట్లాడండి లేదా టైప్ చేయండి (ఉదా: "ఈరోజు 5 కిలోల బియ్యం అమ్మాను 250 రూపాయలు")...',
      sampleHeading: 'ఉదాహరణ ఆదేశాలు ప్రయత్నించండి',
      liveMode: 'లైవ్ స్పీచ్',
      geminiAudioMode: 'జెమిని ఆడియో',
      confirmPrompt: 'సేవ్ చేసే ముందు వివరాలను ఒకసారి సరిచూసుకోండి',
      duplicateTitle: 'ఒకే రకమైన లావాదేవీ గుర్తించబడింది',
      duplicateDesc: 'గత 3 నిమిషాలలో ఇదే విధమైన నమోదు జరిగింది.',
      saveAnyway: 'అయినా సేవ్ చేయండి',
      offlineNotice: 'ఆఫ్‌లైన్ మోడ్‌లో ఉన్నారు. మాన్యువల్ బిల్లులు సేవ్ చేయబడతాయి.',
      successSaved: 'అమ్మకం విజయవంతంగా నమోదు అయింది.',
    },
  },
  hi: {
    appName: 'DukaanSaathi',
    tagline: 'आपकी दुकान का डिजिटल साथी',
    nav: {
      dashboard: 'डैशबोर्ड',
      voice: 'वॉइस AI',
      sales: 'बिक्री और बिल',
      inventory: 'स्टॉक / माल',
      udhar: 'उधार और ग्राहक',
      expenses: 'खर्चे',
      reports: 'रिपोर्ट और सुझाव',
      settings: 'सेटिंग्स',
    },
    mobileNav: {
      home: 'होम',
      voice: 'वॉइस AI',
      sales: 'बिल',
      more: 'खाता और अन्य',
    },
    actions: {
      speakNow: 'बोलें',
      tapToSpeak: 'माइक दबाकर बोलें',
      listening: 'सुन रहा है...',
      recordingAudio: 'ऑडियो रिकॉर्ड हो रहा है...',
      processing: 'समझ रहा है...',
      newBill: 'नया बिल बनाएं',
      addExpense: 'खर्च जोड़ें',
      receiveUdhar: 'उधार जमा करें',
      addProduct: 'नया सामान',
      addCustomer: 'नया ग्राहक',
      confirmSave: 'पुष्टि करें और सहेजें',
      cancel: 'रद्द करें',
      save: 'सहेजें',
      edit: 'बदलें',
      delete: 'हटाएं',
      downloadCsv: 'CSV डाउनलोड',
      printInvoice: 'बिल प्रिंट करें',
      generateInsights: 'AI सुझाव पाएं',
      syncOffline: 'सिंक करें',
      signOut: 'लॉग आउट',
    },
    dashboard: {
      todaySales: 'आज की बिक्री',
      estimatedProfit: 'अनुमानित मुनाफा',
      todayExpenses: 'आज का खर्च',
      pendingUdhar: 'बकाया उधार',
      lowStockAlerts: 'कम स्टॉक चेतावनी',
      sevenDayTrend: '7 दिनों की बिक्री और खर्च',
      recentTransactions: 'हाल के लेन-देन',
      quickActions: 'त्वरित कार्य',
      allStockHealthy: 'सभी सामान पर्याप्त स्टॉक में हैं।',
    },
    voice: {
      title: 'DukaanSaathi वॉइस असिस्टेंट',
      subtitle: 'तेलुगु, हिंदी या अंग्रेजी में बोलें',
      inputPlaceholder: 'बोलें या लिखें (जैसे: "आज 5 किलो चावल बेचा 250 रुपये")...',
      sampleHeading: 'उदाहरण कमांड आज़माएं',
      liveMode: 'लाइव स्पीच',
      geminiAudioMode: 'जेमिनी ऑडियो',
      confirmPrompt: 'सेव करने से पहले राशि और सामान जांच लें',
      duplicateTitle: 'संभावित दोहरा लेन-देन',
      duplicateDesc: 'पिछले 3 मिनट में ऐसा ही लेन-देन दर्ज हुआ है।',
      saveAnyway: 'फिर भी सेव करें',
      offlineNotice: 'ऑफलाइन मोड सक्रिय है। मैन्युअल बिल स्थानीय रूप से सहेजे जाएंगे।',
      successSaved: 'लेन-देन सफलतापूर्वक दर्ज हो गया।',
    },
  },
};

export const SAMPLE_COMMANDS: Array<{
  lang: LanguageCode;
  badge: string;
  text: string;
}> = [
  {
    lang: 'te',
    badge: 'తెలుగు · Sale',
    text: 'ఈరోజు ఐదు కిలోల బియ్యం అమ్మాను, 250 రూపాయలు.',
  },
  {
    lang: 'en',
    badge: 'EN · Total Sales',
    text: "What are today's total sales?",
  },
  {
    lang: 'en',
    badge: 'EN · Expense',
    text: 'Add ₹300 electricity expense.',
  },
  {
    lang: 'en',
    badge: 'EN · Udhar Credit',
    text: 'Ravi purchased goods worth ₹500 on credit.',
  },
  {
    lang: 'en',
    badge: 'EN · Low Stock',
    text: 'Show products running low.',
  },
  {
    lang: 'en',
    badge: 'EN · Repayment',
    text: 'Ravi paid ₹200. Update his balance.',
  },
  {
    lang: 'hi',
    badge: 'हिन्दी · Sale',
    text: 'आज 2 किलो तूर दाल और 1 लीटर तेल बेचा, 478 रुपये।',
  },
  {
    lang: 'en',
    badge: 'EN · Monthly Report',
    text: "Generate this month's report.",
  },
];

export function formatCurrency(amount: number, currency = 'INR'): string {
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  const val = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${val.toLocaleString('en-IN', {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getSpeechLocale(lang: LanguageCode): string {
  if (lang === 'te') return 'te-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}
