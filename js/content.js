/* Static content bundled with the OS (works offline).
   NOTE: Have the Imam review hadith wording and references before going live. */
'use strict';

const PRAYER_NAMES = {
  fajr:    ['Fajr', 'الفجر'],
  sunrise: ['Sunrise', 'الشروق'],
  dhuhr:   ['Dhuhr', 'الظهر'],
  jumuah:  ["Jumu'ah", 'الجمعة'],
  asr:     ['Asr', 'العصر'],
  maghrib: ['Maghrib', 'المغرب'],
  isha:    ['Isha', 'العشاء'],
};

/* Ayah of the day — rotated daily. Text is fetched from the Quran API (Uthmani script)
   and cached; FALLBACK_AYAHS are used only if the device has never been online. */
const AYAH_REFS = [
  '2:153', '2:186', '3:139', '3:200', '13:28', '94:5', '2:152', '39:53', '20:114',
  '2:45', '7:205', '17:80', '25:63', '33:41', '40:60', '59:22', '64:11', '67:2',
  '112:1', '3:8', '14:7', '16:97', '21:87', '29:45', '49:13', '65:3',
];

const FALLBACK_AYAHS = [
  { ar: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ﴿٥﴾ إِنَّ مَعَ الْعُسْرِ يُسْرًا ﴿٦﴾',
    tr: 'For indeed, with hardship [will be] ease. Indeed, with hardship [will be] ease.',
    ref: 'Ash-Sharh · 94:5–6' },
  { ar: 'فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ',
    tr: 'So remember Me; I will remember you. And be grateful to Me and do not deny Me.',
    ref: 'Al-Baqarah · 2:152' },
];

/* Hadith, Islamic history and masa'il live in js/library.js. */

/* Arabic text helpers shared by the TV and the phone. */
const ArabicText = (() => {
  /* The Uthmani text writes the small (dagger) alif straight after the letter it belongs to. The Madinah
     mushaf draws it on a short connecting stroke (kashida) when the word continues — ٱلرَّحْمَـٰنِ, هَـٰذَا —
     and Quran fonts only place it well in that form; without it the alif floats above the shaddah and fathah.
     So add a tatweel before a dagger alif that follows a joining letter in the middle of a word. */
  const JOIN = 'بتثجحخسشصضطظعغفقكلمنهيئىپچگکیھ';
  const MARKS = '\u064B-\u065F\u06D6-\u06ED';
  const DAGGER = new RegExp(`([${JOIN}][${MARKS}]*)\u0670(?=[${MARKS}\u0670]*[\u0621-\u063A\u0641-\u064A\u0671-\u06D3])`, 'g');
  const quran = t => String(t || '').replace(/^﻿/, '').replace(DAGGER, '$1ـٰ');
  /* which script a message is written in: 'ur' (Urdu letters), 'ar' (Arabic) or '' (anything else) */
  const URDU = /[ٹڈڑںھہۃےۓکگی]/;
  const script = t => (!/[؀-ۿ]/.test(t || '') ? '' : URDU.test(t) ? 'ur' : 'ar');
  return { quran, script };
})();

/* Translation editions available from api.alquran.cloud (identifiers verified). */
const TRANSLATIONS = [
  ['ur.kanzuliman', 'Urdu — Kanzul Iman (Imam Ahmed Raza Khan)'],
  ['ur.qadri', 'Urdu — Irfan-ul-Quran (Tahir-ul-Qadri)'],
  ['ur.jalandhry', 'Urdu — Fateh Muhammad Jalandhry'],
  ['ur.maududi', 'Urdu — Abul A’la Maududi'],
  ['ur.junagarhi', 'Urdu — Muhammad Junagarhi'],
  ['ur.ahmedali', 'Urdu — Ahmed Ali'],
  ['en.ahmedraza', 'English — Kanzul Iman (Ahmed Raza Khan)'],
  ['en.sahih', 'English — Saheeh International'],
  ['en.pickthall', 'English — Pickthall'],
  ['en.yusufali', 'English — Yusuf Ali'],
  ['hi.hindi', 'Hindi'],
  ['bn.bengali', 'Bengali'],
  ['ta.tamil', 'Tamil'],
  ['ml.abdulhameed', 'Malayalam'],
  ['ms.basmeih', 'Malay — Basmeih'],
  ['id.indonesian', 'Indonesian'],
  ['tr.diyanet', 'Turkish — Diyanet'],
  ['fr.hamidullah', 'French — Hamidullah'],
];

/* Verse-by-verse recitations (api.alquran.cloud audio editions). */
const RECITERS = [
  ['ar.alafasy', 'Mishary Rashid Alafasy', 'مشاري العفاسي'],
  ['ar.abdulsamad', 'Abdul Basit Abdus Samad', 'عبدالباسط عبدالصمد'],
  ['ar.husary', 'Mahmoud Khalil Al-Husary', 'محمود خليل الحصري'],
  ['ar.husarymujawwad', 'Al-Husary (Mujawwad)', 'الحصري — المجود'],
  ['ar.aymanswoaid', 'Ayman Suwaid (tajweed teacher)', 'أيمن سويد'],
  ['ar.abdurrahmaansudais', 'Abdur-Rahman As-Sudais', 'عبدالرحمن السديس'],
  ['ar.saoodshuraym', 'Saud Ash-Shuraim', 'سعود الشريم'],
  ['ar.mahermuaiqly', 'Maher Al-Muaiqly', 'ماهر المعيقلي'],
  ['ar.hudhaify', 'Ali Al-Hudhaify', 'علي الحذيفي'],
  ['ar.muhammadayyoub', 'Muhammad Ayyoub', 'محمد أيوب'],
  ['ar.muhammadjibreel', 'Muhammad Jibreel', 'محمد جبريل'],
  ['ar.shaatree', 'Abu Bakr Ash-Shaatree', 'أبو بكر الشاطري'],
  ['ar.ahmedajamy', 'Ahmed Al-Ajamy', 'أحمد العجمي'],
  ['ar.hanirifai', 'Hani Ar-Rifai', 'هاني الرفاعي'],
  ['ar.abdullahbasfar', 'Abdullah Basfar', 'عبد الله بصفر'],
  ['ar.ibrahimakhbar', 'Ibrahim Al-Akhdar', 'إبراهيم الأخضر'],
];

/* Tajweed rules in the quran-tajweed edition, grouped the way colour-coded mushafs teach them:
   grey = not pronounced, red family = madd (darker = longer), green family = ghunnah / nasal, blue = qalqalah. */
const TAJWEED_RULES = [
  { code: 'h', group: 'silent', en: 'Hamzat al-Wasl', ar: 'همزة الوصل', tip: 'Not pronounced when joined to the previous word; read only when starting from it.' },
  { code: 'l', group: 'silent', en: 'Lam Shamsiyyah', ar: 'لام شمسية', tip: 'The lam is silent; the following letter is read with shaddah.' },
  { code: 's', group: 'silent', en: 'Silent letter', ar: 'حرف لا يُنطق', tip: 'Written but not pronounced.' },
  { code: 'n', group: 'madd', en: 'Madd Tabee‘i — 2', ar: 'مد طبيعي', tip: 'Natural prolongation of 2 counts.' },
  { code: 'p', group: 'madd', en: 'Madd Ja’iz — 2, 4 or 6', ar: 'مد جائز', tip: 'Permissible prolongation of 2, 4 or 6 counts (e.g. when stopping).' },
  { code: 'o', group: 'madd', en: 'Madd Wajib — 4 or 5', ar: 'مد واجب متصل', tip: 'Obligatory prolongation of 4–5 counts: madd letter followed by hamzah in the same word.' },
  { code: 'm', group: 'madd', en: 'Madd Lazim — 6', ar: 'مد لازم', tip: 'Necessary prolongation of 6 counts.' },
  { code: 'g', group: 'nasal', en: 'Ghunnah', ar: 'غنة', tip: 'Nasal sound held for 2 counts on noon or meem with shaddah.' },
  { code: 'f', group: 'nasal', en: 'Ikhfa', ar: 'إخفاء', tip: 'Noon sakin / tanween is hidden with ghunnah before the 15 ikhfa letters.' },
  { code: 'c', group: 'nasal', en: 'Ikhfa Shafawi', ar: 'إخفاء شفوي', tip: 'Meem sakin before baa is hidden with ghunnah.' },
  { code: 'i', group: 'nasal', en: 'Iqlab', ar: 'إقلاب', tip: 'Noon sakin / tanween before baa turns into a meem sound with ghunnah.' },
  { code: 'a', group: 'nasal', en: 'Idgham with Ghunnah', ar: 'إدغام بغنة', tip: 'Noon sakin / tanween merges into ي ن م و with ghunnah.' },
  { code: 'w', group: 'nasal', en: 'Idgham Shafawi', ar: 'إدغام شفوي', tip: 'Meem sakin merges into the next meem with ghunnah.' },
  { code: 'u', group: 'merge', en: 'Idgham without Ghunnah', ar: 'إدغام بلا غنة', tip: 'Noon sakin / tanween merges fully into ل or ر — no ghunnah.' },
  { code: 'd', group: 'silent', en: 'Idgham Mutajanisayn', ar: 'إدغام متجانسين', tip: 'Letter merges into the next letter of the same articulation point.' },
  { code: 'b', group: 'silent', en: 'Idgham Mutaqaribayn', ar: 'إدغام متقاربين', tip: 'Letter merges into the next letter of a close articulation point.' },
  { code: 'q', group: 'qalqalah', en: 'Qalqalah', ar: 'قلقلة', tip: 'Echoing bounce on ق ط ب ج د when they carry sukun.' },
];

/* Tajweed rule names and tips in Urdu, Arabic and Hindi (Urdu uses the Arabic terms). Madd counts are shown with the name. */
const TAJWEED_I18N = {
  h: { ur: ['همزۃ الوصل', 'ملا کر پڑھنے میں نہیں پڑھا جاتا؛ صرف ابتدا کرتے وقت پڑھا جاتا ہے۔'], ar: ['همزة الوصل', 'لا تُنطق عند الوصل، وتُنطق عند الابتداء بها.'], hi: ['हमज़तुल वस्ल', 'मिलाकर पढ़ने पर नहीं पढ़ा जाता; सिर्फ़ शुरू करते वक़्त पढ़ा जाता है।'] },
  l: { ur: ['لام شمسی', 'لام نہیں پڑھا جاتا؛ اگلا حرف مشدد پڑھا جاتا ہے۔'], ar: ['لام شمسية', 'اللام لا تُنطق، ويُشدَّد الحرف الذي بعدها.'], hi: ['लाम शम्सिय्या', 'लाम नहीं पढ़ा जाता; अगला हर्फ़ शद्द के साथ पढ़ा जाता है।'] },
  s: { ur: ['ساکت حرف', 'لکھا جاتا ہے مگر پڑھا نہیں جاتا۔'], ar: ['حرف لا يُنطق', 'يُكتب ولا يُنطق.'], hi: ['ख़ामोश हर्फ़', 'लिखा जाता है पर पढ़ा नहीं जाता।'] },
  n: { ur: ['مدِ طبعی — 2', 'دو حرکت کے برابر قدرتی مد۔'], ar: ['مد طبيعي — ٢', 'مد طبيعي بمقدار حركتين.'], hi: ['मद्द तबई — 2', 'दो हरकत के बराबर क़ुदरती मद।'] },
  p: { ur: ['مدِ جائز — 2، 4، 6', 'دو، چار یا چھ حرکت تک کھینچنا جائز (جیسے وقف کرتے وقت)۔'], ar: ['مد جائز — ٢، ٤، ٦', 'يجوز مدّه حركتين أو أربعًا أو ستًّا (كما عند الوقف).'], hi: ['मद्द जाइज़ — 2, 4, 6', 'दो, चार या छह हरकत तक खींचना जाइज़ (जैसे वक़्फ़ के वक़्त)।'] },
  o: { ur: ['مدِ واجب متصل — 4، 5', 'چار یا پانچ حرکت کا لازمی مد: حرفِ مد کے بعد اسی لفظ میں ہمزہ۔'], ar: ['مد واجب متصل — ٤، ٥', 'مد واجب أربع أو خمس حركات: حرف مد بعده همزة في الكلمة نفسها.'], hi: ['मद्द वाजिब — 4, 5', 'चार या पाँच हरकत का ज़रूरी मद: मद के हर्फ़ के बाद उसी लफ़्ज़ में हमज़ा।'] },
  m: { ur: ['مدِ لازم — 6', 'چھ حرکت کا لازمی مد۔'], ar: ['مد لازم — ٦', 'مد لازم ست حركات.'], hi: ['मद्द लाज़िम — 6', 'छह हरकत का लाज़िमी मद।'] },
  g: { ur: ['غنہ', 'نون یا میم مشدد پر دو حرکت غنہ۔'], ar: ['غنة', 'غنة بمقدار حركتين في النون والميم المشددتين.'], hi: ['ग़ुन्ना', 'नून या मीम मुशद्दद पर दो हरकत ग़ुन्ना।'] },
  f: { ur: ['اخفاء', 'نون ساکن / تنوین، پندرہ حروفِ اخفاء سے پہلے غنہ کے ساتھ چھپا کر۔'], ar: ['إخفاء', 'إخفاء النون الساكنة والتنوين مع الغنة قبل حروف الإخفاء الخمسة عشر.'], hi: ['इख़्फ़ा', 'नून साकिन / तनवीन, इख़्फ़ा के पंद्रह हुरूफ़ से पहले ग़ुन्ना के साथ छुपाकर।'] },
  c: { ur: ['اخفائے شفوی', 'میم ساکن، ب سے پہلے غنہ کے ساتھ چھپا کر۔'], ar: ['إخفاء شفوي', 'إخفاء الميم الساكنة مع الغنة قبل الباء.'], hi: ['इख़्फ़ा शफ़वी', 'मीम साकिन, ب से पहले ग़ुन्ना के साथ छुपाकर।'] },
  i: { ur: ['اقلاب', 'نون ساکن / تنوین، ب سے پہلے میم سے بدل کر غنہ کے ساتھ۔'], ar: ['إقلاب', 'قلب النون الساكنة والتنوين ميمًا مع الغنة قبل الباء.'], hi: ['इक़लाब', 'नून साकिन / तनवीन, ب से पहले मीम में बदलकर ग़ुन्ना के साथ।'] },
  a: { ur: ['ادغام مع الغنہ', 'نون ساکن / تنوین، ی ن م و میں غنہ کے ساتھ مدغم۔'], ar: ['إدغام بغنة', 'إدغام النون الساكنة والتنوين في (ي ن م و) مع الغنة.'], hi: ['इदग़ाम ब-ग़ुन्ना', 'नून साकिन / तनवीन, ي ن م و में ग़ुन्ना के साथ मिलाकर।'] },
  w: { ur: ['ادغامِ شفوی', 'میم ساکن، اگلے میم میں غنہ کے ساتھ مدغم۔'], ar: ['إدغام شفوي', 'إدغام الميم الساكنة في الميم مع الغنة.'], hi: ['इदग़ाम शफ़वी', 'मीम साकिन, अगले मीम में ग़ुन्ना के साथ मिलाकर।'] },
  u: { ur: ['ادغام بلا غنہ', 'نون ساکن / تنوین، ل یا ر میں بغیر غنہ کے مکمل مدغم۔'], ar: ['إدغام بلا غنة', 'إدغام النون الساكنة والتنوين في اللام والراء بلا غنة.'], hi: ['इदग़ाम बिला ग़ुन्ना', 'नून साकिन / तनवीन, ل या ر में बिना ग़ुन्ना पूरी तरह मिलाकर।'] },
  d: { ur: ['ادغامِ متجانسین', 'حرف ہم مخرج اگلے حرف میں مدغم۔'], ar: ['إدغام متجانسين', 'إدغام حرف في حرف يتحد معه مخرجًا.'], hi: ['इदग़ाम मुतजानिसैन', 'हर्फ़ एक ही मख़रज वाले अगले हर्फ़ में मिल जाता है।'] },
  b: { ur: ['ادغامِ متقاربین', 'حرف قریب المخرج اگلے حرف میں مدغم۔'], ar: ['إدغام متقاربين', 'إدغام حرف في حرف يقاربه مخرجًا.'], hi: ['इदग़ाम मुतक़ारिबैन', 'हर्फ़ क़रीबी मख़रज वाले अगले हर्फ़ में मिल जाता है।'] },
  q: { ur: ['قلقلہ', 'ق ط ب ج د ساکن ہوں تو آواز میں جھٹکا (گونج)۔'], ar: ['قلقلة', 'اضطراب الصوت في (ق ط ب ج د) عند سكونها.'], hi: ['क़लक़ला', 'ق ط ب ج د साकिन हों तो आवाज़ में उछाल (गूँज)।'] },
};

/* Waqf (stopping) signs: [sign, name, meaning en, ur, ar, hi]. */
const WAQF_SIGNS = [
  ['ۘ', 'Lazim', 'Must stop', 'وقفِ لازم — رکنا ضروری', 'وقف لازم', 'रुकना ज़रूरी'],
  ['ۗ', 'Qala', 'Better to stop', 'رکنا بہتر ہے', 'الوقف أولى', 'रुकना बेहतर'],
  ['ۚ', 'Jaiz', 'Stop or continue', 'رکنا اور ملانا دونوں جائز', 'يجوز الوقف والوصل', 'रुकना या मिलाना दोनों जाइज़'],
  ['ۖ', 'Sila', 'Better to continue', 'ملا کر پڑھنا بہتر ہے', 'الوصل أولى', 'मिलाकर पढ़ना बेहतर'],
  ['ۛ', 'Mu‘anaqah', 'Stop at one of the two', 'دونوں میں سے ایک پر رکیں', 'الوقف على أحد الموضعين', 'दोनों में से एक पर रुकें'],
  ['ۙ', 'La', 'Do not stop', 'یہاں نہ رکیں', 'لا تقف', 'यहाँ न रुकें'],
];

/* Juz (Para) starting points [surah, ayah, common name]. */
const JUZ = [
  [1,1,'Alif Lam Meem'],[2,142,'Sayaqool'],[2,253,'Tilkar Rusul'],[3,93,'Lan Tana Loo'],[4,24,'Wal Mohsanat'],
  [4,148,'La Yuhibbullah'],[5,82,'Wa Iza Samiu'],[6,111,'Wa Lau Annana'],[7,88,'Qalal Malao'],[8,41,'Wa A’lamu'],
  [9,93,'Yatazeroon'],[11,6,'Wa Mamin Da’abat'],[12,53,'Wa Ma Ubrioo'],[15,1,'Rubama'],[17,1,'Subhanallazi'],
  [18,75,'Qal Alam'],[21,1,'Aqtarabo'],[23,1,'Qad Aflaha'],[25,21,'Wa Qalallazina'],[27,56,'A’man Khalaq'],
  [29,46,'Utlu Ma Oohi'],[33,31,'Wa Manyaqnut'],[36,28,'Wa Mali'],[39,32,'Faman Azlam'],[41,47,'Elahe Yuruddo'],
  [46,1,'Ha Meem'],[51,31,'Qala Fama Khatbukum'],[58,1,'Qad Sami Allah'],[67,1,'Tabarakallazi'],[78,1,'Amma Yatasa’aloon'],
];

/* [name, lat, lng, IANA timezone, suggested method, suggested Asr] */
const CITIES = [
  ['Makkah', 21.4225, 39.8262, 'Asia/Riyadh', 'Makkah', 'Standard'],
  ['Madinah', 24.4672, 39.6111, 'Asia/Riyadh', 'Makkah', 'Standard'],
  ['Riyadh', 24.7136, 46.6753, 'Asia/Riyadh', 'Makkah', 'Standard'],
  ['Dubai', 25.2048, 55.2708, 'Asia/Dubai', 'Dubai', 'Standard'],
  ['Doha', 25.2854, 51.5310, 'Asia/Qatar', 'Qatar', 'Standard'],
  ['Kuwait City', 29.3759, 47.9774, 'Asia/Kuwait', 'Kuwait', 'Standard'],
  ['Cairo', 30.0444, 31.2357, 'Africa/Cairo', 'Egypt', 'Standard'],
  ['Istanbul', 41.0082, 28.9784, 'Europe/Istanbul', 'Turkey', 'Hanafi'],
  ['Karachi', 24.8607, 67.0011, 'Asia/Karachi', 'Karachi', 'Hanafi'],
  ['Lahore', 31.5204, 74.3587, 'Asia/Karachi', 'Karachi', 'Hanafi'],
  ['Islamabad', 33.6844, 73.0479, 'Asia/Karachi', 'Karachi', 'Hanafi'],
  ['Delhi', 28.6139, 77.2090, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Mumbai', 19.0760, 72.8777, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Hyderabad', 17.3850, 78.4867, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Bengaluru', 12.9716, 77.5946, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Chennai', 13.0827, 80.2707, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Kolkata', 22.5726, 88.3639, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Lucknow', 26.8467, 80.9462, 'Asia/Kolkata', 'Karachi', 'Hanafi'],
  ['Dhaka', 23.8103, 90.4125, 'Asia/Dhaka', 'Karachi', 'Hanafi'],
  ['Kuala Lumpur', 3.1390, 101.6869, 'Asia/Kuala_Lumpur', 'Singapore', 'Standard'],
  ['Singapore', 1.3521, 103.8198, 'Asia/Singapore', 'Singapore', 'Standard'],
  ['Jakarta', -6.2088, 106.8456, 'Asia/Jakarta', 'Singapore', 'Standard'],
  ['London', 51.5074, -0.1278, 'Europe/London', 'MWL', 'Standard'],
  ['Birmingham', 52.4862, -1.8904, 'Europe/London', 'MWL', 'Standard'],
  ['Paris', 48.8566, 2.3522, 'Europe/Paris', 'MWL', 'Standard'],
  ['New York', 40.7128, -74.0060, 'America/New_York', 'ISNA', 'Standard'],
  ['Chicago', 41.8781, -87.6298, 'America/Chicago', 'ISNA', 'Standard'],
  ['Toronto', 43.6532, -79.3832, 'America/Toronto', 'ISNA', 'Standard'],
  ['Johannesburg', -26.2041, 28.0473, 'Africa/Johannesburg', 'MWL', 'Standard'],
  ['Lagos', 6.5244, 3.3792, 'Africa/Lagos', 'MWL', 'Standard'],
  ['Sydney', -33.8688, 151.2093, 'Australia/Sydney', 'MWL', 'Standard'],
];

/* Offline surah index: [transliteration, ayah count]. Arabic names are added from the API when online. */
const SURAHS = [
  ['Al-Fatihah',7],['Al-Baqarah',286],["Ali 'Imran",200],['An-Nisa',176],["Al-Ma'idah",120],["Al-An'am",165],["Al-A'raf",206],['Al-Anfal',75],['At-Tawbah',129],['Yunus',109],
  ['Hud',123],['Yusuf',111],["Ar-Ra'd",43],['Ibrahim',52],['Al-Hijr',99],['An-Nahl',128],['Al-Isra',111],['Al-Kahf',110],['Maryam',98],['Taha',135],
  ['Al-Anbiya',112],['Al-Hajj',78],["Al-Mu'minun",118],['An-Nur',64],['Al-Furqan',77],["Ash-Shu'ara",227],['An-Naml',93],['Al-Qasas',88],["Al-'Ankabut",69],['Ar-Rum',60],
  ['Luqman',34],['As-Sajdah',30],['Al-Ahzab',73],['Saba',54],['Fatir',45],['Ya-Sin',83],['As-Saffat',182],['Sad',88],['Az-Zumar',75],['Ghafir',85],
  ['Fussilat',54],['Ash-Shura',53],['Az-Zukhruf',89],['Ad-Dukhan',59],['Al-Jathiyah',37],['Al-Ahqaf',35],['Muhammad',38],['Al-Fath',29],['Al-Hujurat',18],['Qaf',45],
  ['Adh-Dhariyat',60],['At-Tur',49],['An-Najm',62],['Al-Qamar',55],['Ar-Rahman',78],["Al-Waqi'ah",96],['Al-Hadid',29],['Al-Mujadilah',22],['Al-Hashr',24],['Al-Mumtahanah',13],
  ['As-Saff',14],["Al-Jumu'ah",11],['Al-Munafiqun',11],['At-Taghabun',18],['At-Talaq',12],['At-Tahrim',12],['Al-Mulk',30],['Al-Qalam',52],['Al-Haqqah',52],["Al-Ma'arij",44],
  ['Nuh',28],['Al-Jinn',28],['Al-Muzzammil',20],['Al-Muddaththir',56],['Al-Qiyamah',40],['Al-Insan',31],['Al-Mursalat',50],['An-Naba',40],["An-Nazi'at",46],["'Abasa",42],
  ['At-Takwir',29],['Al-Infitar',19],['Al-Mutaffifin',36],['Al-Inshiqaq',25],['Al-Buruj',22],['At-Tariq',17],["Al-A'la",19],['Al-Ghashiyah',26],['Al-Fajr',30],['Al-Balad',20],
  ['Ash-Shams',15],['Al-Layl',21],['Ad-Duha',11],['Ash-Sharh',8],['At-Tin',8],["Al-'Alaq",19],['Al-Qadr',5],['Al-Bayyinah',8],['Az-Zalzalah',8],["Al-'Adiyat",11],
  ["Al-Qari'ah",11],['At-Takathur',8],["Al-'Asr",3],['Al-Humazah',9],['Al-Fil',5],['Quraysh',4],["Al-Ma'un",7],['Al-Kawthar',3],['Al-Kafirun',6],['An-Nasr',3],
  ['Al-Masad',5],['Al-Ikhlas',4],['Al-Falaq',5],['An-Nas',6],
];
