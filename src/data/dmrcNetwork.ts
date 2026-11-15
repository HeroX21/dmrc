import type {
  DataProvenance,
  FareConfig,
  InterchangeTransferType,
  MetroLine,
  MetroOperatorRecord,
  MetroStation,
  NetworkDataset,
  ServiceAlert,
} from '../shared/types.ts';

export const DATA_COLLECTION_DATE = '2026-11-15';
export const LAST_VERIFIED_DATE = '2026-11-15';

export const DATA_PROVENANCE_SOURCES: DataProvenance[] = [
  {
    sourceName: 'Delhi Metro Rail Corporation (DMRC) Official Network & Interactive Map',
    sourceUrl: 'https://www.delhimetrorail.com',
    dataCollectionDate: DATA_COLLECTION_DATE,
    lastVerifiedDate: LAST_VERIFIED_DATE,
    operationalStatus: 'operational',
  },
  {
    sourceName: 'Press Information Bureau / DMRC Phase IV Operational Openings (March 2026)',
    sourceUrl: 'https://pib.gov.in',
    dataCollectionDate: DATA_COLLECTION_DATE,
    lastVerifiedDate: LAST_VERIFIED_DATE,
    operationalStatus: 'operational',
  },
  {
    sourceName: 'Noida Metro Rail Corporation (NMRC) Aqua Line Network',
    sourceUrl: 'https://www.nmrcnoida.com',
    dataCollectionDate: DATA_COLLECTION_DATE,
    lastVerifiedDate: LAST_VERIFIED_DATE,
    operationalStatus: 'operational',
  },
  {
    sourceName: 'Rapid Metro Gurugram (RMGL / DMRC Operations)',
    sourceUrl: 'https://www.delhimetrorail.com/rapid-metro-gurugram',
    dataCollectionDate: DATA_COLLECTION_DATE,
    lastVerifiedDate: LAST_VERIFIED_DATE,
    operationalStatus: 'operational',
  },
];

export const METRO_OPERATORS: MetroOperatorRecord[] = [
  {
    id: 'DMRC',
    name: 'Delhi Metro Rail Corporation Ltd.',
    shortName: 'DMRC',
    websiteUrl: 'https://www.delhimetrorail.com',
    fareSystemNote: 'DMRC distance-slab token/QR/NCMC/Smart Card fare structure; dedicated Airport Express tariff.',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'RMGL',
    name: 'Rapid Metro Gurugram (operated by DMRC)',
    shortName: 'Rapid Metro',
    websiteUrl: 'https://www.delhimetrorail.com',
    fareSystemNote: 'Integrated DMRC Smart Card & QR ticketing; flat RMGL corridor fare.',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'NMRC',
    name: 'Noida Metro Rail Corporation Ltd.',
    shortName: 'NMRC Aqua',
    websiteUrl: 'https://www.nmrcnoida.com',
    fareSystemNote: 'Separate NMRC fare gates at Noida Sector 51; requires exit & re-entry from DMRC Noida Sector 52.',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
];

export const METRO_LINES: MetroLine[] = [
  {
    id: 'red',
    code: 'L1',
    name: 'Red Line',
    hindiName: 'रेड लाइन',
    color: '#DC2626',
    textColor: '#FFFFFF',
    terminals: ['Rithala', 'Shaheed Sthal (New Bus Adda)'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 4,
    frequencyOffPeakMin: 7,
    connectedLines: ['yellow', 'green', 'pink', 'magenta_north'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'yellow',
    code: 'L2',
    name: 'Yellow Line',
    hindiName: 'येलो लाइन',
    color: '#EAB308',
    textColor: '#422006',
    terminals: ['Samaypur Badli', 'Millennium City Centre Gurugram'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 3,
    frequencyOffPeakMin: 6,
    connectedLines: ['red', 'blue', 'violet', 'pink', 'magenta', 'magenta_north', 'airport', 'rapid'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'blue',
    code: 'L3',
    name: 'Blue Line',
    hindiName: 'ब्लू लाइन',
    color: '#2563EB',
    textColor: '#FFFFFF',
    terminals: ['Dwarka Sector 21', 'Noida Electronic City'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 3,
    frequencyOffPeakMin: 6,
    connectedLines: ['yellow', 'blue_vaishali', 'green_kirti', 'violet', 'pink', 'magenta', 'grey', 'airport', 'aqua'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'blue_vaishali',
    code: 'L4',
    name: 'Blue Line (Vaishali Branch)',
    hindiName: 'ब्लू लाइन (वैशाली)',
    color: '#1D4ED8',
    textColor: '#FFFFFF',
    terminals: ['Yamuna Bank', 'Vaishali'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 6,
    frequencyOffPeakMin: 9,
    connectedLines: ['blue', 'pink'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'green',
    code: 'L5',
    name: 'Green Line',
    hindiName: 'ग्रीन लाइन',
    color: '#16A34A',
    textColor: '#FFFFFF',
    terminals: ['Inderlok', 'Brigadier Hoshiar Singh'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 5,
    frequencyOffPeakMin: 8,
    connectedLines: ['red', 'green_kirti', 'pink'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'green_kirti',
    code: 'L5B',
    name: 'Green Line (Kirti Nagar Branch)',
    hindiName: 'ग्रीन लाइन (कीर्ति नगर)',
    color: '#15803D',
    textColor: '#FFFFFF',
    terminals: ['Kirti Nagar', 'Ashok Park Main'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 8,
    frequencyOffPeakMin: 12,
    connectedLines: ['blue', 'green'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'violet',
    code: 'L6',
    name: 'Violet Line',
    hindiName: 'वायलेट लाइन',
    color: '#7C3AED',
    textColor: '#FFFFFF',
    terminals: ['Kashmere Gate', 'Raja Nahar Singh'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 4,
    frequencyOffPeakMin: 7,
    connectedLines: ['red', 'yellow', 'blue', 'pink', 'magenta'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'pink',
    code: 'L7',
    name: 'Pink Line (Ring Metro)',
    hindiName: 'पिंक लाइन (रिंग मेट्रो)',
    color: '#DB2777',
    textColor: '#FFFFFF',
    terminals: ['Majlis Park', 'Shiv Vihar'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 5,
    frequencyOffPeakMin: 8,
    connectedLines: ['red', 'yellow', 'blue', 'blue_vaishali', 'green', 'violet', 'airport', 'magenta_north'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'magenta',
    code: 'L8',
    name: 'Magenta Line',
    hindiName: 'मजेंटा लाइन',
    color: '#C026D3',
    textColor: '#FFFFFF',
    terminals: ['Krishna Park Extension', 'Botanical Garden'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 4,
    frequencyOffPeakMin: 7,
    connectedLines: ['yellow', 'blue', 'violet'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'magenta_north',
    code: 'L8N',
    name: 'Magenta Line (Deepali Chowk – Majlis Park)',
    hindiName: 'मजेंटा लाइन (दीपाली चौक – मजलिस पार्क)',
    color: '#A21CAF',
    textColor: '#FFFFFF',
    terminals: ['Deepali Chowk', 'Majlis Park'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 7,
    frequencyOffPeakMin: 10,
    connectedLines: ['red', 'yellow', 'pink'],
    sourceUrl: 'https://pib.gov.in',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'grey',
    code: 'L9',
    name: 'Grey Line',
    hindiName: 'ग्रे लाइन',
    color: '#64748B',
    textColor: '#FFFFFF',
    terminals: ['Dwarka', 'Dhansa Bus Stand'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 8,
    frequencyOffPeakMin: 12,
    connectedLines: ['blue'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'airport',
    code: 'AE',
    name: 'Airport Express Line',
    hindiName: 'एयरपोर्ट एक्सप्रेस',
    color: '#EA580C',
    textColor: '#FFFFFF',
    terminals: ['New Delhi', 'Yashobhoomi Dwarka Sector 25'],
    operator: 'DMRC',
    status: 'operational',
    frequencyPeakMin: 10,
    frequencyOffPeakMin: 15,
    connectedLines: ['yellow', 'blue', 'pink'],
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'rapid',
    code: 'RM',
    name: 'Rapid Metro Gurugram',
    hindiName: 'रैपिड मेट्रो गुरुग्राम',
    color: '#0D9488',
    textColor: '#FFFFFF',
    terminals: ['Phase 3', 'Sector 55-56'],
    operator: 'RMGL',
    status: 'operational',
    frequencyPeakMin: 5,
    frequencyOffPeakMin: 8,
    connectedLines: ['yellow'],
    sourceUrl: 'https://www.delhimetrorail.com/rapid-metro-gurugram',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'aqua',
    code: 'AQ',
    name: 'Aqua Line (NMRC)',
    hindiName: 'एक्वा लाइन (नोएडा)',
    color: '#0891B2',
    textColor: '#FFFFFF',
    terminals: ['Noida Sector 51', 'Depot Station'],
    operator: 'NMRC',
    status: 'operational',
    frequencyPeakMin: 7,
    frequencyOffPeakMin: 10,
    connectedLines: ['blue'],
    sourceUrl: 'https://www.nmrcnoida.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
];

interface RawStationNode {
  id: string;
  name: string;
  hindiName: string;
  lat: number;
  lng: number;
  sx: number;
  sy: number;
  layout?: 'Elevated' | 'Underground' | 'At-Grade';
  firstTrain?: string;
  lastTrain?: string;
  scheduleVerified?: boolean;
  parking?: string;
  accessibility?: string;
  landmarks?: string[];
  feederBus?: string[];
  aliases?: string[];
  interchangeWalkMinutes?: number;
}

const LINE_SEQUENCES: Record<string, RawStationNode[]> = {
  yellow: [
    { id: 'samaypur-badli', name: 'Samaypur Badli', hindiName: 'समयपुर बादली', lat: 28.7446, lng: 77.1382, sx: 760, sy: 60, layout: 'Elevated', landmarks: ['Badli Industrial Area'], feederBus: ['119', '140'], aliases: ['Badli'] },
    { id: 'rohini-sector-18-19', name: 'Rohini Sector 18, 19', hindiName: 'रोहिणी सेक्टर 18, 19', lat: 28.7383, lng: 77.1397, sx: 760, sy: 88, layout: 'Elevated', aliases: ['Rohini Sec 18', 'Rohini Sec 19'] },
    { id: 'haiderpur-badli-mor', name: 'Haiderpur Badli Mor', hindiName: 'हैदरपुर बादली मोड़', lat: 28.7299, lng: 77.1491, sx: 760, sy: 116, layout: 'Elevated', landmarks: ['Max Hospital Shalimar Bagh', 'Outer Ring Road'], aliases: ['Haiderpur'], interchangeWalkMinutes: 4 },
    { id: 'jahangirpuri', name: 'Jahangirpuri', hindiName: 'जहांगीरपुरी', lat: 28.7259, lng: 77.1627, sx: 760, sy: 144, layout: 'Elevated', parking: 'Available (Two & Four Wheeler)' },
    { id: 'adarsh-nagar', name: 'Adarsh Nagar', hindiName: 'आदर्श नगर', lat: 28.7164, lng: 77.1704, sx: 760, sy: 172, layout: 'Elevated' },
    { id: 'azadpur', name: 'Azadpur', hindiName: 'आजादपुर', lat: 28.7069, lng: 77.1799, sx: 760, sy: 205, layout: 'Elevated', landmarks: ['Azadpur Mandi'], feederBus: ['100', '181'], interchangeWalkMinutes: 4 },
    { id: 'model-town', name: 'Model Town', hindiName: 'मॉडल टाउन', lat: 28.7028, lng: 77.1939, sx: 760, sy: 235, layout: 'Elevated' },
    { id: 'gtb-nagar', name: 'Guru Tegh Bahadur Nagar', hindiName: 'गुरु तेग बहादुर नगर', lat: 28.6980, lng: 77.2063, sx: 760, sy: 263, layout: 'Underground', landmarks: ['Kingsway Camp', 'DU North Campus'], aliases: ['GTB Nagar', 'Guru Teg Bahadur Nagar'] },
    { id: 'vishwavidyalaya', name: 'Vishwavidyalaya', hindiName: 'विश्वविद्यालय', lat: 28.6948, lng: 77.2148, sx: 760, sy: 291, layout: 'Underground', landmarks: ['Delhi University North Campus', 'St. Stephen’s College'], aliases: ['DU', 'Delhi University'] },
    { id: 'vidhan-sabha', name: 'Vidhan Sabha', hindiName: 'विधान सभा', lat: 28.6880, lng: 77.2214, sx: 760, sy: 319, layout: 'Underground', landmarks: ['Delhi Legislative Assembly'] },
    { id: 'civil-lines', name: 'Civil Lines', hindiName: 'सिविल लाइंस', lat: 28.6773, lng: 77.2250, sx: 760, sy: 347, layout: 'Underground', landmarks: ['Majnu Ka Tilla (nearby)', 'Oberoi Maidens'] },
    { id: 'kashmere-gate', name: 'Kashmere Gate', hindiName: 'कश्मीरी गेट', lat: 28.6675, lng: 77.2282, sx: 760, sy: 382, layout: 'Underground', landmarks: ['ISBT Kashmere Gate', 'St. James Church', 'Nicholson Cemetery'], parking: 'Multi-level Parking Available', feederBus: ['104', '205', '405'], aliases: ['ISBT', 'Kashmiri Gate', 'Kashmer Gate'], interchangeWalkMinutes: 5 },
    { id: 'chandni-chowk', name: 'Chandni Chowk', hindiName: 'चांदनी चौक', lat: 28.6579, lng: 77.2301, sx: 760, sy: 416, layout: 'Underground', landmarks: ['Old Delhi Railway Station', 'Red Fort', 'Sis Ganj Gurudwara'], aliases: ['Old Delhi', 'Red Fort'] },
    { id: 'chawri-bazar', name: 'Chawri Bazar', hindiName: 'चावड़ी बाजार', lat: 28.6493, lng: 77.2264, sx: 760, sy: 446, layout: 'Underground', landmarks: ['Jama Masjid', 'Chawri Bazar Market'], aliases: ['Chawri Bazaar'] },
    { id: 'new-delhi', name: 'New Delhi', hindiName: 'नई दिल्ली', lat: 28.6426, lng: 77.2210, sx: 760, sy: 482, layout: 'Underground', landmarks: ['New Delhi Railway Station (Ajmeri Gate)', 'Paharganj'], parking: 'Available at Ajmeri Gate', aliases: ['NDLS', 'New Delhi Railway Station'], interchangeWalkMinutes: 5 },
    { id: 'rajiv-chowk', name: 'Rajiv Chowk', hindiName: 'राजीव चौक', lat: 28.6328, lng: 77.2197, sx: 760, sy: 530, layout: 'Underground', landmarks: ['Connaught Place', 'Palika Bazaar', 'Janpath Market'], feederBus: ['505', '720', '894'], aliases: ['CP', 'Connaught Place', 'Rajeev Chowk'], interchangeWalkMinutes: 4 },
    { id: 'patel-chowk', name: 'Patel Chowk', hindiName: 'पटेल चौक', lat: 28.6229, lng: 77.2139, sx: 760, sy: 568, layout: 'Underground', landmarks: ['Jantar Mantar', 'Metro Museum', 'Sansad Marg'] },
    { id: 'central-secretariat', name: 'Central Secretariat', hindiName: 'केंद्रीय सचिवालय', lat: 28.6147, lng: 77.2119, sx: 760, sy: 608, layout: 'Underground', landmarks: ['Kartavya Path', 'India Gate (nearby)', 'Parliament House', 'North & South Block'], aliases: ['India Gate', 'Kendriya Sachivalaya', 'Parliament'], interchangeWalkMinutes: 4 },
    { id: 'udyog-bhawan', name: 'Udyog Bhawan', hindiName: 'उद्योग भवन', lat: 28.6117, lng: 77.2119, sx: 760, sy: 640, layout: 'Underground', landmarks: ['National Museum', 'Maulana Azad Road'], aliases: ['Udyog Bhavan'] },
    { id: 'lok-kalyan-marg', name: 'Lok Kalyan Marg', hindiName: 'लोक कल्याण मार्ग', lat: 28.5973, lng: 77.2104, sx: 760, sy: 672, layout: 'Underground', landmarks: ['Safdarjung Tomb', 'Prime Minister’s Residence'], aliases: ['Race Course'] },
    { id: 'jor-bagh', name: 'Jor Bagh', hindiName: 'जोर बाग', lat: 28.5877, lng: 77.2121, sx: 760, sy: 704, layout: 'Underground', landmarks: ['Lodhi Gardens', 'Safdarjung Airport'] },
    { id: 'dilli-haat-ina', name: 'Dilli Haat - INA', hindiName: 'दिल्ली हाट - आईएनए', lat: 28.5744, lng: 77.2094, sx: 760, sy: 742, layout: 'Underground', landmarks: ['Dilli Haat', 'INA Market'], aliases: ['INA', 'Dilli Haat', 'Delhi Haat'], interchangeWalkMinutes: 4 },
    { id: 'aiims', name: 'AIIMS', hindiName: 'एम्स', lat: 28.5689, lng: 77.2077, sx: 760, sy: 776, layout: 'Underground', landmarks: ['AIIMS Hospital', 'Safdarjung Hospital'], aliases: ['All India Institute of Medical Sciences'] },
    { id: 'green-park', name: 'Green Park', hindiName: 'ग्रीन पार्क', lat: 28.5598, lng: 77.2068, sx: 760, sy: 806, layout: 'Underground', landmarks: ['Green Park Market', 'Yusuf Sarai'] },
    { id: 'hauz-khas', name: 'Hauz Khas', hindiName: 'हौज खास', lat: 28.5434, lng: 77.2067, sx: 760, sy: 842, layout: 'Underground', landmarks: ['Hauz Khas Village', 'IIT Gate (nearby)', 'Aurobindo Market'], aliases: ['HKV', 'Hauzkhas'], interchangeWalkMinutes: 5 },
    { id: 'malviya-nagar', name: 'Malviya Nagar', hindiName: 'मालवीय नगर', lat: 28.5280, lng: 77.2066, sx: 760, sy: 874, layout: 'Underground', landmarks: ['Select Citywalk Mall (nearby)', 'Saket District Centre'] },
    { id: 'saket', name: 'Saket', hindiName: 'साकेत', lat: 28.5206, lng: 77.2013, sx: 742, sy: 902, layout: 'Underground', landmarks: ['Saidulajab', 'Garden of Five Senses'] },
    { id: 'qutab-minar', name: 'Qutab Minar', hindiName: 'कुतुब मीनार', lat: 28.5129, lng: 77.1865, sx: 716, sy: 926, layout: 'Elevated', landmarks: ['Qutub Minar UNESCO Heritage Site', 'Mehrauli Archaeological Park'], aliases: ['Qutub Minar', 'Qutub'] },
    { id: 'chhatarpur', name: 'Chhatarpur', hindiName: 'छतरपुर', lat: 28.5067, lng: 77.1750, sx: 688, sy: 948, layout: 'Elevated', landmarks: ['Chhatarpur Temple'], parking: 'Available', aliases: ['Chattarpur'] },
    { id: 'sultanpur', name: 'Sultanpur', hindiName: 'सुल्तानपुर', lat: 28.4993, lng: 77.1616, sx: 660, sy: 968, layout: 'Elevated' },
    { id: 'ghitorni', name: 'Ghitorni', hindiName: 'घिटोरनी', lat: 28.4938, lng: 77.1492, sx: 632, sy: 988, layout: 'Elevated' },
    { id: 'arjan-garh', name: 'Arjan Garh', hindiName: 'अर्जन गढ़', lat: 28.4807, lng: 77.1258, sx: 604, sy: 1006, layout: 'Elevated', aliases: ['Arjangarh'] },
    { id: 'guru-dronacharya', name: 'Guru Dronacharya', hindiName: 'गुरु द्रोणाचार्य', lat: 28.4820, lng: 77.1023, sx: 572, sy: 1020, layout: 'Elevated', landmarks: ['DLF Phase 1 Gurugram'] },
    { id: 'sikanderpur', name: 'Sikanderpur', hindiName: 'सिकंदरपुर', lat: 28.4818, lng: 77.0924, sx: 536, sy: 1030, layout: 'Elevated', landmarks: ['DLF CyberHub (via Rapid Metro)', 'Bristol Hotel'], aliases: ['Sikandarpur'], interchangeWalkMinutes: 5 },
    { id: 'mg-road', name: 'MG Road', hindiName: 'एमजी रोड', lat: 28.4796, lng: 77.0801, sx: 496, sy: 1036, layout: 'Elevated', landmarks: ['MGF Metropolitan Mall', 'Sahara Mall'] },
    { id: 'iffco-chowk', name: 'IFFCO Chowk', hindiName: 'इफको चौक', lat: 28.4721, lng: 77.0725, sx: 456, sy: 1042, layout: 'Elevated', landmarks: ['Leisure Valley Park'], aliases: ['IFCO Chowk'] },
    { id: 'millennium-city-centre-gurugram', name: 'Millennium City Centre Gurugram', hindiName: 'मिलेनियम सिटी सेंटर गुरुग्राम', lat: 28.4593, lng: 77.0727, sx: 410, sy: 1048, layout: 'Elevated', landmarks: ['Fortis Hospital', 'Sector 29 Market'], parking: 'Large Surface Parking', aliases: ['HUDA City Centre', 'Gurgaon', 'Gurugram'] },
  ],

  blue: [
    { id: 'dwarka-sector-21', name: 'Dwarka Sector 21', hindiName: 'द्वारका सेक्टर 21', lat: 28.5523, lng: 77.0583, sx: 140, sy: 760, layout: 'Underground', landmarks: ['Pacific D21 Mall', 'Bijwasan'], parking: 'Available', aliases: ['Dwarka Sec 21'], interchangeWalkMinutes: 5 },
    { id: 'dwarka-sector-8', name: 'Dwarka Sector 8', hindiName: 'द्वारका सेक्टर 8', lat: 28.5658, lng: 77.0671, sx: 140, sy: 724, layout: 'Elevated', aliases: ['Dwarka Sec 8'] },
    { id: 'dwarka-sector-9', name: 'Dwarka Sector 9', hindiName: 'द्वारका सेक्टर 9', lat: 28.5749, lng: 77.0653, sx: 140, sy: 690, layout: 'Elevated', aliases: ['Dwarka Sec 9'] },
    { id: 'dwarka-sector-10', name: 'Dwarka Sector 10', hindiName: 'द्वारका सेक्टर 10', lat: 28.5811, lng: 77.0575, sx: 140, sy: 656, layout: 'Elevated', landmarks: ['Dwarka Sports Complex'], aliases: ['Dwarka Sec 10'] },
    { id: 'dwarka-sector-11', name: 'Dwarka Sector 11', hindiName: 'द्वारका सेक्टर 11', lat: 28.5865, lng: 77.0493, sx: 140, sy: 622, layout: 'Elevated', aliases: ['Dwarka Sec 11'] },
    { id: 'dwarka-sector-12', name: 'Dwarka Sector 12', hindiName: 'द्वारका सेक्टर 12', lat: 28.5923, lng: 77.0405, sx: 140, sy: 588, layout: 'Elevated', landmarks: ['City Centre Mall Dwarka'], aliases: ['Dwarka Sec 12'] },
    { id: 'dwarka-sector-13', name: 'Dwarka Sector 13', hindiName: 'द्वारका सेक्टर 13', lat: 28.5975, lng: 77.0332, sx: 140, sy: 554, layout: 'Elevated', landmarks: ['Radisson Blu Dwarka', 'Vegas Mall (nearby)'], aliases: ['Dwarka Sec 13'] },
    { id: 'dwarka-sector-14', name: 'Dwarka Sector 14', hindiName: 'द्वारका सेक्टर 14', lat: 28.6022, lng: 77.0258, sx: 140, sy: 520, layout: 'Elevated', landmarks: ['GGSIPU / NSUT', 'Vegas Mall'], aliases: ['Dwarka Sec 14'] },
    { id: 'dwarka', name: 'Dwarka', hindiName: 'द्वारका', lat: 28.6156, lng: 77.0219, sx: 185, sy: 520, layout: 'Elevated', landmarks: ['NSUT Dwarka'], interchangeWalkMinutes: 4 },
    { id: 'dwarka-mor', name: 'Dwarka Mor', hindiName: 'द्वारका मोड़', lat: 28.6193, lng: 77.0333, sx: 222, sy: 520, layout: 'Elevated' },
    { id: 'nawada', name: 'Nawada', hindiName: 'नवादा', lat: 28.6203, lng: 77.0452, sx: 256, sy: 520, layout: 'Elevated' },
    { id: 'uttam-nagar-west', name: 'Uttam Nagar West', hindiName: 'उत्तम नगर पश्चिम', lat: 28.6218, lng: 77.0558, sx: 290, sy: 520, layout: 'Elevated' },
    { id: 'uttam-nagar-east', name: 'Uttam Nagar East', hindiName: 'उत्तम नगर पूर्व', lat: 28.6248, lng: 77.0653, sx: 324, sy: 520, layout: 'Elevated' },
    { id: 'janakpuri-west', name: 'Janakpuri West', hindiName: 'जनकपुरी पश्चिम', lat: 28.6295, lng: 77.0777, sx: 364, sy: 520, layout: 'Elevated', landmarks: ['District Centre Janakpuri', 'Unity One Mall'], parking: 'Available', interchangeWalkMinutes: 5 },
    { id: 'janakpuri-east', name: 'Janakpuri East', hindiName: 'जनकपुरी पूर्व', lat: 28.6329, lng: 77.0867, sx: 398, sy: 520, layout: 'Elevated' },
    { id: 'tilak-nagar', name: 'Tilak Nagar', hindiName: 'तिलक नगर', lat: 28.6365, lng: 77.0965, sx: 428, sy: 520, layout: 'Elevated', landmarks: ['Tilak Nagar Market'] },
    { id: 'subhash-nagar', name: 'Subhash Nagar', hindiName: 'सुभाष नगर', lat: 28.6404, lng: 77.1049, sx: 458, sy: 520, layout: 'Elevated', landmarks: ['Pacific Mall Tagore Garden (nearby)'] },
    { id: 'tagore-garden', name: 'Tagore Garden', hindiName: 'टैगोर गार्डन', lat: 28.6439, lng: 77.1128, sx: 488, sy: 520, layout: 'Elevated' },
    { id: 'rajouri-garden', name: 'Rajouri Garden', hindiName: 'राजौरी गार्डन', lat: 28.6491, lng: 77.1227, sx: 522, sy: 520, layout: 'Elevated', landmarks: ['TDI Mall', 'City Square Mall', 'Rajouri Market'], interchangeWalkMinutes: 5 },
    { id: 'ramesh-nagar', name: 'Ramesh Nagar', hindiName: 'रमेश नगर', lat: 28.6526, lng: 77.1315, sx: 552, sy: 520, layout: 'Elevated' },
    { id: 'moti-nagar', name: 'Moti Nagar', hindiName: 'मोती नगर', lat: 28.6579, lng: 77.1425, sx: 582, sy: 520, layout: 'Elevated' },
    { id: 'kirti-nagar', name: 'Kirti Nagar', hindiName: 'कीर्ति नगर', lat: 28.6557, lng: 77.1506, sx: 614, sy: 520, layout: 'Elevated', landmarks: ['Kirti Nagar Furniture Market'], interchangeWalkMinutes: 4 },
    { id: 'shadipur', name: 'Shadipur', hindiName: 'शादीपुर', lat: 28.6516, lng: 77.1583, sx: 642, sy: 520, layout: 'Elevated' },
    { id: 'patel-nagar', name: 'Patel Nagar', hindiName: 'पटेल नगर', lat: 28.6451, lng: 77.1693, sx: 668, sy: 520, layout: 'Elevated' },
    { id: 'rajendra-place', name: 'Rajendra Place', hindiName: 'राजेंद्र प्लेस', lat: 28.6425, lng: 77.1782, sx: 692, sy: 520, layout: 'Elevated', landmarks: ['BLK-Max Hospital'] },
    { id: 'karol-bagh', name: 'Karol Bagh', hindiName: 'करोल बाग', lat: 28.6440, lng: 77.1886, sx: 714, sy: 520, layout: 'Elevated', landmarks: ['Gaffar Market', 'Ajmal Khan Road'] },
    { id: 'jhandewalan', name: 'Jhandewalan', hindiName: 'झंडेवालान', lat: 28.6443, lng: 77.1999, sx: 734, sy: 520, layout: 'Elevated', landmarks: ['Jhandewalan Devi Mandir'] },
    { id: 'rk-ashram-marg', name: 'Ramakrishna Ashram Marg', hindiName: 'रामकृष्ण आश्रम मार्ग', lat: 28.6392, lng: 77.2084, sx: 748, sy: 525, layout: 'Elevated', aliases: ['RK Ashram Marg', 'R.K. Ashram Marg'] },
    { id: 'rajiv-chowk', name: 'Rajiv Chowk', hindiName: 'राजीव चौक', lat: 28.6328, lng: 77.2197, sx: 760, sy: 530, layout: 'Underground' },
    { id: 'barakhamba-road', name: 'Barakhamba Road', hindiName: 'बाराखंभा रोड', lat: 28.6301, lng: 77.2241, sx: 800, sy: 530, layout: 'Underground', landmarks: ['Modern School', 'Statesman House'] },
    { id: 'mandi-house', name: 'Mandi House', hindiName: 'मंडी हाउस', lat: 28.6259, lng: 77.2342, sx: 842, sy: 530, layout: 'Underground', landmarks: ['National School of Drama', 'Kamani Auditorium', 'Triveni Kala Sangam'], interchangeWalkMinutes: 4 },
    { id: 'supreme-court', name: 'Supreme Court', hindiName: 'सुप्रीम कोर्ट', lat: 28.6234, lng: 77.2427, sx: 885, sy: 530, layout: 'Elevated', landmarks: ['Pragati Maidan', 'Bharat Mandapam', 'Supreme Court of India', 'National Crafts Museum'], aliases: ['Pragati Maidan', 'Bharat Mandapam'] },
    { id: 'indraprastha', name: 'Indraprastha', hindiName: 'इंद्रप्रस्थ', lat: 28.6206, lng: 77.2500, sx: 928, sy: 530, layout: 'Elevated', landmarks: ['WHO Building', 'Millennium Park'] },
    { id: 'yamuna-bank', name: 'Yamuna Bank', hindiName: 'यमुना बैंक', lat: 28.6234, lng: 77.2679, sx: 974, sy: 530, layout: 'At-Grade', landmarks: ['Yamuna Riverfront'], interchangeWalkMinutes: 3 },
    { id: 'akshardham', name: 'Akshardham', hindiName: 'अक्षरधाम', lat: 28.6181, lng: 77.2788, sx: 1018, sy: 560, layout: 'Elevated', landmarks: ['Swaminarayan Akshardham Temple', 'Commonwealth Games Village'], parking: 'Large Surface Parking' },
    { id: 'mayur-vihar-1', name: 'Mayur Vihar Phase-1', hindiName: 'मयूर विहार फेज-1', lat: 28.6044, lng: 77.2893, sx: 1062, sy: 590, layout: 'Elevated', aliases: ['Mayur Vihar 1', 'Mayur Vihar Phase 1'], interchangeWalkMinutes: 5 },
    { id: 'mayur-vihar-ext', name: 'Mayur Vihar Extension', hindiName: 'मयूर विहार एक्सटेंशन', lat: 28.5942, lng: 77.2946, sx: 1106, sy: 618, layout: 'Elevated' },
    { id: 'new-ashok-nagar', name: 'New Ashok Nagar', hindiName: 'न्यू अशोक नगर', lat: 28.5891, lng: 77.3021, sx: 1148, sy: 642, layout: 'Elevated', landmarks: ['RRTS New Ashok Nagar (nearby)'] },
    { id: 'noida-sector-15', name: 'Noida Sector 15', hindiName: 'नोएडा सेक्टर 15', lat: 28.5851, lng: 77.3116, sx: 1190, sy: 662, layout: 'Elevated', aliases: ['Sector 15 Noida'] },
    { id: 'noida-sector-16', name: 'Noida Sector 16', hindiName: 'नोएडा सेक्टर 16', lat: 28.5785, lng: 77.3175, sx: 1228, sy: 678, layout: 'Elevated', landmarks: ['Noida Film City'], aliases: ['Sector 16 Noida'] },
    { id: 'noida-sector-18', name: 'Noida Sector 18', hindiName: 'नोएडा सेक्टर 18', lat: 28.5708, lng: 77.3261, sx: 1266, sy: 694, layout: 'Elevated', landmarks: ['DLF Mall of India', 'Atta Market', 'GIP Mall'], aliases: ['Atta Market', 'Mall of India', 'Sector 18 Noida'] },
    { id: 'botanical-garden', name: 'Botanical Garden', hindiName: 'बॉटेनिकल गार्डन', lat: 28.5641, lng: 77.3342, sx: 1306, sy: 710, layout: 'Elevated', landmarks: ['Botanical Garden of Indian Republic', 'Amity University (nearby)'], parking: 'Multi-level Parking', interchangeWalkMinutes: 5 },
    { id: 'golf-course', name: 'Golf Course', hindiName: 'गोल्फ कोर्स', lat: 28.5671, lng: 77.3459, sx: 1346, sy: 690, layout: 'Elevated', landmarks: ['Noida Golf Course'] },
    { id: 'noida-city-centre', name: 'Noida City Centre', hindiName: 'नोएडा सिटी सेंटर', lat: 28.5747, lng: 77.3561, sx: 1384, sy: 668, layout: 'Elevated', landmarks: ['Logix City Centre Mall', 'Wave Mall'], aliases: ['Sector 32 Noida'] },
    { id: 'noida-sector-34', name: 'Noida Sector 34', hindiName: 'नोएडा सेक्टर 34', lat: 28.5797, lng: 77.3627, sx: 1418, sy: 644, layout: 'Elevated', aliases: ['Sector 34 Noida'] },
    { id: 'noida-sector-52', name: 'Noida Sector 52', hindiName: 'नोएडा सेक्टर 52', lat: 28.5847, lng: 77.3728, sx: 1452, sy: 620, layout: 'Elevated', landmarks: ['Aqua Line Skywalk Link (Sector 51)'], aliases: ['Sector 52 Noida'], interchangeWalkMinutes: 6 },
    { id: 'noida-sector-61', name: 'Noida Sector 61', hindiName: 'नोएडा सेक्टर 61', lat: 28.5988, lng: 77.3652, sx: 1482, sy: 592, layout: 'Elevated', landmarks: ['Shoprix Mall'], aliases: ['Sector 61 Noida'] },
    { id: 'noida-sector-59', name: 'Noida Sector 59', hindiName: 'नोएडा सेक्टर 59', lat: 28.6079, lng: 77.3720, sx: 1506, sy: 562, layout: 'Elevated', aliases: ['Sector 59 Noida'] },
    { id: 'noida-sector-62', name: 'Noida Sector 62', hindiName: 'नोएडा सेक्टर 62', lat: 28.6184, lng: 77.3728, sx: 1528, sy: 530, layout: 'Elevated', landmarks: ['JIIT', 'Symbiosis Noida', 'IIM Lucknow Noida Campus'], aliases: ['Sector 62 Noida'] },
    { id: 'noida-electronic-city', name: 'Noida Electronic City', hindiName: 'नोएडा इलेक्ट्रॉनिक सिटी', lat: 28.6285, lng: 77.3742, sx: 1546, sy: 496, layout: 'Elevated', landmarks: ['Noida Sector 63 IT Hub'], aliases: ['Electronic City Noida'] },
  ],

  blue_vaishali: [
    { id: 'yamuna-bank', name: 'Yamuna Bank', hindiName: 'यमुना बैंक', lat: 28.6234, lng: 77.2679, sx: 974, sy: 530, layout: 'At-Grade' },
    { id: 'laxmi-nagar', name: 'Laxmi Nagar', hindiName: 'लक्ष्मी नगर', lat: 28.6305, lng: 77.2775, sx: 1020, sy: 500, layout: 'Elevated', landmarks: ['Vikas Marg', 'V3S Mall'] },
    { id: 'nirman-vihar', name: 'Nirman Vihar', hindiName: 'निर्माण विहार', lat: 28.6366, lng: 77.2869, sx: 1064, sy: 472, layout: 'Elevated', landmarks: ['V3S Mall', 'Scope Minar'] },
    { id: 'preet-vihar', name: 'Preet Vihar', hindiName: 'प्रीत विहार', lat: 28.6416, lng: 77.2951, sx: 1108, sy: 446, layout: 'Elevated' },
    { id: 'karkarduma', name: 'Karkarduma', hindiName: 'कड़कड़डूमा', lat: 28.6487, lng: 77.3054, sx: 1152, sy: 420, layout: 'Elevated', landmarks: ['Karkarduma Courts', 'Cross River Mall'], interchangeWalkMinutes: 4 },
    { id: 'anand-vihar-isbt', name: 'Anand Vihar ISBT', hindiName: 'आनंद विहार आईएसबीटी', lat: 28.6468, lng: 77.3160, sx: 1196, sy: 400, layout: 'Elevated', landmarks: ['Anand Vihar Railway Terminal', 'ISBT Anand Vihar', 'Pacific Mall Kaushambi'], aliases: ['Anand Vihar', 'ISBT Anand Vihar'], interchangeWalkMinutes: 5 },
    { id: 'kaushambi', name: 'Kaushambi', hindiName: 'कौशांबी', lat: 28.6454, lng: 77.3243, sx: 1244, sy: 382, layout: 'Elevated', landmarks: ['Yashoda Hospital', 'Wave Cinema Kaushambi'] },
    { id: 'vaishali', name: 'Vaishali', hindiName: 'वैशाली', lat: 28.6499, lng: 77.3397, sx: 1292, sy: 366, layout: 'Elevated', landmarks: ['Max Super Speciality Hospital Vaishali', 'Mahagun Metro Mall'], parking: 'Available' },
  ],

  red: [
    { id: 'rithala', name: 'Rithala', hindiName: 'रिठाला', lat: 28.7208, lng: 77.1072, sx: 240, sy: 170, layout: 'Elevated', landmarks: ['Adventure Island', 'Metro Walk Mall'], parking: 'Available' },
    { id: 'rohini-west', name: 'Rohini West', hindiName: 'रोहिणी पश्चिम', lat: 28.7149, lng: 77.1149, sx: 284, sy: 196, layout: 'Elevated', landmarks: ['Unity One Mall Rohini'] },
    { id: 'rohini-east', name: 'Rohini East', hindiName: 'रोहिणी पूर्व', lat: 28.7076, lng: 77.1257, sx: 328, sy: 222, layout: 'Elevated' },
    { id: 'pitampura', name: 'Pitampura', hindiName: 'पीतमपुरा', lat: 28.7032, lng: 77.1322, sx: 372, sy: 246, layout: 'Elevated', landmarks: ['TV Tower Pitampura', 'Dilli Haat Pitampura', 'Madhuban Chowk (street interchange)'], aliases: ['Pitampura Red Line'], interchangeWalkMinutes: 7 },
    { id: 'kohat-enclave', name: 'Kohat Enclave', hindiName: 'कोहाट एन्क्लेव', lat: 28.6980, lng: 77.1404, sx: 416, sy: 268, layout: 'Elevated' },
    { id: 'netaji-subhash-place', name: 'Netaji Subhash Place', hindiName: 'नेताजी सुभाष प्लेस', lat: 28.6959, lng: 77.1525, sx: 460, sy: 290, layout: 'Elevated', landmarks: ['NSP Complex', 'Pacific Mall NSP', 'Max Hospital'], aliases: ['NSP'], interchangeWalkMinutes: 5 },
    { id: 'keshav-puram', name: 'Keshav Puram', hindiName: 'केशव पुरम', lat: 28.6889, lng: 77.1616, sx: 502, sy: 312, layout: 'Elevated' },
    { id: 'kanhaiya-nagar', name: 'Kanhaiya Nagar', hindiName: 'कन्हैया नगर', lat: 28.6824, lng: 77.1646, sx: 544, sy: 332, layout: 'Elevated' },
    { id: 'inderlok', name: 'Inderlok', hindiName: 'इंद्रलोक', lat: 28.6735, lng: 77.1704, sx: 586, sy: 350, layout: 'Elevated', landmarks: ['Tulsi Nagar', 'Inderlok Market'], interchangeWalkMinutes: 4 },
    { id: 'shastri-nagar', name: 'Shastri Nagar', hindiName: 'शास्त्री नगर', lat: 28.6701, lng: 77.1818, sx: 626, sy: 364, layout: 'Elevated' },
    { id: 'pratap-nagar', name: 'Pratap Nagar', hindiName: 'प्रताप नगर', lat: 28.6667, lng: 77.1987, sx: 662, sy: 374, layout: 'Elevated' },
    { id: 'pulbangash', name: 'Pulbangash', hindiName: 'पुलबंगश', lat: 28.6662, lng: 77.2072, sx: 696, sy: 380, layout: 'Elevated' },
    { id: 'tis-hazari', name: 'Tis Hazari', hindiName: 'तीस हजारी', lat: 28.6671, lng: 77.2165, sx: 728, sy: 382, layout: 'Elevated', landmarks: ['Tis Hazari Courts', 'St. Stephen’s Hospital'] },
    { id: 'kashmere-gate', name: 'Kashmere Gate', hindiName: 'कश्मीरी गेट', lat: 28.6675, lng: 77.2282, sx: 760, sy: 382, layout: 'Elevated' },
    { id: 'shastri-park', name: 'Shastri Park', hindiName: 'शास्त्री पार्क', lat: 28.6683, lng: 77.2500, sx: 818, sy: 370, layout: 'At-Grade', landmarks: ['IT Park Shastri Park'] },
    { id: 'seelampur', name: 'Seelampur', hindiName: 'सीलमपुर', lat: 28.6699, lng: 77.2669, sx: 874, sy: 356, layout: 'Elevated' },
    { id: 'welcome', name: 'Welcome', hindiName: 'वेलकम', lat: 28.6718, lng: 77.2775, sx: 932, sy: 340, layout: 'Elevated', landmarks: ['East Delhi Mall (nearby)'], interchangeWalkMinutes: 4 },
    { id: 'shahdara', name: 'Shahdara', hindiName: 'शाहदरा', lat: 28.6733, lng: 77.2896, sx: 988, sy: 326, layout: 'At-Grade', landmarks: ['Shahdara Railway Station'] },
    { id: 'mansarovar-park', name: 'Mansarovar Park', hindiName: 'मानसरोवर पार्क', lat: 28.6754, lng: 77.3008, sx: 1042, sy: 312, layout: 'Elevated' },
    { id: 'jhilmil', name: 'Jhilmil', hindiName: 'झिलमिल', lat: 28.6758, lng: 77.3125, sx: 1094, sy: 298, layout: 'Elevated' },
    { id: 'dilshad-garden', name: 'Dilshad Garden', hindiName: 'दिलशाद गार्डन', lat: 28.6757, lng: 77.3215, sx: 1146, sy: 284, layout: 'Elevated', landmarks: ['GTB Hospital', 'IHBAS'] },
    { id: 'shaheed-nagar', name: 'Shaheed Nagar', hindiName: 'शहीद नगर', lat: 28.6805, lng: 77.3408, sx: 1198, sy: 270, layout: 'Elevated' },
    { id: 'raj-bagh', name: 'Raj Bagh', hindiName: 'राज बाग', lat: 28.6857, lng: 77.3502, sx: 1248, sy: 256, layout: 'Elevated' },
    { id: 'major-mohit-sharma-rajendra-nagar', name: 'Major Mohit Sharma Rajendra Nagar', hindiName: 'मेजर मोहित शर्मा राजेंद्र नगर', lat: 28.6776, lng: 77.3627, sx: 1298, sy: 242, layout: 'Elevated' },
    { id: 'shyam-park', name: 'Shyam Park', hindiName: 'श्याम पार्क', lat: 28.6788, lng: 77.3765, sx: 1346, sy: 228, layout: 'Elevated' },
    { id: 'mohan-nagar', name: 'Mohan Nagar', hindiName: 'मोहन नगर', lat: 28.6784, lng: 77.3879, sx: 1394, sy: 214, layout: 'Elevated', landmarks: ['World Square Mall'] },
    { id: 'arthala', name: 'Arthala', hindiName: 'अर्थला', lat: 28.6768, lng: 77.4005, sx: 1442, sy: 200, layout: 'Elevated' },
    { id: 'hindon-river', name: 'Hindon River', hindiName: 'हिंडन रिवर', lat: 28.6749, lng: 77.4106, sx: 1490, sy: 186, layout: 'Elevated' },
    { id: 'shaheed-sthal', name: 'Shaheed Sthal (New Bus Adda)', hindiName: 'शहीद स्थल (न्यू बस अड्डा)', lat: 28.6706, lng: 77.4158, sx: 1538, sy: 172, layout: 'Elevated', landmarks: ['Ghaziabad New Bus Adda'], aliases: ['New Bus Adda', 'Ghaziabad'] },
  ],

  green: [
    { id: 'inderlok', name: 'Inderlok', hindiName: 'इंद्रलोक', lat: 28.6735, lng: 77.1704, sx: 586, sy: 350, layout: 'Elevated' },
    { id: 'ashok-park-main', name: 'Ashok Park Main', hindiName: 'अशोक पार्क मेन', lat: 28.6716, lng: 77.1553, sx: 536, sy: 382, layout: 'Elevated', interchangeWalkMinutes: 3 },
    { id: 'punjabi-bagh', name: 'Punjabi Bagh', hindiName: 'पंजाबी बाग', lat: 28.6729, lng: 77.1459, sx: 492, sy: 382, layout: 'Elevated' },
    { id: 'punjabi-bagh-west', name: 'Punjabi Bagh West', hindiName: 'पंजाबी बाग पश्चिम', lat: 28.6705, lng: 77.1362, sx: 460, sy: 398, layout: 'Elevated', landmarks: ['Ring Road Punjabi Bagh'], interchangeWalkMinutes: 4 },
    { id: 'shivaji-park', name: 'Shivaji Park', hindiName: 'शिवाजी पार्क', lat: 28.6749, lng: 77.1306, sx: 422, sy: 382, layout: 'Elevated' },
    { id: 'madipur', name: 'Madipur', hindiName: 'मादीपुर', lat: 28.6765, lng: 77.1194, sx: 382, sy: 382, layout: 'Elevated' },
    { id: 'paschim-vihar-east', name: 'Paschim Vihar East', hindiName: 'पश्चिम विहार पूर्व', lat: 28.6773, lng: 77.1122, sx: 344, sy: 382, layout: 'Elevated' },
    { id: 'paschim-vihar-west', name: 'Paschim Vihar West', hindiName: 'पश्चिम विहार पश्चिम', lat: 28.6787, lng: 77.1024, sx: 306, sy: 382, layout: 'Elevated', landmarks: ['Radisson Blu Paschim Vihar'] },
    { id: 'peeragarhi', name: 'Peeragarhi', hindiName: 'पीरागढ़ी', lat: 28.6797, lng: 77.0928, sx: 268, sy: 382, layout: 'Elevated', landmarks: ['Peeragarhi Chowk'], aliases: ['Peera Garhi'] },
    { id: 'udyog-nagar', name: 'Udyog Nagar', hindiName: 'उद्योग नगर', lat: 28.6808, lng: 77.0811, sx: 230, sy: 382, layout: 'Elevated' },
    { id: 'maharaja-surajmal-stadium', name: 'Maharaja Surajmal Stadium', hindiName: 'महाराजा सूरजमल स्टेडियम', lat: 28.6819, lng: 77.0715, sx: 192, sy: 382, layout: 'Elevated', aliases: ['Surajmal Stadium'] },
    { id: 'nangloi', name: 'Nangloi', hindiName: 'नांगलोई', lat: 28.6824, lng: 77.0648, sx: 156, sy: 382, layout: 'Elevated' },
    { id: 'nangloi-railway-station', name: 'Nangloi Railway Station', hindiName: 'नांगलोई रेलवे स्टेशन', lat: 28.6820, lng: 77.0563, sx: 122, sy: 382, layout: 'Elevated' },
    { id: 'rajdhani-park', name: 'Rajdhani Park', hindiName: 'राजधानी पार्क', lat: 28.6822, lng: 77.0439, sx: 92, sy: 382, layout: 'Elevated' },
    { id: 'mundka', name: 'Mundka', hindiName: 'मुंडका', lat: 28.6823, lng: 77.0303, sx: 66, sy: 364, layout: 'Elevated' },
    { id: 'mundka-industrial-area', name: 'Mundka Industrial Area', hindiName: 'मुंडका इंडस्ट्रियल एरिया', lat: 28.6836, lng: 77.0169, sx: 66, sy: 334, layout: 'Elevated' },
    { id: 'ghevra', name: 'Ghevra', hindiName: 'घेवरा', lat: 28.6852, lng: 76.9968, sx: 66, sy: 304, layout: 'Elevated' },
    { id: 'tikri-kalan', name: 'Tikri Kalan', hindiName: 'टिकरी कलां', lat: 28.6869, lng: 76.9766, sx: 66, sy: 274, layout: 'Elevated' },
    { id: 'tikri-border', name: 'Tikri Border', hindiName: 'टिकरी बॉर्डर', lat: 28.6881, lng: 76.9631, sx: 66, sy: 244, layout: 'Elevated' },
    { id: 'pandit-shree-ram-sharma', name: 'Pandit Shree Ram Sharma', hindiName: 'पंडित श्री राम शर्मा', lat: 28.6901, lng: 76.9482, sx: 66, sy: 214, layout: 'Elevated', aliases: ['Modern Industrial Estate'] },
    { id: 'bahadurgarh-city', name: 'Bahadurgarh City', hindiName: 'बहादुरगढ़ सिटी', lat: 28.6915, lng: 76.9355, sx: 66, sy: 184, layout: 'Elevated' },
    { id: 'brigadier-hoshiar-singh', name: 'Brigadier Hoshiar Singh', hindiName: 'ब्रिगेडियर होशियार सिंह', lat: 28.6931, lng: 76.9191, sx: 66, sy: 154, layout: 'Elevated', landmarks: ['Bahadurgarh Bus Stand'], aliases: ['Bahadurgarh'] },
  ],

  green_kirti: [
    { id: 'kirti-nagar', name: 'Kirti Nagar', hindiName: 'कीर्ति नगर', lat: 28.6557, lng: 77.1506, sx: 614, sy: 520, layout: 'Elevated' },
    { id: 'satguru-ram-singh-marg', name: 'Satguru Ram Singh Marg', hindiName: 'सतगुरु राम सिंह मार्ग', lat: 28.6619, lng: 77.1573, sx: 576, sy: 452, layout: 'Elevated' },
    { id: 'ashok-park-main', name: 'Ashok Park Main', hindiName: 'अशोक पार्क मेन', lat: 28.6716, lng: 77.1553, sx: 536, sy: 382, layout: 'Elevated' },
  ],

  violet: [
    { id: 'kashmere-gate', name: 'Kashmere Gate', hindiName: 'कश्मीरी गेट', lat: 28.6675, lng: 77.2282, sx: 760, sy: 382, layout: 'Underground' },
    { id: 'lal-quila', name: 'Lal Quila', hindiName: 'लाल किला', lat: 28.6562, lng: 77.2392, sx: 812, sy: 408, layout: 'Underground', landmarks: ['Red Fort (Lal Quila)', 'Chandni Chowk', 'Gauri Shankar Temple'], aliases: ['Red Fort', 'Lal Qila'] },
    { id: 'jama-masjid', name: 'Jama Masjid', hindiName: 'जामा मस्जिद', lat: 28.6500, lng: 77.2385, sx: 828, sy: 438, layout: 'Underground', landmarks: ['Jama Masjid', 'Meena Bazaar'] },
    { id: 'delhi-gate', name: 'Delhi Gate', hindiName: 'दिल्ली गेट', lat: 28.6400, lng: 77.2408, sx: 842, sy: 468, layout: 'Underground', landmarks: ['Feroz Shah Kotla / Arun Jaitley Stadium', 'Lok Nayak Hospital'] },
    { id: 'ito', name: 'ITO', hindiName: 'आईटीओ', lat: 28.6285, lng: 77.2412, sx: 842, sy: 498, layout: 'Underground', landmarks: ['Income Tax Office', 'Bahadur Shah Zafar Marg', 'Delhi Police HQ'] },
    { id: 'mandi-house', name: 'Mandi House', hindiName: 'मंडी हाउस', lat: 28.6259, lng: 77.2342, sx: 842, sy: 530, layout: 'Underground' },
    { id: 'janpath', name: 'Janpath', hindiName: 'जनपथ', lat: 28.6251, lng: 77.2194, sx: 800, sy: 568, layout: 'Underground', landmarks: ['Janpath Market', 'National Museum (nearby)'] },
    { id: 'central-secretariat', name: 'Central Secretariat', hindiName: 'केंद्रीय सचिवालय', lat: 28.6147, lng: 77.2119, sx: 760, sy: 608, layout: 'Underground' },
    { id: 'khan-market', name: 'Khan Market', hindiName: 'खान मार्केट', lat: 28.6001, lng: 77.2270, sx: 810, sy: 646, layout: 'Underground', landmarks: ['Khan Market', 'India Habitat Centre', 'Lodhi Gardens'] },
    { id: 'jln-stadium', name: 'Jawaharlal Nehru Stadium', hindiName: 'जवाहरलाल नेहरू स्टेडियम', lat: 28.5825, lng: 77.2335, sx: 856, sy: 684, layout: 'Underground', landmarks: ['JLN Stadium', 'CGO Complex'], aliases: ['JLN Stadium'] },
    { id: 'jangpura', name: 'Jangpura', hindiName: 'जंगपुरा', lat: 28.5841, lng: 77.2377, sx: 900, sy: 718, layout: 'Underground' },
    { id: 'lajpat-nagar', name: 'Lajpat Nagar', hindiName: 'लाजपत नगर', lat: 28.5706, lng: 77.2364, sx: 944, sy: 742, layout: 'Elevated', landmarks: ['Central Market Lajpat Nagar', 'Amar Colony'], interchangeWalkMinutes: 4 },
    { id: 'moolchand', name: 'Moolchand', hindiName: 'मूलचंद', lat: 28.5642, lng: 77.2342, sx: 970, sy: 772, layout: 'Elevated', landmarks: ['Moolchand Medcity'] },
    { id: 'kailash-colony', name: 'Kailash Colony', hindiName: 'कैलाश कॉलोनी', lat: 28.5553, lng: 77.2418, sx: 996, sy: 800, layout: 'Elevated', landmarks: ['Lady Shri Ram College'] },
    { id: 'nehru-place', name: 'Nehru Place', hindiName: 'नेहरू प्लेस', lat: 28.5514, lng: 77.2516, sx: 1022, sy: 828, layout: 'Elevated', landmarks: ['Nehru Place IT Hub', 'Lotus Temple (nearby)'] },
    { id: 'kalkaji-mandir', name: 'Kalkaji Mandir', hindiName: 'कालकाजी मंदिर', lat: 28.5502, lng: 77.2584, sx: 1048, sy: 858, layout: 'Elevated', landmarks: ['Kalkaji Temple', 'Lotus Temple (Bahai House of Worship)', 'NSIC Ground'], aliases: ['Lotus Temple'], interchangeWalkMinutes: 5 },
    { id: 'govindpuri', name: 'Govindpuri', hindiName: 'गोविंदपुरी', lat: 28.5446, lng: 77.2636, sx: 1076, sy: 886, layout: 'Elevated' },
    { id: 'harkesh-nagar-okhla', name: 'Harkesh Nagar Okhla', hindiName: 'हरकेश नगर ओखला', lat: 28.5425, lng: 77.2747, sx: 1104, sy: 912, layout: 'Elevated', landmarks: ['Okhla Industrial Estate Phase II'] },
    { id: 'jasola-apollo', name: 'Jasola Apollo', hindiName: 'जसोला अपोलो', lat: 28.5383, lng: 77.2832, sx: 1132, sy: 938, layout: 'Elevated', landmarks: ['Indraprastha Apollo Hospital'] },
    { id: 'sarita-vihar', name: 'Sarita Vihar', hindiName: 'सरिता विहार', lat: 28.5284, lng: 77.2882, sx: 1160, sy: 964, layout: 'Elevated' },
    { id: 'mohan-estate', name: 'Mohan Estate', hindiName: 'मोहन एस्टेट', lat: 28.5193, lng: 77.2947, sx: 1188, sy: 988, layout: 'Elevated' },
    { id: 'tughlakabad', name: 'Tughlakabad', hindiName: 'तुगलकाबाद', lat: 28.5023, lng: 77.2994, sx: 1216, sy: 1012, layout: 'Elevated', landmarks: ['Tughlaqabad Fort'] },
    { id: 'badarpur-border', name: 'Badarpur Border', hindiName: 'बदरपुर बॉर्डर', lat: 28.4932, lng: 77.3030, sx: 1244, sy: 1032, layout: 'Elevated' },
    { id: 'sarai', name: 'Sarai', hindiName: 'सराय', lat: 28.4777, lng: 77.3052, sx: 1272, sy: 1048, layout: 'Elevated' },
    { id: 'nhpc-chowk', name: 'NHPC Chowk', hindiName: 'एनएचपीसी चौक', lat: 28.4631, lng: 77.3075, sx: 1300, sy: 1058, layout: 'Elevated' },
    { id: 'mewala-maharajpur', name: 'Mewala Maharajpur', hindiName: 'मेवला महाराजपुर', lat: 28.4525, lng: 77.3088, sx: 1328, sy: 1064, layout: 'Elevated' },
    { id: 'sector-28-faridabad', name: 'Sector 28', hindiName: 'सेक्टर 28', lat: 28.4422, lng: 77.3095, sx: 1356, sy: 1064, layout: 'Elevated', aliases: ['Sector 28 Faridabad'] },
    { id: 'badkal-mor', name: 'Badkal Mor', hindiName: 'बड़खल मोड़', lat: 28.4317, lng: 77.3102, sx: 1384, sy: 1064, layout: 'Elevated' },
    { id: 'old-faridabad', name: 'Old Faridabad', hindiName: 'ओल्ड फरीदाबाद', lat: 28.4193, lng: 77.3110, sx: 1414, sy: 1064, layout: 'Elevated' },
    { id: 'neelam-chowk-ajronda', name: 'Neelam Chowk Ajronda', hindiName: 'नीलम चौक अजरौंदा', lat: 28.4046, lng: 77.3117, sx: 1444, sy: 1064, layout: 'Elevated' },
    { id: 'bata-chowk', name: 'Bata Chowk', hindiName: 'बाटा चौक', lat: 28.3853, lng: 77.3127, sx: 1474, sy: 1064, layout: 'Elevated' },
    { id: 'escorts-mujesar', name: 'Escorts Mujesar', hindiName: 'एस्कॉर्ट्स मुजेसर', lat: 28.3702, lng: 77.3133, sx: 1504, sy: 1064, layout: 'Elevated' },
    { id: 'sant-surdas-sihi', name: 'Sant Surdas (Sihi)', hindiName: 'संत सूरदास (सीही)', lat: 28.3547, lng: 77.3144, sx: 1532, sy: 1064, layout: 'Elevated' },
    { id: 'raja-nahar-singh', name: 'Raja Nahar Singh', hindiName: 'राजा नाहर सिंह', lat: 28.3401, lng: 77.3156, sx: 1560, sy: 1064, layout: 'Elevated', landmarks: ['Ballabhgarh Bus Stand'], aliases: ['Ballabhgarh'] },
  ],

  pink: [
    { id: 'majlis-park', name: 'Majlis Park', hindiName: 'मजलिस पार्क', lat: 28.7244, lng: 77.1818, sx: 688, sy: 162, layout: 'Elevated', landmarks: ['Adarsh Nagar / Majlis Park Ring Hub'], interchangeWalkMinutes: 4 },
    { id: 'azadpur', name: 'Azadpur', hindiName: 'आजादपुर', lat: 28.7069, lng: 77.1799, sx: 760, sy: 205, layout: 'Underground' },
    { id: 'shalimar-bagh', name: 'Shalimar Bagh', hindiName: 'शालीमार बाग', lat: 28.7025, lng: 77.1628, sx: 610, sy: 236, layout: 'Underground' },
    { id: 'netaji-subhash-place', name: 'Netaji Subhash Place', hindiName: 'नेताजी सुभाष प्लेस', lat: 28.6959, lng: 77.1525, sx: 460, sy: 290, layout: 'Underground' },
    { id: 'shakurpur', name: 'Shakurpur', hindiName: 'शकूरपुर', lat: 28.6869, lng: 77.1456, sx: 460, sy: 344, layout: 'Elevated' },
    { id: 'punjabi-bagh-west', name: 'Punjabi Bagh West', hindiName: 'पंजाबी बाग पश्चिम', lat: 28.6705, lng: 77.1362, sx: 460, sy: 398, layout: 'Elevated' },
    { id: 'esi-basaidarapur', name: 'ESI - Basaidarapur', hindiName: 'ईएसआई - बसईदारापुर', lat: 28.6596, lng: 77.1292, sx: 492, sy: 458, layout: 'Elevated', aliases: ['ESI Hospital'] },
    { id: 'rajouri-garden', name: 'Rajouri Garden', hindiName: 'राजौरी गार्डन', lat: 28.6491, lng: 77.1227, sx: 522, sy: 520, layout: 'Elevated' },
    { id: 'mayapuri', name: 'Mayapuri', hindiName: 'मायापुरी', lat: 28.6285, lng: 77.1264, sx: 536, sy: 582, layout: 'Elevated' },
    { id: 'naraina-vihar', name: 'Naraina Vihar', hindiName: 'नारायणा विहार', lat: 28.6258, lng: 77.1369, sx: 556, sy: 634, layout: 'Underground' },
    { id: 'delhi-cantt', name: 'Delhi Cantt', hindiName: 'दिल्ली कैंट', lat: 28.5987, lng: 77.1355, sx: 576, sy: 682, layout: 'Elevated', landmarks: ['Delhi Cantonment'] },
    { id: 'durgabai-deshmukh-south-campus', name: 'Durgabai Deshmukh South Campus', hindiName: 'दुर्गाबाई देशमुख साउथ कैंपस', lat: 28.5892, lng: 77.1674, sx: 604, sy: 726, layout: 'Elevated', landmarks: ['DU South Campus', 'Venkateswara College'], aliases: ['South Campus'], interchangeWalkMinutes: 8 },
    { id: 'sir-vishweshwaraiah-moti-bagh', name: 'Sir M. Vishweshwaraiah Moti Bagh', hindiName: 'सर एम. विश्वेश्वरैया मोती बाग', lat: 28.5786, lng: 77.1753, sx: 642, sy: 742, layout: 'Elevated', aliases: ['Moti Bagh'] },
    { id: 'bhikaji-cama-place', name: 'Bhikaji Cama Place', hindiName: 'भीकाजी कामा प्लेस', lat: 28.5679, lng: 77.1870, sx: 680, sy: 742, layout: 'Underground', landmarks: ['Hyatt Regency Delhi'] },
    { id: 'sarojini-nagar', name: 'Sarojini Nagar', hindiName: 'सरोजिनी नगर', lat: 28.5742, lng: 77.1951, sx: 720, sy: 742, layout: 'Underground', landmarks: ['Sarojini Nagar Market'] },
    { id: 'dilli-haat-ina', name: 'Dilli Haat - INA', hindiName: 'दिल्ली हाट - आईएनए', lat: 28.5744, lng: 77.2094, sx: 760, sy: 742, layout: 'Underground' },
    { id: 'south-extension', name: 'South Extension', hindiName: 'साउथ एक्सटेंशन', lat: 28.5681, lng: 77.2207, sx: 848, sy: 742, layout: 'Underground', landmarks: ['South Ex Part I & II Market'], aliases: ['South Ex'] },
    { id: 'lajpat-nagar', name: 'Lajpat Nagar', hindiName: 'लाजपत नगर', lat: 28.5706, lng: 77.2364, sx: 944, sy: 742, layout: 'Underground' },
    { id: 'vinobapuri', name: 'Vinobapuri', hindiName: 'विनोबापुरी', lat: 28.5673, lng: 77.2484, sx: 988, sy: 724, layout: 'Underground' },
    { id: 'ashram', name: 'Ashram', hindiName: 'आश्रम', lat: 28.5715, lng: 77.2588, sx: 1024, sy: 702, layout: 'Underground' },
    { id: 'sarai-kale-khan-nizamuddin', name: 'Sarai Kale Khan - Nizamuddin', hindiName: 'सराय काले खां - निजामुद्दीन', lat: 28.5889, lng: 77.2535, sx: 1044, sy: 650, layout: 'Underground', landmarks: ['Hazrat Nizamuddin Railway Station', 'Sarai Kale Khan ISBT & RRTS'], aliases: ['Nizamuddin', 'Hazrat Nizamuddin', 'Sarai Kale Khan'] },
    { id: 'mayur-vihar-1', name: 'Mayur Vihar Phase-1', hindiName: 'मयूर विहार फेज-1', lat: 28.6044, lng: 77.2893, sx: 1062, sy: 590, layout: 'Elevated' },
    { id: 'mayur-vihar-pocket-1', name: 'Mayur Vihar Pocket I', hindiName: 'मयूर विहार पॉकेट I', lat: 28.6085, lng: 77.2951, sx: 1088, sy: 554, layout: 'Elevated' },
    { id: 'trilokpuri-sanjay-lake', name: 'Trilokpuri Sanjay Lake', hindiName: 'त्रिलोकपुरी संजय झील', lat: 28.6134, lng: 77.3029, sx: 1110, sy: 520, layout: 'Elevated', landmarks: ['Sanjay Lake Park'] },
    { id: 'east-vinod-nagar-mayur-vihar-2', name: 'East Vinod Nagar - Mayur Vihar II', hindiName: 'ईस्ट विनोद नगर - मयूर विहार II', lat: 28.6197, lng: 77.3061, sx: 1126, sy: 492, layout: 'Elevated', aliases: ['Vinod Nagar East'] },
    { id: 'mandawali-west-vinod-nagar', name: 'Mandawali - West Vinod Nagar', hindiName: 'मंडावली - वेस्ट विनोद नगर', lat: 28.6254, lng: 77.3046, sx: 1138, sy: 466, layout: 'Elevated' },
    { id: 'ip-extension', name: 'IP Extension', hindiName: 'आईपी एक्सटेंशन', lat: 28.6327, lng: 77.3049, sx: 1146, sy: 442, layout: 'Elevated' },
    { id: 'anand-vihar-isbt', name: 'Anand Vihar ISBT', hindiName: 'आनंद विहार आईएसबीटी', lat: 28.6468, lng: 77.3160, sx: 1196, sy: 400, layout: 'Elevated' },
    { id: 'karkarduma', name: 'Karkarduma', hindiName: 'कड़कड़डूमा', lat: 28.6487, lng: 77.3054, sx: 1152, sy: 420, layout: 'Elevated' },
    { id: 'karkarduma-court', name: 'Karkarduma Court', hindiName: 'कड़कड़डूमा कोर्ट', lat: 28.6531, lng: 77.2966, sx: 1110, sy: 392, layout: 'Elevated' },
    { id: 'krishna-nagar', name: 'Krishna Nagar', hindiName: 'कृष्णा नगर', lat: 28.6562, lng: 77.2877, sx: 1052, sy: 374, layout: 'Elevated' },
    { id: 'east-azad-nagar', name: 'East Azad Nagar', hindiName: 'ईस्ट आजाद नगर', lat: 28.6626, lng: 77.2818, sx: 992, sy: 358, layout: 'Elevated' },
    { id: 'welcome', name: 'Welcome', hindiName: 'वेलकम', lat: 28.6718, lng: 77.2775, sx: 932, sy: 340, layout: 'Elevated' },
    { id: 'jaffrabad', name: 'Jaffrabad', hindiName: 'जाफराबाद', lat: 28.6819, lng: 77.2775, sx: 932, sy: 298, layout: 'Elevated' },
    { id: 'maujpur-babarpur', name: 'Maujpur - Babarpur', hindiName: 'मौजपुर - बाबरपुर', lat: 28.6914, lng: 77.2788, sx: 932, sy: 256, layout: 'Elevated', landmarks: ['Pink Line Ring Junction (Shiv Vihar Branch)'] },
    { id: 'gokulpuri', name: 'Gokulpuri', hindiName: 'गोकुलपुरी', lat: 28.7024, lng: 77.2862, sx: 932, sy: 214, layout: 'Elevated' },
    { id: 'johri-enclave', name: 'Johri Enclave', hindiName: 'जौहरी एन्क्लेव', lat: 28.7107, lng: 77.2896, sx: 932, sy: 172, layout: 'Elevated' },
    { id: 'shiv-vihar', name: 'Shiv Vihar', hindiName: 'शिव विहार', lat: 28.7196, lng: 77.2907, sx: 932, sy: 130, layout: 'Elevated' },
  ],

  magenta: [
    { id: 'krishna-park-extension', name: 'Krishna Park Extension', hindiName: 'कृष्णा पार्क एक्सटेंशन', lat: 28.6331, lng: 77.0781, sx: 348, sy: 478, layout: 'Underground', landmarks: ['Krishna Park', 'Vikaspuri Outer Ring Road'], aliases: ['Krishna Park'] },
    { id: 'janakpuri-west', name: 'Janakpuri West', hindiName: 'जनकपुरी पश्चिम', lat: 28.6295, lng: 77.0777, sx: 364, sy: 520, layout: 'Underground' },
    { id: 'dabri-mor', name: 'Dabri Mor - Janakpuri South', hindiName: 'डाबड़ी मोड़ - जनकपुरी साउथ', lat: 28.6130, lng: 77.0848, sx: 382, sy: 604, layout: 'Underground', aliases: ['Dabri Mor'] },
    { id: 'dashrathpuri', name: 'Dashrathpuri', hindiName: 'दशरथपुरी', lat: 28.6012, lng: 77.0897, sx: 400, sy: 652, layout: 'Underground' },
    { id: 'palam', name: 'Palam', hindiName: 'पालम', lat: 28.5892, lng: 77.0897, sx: 422, sy: 698, layout: 'Underground', landmarks: ['Palam Railway Station'] },
    { id: 'sadar-bazar-cantonment', name: 'Sadar Bazar Cantonment', hindiName: 'सदर बाजार छावनी', lat: 28.5737, lng: 77.1105, sx: 452, sy: 740, layout: 'Elevated' },
    { id: 'terminal-1-igi-airport', name: 'Terminal 1 - IGI Airport', hindiName: 'टर्मिनल 1 - आईजीआई एयरपोर्ट', lat: 28.5567, lng: 77.1182, sx: 492, sy: 778, layout: 'Underground', landmarks: ['IGI Domestic Terminal 1'], aliases: ['T1', 'Terminal 1', 'Domestic Airport', 'IGI T1'] },
    { id: 'shankar-vihar', name: 'Shankar Vihar', hindiName: 'शंकर विहार', lat: 28.5553, lng: 77.1411, sx: 540, sy: 808, layout: 'Elevated' },
    { id: 'vasant-vihar', name: 'Vasant Vihar', hindiName: 'वसंत विहार', lat: 28.5608, lng: 77.1609, sx: 590, sy: 826, layout: 'Underground', landmarks: ['Priya Market Vasant Vihar'] },
    { id: 'munirka', name: 'Munirka', hindiName: 'मुनीरका', lat: 28.5579, lng: 77.1740, sx: 642, sy: 836, layout: 'Underground', landmarks: ['JNU (nearby)'] },
    { id: 'rk-puram', name: 'R.K. Puram', hindiName: 'आर.के. पुरम', lat: 28.5542, lng: 77.1856, sx: 682, sy: 842, layout: 'Underground', landmarks: ['Sangam Courtyard'], aliases: ['RK Puram', 'R K Puram'] },
    { id: 'iit-delhi', name: 'IIT Delhi', hindiName: 'आईआईटी दिल्ली', lat: 28.5469, lng: 77.1937, sx: 720, sy: 842, layout: 'Underground', landmarks: ['Indian Institute of Technology Delhi'], aliases: ['IIT'] },
    { id: 'hauz-khas', name: 'Hauz Khas', hindiName: 'हौज खास', lat: 28.5434, lng: 77.2067, sx: 760, sy: 842, layout: 'Underground' },
    { id: 'panchsheel-park', name: 'Panchsheel Park', hindiName: 'पंचशील पार्क', lat: 28.5419, lng: 77.2186, sx: 814, sy: 852, layout: 'Underground' },
    { id: 'chirag-delhi', name: 'Chirag Delhi', hindiName: 'चिराग दिल्ली', lat: 28.5389, lng: 77.2292, sx: 868, sy: 858, layout: 'Underground' },
    { id: 'greater-kailash', name: 'Greater Kailash', hindiName: 'ग्रेटर कैलाश', lat: 28.5417, lng: 77.2377, sx: 924, sy: 858, layout: 'Underground', landmarks: ['GK-1 M Block Market', 'Pamposh Enclave'], aliases: ['GK'] },
    { id: 'nehru-enclave', name: 'Nehru Enclave', hindiName: 'नेहरू एन्क्लेव', lat: 28.5465, lng: 77.2512, sx: 984, sy: 858, layout: 'Underground' },
    { id: 'kalkaji-mandir', name: 'Kalkaji Mandir', hindiName: 'कालकाजी मंदिर', lat: 28.5502, lng: 77.2584, sx: 1048, sy: 858, layout: 'Underground' },
    { id: 'okhla-nsic', name: 'Okhla NSIC', hindiName: 'ओखला एनएसआईसी', lat: 28.5545, lng: 77.2650, sx: 1094, sy: 834, layout: 'Elevated' },
    { id: 'sukhdev-vihar', name: 'Sukhdev Vihar', hindiName: 'सुखदेव विहार', lat: 28.5597, lng: 77.2747, sx: 1138, sy: 808, layout: 'Elevated', landmarks: ['Fortis Escorts Heart Institute'] },
    { id: 'jamia-millia-islamia', name: 'Jamia Millia Islamia', hindiName: 'जामिया मिल्लिया इस्लामिया', lat: 28.5632, lng: 77.2816, sx: 1180, sy: 782, layout: 'Elevated', landmarks: ['Jamia Millia Islamia University'], aliases: ['Jamia'] },
    { id: 'okhla-vihar', name: 'Okhla Vihar', hindiName: 'ओखला विहार', lat: 28.5608, lng: 77.2917, sx: 1218, sy: 758, layout: 'Elevated' },
    { id: 'jasola-vihar-shaheen-bagh', name: 'Jasola Vihar Shaheen Bagh', hindiName: 'जसोला विहार शाहीन बाग', lat: 28.5529, lng: 77.3025, sx: 1252, sy: 736, layout: 'Elevated', aliases: ['Shaheen Bagh'] },
    { id: 'kalindi-kunj', name: 'Kalindi Kunj', hindiName: 'कालिंदी कुंज', lat: 28.5453, lng: 77.3114, sx: 1280, sy: 722, layout: 'Elevated', landmarks: ['Kalindi Kunj Park', 'Atlantic Water World'] },
    { id: 'okhla-bird-sanctuary', name: 'Okhla Bird Sanctuary', hindiName: 'ओखला पक्षी विहार', lat: 28.5582, lng: 77.3195, sx: 1296, sy: 714, layout: 'Elevated', landmarks: ['Okhla Bird Sanctuary'] },
    { id: 'botanical-garden', name: 'Botanical Garden', hindiName: 'बॉटेनिकल गार्डन', lat: 28.5641, lng: 77.3342, sx: 1306, sy: 710, layout: 'Elevated' },
  ],

  // Operational Phase 4 Northern Magenta Corridor (Inaugurated March 8, 2026)
  // Kept separate from Janakpuri West-Krishna Park Extn until intermediate Phase 4 section opens.
  magenta_north: [
    { id: 'deepali-chowk', name: 'Deepali Chowk', hindiName: 'दीपाली चौक', lat: 28.6979, lng: 77.1180, sx: 344, sy: 286, layout: 'Elevated', landmarks: ['Outer Ring Road Deepali Chowk', 'Pitampura / Rohini Sec 3'], aliases: ['Dipali Chowk'] },
    { id: 'madhuban-chowk', name: 'Madhuban Chowk', hindiName: 'मधुबन चौक', lat: 28.7031, lng: 77.1299, sx: 386, sy: 256, layout: 'Elevated', landmarks: ['Rohini Sector 8', 'Pitampura (Red Line street transfer)'], aliases: ['Pitampura Magenta'], interchangeWalkMinutes: 7 },
    { id: 'uttari-pitampura-prashant-vihar', name: 'Uttari Pitampura - Prashant Vihar', hindiName: 'उत्तरी पीतमपुरा - प्रशांत विहार', lat: 28.7134, lng: 77.1398, sx: 432, sy: 204, layout: 'Elevated', landmarks: ['Prashant Vihar', 'Rohini Sector 14'], aliases: ['Prashant Vihar', 'North Pitampura', 'Uttari Pitampura'] },
    { id: 'haiderpur-village', name: 'Haiderpur Village', hindiName: 'हैदरपुर गांव', lat: 28.7224, lng: 77.1456, sx: 580, sy: 126, layout: 'Elevated', landmarks: ['Haiderpur', 'Shalimar Bagh Extension'] },
    { id: 'haiderpur-badli-mor', name: 'Haiderpur Badli Mor', hindiName: 'हैदरपुर बादली मोड़', lat: 28.7299, lng: 77.1491, sx: 760, sy: 116, layout: 'Elevated' },
    { id: 'bhalswa', name: 'Bhalswa', hindiName: 'भलस्वा', lat: 28.7368, lng: 77.1654, sx: 706, sy: 108, layout: 'Elevated', landmarks: ['Bhalswa Lake', 'Bhalswa Golf Course'], aliases: ['Bhalaswa'] },
    { id: 'majlis-park', name: 'Majlis Park', hindiName: 'मजलिस पार्क', lat: 28.7244, lng: 77.1818, sx: 688, sy: 162, layout: 'Elevated' },
  ],

  grey: [
    { id: 'dwarka', name: 'Dwarka', hindiName: 'द्वारका', lat: 28.6156, lng: 77.0219, sx: 185, sy: 520, layout: 'Elevated' },
    { id: 'nangli', name: 'Nangli', hindiName: 'नांगली', lat: 28.6134, lng: 77.0032, sx: 110, sy: 486, layout: 'Elevated' },
    { id: 'najafgarh', name: 'Najafgarh', hindiName: 'नजफगढ़', lat: 28.6122, lng: 76.9854, sx: 70, sy: 486, layout: 'Underground', landmarks: ['Najafgarh Market'] },
    { id: 'dhansa-bus-stand', name: 'Dhansa Bus Stand', hindiName: 'ढांसा बस स्टैंड', lat: 28.6095, lng: 76.9762, sx: 36, sy: 486, layout: 'Underground', parking: 'Underground Parking Available' },
  ],

  airport: [
    { id: 'new-delhi', name: 'New Delhi', hindiName: 'नई दिल्ली', lat: 28.6426, lng: 77.2210, sx: 760, sy: 482, layout: 'Underground', firstTrain: '04:45', lastTrain: '23:30', scheduleVerified: true },
    { id: 'shivaji-stadium', name: 'Shivaji Stadium', hindiName: 'शिवाजी स्टेडियम', lat: 28.6286, lng: 77.2116, sx: 702, sy: 604, layout: 'Underground', landmarks: ['Connaught Place Outer Circle', 'Bangla Sahib Gurudwara'], firstTrain: '04:50', lastTrain: '23:35', scheduleVerified: true },
    { id: 'dhaula-kuan', name: 'Dhaula Kuan', hindiName: 'धौला कुआं', lat: 28.5917, lng: 77.1617, sx: 582, sy: 708, layout: 'Elevated', landmarks: ['Dhaula Kuan Junction', 'South Campus Skywalk'], interchangeWalkMinutes: 8, firstTrain: '04:57', lastTrain: '23:42', scheduleVerified: true },
    { id: 'delhi-aerocity', name: 'Delhi Aerocity', hindiName: 'दिल्ली एरोसिटी', lat: 28.5487, lng: 77.1209, sx: 360, sy: 760, layout: 'Underground', landmarks: ['Worldmark Aerocity', 'IGI Hospitality District'], aliases: ['Aerocity'], firstTrain: '05:05', lastTrain: '23:48', scheduleVerified: true },
    { id: 'igi-airport-t3', name: 'IGI Airport (T-3)', hindiName: 'आईजीआई एयरपोर्ट (टी-3)', lat: 28.5562, lng: 77.0867, sx: 248, sy: 760, layout: 'Underground', landmarks: ['Indira Gandhi International Airport Terminal 3'], aliases: ['IGI', 'T3', 'Airport', 'Terminal 3'], firstTrain: '05:10', lastTrain: '23:53', scheduleVerified: true },
    { id: 'dwarka-sector-21', name: 'Dwarka Sector 21', hindiName: 'द्वारका सेक्टर 21', lat: 28.5523, lng: 77.0583, sx: 140, sy: 760, layout: 'Underground', firstTrain: '05:15', lastTrain: '23:58', scheduleVerified: true },
    { id: 'yashobhoomi-dwarka-sec-25', name: 'Yashobhoomi Dwarka Sector 25', hindiName: 'यशोभूमि द्वारका सेक्टर 25', lat: 28.5401, lng: 77.0439, sx: 100, sy: 798, layout: 'Underground', landmarks: ['Yashobhoomi IICC Convention Centre'], aliases: ['Yashobhoomi', 'IICC'], firstTrain: '05:19', lastTrain: '23:59', scheduleVerified: true },
  ],

  rapid: [
    { id: 'phase-3', name: 'Phase 3', hindiName: 'फेज 3', lat: 28.4979, lng: 77.0968, sx: 640, sy: 1018, layout: 'Elevated' },
    { id: 'moulsari-avenue', name: 'Moulsari Avenue', hindiName: 'मौलसरी एवेन्यू', lat: 28.4959, lng: 77.0920, sx: 616, sy: 1036, layout: 'Elevated', landmarks: ['Ambience Mall Gurugram (nearby)'] },
    { id: 'cyber-city', name: 'Cyber City', hindiName: 'साइबर सिटी', lat: 28.4945, lng: 77.0889, sx: 590, sy: 1052, layout: 'Elevated', landmarks: ['DLF CyberHub', 'Cyber City Gurugram'], aliases: ['CyberHub', 'Cyber Hub'] },
    { id: 'belvedere-towers', name: 'Belvedere Towers', hindiName: 'बेल्वेडियर टावर्स', lat: 28.4910, lng: 77.0937, sx: 564, sy: 1062, layout: 'Elevated' },
    { id: 'dlf-phase-2', name: 'DLF Phase 2', hindiName: 'डीएलएफ फेज 2', lat: 28.4867, lng: 77.0933, sx: 544, sy: 1048, layout: 'Elevated' },
    { id: 'sikanderpur', name: 'Sikanderpur', hindiName: 'सिकंदरपुर', lat: 28.4818, lng: 77.0924, sx: 536, sy: 1030, layout: 'Elevated' },
    { id: 'dlf-phase-1', name: 'DLF Phase 1', hindiName: 'डीएलएफ फेज 1', lat: 28.4706, lng: 77.0991, sx: 506, sy: 1066, layout: 'Elevated' },
    { id: 'sector-42-43', name: 'Sector 42-43', hindiName: 'सेक्टर 42-43', lat: 28.4581, lng: 77.1011, sx: 468, sy: 1074, layout: 'Elevated', landmarks: ['Golf Course Road Gurugram'] },
    { id: 'sector-53-54', name: 'Sector 53-54', hindiName: 'सेक्टर 53-54', lat: 28.4446, lng: 77.1016, sx: 430, sy: 1078, layout: 'Elevated' },
    { id: 'sector-54-chowk', name: 'Sector 54 Chowk', hindiName: 'सेक्टर 54 चौक', lat: 28.4357, lng: 77.1013, sx: 392, sy: 1078, layout: 'Elevated' },
    { id: 'sector-55-56', name: 'Sector 55-56', hindiName: 'सेक्टर 55-56', lat: 28.4260, lng: 77.1010, sx: 354, sy: 1078, layout: 'Elevated', landmarks: ['Golf Course Extension Road'] },
  ],

  // Complete verified 21-station Noida Metro Aqua Line (NMRC) in official order
  aqua: [
    { id: 'noida-sector-51', name: 'Noida Sector 51', hindiName: 'नोएडा सेक्टर 51', lat: 28.5844, lng: 77.3752, sx: 1474, sy: 654, layout: 'Elevated', landmarks: ['Blue Line Sector 52 Skywalk Link'], aliases: ['Sector 51 Noida'], interchangeWalkMinutes: 6 },
    { id: 'noida-sector-50', name: 'Noida Sector 50', hindiName: 'नोएडा सेक्टर 50', lat: 28.5754, lng: 77.3761, sx: 1490, sy: 674, layout: 'Elevated', aliases: ['Sector 50 Noida'] },
    { id: 'noida-sector-76', name: 'Noida Sector 76', hindiName: 'नोएडा सेक्टर 76', lat: 28.5675, lng: 77.3812, sx: 1506, sy: 694, layout: 'Elevated', aliases: ['Sector 76 Noida'] },
    { id: 'noida-sector-101', name: 'Noida Sector 101', hindiName: 'नोएडा सेक्टर 101', lat: 28.5553, lng: 77.3869, sx: 1522, sy: 714, layout: 'Elevated', aliases: ['Sector 101 Noida'] },
    { id: 'noida-sector-81', name: 'Noida Sector 81', hindiName: 'नोएडा सेक्टर 81', lat: 28.5453, lng: 77.3924, sx: 1536, sy: 734, layout: 'Elevated', aliases: ['Sector 81 Noida'] },
    { id: 'nse-z', name: 'NSEZ', hindiName: 'एनएसईजेड', lat: 28.5322, lng: 77.4017, sx: 1550, sy: 754, layout: 'Elevated', landmarks: ['Noida Special Economic Zone'] },
    { id: 'noida-sector-83', name: 'Noida Sector 83', hindiName: 'नोएडा सेक्टर 83', lat: 28.5221, lng: 77.4087, sx: 1562, sy: 774, layout: 'Elevated', aliases: ['Sector 83 Noida'] },
    { id: 'noida-sector-137', name: 'Noida Sector 137', hindiName: 'नोएडा सेक्टर 137', lat: 28.5082, lng: 77.4109, sx: 1568, sy: 794, layout: 'Elevated', aliases: ['Sector 137 Noida'] },
    { id: 'noida-sector-142', name: 'Noida Sector 142', hindiName: 'नोएडा सेक्टर 142', lat: 28.4981, lng: 77.4126, sx: 1572, sy: 814, layout: 'Elevated', landmarks: ['Advant Navis Business Park'], aliases: ['Sector 142 Noida'] },
    { id: 'noida-sector-143', name: 'Noida Sector 143', hindiName: 'नोएडा सेक्टर 143', lat: 28.4944, lng: 77.4222, sx: 1574, sy: 834, layout: 'Elevated', aliases: ['Sector 143 Noida'] },
    { id: 'noida-sector-144', name: 'Noida Sector 144', hindiName: 'नोएडा सेक्टर 144', lat: 28.4863, lng: 77.4331, sx: 1574, sy: 854, layout: 'Elevated', aliases: ['Sector 144 Noida'] },
    { id: 'noida-sector-145', name: 'Noida Sector 145', hindiName: 'नोएडा सेक्टर 145', lat: 28.4791, lng: 77.4423, sx: 1574, sy: 874, layout: 'Elevated', aliases: ['Sector 145 Noida'] },
    { id: 'noida-sector-146', name: 'Noida Sector 146', hindiName: 'नोएडा सेक्टर 146', lat: 28.4688, lng: 77.4551, sx: 1574, sy: 894, layout: 'Elevated', aliases: ['Sector 146 Noida'] },
    { id: 'noida-sector-147', name: 'Noida Sector 147', hindiName: 'नोएडा सेक्टर 147', lat: 28.4594, lng: 77.4660, sx: 1574, sy: 914, layout: 'Elevated', aliases: ['Sector 147 Noida'] },
    { id: 'noida-sector-148', name: 'Noida Sector 148', hindiName: 'नोएडा सेक्टर 148', lat: 28.4480, lng: 77.4766, sx: 1574, sy: 934, layout: 'Elevated', aliases: ['Sector 148 Noida'] },
    { id: 'knowledge-park-2', name: 'Knowledge Park II', hindiName: 'नॉलेज पार्क II', lat: 28.4567, lng: 77.5008, sx: 1574, sy: 954, layout: 'Elevated', landmarks: ['India Expo Centre & Mart'], aliases: ['Knowledge Park 2', 'Expo Mart'] },
    { id: 'pari-chowk', name: 'Pari Chowk', hindiName: 'परी चौक', lat: 28.4648, lng: 77.5085, sx: 1574, sy: 974, layout: 'Elevated', landmarks: ['Greater Noida Pari Chowk'] },
    { id: 'alpha-1', name: 'Alpha 1', hindiName: 'अल्फा 1', lat: 28.4785, lng: 77.5150, sx: 1574, sy: 994, layout: 'Elevated', aliases: ['Alpha I'] },
    { id: 'delta-1', name: 'Delta 1', hindiName: 'डेल्टा 1', lat: 28.4784, lng: 77.5257, sx: 1584, sy: 1014, layout: 'Elevated', aliases: ['Delta I'] },
    { id: 'gnida-office', name: 'GNIDA Office', hindiName: 'जीएनआईडीए ऑफिस', lat: 28.4846, lng: 77.5365, sx: 1596, sy: 1034, layout: 'Elevated', landmarks: ['Greater Noida Industrial Development Authority'], aliases: ['GNIDA'] },
    { id: 'depot-station', name: 'Depot Station', hindiName: 'डिपो स्टेशन', lat: 28.4882, lng: 77.5426, sx: 1606, sy: 1054, layout: 'Elevated', landmarks: ['NMRC Greater Noida Depot'], aliases: ['Depot Greater Noida'] },
  ],
};

// Pink Line Northern Ring Closure (Inaugurated March 8, 2026) bridging Majlis Park <-> Maujpur - Babarpur
export const LINE_BRANCH_SEQUENCES: Record<
  string,
  Array<{ branchId: string; label: string; nodes: RawStationNode[] }>
> = {
  pink: [
    {
      branchId: 'pink-ring-north',
      label: 'Pink Line Northern Ring Corridor (Majlis Park – Maujpur-Babarpur)',
      nodes: [
        { id: 'majlis-park', name: 'Majlis Park', hindiName: 'मजलिस पार्क', lat: 28.7244, lng: 77.1818, sx: 688, sy: 162, layout: 'Elevated' },
        { id: 'burari', name: 'Burari', hindiName: 'बुराड़ी', lat: 28.7299, lng: 77.1969, sx: 716, sy: 142, layout: 'Elevated', landmarks: ['Burari Crossing'] },
        { id: 'jharoda-majra', name: 'Jharoda Majra', hindiName: 'झड़ौदा माजरा', lat: 28.7248, lng: 77.2111, sx: 788, sy: 142, layout: 'Elevated' },
        { id: 'jagatpur-village', name: 'Jagatpur Village', hindiName: 'जगतपुर गांव', lat: 28.7212, lng: 77.2209, sx: 818, sy: 158, layout: 'Elevated', aliases: ['Jagatpur - Wazirabad'] },
        { id: 'soorghat', name: 'Soorghat', hindiName: 'सूरघाट', lat: 28.7105, lng: 77.2229, sx: 840, sy: 178, layout: 'Elevated', aliases: ['Surghat'] },
        { id: 'sonia-vihar', name: 'Sonia Vihar', hindiName: 'सोनिया विहार', lat: 28.7088, lng: 77.2394, sx: 858, sy: 200, layout: 'Elevated', aliases: ['Nanaksar - Sonia Vihar'] },
        { id: 'khajuri-khas', name: 'Khajuri Khas', hindiName: 'खजूरी खास', lat: 28.7052, lng: 77.2545, sx: 876, sy: 222, layout: 'Elevated', landmarks: ['Khajuri Khas Chowk'] },
        { id: 'bhajanpura', name: 'Bhajanpura', hindiName: 'भजनपुरा', lat: 28.7036, lng: 77.2615, sx: 894, sy: 240, layout: 'Elevated' },
        { id: 'yamuna-vihar', name: 'Yamuna Vihar', hindiName: 'यमुना विहार', lat: 28.7023, lng: 77.2748, sx: 912, sy: 252, layout: 'Elevated' },
        { id: 'maujpur-babarpur', name: 'Maujpur - Babarpur', hindiName: 'मौजपुर - बाबरपुर', lat: 28.6914, lng: 77.2788, sx: 932, sy: 256, layout: 'Elevated' },
      ],
    },
  ],
};

// Pedestrian / skywalk interchanges linking distinct physical station structures
// Note: These stations are NOT merged into single records because they require gate exit/re-entry.
export const PEDESTRIAN_INTERCHANGES: Array<{
  stationA: string;
  stationB: string;
  walkMinutes: number;
  transferType: InterchangeTransferType;
  paidAreaTransfer: boolean;
  platformInfo: string;
  note: string;
}> = [
  {
    stationA: 'dhaula-kuan',
    stationB: 'durgabai-deshmukh-south-campus',
    walkMinutes: 8,
    transferType: 'unpaid-skywalk',
    paidAreaTransfer: false,
    platformInfo: 'Exit Dhaula Kuan concourse onto elevated travelator skywalk to South Campus',
    note: 'Unpaid-area elevated skywalk with travelators connecting Airport Express & Pink Line (~8 min)',
  },
  {
    stationA: 'noida-sector-52',
    stationB: 'noida-sector-51',
    walkMinutes: 6,
    transferType: 'unpaid-skywalk',
    paidAreaTransfer: false,
    platformInfo: 'Exit DMRC paid area at Noida Sec 52; re-enter NMRC fare gates at Noida Sec 51',
    note: 'Unpaid-area skywalk/street transfer between DMRC Blue Line & NMRC Aqua Line (~6 min)',
  },
  {
    stationA: 'pitampura',
    stationB: 'madhuban-chowk',
    walkMinutes: 7,
    transferType: 'unpaid-street-walk',
    paidAreaTransfer: false,
    platformInfo: 'Separate physical stations at Pitampura / Madhuban Chowk junction',
    note: 'Unpaid out-of-station street transfer between Red Line (Pitampura) & Magenta Line North (Madhuban Chowk)',
  },
];

// Explicit verified interchange transfer nuances for shared physical stations
export const SAME_STATION_INTERCHANGE_NOTES: Record<
  string,
  {
    transferType: InterchangeTransferType;
    paidAreaTransfer: boolean;
    platformInfo: string;
    instructions: string;
  }
> = {
  'yamuna-bank': {
    transferType: 'same-station-cross-platform',
    paidAreaTransfer: true,
    platformInfo: 'Cross-platform island transfer between Noida Electronic City & Vaishali branch trains',
    instructions: 'Walk across the island platform (or bridge concourse) inside the paid area.',
  },
  'new-delhi': {
    transferType: 'same-station-concourse',
    paidAreaTransfer: false,
    platformInfo: 'Underground passageway to Airport Express concourse (separate AE fare gate)',
    instructions: 'Follow Airport Express signage through the underground link; tap through AE fare gate.',
  },
  'kashmere-gate': {
    transferType: 'same-station-concourse',
    paidAreaTransfer: true,
    platformInfo: 'Multi-level hub: Red Line (elevated), Yellow & Violet Lines (underground)',
    instructions: 'Follow colour-coded line escalators/elevators inside the paid concourse.',
  },
  'rajiv-chowk': {
    transferType: 'same-station-concourse',
    paidAreaTransfer: true,
    platformInfo: 'Two-level underground hub: Yellow Line (lower) & Blue Line (upper)',
    instructions: 'Use internal escalators between Blue Line and Yellow Line platforms inside paid area.',
  },
  'hauz-khas': {
    transferType: 'same-station-concourse',
    paidAreaTransfer: true,
    platformInfo: 'Deep underground Magenta Line linked by long travelator corridor to Yellow Line',
    instructions: 'Follow the underground interchange tunnel & escalators inside the paid area (~5 min).',
  },
  'ashok-park-main': {
    transferType: 'same-station-cross-platform',
    paidAreaTransfer: true,
    platformInfo: 'Adjacent platforms serving Green Line main corridor & Kirti Nagar shuttle',
    instructions: 'Change platforms inside the paid concourse for Kirti Nagar / Inderlok branch trains.',
  },
};

function buildVerifiedStations(): MetroStation[] {
  const stationMap = new Map<string, MetroStation>();

  const registerSequenceNodes = (
    lineId: string,
    branchId: string,
    nodes: RawStationNode[]
  ) => {
    nodes.forEach((node, index) => {
      const prevId = index > 0 ? nodes[index - 1].id : null;
      const nextId = index < nodes.length - 1 ? nodes[index + 1].id : null;
      const existing = stationMap.get(node.id);

      if (existing) {
        if (!existing.lines.includes(lineId)) {
          existing.lines.push(lineId);
        }
        existing.sequences.push({
          lineId,
          branchId,
          order: index,
          prevStationId: prevId,
          nextStationId: nextId,
        });
        existing.isInterchange =
          existing.lines.length > 1 ||
          PEDESTRIAN_INTERCHANGES.some(
            (p) => p.stationA === node.id || p.stationB === node.id
          );
        if (node.interchangeWalkMinutes) {
          existing.interchangeWalkMinutes = node.interchangeWalkMinutes;
        }
        if (node.landmarks) {
          existing.nearbyLandmarks = Array.from(
            new Set([...existing.nearbyLandmarks, ...node.landmarks])
          );
        }
        if (node.aliases) {
          existing.aliases = Array.from(
            new Set([...existing.aliases, ...node.aliases])
          );
        }
      } else {
        const isPedestrianHub = PEDESTRIAN_INTERCHANGES.some(
          (p) => p.stationA === node.id || p.stationB === node.id
        );
        const lineMeta = METRO_LINES.find((l) => l.id === lineId);
        stationMap.set(node.id, {
          id: node.id,
          name: node.name,
          hindiName: node.hindiName,
          lines: [lineId],
          sequences: [
            {
              lineId,
              branchId,
              order: index,
              prevStationId: prevId,
              nextStationId: nextId,
            },
          ],
          isInterchange: isPedestrianHub,
          interchangeWalkMinutes: node.interchangeWalkMinutes ?? 4,
          lat: node.lat,
          lng: node.lng,
          schematicX: node.sx,
          schematicY: node.sy,
          firstTrain: node.firstTrain ?? '05:30',
          lastTrain: node.lastTrain ?? '23:15',
          scheduleVerified: node.scheduleVerified ?? false,
          accessibility:
            node.accessibility ??
            'Step-free elevator access, tactile guiding paths, and wheelchair assistance',
          facilities: [
            'Drinking Water',
            'Restrooms',
            'CISF Helpdesk',
            'Ticket Counter & Smart Card Recharge',
          ],
          parking: node.parking ?? 'Parking availability varies by gate — verify locally',
          nearbyLandmarks: node.landmarks ?? [`${node.name} Vicinity`],
          feederBus: node.feederBus ?? ['DMRC E-Rickshaw & Feeder Connectivity'],
          aliases: node.aliases ?? [],
          layout: node.layout ?? 'Elevated',
          operationalStatus: 'operational',
          lastVerifiedDate: LAST_VERIFIED_DATE,
          sourceUrl: lineMeta?.sourceUrl ?? 'https://www.delhimetrorail.com',
        });
      }
    });
  };

  for (const [lineId, nodes] of Object.entries(LINE_SEQUENCES)) {
    registerSequenceNodes(lineId, 'main', nodes);
  }

  for (const [lineId, branches] of Object.entries(LINE_BRANCH_SEQUENCES)) {
    for (const branch of branches) {
      registerSequenceNodes(lineId, branch.branchId, branch.nodes);
    }
  }

  return Array.from(stationMap.values());
}

export const METRO_STATIONS: MetroStation[] = buildVerifiedStations();

export const LINE_STATION_ORDERS: Record<string, string[]> = Object.fromEntries(
  Object.entries(LINE_SEQUENCES).map(([lineId, nodes]) => [
    lineId,
    nodes.map((n) => n.id),
  ])
);

export const LINE_BRANCH_ORDERS: Record<string, string[][]> = Object.fromEntries(
  Object.entries(LINE_BRANCH_SEQUENCES).map(([lineId, branches]) => [
    lineId,
    branches.map((b) => b.nodes.map((n) => n.id)),
  ])
);

export const DEFAULT_FARE_CONFIG: FareConfig = {
  lastUpdated: '2026-04-01',
  lastVerifiedDate: LAST_VERIFIED_DATE,
  sourceLabel: 'DMRC Verified Distance Slab Fare Structure',
  sourceUrl: 'https://www.delhimetrorail.com/fare-calculator',
  offPeakExtraDiscountPct: 10,
  airportExpressMaxFare: 60,
  rapidMetroFare: 20,
  slabs: [
    { id: 'slab-2', label: 'Up to 2 km', maxKm: 2, weekdayFare: 10, holidayFare: 10, smartCardDiscountPct: 10 },
    { id: 'slab-5', label: '2 km to 5 km', maxKm: 5, weekdayFare: 20, holidayFare: 10, smartCardDiscountPct: 10 },
    { id: 'slab-12', label: '5 km to 12 km', maxKm: 12, weekdayFare: 30, holidayFare: 20, smartCardDiscountPct: 10 },
    { id: 'slab-21', label: '12 km to 21 km', maxKm: 21, weekdayFare: 40, holidayFare: 30, smartCardDiscountPct: 10 },
    { id: 'slab-32', label: '21 km to 32 km', maxKm: 32, weekdayFare: 50, holidayFare: 40, smartCardDiscountPct: 10 },
    { id: 'slab-max', label: 'Beyond 32 km', maxKm: 999, weekdayFare: 60, holidayFare: 50, smartCardDiscountPct: 10 },
  ],
};

export const INITIAL_SERVICE_ALERTS: ServiceAlert[] = [
  {
    id: 'alert-normal-ops',
    lineId: 'all',
    severity: 'info',
    title: 'Phase IV Ring & North Magenta Operational',
    message:
      'Pink Line Ring (Majlis Park–Maujpur via Burari & Bhajanpura) and Magenta Line North (Deepali Chowk–Majlis Park) are operational alongside all DMRC, Rapid Metro, and NMRC Aqua corridors.',
    active: true,
    updatedAt: '2026-11-15T06:00:00.000Z',
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
  {
    id: 'alert-dhaula-skywalk',
    lineId: 'airport',
    severity: 'advisory',
    title: 'Unpaid-Area Transfers (Dhaula Kuan, Sector 52/51, Pitampura/Madhuban Chowk)',
    message:
      'Transfers at Dhaula Kuan↔South Campus (8m), Noida Sec 52↔Sec 51 (6m), and Pitampura↔Madhuban Chowk (7m) require exiting paid fare gates.',
    active: true,
    updatedAt: '2026-11-15T06:00:00.000Z',
    sourceUrl: 'https://www.delhimetrorail.com',
    lastVerifiedDate: LAST_VERIFIED_DATE,
  },
];

export function getInitialNetworkDataset(): NetworkDataset {
  return {
    lines: METRO_LINES.map((l) => ({
      ...l,
      connectedLines: l.connectedLines ? [...l.connectedLines] : undefined,
      branchSequences: LINE_BRANCH_ORDERS[l.id]
        ? LINE_BRANCH_ORDERS[l.id].map((b) => [...b])
        : undefined,
    })),
    stations: METRO_STATIONS.map((s) => ({
      ...s,
      lines: [...s.lines],
      sequences: s.sequences.map((sq) => ({ ...sq })),
      facilities: [...s.facilities],
      nearbyLandmarks: [...s.nearbyLandmarks],
      feederBus: [...s.feederBus],
      aliases: [...s.aliases],
    })),
    fareConfig: {
      ...DEFAULT_FARE_CONFIG,
      slabs: DEFAULT_FARE_CONFIG.slabs.map((slab) => ({ ...slab })),
    },
    alerts: INITIAL_SERVICE_ALERTS.map((a) => ({ ...a })),
    lastSyncedAt: new Date().toISOString(),
  };
}
