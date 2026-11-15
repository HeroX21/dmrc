import type { Language } from '../shared/types.ts';

export const TRANSLATIONS: Record<
  Language,
  {
    appName: string;
    tagline: string;
    navHome: string;
    navPlanner: string;
    navMap: string;
    navFares: string;
    navStations: string;
    navAdmin: string;
    fromLabel: string;
    toLabel: string;
    fromPlaceholder: string;
    toPlaceholder: string;
    swapStations: string;
    findRoute: string;
    quickAccess: string;
    recentSearches: string;
    favouriteStations: string;
    nearbyStations: string;
    locateMe: string;
    locating: string;
    serviceAlerts: string;
    recommended: string;
    fastest: string;
    fewestInterchanges: string;
    alternative: string;
    stationsCount: string;
    minutes: string;
    interchanges: string;
    directRoute: string;
    towards: string;
    boardLine: string;
    changeTo: string;
    walkApprox: string;
    singleJourney: string;
    smartCard: string;
    offPeakSmartCard: string;
    holidayFare: string;
    copyRoute: string;
    copied: string;
    shareRoute: string;
    viewOnMap: string;
    schematicMap: string;
    geographicMap: string;
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    searchMapPlaceholder: string;
    allLines: string;
    fareCalculatorTitle: string;
    fareLastUpdated: string;
    stationDetailsTitle: string;
    firstTrain: string;
    lastTrain: string;
    accessibility: string;
    facilities: string;
    parking: string;
    landmarks: string;
    feederBus: string;
    navigateToStation: string;
    findRoutesFromHere: string;
    addToFavourites: string;
    removeFromFavourites: string;
    signInGoogle: string;
    signOut: string;
    guestMode: string;
    adminTitle: string;
    staticDataNotice: string;
  }
> = {
  en: {
    appName: 'Delhi Metro Navigator',
    tagline: 'Your City. Your Metro. Your Journey.',
    navHome: 'Home',
    navPlanner: 'Planner',
    navMap: 'Metro Map',
    navFares: 'Fares',
    navStations: 'Stations',
    navAdmin: 'Manage',
    fromLabel: 'From Station',
    toLabel: 'To Station',
    fromPlaceholder: 'Search origin (e.g. Kashmere Gate, CP, राजीव चौक)',
    toPlaceholder: 'Search destination (e.g. Rajiv Chowk, IGI T3, हौज खास)',
    swapStations: 'Swap source and destination',
    findRoute: 'Find Route',
    quickAccess: 'Quick Access',
    recentSearches: 'Recent Journeys',
    favouriteStations: 'Favourite Stations',
    nearbyStations: 'Nearby Metro Stations',
    locateMe: 'Find Nearest Stations',
    locating: 'Locating...',
    serviceAlerts: 'Network Advisories',
    recommended: 'Recommended',
    fastest: 'Fastest',
    fewestInterchanges: 'Fewest Interchanges',
    alternative: 'Alternative',
    stationsCount: 'Stations',
    minutes: 'min',
    interchanges: 'Interchanges',
    directRoute: 'Direct (0 changes)',
    towards: 'Towards',
    boardLine: 'Board',
    changeTo: 'Change to',
    walkApprox: 'walk',
    singleJourney: 'Single Journey Token / QR',
    smartCard: 'Smart Card (10% off)',
    offPeakSmartCard: 'Off-Peak Smart Card',
    holidayFare: 'Sunday / National Holiday',
    copyRoute: 'Copy Instructions',
    copied: 'Copied',
    shareRoute: 'Share Route',
    viewOnMap: 'Highlight on Map',
    schematicMap: 'Schematic Map',
    geographicMap: 'Geographic Map (OSM)',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetView: 'Reset map view',
    searchMapPlaceholder: 'Find station on map...',
    allLines: 'All Lines',
    fareCalculatorTitle: 'Verified Metro Fare Calculator',
    fareLastUpdated: 'Fare Rules Last Updated',
    stationDetailsTitle: 'Station Guide & Facilities',
    firstTrain: 'First Train',
    lastTrain: 'Last Train',
    accessibility: 'Accessibility',
    facilities: 'Station Facilities',
    parking: 'Parking',
    landmarks: 'Nearby Landmarks',
    feederBus: 'Feeder Bus & Last Mile',
    navigateToStation: 'Navigate to Station',
    findRoutesFromHere: 'Find Routes From Here',
    addToFavourites: 'Add to Favourites',
    removeFromFavourites: 'Saved in Favourites',
    signInGoogle: 'Sign in with Google',
    signOut: 'Sign Out',
    guestMode: 'Guest Mode',
    adminTitle: 'Network & Fare Data Manager',
    staticDataNotice:
      'Timings, fares, and interchanges use verified static DMRC data and admin bulletins (no simulated live train tracking).',
  },
  hi: {
    appName: 'दिल्ली मेट्रो नेविगेटर',
    tagline: 'आपका शहर. आपकी मेट्रो. आपकी यात्रा.',
    navHome: 'होम',
    navPlanner: 'रूट प्लानर',
    navMap: 'मेट्रो मैप',
    navFares: 'किराया',
    navStations: 'स्टेशन',
    navAdmin: 'प्रबंधन',
    fromLabel: 'प्रारंभिक स्टेशन',
    toLabel: 'गंतव्य स्टेशन',
    fromPlaceholder: 'शुरुआती स्टेशन खोजें (जैसे Kashmere Gate, कश्मीरी गेट)',
    toPlaceholder: 'गंतव्य स्टेशन खोजें (जैसे Rajiv Chowk, राजीव चौक)',
    swapStations: 'स्टेशन बदलें',
    findRoute: 'रूट खोजें',
    quickAccess: 'त्वरित सेवाएं',
    recentSearches: 'हाल की यात्राएं',
    favouriteStations: 'पसंदीदा स्टेशन',
    nearbyStations: 'नजदीकी मेट्रो स्टेशन',
    locateMe: 'नजदीकी स्टेशन खोजें',
    locating: 'खोजा जा रहा है...',
    serviceAlerts: 'नेटवर्क सूचनाएं',
    recommended: 'सुझावित रूट',
    fastest: 'सबसे तेज़',
    fewestInterchanges: 'कम इंटरचेंज',
    alternative: 'वैकल्पिक रूट',
    stationsCount: 'स्टेशन',
    minutes: 'मिनट',
    interchanges: 'इंटरचेंज',
    directRoute: 'सीधा रूट (0 बदलाव)',
    towards: 'दिशा:',
    boardLine: 'लाइन पकड़ें',
    changeTo: 'बदलें:',
    walkApprox: 'पैदल',
    singleJourney: 'सिंगल जर्नी टोकन / QR',
    smartCard: 'स्मार्ट कार्ड (10% छूट)',
    offPeakSmartCard: 'ऑफ-पीक स्मार्ट कार्ड',
    holidayFare: 'रविवार / राष्ट्रीय अवकाश',
    copyRoute: 'निर्देश कॉपी करें',
    copied: 'कॉपी किया गया',
    shareRoute: 'रूट शेयर करें',
    viewOnMap: 'मैप पर देखें',
    schematicMap: 'स्कीमैटिक मैप',
    geographicMap: 'भौगोलिक मैप (OSM)',
    zoomIn: 'ज़ूम इन',
    zoomOut: 'ज़ूम आउट',
    resetView: 'मैप रीसेट करें',
    searchMapPlaceholder: 'मैप पर स्टेशन खोजें...',
    allLines: 'सभी लाइनें',
    fareCalculatorTitle: 'मेट्रो किराया कैलकुलेटर',
    fareLastUpdated: 'किराया नियम अंतिम अपडेट',
    stationDetailsTitle: 'स्टेशन विवरण व सुविधाएं',
    firstTrain: 'पहली ट्रेन',
    lastTrain: 'अंतिम ट्रेन',
    accessibility: 'सुगम्यता (दिव्यांगजन)',
    facilities: 'स्टेशन सुविधाएं',
    parking: 'पार्किंग',
    landmarks: 'प्रमुख स्थान',
    feederBus: 'फीडर बस सेवा',
    navigateToStation: 'इस स्टेशन तक रूट देखें',
    findRoutesFromHere: 'यहाँ से रूट खोजें',
    addToFavourites: 'पसंदीदा में जोड़ें',
    removeFromFavourites: 'पसंदीदा में सहेजा गया',
    signInGoogle: 'Google से साइन इन करें',
    signOut: 'साइन आउट',
    guestMode: 'गेस्ट मोड',
    adminTitle: 'नेटवर्क और किराया प्रबंधन',
    staticDataNotice:
      'समय, किराया और इंटरचेंज सत्यापित DMRC डेटा पर आधारित हैं (सिम्युलेटेड लाइव ट्रैकिंग नहीं)।',
  },
};
