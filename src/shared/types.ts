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
