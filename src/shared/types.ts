export type Language = 'en' | 'hi';

export type LineStatus = 'operational' | 'partial' | 'maintenance';

export type OperatorId = 'DMRC' | 'RMGL' | 'NMRC';

export type InterchangeTransferType =
  | 'same-station-cross-platform'
  | 'same-station-concourse'
  | 'unpaid-skywalk'
  | 'unpaid-street-walk';

export interface DataProvenance {
  sourceName: string;
  sourceUrl: string;
  dataCollectionDate: string;
  lastVerifiedDate: string;
  operationalStatus: 'operational' | 'unknown';
}

export interface MetroOperatorRecord {
  id: OperatorId;
  name: string;
  shortName: string;
  websiteUrl: string;
  fareSystemNote: string;
  lastVerifiedDate: string;
}

export interface MetroLine {
  id: string;
  code: string;
  name: string;
  hindiName: string;
  color: string;
  textColor: string;
  terminals: [string, string];
  operator: OperatorId;
  status: LineStatus;
  frequencyPeakMin: number;
  frequencyOffPeakMin: number;
  connectedLines?: string[];
  branchSequences?: string[][];
  sourceUrl?: string;
  lastVerifiedDate?: string;
}

export interface StationSequence {
  lineId: string;
  order: number;
  branchId?: string;
  prevStationId?: string | null;
  nextStationId?: string | null;
}

export interface MetroStation {
  id: string;
  name: string;
  hindiName: string;
  lines: string[];
  sequences: StationSequence[];
  isInterchange: boolean;
  interchangeWalkMinutes?: number;
  lat: number;
  lng: number;
  schematicX: number;
  schematicY: number;
  firstTrain: string;
  lastTrain: string;
  scheduleVerified?: boolean;
  accessibility: string;
  facilities: string[];
  parking: string;
  nearbyLandmarks: string[];
  feederBus: string[];
  aliases: string[];
  layout?: 'Elevated' | 'Underground' | 'At-Grade';
  operationalStatus?: 'operational' | 'partial' | 'maintenance';
  lastVerifiedDate?: string;
  sourceUrl?: string;
}

export interface MetroConnection {
  fromId: string;
  toId: string;
  lineId: string;
  distanceKm: number;
  travelMinutes: number;
}

export interface StationLineMembershipRecord {
  id: string;
  stationId: string;
  lineId: string;
  branchId: string;
  sequenceNumber: number;
  prevStationId: string | null;
  nextStationId: string | null;
  operationalStatus: LineStatus;
}

export interface StationConnectionRecord {
  id: string;
  fromStationId: string;
  toStationId: string;
  lineId: string;
  branchId: string;
  distanceKm: number;
  travelTimeMinutes: number;
  bidirectional: boolean;
  operationalStatus: LineStatus;
  isTimeVerified: boolean;
}

export interface InterchangeConnectionRecord {
  id: string;
  stationId: string;
  targetStationId: string;
  fromLineId: string;
  toLineId: string;
  transferType: InterchangeTransferType;
  paidAreaTransfer: boolean;
  walkMinutes: number | null;
  walkTimeVerified: boolean;
  platformInfo: string;
  transferInstructions: string;
  physicalSameStation: boolean;
}

export interface TravelTimeRecord {
  id: string;
  lineId: string;
  fromStationId: string;
  toStationId: string;
  estimatedMinutes: number;
  distanceKm: number;
  source: 'verified-timetable' | 'distance-model';
}

export interface StationAliasRecord {
  id: string;
  stationId: string;
  alias: string;
  aliasType: 'common' | 'abbreviation' | 'spelling_variation' | 'landmark' | 'hindi';
}

export interface NetworkUpdateRecord {
  id: string;
  lineId: string;
  title: string;
  severity: 'info' | 'advisory' | 'disruption';
  message: string;
  sourceUrl: string;
  dataCollectionDate: string;
  lastVerifiedDate: string;
  operationalStatus: 'operational' | 'advisory' | 'disruption';
  active: boolean;
  updatedAt: string;
}

export interface FareRuleSlab {
  id: string;
  label: string;
  maxKm: number;
  weekdayFare: number;
  holidayFare: number;
  smartCardDiscountPct: number;
}

export interface FareConfig {
  lastUpdated: string;
  lastVerifiedDate?: string;
  sourceLabel: string;
  sourceUrl?: string;
  offPeakExtraDiscountPct: number;
  slabs: FareRuleSlab[];
  airportExpressMaxFare: number;
  rapidMetroFare: number;
}

export interface ServiceAlert {
  id: string;
  lineId: string;
  severity: 'info' | 'advisory' | 'disruption';
  title: string;
  message: string;
  active: boolean;
  updatedAt: string;
  sourceUrl?: string;
  lastVerifiedDate?: string;
}

export interface NetworkDataset {
  lines: MetroLine[];
  stations: MetroStation[];
  fareConfig: FareConfig;
  alerts: ServiceAlert[];
  lastSyncedAt: string;
}

export interface MetroNetworkDatabase {
  metadata: {
    version: string;
    dataCollectionDate: string;
    lastVerifiedDate: string;
    sources: DataProvenance[];
  };
  operators: MetroOperatorRecord[];
  lines: MetroLine[];
  stations: MetroStation[];
  stationLineMemberships: StationLineMembershipRecord[];
  stationConnections: StationConnectionRecord[];
  interchangeConnections: InterchangeConnectionRecord[];
  fareRules: FareConfig;
  travelTimeData: TravelTimeRecord[];
  stationAliases: StationAliasRecord[];
  networkUpdates: NetworkUpdateRecord[];
}

export interface RouteSegment {
  lineId: string;
  lineName: string;
  lineHindiName: string;
  lineColor: string;
  directionTerminal: string;
  directionTerminalHindi: string;
  fromStation: MetroStation;
  toStation: MetroStation;
  stations: MetroStation[];
  stationCount: number;
  durationMinutes: number;
  distanceKm: number;
}

export interface InterchangeInstruction {
  station: MetroStation;
  targetStation?: MetroStation;
  fromLineId: string;
  fromLineName: string;
  fromLineColor: string;
  toLineId: string;
  toLineName: string;
  toLineColor: string;
  toDirection: string;
  walkMinutes: number;
  transferType: InterchangeTransferType;
  paidAreaTransfer: boolean;
  platformInfo: string;
  instructions: string;
}

export interface RouteStep {
  stepNumber: number;
  type: 'board' | 'ride' | 'interchange' | 'arrive';
  lineId: string;
  lineName: string;
  lineColor: string;
  title: string;
  description: string;
  stationsPassed?: MetroStation[];
  paidAreaTransfer?: boolean;
  walkMinutes?: number;
}

export type RouteCategory = 'recommended' | 'fastest' | 'fewest_interchanges' | 'alternative';

export interface RouteOption {
  id: string;
  category: RouteCategory;
  fromStation: MetroStation;
  toStation: MetroStation;
  segments: RouteSegment[];
  interchanges: InterchangeInstruction[];
  steps: RouteStep[];
  interchangeCount: number;
  totalStations: number;
  totalMinutes: number;
  totalDistanceKm: number;
  fare: FareBreakdown;
  allStationIds: string[];
}

export interface FareBreakdown {
  singleJourneyFare: number;
  smartCardFare: number;
  offPeakSmartCardFare: number;
  holidayFare: number;
  distanceKm: number;
  slabLabel: string;
  includesAirportExpress: boolean;
  includesRapidMetro: boolean;
  concessionNotes: string[];
  lastUpdated: string;
}

export interface UserFavourite {
  stationId: string;
  stationName: string;
  addedAt: string;
}

export interface JourneyRecord {
  id: string;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  durationMinutes: number;
  fareInr: number;
  interchanges: number;
  searchedAt: string;
}

// === Delhi Metro Navigator 2.0 Types ===

export type DestinationCategory =
  | 'movie_theatre'
  | 'shopping_mall'
  | 'restaurant'
  | 'hospital'
  | 'college_university'
  | 'school'
  | 'office_park'
  | 'airport'
  | 'railway_station'
  | 'bus_terminal'
  | 'hotel'
  | 'tourist_attraction'
  | 'custom_address';

export interface PlaceLocation {
  id: string;
  name: string;
  address: string;
  category: DestinationCategory | 'metro_station' | 'current_location' | 'home_location';
  lat: number;
  lng: number;
  stationId?: string;
  source?: 'curated' | 'nominatim' | 'overpass' | 'gps' | 'map_pin' | 'metro';
  tags?: string[];
}

export interface DestinationWithMetroInfo extends PlaceLocation {
  nearestStation: MetroStation;
  distanceFromStationKm: number;
  walkMinutesFromStation: number;
}

export type MultimodalModeId =
  | 'walk_metro_walk'
  | 'auto_metro_walk'
  | 'cab_metro_walk'
  | 'bus_metro_walk'
  | 'direct_walk'
  | 'direct_cab';

export interface JourneyLeg {
  id: string;
  stepNumber: number;
  mode: 'walk' | 'auto' | 'cab' | 'bus' | 'metro' | 'interchange';
  title: string;
  instruction: string;
  fromName: string;
  toName: string;
  fromLatLng: [number, number];
  toLatLng: [number, number];
  distanceKm: number;
  durationMinutes: number;
  lineId?: string;
  lineName?: string;
  lineColor?: string;
  directionTerminal?: string;
  stationsCount?: number;
  stationsPassed?: MetroStation[];
  paidAreaTransfer?: boolean;
  estimatedCostInr?: number;
  isCostEstimate?: boolean;
  verifiedMetroFareInr?: number;
  pathCoordinates: [number, number][];
}

export type MultimodalRankingTag =
  | 'Fastest'
  | 'Cheapest'
  | 'Least Walking'
  | 'Fewest Interchanges'
  | 'Most Convenient';

export interface DoorToDoorJourneyOption {
  id: string;
  modeId: MultimodalModeId;
  modeLabel: string;
  modeDescription: string;
  rankingTags: MultimodalRankingTag[];
  origin: PlaceLocation;
  destination: PlaceLocation;
  boardingStation?: MetroStation;
  alightingStation?: MetroStation;
  metroRoute?: RouteOption;
  legs: JourneyLeg[];
  totalMinutes: number;
  totalWalkingMinutes: number;
  waitingAndTransferMinutes: number;
  totalWalkingKm: number;
  totalMetroDistanceKm: number;
  totalDistanceKm: number;
  interchangeCount: number;
  verifiedMetroFareInr: number;
  verifiedSmartCardFareInr: number;
  estimatedFirstLastMileInr: number;
  estimatedTotalCostInr: number;
  etaIso: string;
  costDisclaimer: string;
  closureWarnings: string[];
}

export interface AppSettings {
  appName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  secondaryColor: string;
  lightBackgroundColor: string;
  darkBackgroundColor: string;
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'System UI';
  defaultTheme: 'light' | 'dark';
  navStyle: 'top-bar' | 'compact';
  homepageSections: {
    showNetworkOverview: boolean;
    showServiceAlerts: boolean;
    showPopularDestinations: boolean;
    showNearbyStations: boolean;
    showFavourites: boolean;
    showRecentJourneys: boolean;
  };
  features: {
    doorToDoorPlanner: boolean;
    movieTheatresDiscovery: boolean;
    multimodalEstimates: boolean;
    liveGpsTrackingOptIn: boolean;
    interactiveMap: boolean;
    fareCalculator: boolean;
  };
  mapDefaults: {
    defaultMode: 'schematic' | 'geographic';
    mapStyle: 'standard' | 'voyager' | 'dark_matter';
    defaultZoom: number;
    showDestinationPins: boolean;
  };
  journeyTimeConfig: {
    averageTrainSpeedKmh: number;
    stationDwellSeconds: number;
    defaultInterchangeWalkMinutes: number;
    walkingSpeedKmh: number;
  };
  routePreferences: {
    defaultMode: MultimodalModeId;
    preferFewestInterchanges: boolean;
    maxWalkKmBeforeAuto: number;
  };
  apiIntegrations: {
    osmNominatimEnabled: boolean;
    osmOverpassEnabled: boolean;
    osmOsrmEnabled: boolean;
  };
  announcement: {
    enabled: boolean;
    text: string;
    severity: 'info' | 'advisory' | 'disruption';
  };
  maintenanceMode: {
    enabled: boolean;
    message: string;
  };
  appVersion: string;
  updatedAt: string;
}

export type AdminRoleId = 'super_admin' | 'admin';

export type AdminPermissionKey =
  | 'manage_lines'
  | 'manage_stations'
  | 'manage_interchanges'
  | 'manage_fares'
  | 'manage_journey_time'
  | 'manage_sync'
  | 'manage_map_config'
  | 'manage_branding'
  | 'manage_app_settings'
  | 'manage_admins'
  | 'view_audit_logs';

export interface AdminRoleDefinition {
  id: AdminRoleId;
  name: string;
  description: string;
  defaultPermissions: AdminPermissionKey[];
}

export interface AdminAccountRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRoleId;
  permissions: AdminPermissionKey[];
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  activeSessionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSessionRecord {
  id: string;
  adminId: string;
  rememberMe: boolean;
  userAgent: string;
  ipAddress: string;
  expiresAt: string;
  lastActiveAt: string;
  createdAt: string;
  isCurrent?: boolean;
}

export interface AdminAuthStatus {
  hasPasswordAdmin: boolean;
  allowBootstrap: boolean;
  googleAdminSignInEnabled: boolean;
}

export interface AuthenticatedAdminProfile {
  id: string;
  email: string;
  name: string;
  role: AdminRoleId;
  permissions: AdminPermissionKey[];
  authMethod: 'password' | 'firebase_google';
  sessionId?: string;
  csrfToken?: string;
}

export interface StationClosureRule {
  id: string;
  targetType: 'station' | 'line';
  targetId: string;
  targetName: string;
  reason: string;
  active: boolean;
  updatedAt: string;
}

export type UpdateChangeCategory =
  | 'A_operational_confirmed'
  | 'B_planned_future'
  | 'C_construction_renovation'
  | 'D_temporary_disruption'
  | 'E_unverified_report';

export type UpdateEntityType =
  | 'station'
  | 'line'
  | 'extension'
  | 'interchange'
  | 'fare'
  | 'disruption'
  | 'project';

export interface NetworkUpdateProposal {
  id: string;
  title: string;
  summary: string;
  category: UpdateChangeCategory;
  entityType: UpdateEntityType;
  changeType: 'add' | 'update' | 'status_change' | 'advisory';
  status: 'pending' | 'approved' | 'rejected' | 'blocked_validation';
  autoEligible: boolean;
  entersOperationalRouting: boolean;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  collectionTimestamp: string;
  publicationTimestamp: string;
  verificationStatus: 'verified_official' | 'advisory_notice' | 'planned_only' | 'unverified';
  versionNumber: string;
  dedupeKey: string;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown>;
  validationErrors: string[];
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface DataSourceConfig {
  id: string;
  name: string;
  operator: OperatorId | 'PIB';
  url: string;
  adapterType: 'html_press' | 'rss_feed' | 'json_feed' | 'network_page';
  enabled: boolean;
  trustLevel: 'official_primary' | 'official_government' | 'advisory';
  health: 'reachable' | 'degraded' | 'unavailable' | 'idle';
  lastCheckedAt: string | null;
  lastStatusNote: string;
}

export type AllowedSyncIntervalMinutes = 15 | 30 | 60 | 360 | 1440;

export type SyncEngineStatus = 'idle' | 'running' | 'success' | 'partial_failure' | 'failed';

export interface SyncJobRecord {
  id: string;
  trigger: 'manual' | 'scheduled' | 'retry';
  triggeredBy: string;
  startedAt: string;
  finishedAt: string;
  status: 'success' | 'partial_failure' | 'failed';
  sourcesChecked: number;
  sourcesHealthy: number;
  proposalsCreated: number;
  errors: string[];
}

export interface NetworkVersionSnapshot {
  versionId: string;
  versionNumber: string;
  createdAt: string;
  createdBy: string;
  summary: string;
  stationsCount: number;
  linesCount: number;
  dataset: NetworkDataset;
}

export interface AdminAuditLog {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  timestamp: string;
}

