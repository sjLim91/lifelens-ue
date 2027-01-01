export type WaterKind =
  | 'None'
  | 'Spring'
  | 'Stream'
  | 'River'
  | 'Lake'
  | 'Wetland'
  | 'Coast'
  | 'Ocean';

export interface TerrainChunk {
  /** Core v4 17×17 elevation lattice, row-major; shared by all grounding. */
  elevationSamples?: number[];
  x: number;
  y: number;
  elevation01: number;
  gradientX?: number;
  gradientY?: number;
  waterKind: WaterKind;
  waterFootprintRadiusCells?: number;
  waterFootprintLinear?: boolean;
  salinity?: 'Fresh' | 'Brackish' | 'Salt' | string;
  waterAvailability: number;
  flowPotential?: number;
  drainageAccumulationPotential?: number;
  hasDownstream?: boolean;
  downstreamChunkX?: number;
  downstreamChunkY?: number;
  biome?: string;
  moisture01?: number;
  temperature01?: number;
  forestCoverage01?: number;
  grassCoverage01?: number;
  shrubCoverage01?: number;
  rockCoverage01?: number;
  wetlandCoverage01?: number;
}

export interface TerrainWindow {
  wildlife?: WildlifeObservation;
  available: boolean;
  centerChunkX: number;
  centerChunkY: number;
  radiusChunks?: number;
  worldSeed?: string;
  chunks: TerrainChunk[];
  humanTraces?: { total: number; entries: HumanTrace[] };
}

export interface HumanTracesWindowPayload {
  wildlife?: WildlifeObservation;
  available?: boolean;
  centerChunkX?: number;
  centerChunkY?: number;
  radiusChunks?: number;
  humanTraces?: { total: number; entries: HumanTrace[] };
}

interface HumanTracePosition {
  id: string;
  gridX: number;
  gridY: number;
}

export type WildlifeSpecies = 'Hare' | 'Deer' | 'Wolf' | 'FreshwaterFish' | 'Tiger';
export interface WildlifeAnimalObservation {
  id: string;
  species: WildlifeSpecies;
  sex: 'Male' | 'Female';
  gridX: number;
  gridY: number;
  ageDays: number;
  behavior?: 'Rest' | 'Roam' | 'Forage' | 'Drink' | 'Flee' | 'Hunt' | 'Swim';
  /** Actual Core freshwater contact; missing remains unknown for old runtimes. */
  freshwaterContact?: boolean;
}
export interface WildlifeObservation {
  available: boolean;
  geographicallyConditioned: boolean;
  regionalWeatherApplied: boolean;
  animals: WildlifeAnimalObservation[];
}

export interface BuildingProgress {
  buildingGrade?: number;
  improvementStep?: number;
  shelterCapacity?: number;
  nextComponentMaterial?: string;
  nextComponentUnits?: number;
}

export type HumanTrace = HumanTracePosition & (
  | { kind: 'ResourceUse'; material: string; quantity: number;
      baselineQuantity: number; renewable: boolean }
  | { kind: 'Residue'; sourceResidentId: string; amount: number;
      intensity: number; radiusTiles: number }
  | BuildingProgress & { kind: 'Facility'; sourceResidentId: string; facilityKind: string;
      state: string; progress01: number; deliveredMaterialUnits: number;
      requiredMaterialUnits: number; active: boolean; lit: boolean;
      cropPlanted: boolean; cropGrowth01: number; cropMoisture01: number;
      cropCare01: number; cropHarvestUnits: number }
);

export interface ResidentNeeds {
  hunger?: number;
  thirst?: number;
  sleep?: number;
  bladder?: number;
  hygiene?: number;
}

export interface ResidentHealth {
  stage?: 'Well' | 'Exposed' | 'Ill' | 'Recovering' | 'Injured' | 'Critical' | string;
  functionalCapacity?: number;
  pathogenLoad?: number;
  illnessSeverity?: number;
  immunity?: number;
  injurySeverity?: number;
  environmentalStress?: number;
  careKnowledge?: number;
  infectionEpisodes?: number;
  recoveryEpisodes?: number;
  accidentEpisodes?: number;
  lastExposureMinute?: number;
  lastIllnessMinute?: number;
  lastRecoveryMinute?: number;
  lastAccidentMinute?: number;
}

export interface ResidentEmotion {
  joy?: number;
  sadness?: number;
  anger?: number;
  fear?: number;
  embarrassment?: number;
  pride?: number;
  jealousy?: number;
  affection?: number;
  anxiety?: number;
  relief?: number;
  grief?: number;
  valence?: number;
  arousal?: number;
  intensity?: number;
}

export interface ResidentPersonality {
  introversion?: number;
  conscientiousness?: number;
  openness?: number;
  agreeableness?: number;
  emotionalStability?: number;
  empathy?: number;
  impulsiveness?: number;
  riskTolerance?: number;
  ambition?: number;
  patience?: number;
  sociability?: number;
  curiosity?: number;
  orderliness?: number;
  adaptability?: number;
}

export interface ResidentTraits {
  resilience?: number;
  creativity?: number;
  discipline?: number;
  compassion?: number;
  adaptability?: number;
  boldness?: number;
  perseverance?: number;
  resourcefulness?: number;
}

export interface ResidentPreferences {
  socializing?: number;
  solitude?: number;
  exploration?: number;
  crafting?: number;
  gathering?: number;
  comfort?: number;
  novelty?: number;
  order?: number;
}

export interface ResidentRelationship {
  targetId: string;
  targetName: string;
  affection?: number;
  trust?: number;
  respect?: number;
  comfort?: number;
  familiarity?: number;
  attraction?: number;
  romanticInterest?: number;
  sexualAttraction?: number;
  commitment?: number;
  conflict?: number;
  jealousy?: number;
  fear?: number;
  grudge?: number;
  socialBond?: number;
  romancePotential?: number;
}

export type ResidentKinship =
  | 'Unrelated'
  | 'Self'
  | 'Parent'
  | 'Child'
  | 'Sibling'
  | 'HalfSibling'
  | 'Spouse'
  | 'Grandparent'
  | 'Grandchild'
  | 'InLaw';

export interface ResidentFamilyMember {
  id: string;
  name: string;
  alive?: boolean;
  lifeStage?: string;
  kinship?: ResidentKinship | string;
}

export interface ResidentFamily {
  subjectId?: string;
  householdId?: string;
  hasRomanceHistory?: boolean;
  hasActivePartner?: boolean;
  partnerId?: string;
  partnerName?: string;
  partnerStage?: string;
  cohabitingWithPartner?: boolean;
  isGestationalParent?: boolean;
  expectingChild?: boolean;
  pregnancyPartnerId?: string;
  pregnancyPartnerName?: string;
  parents?: ResidentFamilyMember[];
  children?: ResidentFamilyMember[];
  siblings?: ResidentFamilyMember[];
}

export interface ResidentHouseholdResponsibilities {
  cooking?: number;
  cleaning?: number;
  shopping?: number;
  maintenance?: number;
  caregiving?: number;
}

export interface ResidentHouseholdMember {
  id: string;
  name?: string;
  contributionWeight?: number;
  responsibilities?: ResidentHouseholdResponsibilities;
}

export interface ResidentHousehold {
  id: string;
  homeObjectId?: string;
  resources?: number;
  sharedMoney?: number;
  sharedObjectIds?: string[];
  members?: ResidentHouseholdMember[];
}

export type ResidentPregnancyStage =
  | 'FirstTrimester'
  | 'SecondTrimester'
  | 'ThirdTrimester'
  | 'Due'
  | 'Completed';

export interface ResidentPregnancy {
  role?: 'GestationalParent' | 'GeneticPartner';
  gestationalParentId?: string;
  geneticPartnerId?: string;
  stage?: ResidentPregnancyStage | string;
  conceptionMinute?: number;
  dueMinute?: number;
  lastUpdateMinute?: number;
  health?: number;
  fatigue?: number;
  stress?: number;
  nutrition?: number;
}

export interface ResidentMemory {
  gatheredQuantity?: number;
  who?: string;
  sourceCharacter?: string;
  what?: string;
  where?: string;
  minute?: number;
  emotionValence?: number;
  emotionIntensity?: number;
  importance?: number;
  confidence?: number;
  effectiveConfidence?: number;
  recallScore?: number;
  decayPerDay?: number;
  witnessed?: boolean;
  source?: 'DirectWitness' | 'ToldByOther' | 'Inferred';
  tags?: string[];
}

export interface ResidentBelief {
  subject?: string;
  proposition?: string;
  stance?: number;
  confidence?: number;
  supportWeight?: number;
  contradictionWeight?: number;
  supportCount?: number;
  contradictionCount?: number;
  lastUpdatedMinute?: number;
}

export interface ResidentGenetics {
  faceShape?: number;
  eyePigment?: number;
  hairPigment?: number;
  skinTone?: number;
  heightPotential?: number;
  buildPotential?: number;
  healthPotential?: number;
  learningPotential?: number;
  temperamentSensitivity?: number;
}

export interface ResidentLifeCondition {
  physicalHealth?: number;
  energyCapacity?: number;
  movementCapacity?: number;
  reproductivePotential?: number;
  workCapacity?: number;
  appearanceAgeFactor?: number;
  lifeGoalFamilyFocus?: number;
  familyRoleSalience?: number;
}

export interface ResidentDevelopment {
  attachment?: number;
  confidence?: number;
  stress?: number;
  socialSkill?: number;
  emotionalSecurity?: number;
  disciplineInternalization?: number;
  learningSupport?: number;
  health?: number;
}

export type ResidentPresentationKind =
  | 'None'
  | 'Physical'
  | 'Social'
  | 'Civilization'
  | 'Parenting'
  | 'KnowledgeTeaching'
  | 'Trade';

export type ResidentPresentationPhase =
  | 'Idle'
  | 'Moving'
  | 'Interacting';

export type ResidentPresentationExperiment =
  | 'StrikeStone'
  | 'HaftSharpFlake'
  | 'FrictionWood'
  | 'TwistFiber'
  | 'ShapeClay'
  | 'DesignateSanitationArea'
  | 'DigSanitationPit'
  | 'OrganizeStockpile'
  | 'ShapeDiggingStick'
  | 'HaftStoneHammer'
  | 'SmeltCopperOre'
  | 'CultivatePlantFood'
  | 'SmeltTinOre'
  | 'AlloyBronze'
  | 'CastBronzeAxe'
  | 'CastBronzePick'
  | 'WeavePrimitiveWrap'
  | 'ComposeMaterials'
  | 'RepairArtifact'
  | 'RecordArtifact'
  | 'HeatWithArtifact'
  | 'ReadArtifactRecord';

export interface ResidentPresentationDirective {
  artifactTool?: PhysicalArtifact | null;
  active?: boolean;
  kind?: ResidentPresentationKind;
  phase?: ResidentPresentationPhase;
  physicalGoal?: string;
  socialIntent?: string;
  civilizationIntent?: string;
  // Older runtimes omit this; absence does not identify an experiment subtype.
  civilizationExperiment?: ResidentPresentationExperiment;
  /** Only emitted for a revalidated clay bowl in the active production slot. */
  formingClayBowl?: boolean;
  gatherHungerAtSelection?: number;
  civilizationMaterial?: string;
  civilizationItem?: string;
  civilizationTechnique?: string;
  civilizationQuantity?: number;
  civilizationResourceNode?: string;
  civilizationStorage?: string;
  facilityAction?: string;
  facilityId?: string;
  facilityKind?: string;
  parentingAction?: string;
  knowledgeTeachingTechnique?: string;
  issuedMinute?: number;
  targetResidentId?: string;
  hasTargetGrid?: boolean;
  targetGridX?: number;
  targetGridY?: number;
  hasObjectTarget?: boolean;
  objectId?: string;
  objectKind?: string;
  sleepContext?: 'None' | 'Protected' | 'Exposed' | 'ExposedEmergency';
  emergencyFallback?: boolean;
  directNaturalWaterSource?: boolean;
  /** Live sanitation return with custody; target grid is the pickup point. */
  dependentEscortReturning?: true;
  designatedSanitationSite?: boolean;
  sanitationSiteId?: string;
  contextActionToken?: string;
  durationTicks?: number;
}

export interface ResidentCivilizationItem {
  item?: string;
  material?: string;
  quantity?: number;
  quality?: number;
  durability?: number;
}

export interface ResidentCivilizationTechnique {
  technique?: string;
  level?: string;
  confidence?: number;
  successfulUses?: number;
  hasProvenance?: boolean;
  factId?: string;
  originResidentId?: string;
  immediateSourceId?: string;
  source?: 'Unknown' | 'SelfDiscovery' | 'DirectWitness' | 'Teaching';
  learnedMinute?: number;
  hopCount?: number;
}

export interface ResidentCivilizationCapability {
  capability?: string;
  available?: boolean;
  knownSupportingTechnologies?: number;
  operationalSupportingTechnologies?: number;
}

export interface ResidentCivilizationTechnology {
  technology?: string;
  legacyTechnique?: string;
  primaryCapability?: string;
  knowledgeLevel?: string;
  discovered?: boolean;
  reproducible?: boolean;
  operational?: boolean;
  adopted?: boolean;
  adoptionDisposition?:
    | 'Unaware'
    | 'Learning'
    | 'Blocked'
    | 'Evaluating'
    | 'Adopting'
    | 'Established'
    | 'Resistant'
    | string;
  adoptionAcceptance01?: number;
  successfulUses?: number;
  prerequisiteCount?: number;
  satisfiedPrerequisiteCount?: number;
  prerequisitesSatisfied?: boolean;
  transformationEffectCount?: number;
}

export interface ArtifactPart {
  material: string;
  shape: number;
  joint: number;
  size: number;
}
export interface PhysicalArtifact {
  id: string;
  designId: string;
  creatorId: string;
  createdMinute: number;
  durability: number;
  uses: number;
  repairs: number;
  cutting: number;
  digging: number;
  carrying: number;
  heating: number;
  parts: ArtifactPart[];
}
export interface ArtifactTechnique {
  designId: string;
  originId: string;
  sourceId: string;
  source: number;
  trials: number;
  successes: number;
  uses: number;
  demonstrations: number;
  confidence: number;
  reproducible: boolean;
  parts: ArtifactPart[];
}
export interface ArtifactEvent {
  kind: number;
  artifactId: string;
  designId: string;
  otherId: string;
  minute: number;
  rawUnits: number;
  work: number;
  effect: number;
}
export interface ResidentInvention {
  artifacts: PhysicalArtifact[];
  techniques: ArtifactTechnique[];
  events: ArtifactEvent[];
  recordCount: number;
}
export interface ArtifactCulture {
  designId: string;
  livingKnowers: number;
  historicalKnowers: number;
  livingMakers: number;
  workingArtifacts: number;
  uses: number;
  repairs: number;
  records: number;
}

export interface ResidentProductionPlan {
  id: string;
  target: string;
  createdMinute: number;
  expiresMinute: number;
  finishedMinute: number;
  targetStock: number;
  cognitiveOrigin: boolean;
  state: number;
  reason: number;
  steps: Array<{
    token: string; issuedMinute: number; finishedMinute: number;
    action: string; technique: string; material: string; source: string;
    result: number; reason: number; stockBefore: number; stockAfter: number;
    from: { x: number; y: number }; to: { x: number; y: number }; attempted: boolean;
  }>;
}

export interface ResidentCivilization {
  productionPlan?: ResidentProductionPlan | null;
  invention?: ResidentInvention;
  totalInventoryUnits?: number;
  gatheringSkill?: number;
  craftingSkill?: number;
  learningSkill?: number;
  knownTechniqueCount?: number;
  reproducibleTechniqueCount?: number;
  availableCapabilityCount?: number;
  knownTechnologyCount?: number;
  operationalTechnologyCount?: number;
  adoptedTechnologyCount?: number;
  latestKnowledgeMinute?: number;
  latestTechnique?: string;
  inventory?: ResidentCivilizationItem[];
  wornGarment?: ResidentCivilizationItem | null;
  techniques?: ResidentCivilizationTechnique[];
  capabilities?: ResidentCivilizationCapability[];
  technologies?: ResidentCivilizationTechnology[];
}

export interface ResidentLifeEvent {
  type?: string;
  minute?: number;
  relatedCharacterIds?: string[];
  value?: number;
}

export interface ResidentMigrationPressure {
  candidate?: boolean;
  bottleneckMaterial?: string;
  resourceScarcity01?: number;
  travelBurden01?: number;
  populationPressure01?: number;
  settlementAttachment01?: number;
  explorationDisposition01?: number;
  pressure01?: number;
  localResourceUnits?: number;
  localReserveUnits?: number;
  nearestKnownResourceDistanceGrid?: number;
  hasFrontierTarget?: boolean;
  frontierChunkX?: number;
  frontierChunkY?: number;
  frontierGridX?: number;
  frontierGridY?: number;
  frontierDistanceChunks?: number;
}

export interface Resident {
  mind?: import('../cognition/resident-mind-contract').ResidentMind;
  id: string;
  name: string;
  sex?: 'Male' | 'Female';
  alive?: boolean;
  lifeStage?: string;
  ageYears?: number;
  hasBirthMinute?: boolean;
  birthMinute?: number;
  deathMinute?: number;
  activityKind?:
    | 'Idle'
    | 'Physical'
    | 'Social'
    | 'Civilization'
    | 'Parenting'
    | 'KnowledgeTeaching'
    | 'Trade';
  activityLabel?: string;
  physicalGoal?: string;
  socialIntent?: string;
  activityTargetId?: string;
  activityTargetName?: string;
  presentation?: ResidentPresentationDirective;
  emotion?: ResidentEmotion;
  needs?: ResidentNeeds;
  health?: ResidentHealth;
  personality?: ResidentPersonality;
  genetics?: ResidentGenetics;
  lifeCondition?: ResidentLifeCondition;
  development?: ResidentDevelopment;
  traits?: ResidentTraits;
  preferences?: ResidentPreferences;
  civilization?: ResidentCivilization;
  migration?: ResidentMigrationPressure;
  relationships?: ResidentRelationship[];
  family?: ResidentFamily;
  household?: ResidentHousehold | null;
  pregnancy?: ResidentPregnancy | null;
  lifeHistory?: ResidentLifeEvent[];
  memories?: ResidentMemory[];
  beliefs?: ResidentBelief[];
  hasPosition?: boolean;
  gridX?: number;
  gridY?: number;
}

export interface ResidentsPayload {
  available?: boolean;
  residents?: Resident[];
}

export interface WorldLifeStageCounts {
  baby?: number;
  toddler?: number;
  child?: number;
  teen?: number;
  youngAdult?: number;
  adult?: number;
  middleAge?: number;
  elderly?: number;
}

export interface WorldOverview {
  available?: boolean;
  worldSeed?: string | number;
  populationSeed?: string | number;
  generationVersion?: number;
  minute?: number;
  totalResidents?: number;
  livingResidents?: number;
  deceasedResidents?: number;
  lifeStages?: WorldLifeStageCounts;
  households?: number;
  activeCouples?: number;
  datingCouples?: number;
  engagedCouples?: number;
  marriedCouples?: number;
  separatedCouples?: number;
  activePregnancies?: number;
  majorLifeEvents?: number;
  health?: {
    exposedResidents?: number;
    illResidents?: number;
    injuredResidents?: number;
    criticalResidents?: number;
    meanImmunity?: number;
  };
  [key: string]: unknown;
}

export type WeatherSummary =
  | 'Clear'
  | 'Cloudy'
  | 'Rain'
  | 'Snow'
  | 'Fog'
  | 'Storm'
  | 'Heat'
  | 'Cold';

export interface SimulationCalendar {
  minuteOfDay?: number;
  hourOfDay?: number;
  minuteOfHour?: number;
  dayIndex?: number;
  dayOfYear?: number;
  yearIndex?: number;
  annualPhase?: number;
  season?: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  isDay?: boolean;
  isNight?: boolean;
  daylight01?: number;
}

export interface DynamicEnvironment {
  snowDepthMeters?: number;
  available?: boolean;
  centerChunkX?: number;
  centerChunkY?: number;
  simulationMinute?: number;
  baselineTemperature01?: number;
  baselineMoisture01?: number;
  airTemperatureC?: number;
  seasonalTemperatureModifierC?: number;
  dailyTemperatureModifierC?: number;
  precipitationIntensity01?: number;
  cloudCover01?: number;
  windIntensity01?: number;
  humidity01?: number;
  visibility01?: number;
  surfaceWetness01?: number;
  precipitationType?: 'None' | 'Rain' | 'Snow';
  summary?: WeatherSummary;
  calendar?: SimulationCalendar;
}

export type SocialEventType =
  | 'PositiveInteraction'
  | 'Help'
  | 'Comfort'
  | 'Conflict'
  | 'Betrayal'
  | 'Rejection'
  | 'Apology'
  | 'Intimacy'
  | 'Commitment';

export interface RecentSocialEvent {
  sequence: string;
  actorId: string;
  targetId: string;
  type: SocialEventType | string;
  intensity: number;
  importance: number;
  minute: number;
  where: string;
  presentationLevel: 'Everyday' | 'Meaningful' | 'Important';
  successful: boolean;
}

export interface RecentSocialEventsPayload {
  available?: boolean;
  count?: number;
  events?: RecentSocialEvent[];
}

export interface CoreTreeState {
  id: string; ordinal: number; ageDays: number; remainingWood: number;
  capacity: number; felledMinute: number; generation: number;
}
export interface CivilizationWorldResource {
  trees?: CoreTreeState[];
  flower01?: number;
  fruit01?: number;
  id: string;
  gridX: number;
  gridY: number;
  hasAccessGrid?: boolean;
  accessGridX?: number;
  accessGridY?: number;
  material: string;
  quantity: number;
  maxQuantity: number;
  renewable: boolean;
  regenerationPerDay: number;
}

export interface CivilizationWorldStorage {
  id: string;
  gridX: number;
  gridY: number;
  totalUnits: number;
  inventory: ResidentCivilizationItem[];
}

export interface CivilizationFacilityRequirement {
  material: string;
  required: number;
  delivered: number;
}

export interface CivilizationWorldFacility extends BuildingProgress {
  id: string;
  kind: string;
  state: string;
  gridX: number;
  gridY: number;
  initiatedBy: string;
  lastWorkedBy: string;
  startedMinute: number;
  completedMinute: number;
  constructionWork: number;
  requiredWork: number;
  workProgress: number;
  durability: number;
  active: boolean;
  linkedStorage: string;
  requiredMaterialUnits: number;
  deliveredMaterialUnits: number;
  fuelUnits: number;
  charcoalUnits: number;
  oreUnits: number;
  metalUnits: number;
  furnaceChargeMaterial: string;
  furnaceOutputMaterial: string;
  furnaceOutputPerCharge: number;
  heatLevel: number;
  lit: boolean;
  burnMinutesRemaining: number;
  lastFireMinute: number;
  cropPlanted: boolean;
  cropPlantedMinute: number;
  cropGrowth01: number;
  cropMoisture01: number;
  cropCare01: number;
  cropHarvestUnits: number;
  lastCultivationMinute: number;
  requirements: CivilizationFacilityRequirement[];
}

export interface CivilizationDiscovery {
  factId: string;
  technique: string;
  discovererId: string;
  discovererName: string;
  minute: number;
  rediscovery: boolean;
  discoveryOrdinal: number;
  recipientCount: number;
  livingKnowerCount: number;
}

export interface CivilizationTechnologyPopulation {
  technology: string;
  state:
    | 'Unknown'
    | 'Observed'
    | 'Reproducible'
    | 'Operational'
    | 'Diffusing'
    | 'Common'
    | 'Declining'
    | 'Lost'
    | string;
  livingKnowerCount: number;
  reproducibleKnowerCount: number;
  operationalResidentCount: number;
  adoptedResidentCount: number;
  evaluatingResidentCount: number;
  adoptingResidentCount: number;
  resistantResidentCount: number;
  successfulUseCount: number;
  diffusion01: number;
  adoptionRatio01: number;
  meanAcceptance01: number;
  adoptionState:
    | 'Unavailable'
    | 'Learning'
    | 'Blocked'
    | 'Available'
    | 'Emerging'
    | 'Contested'
    | 'Established'
    | 'Resisted'
    | 'Declining'
    | 'Lost'
    | string;
  historicallyKnown: boolean;
  historicalFactCount: number;
  firstEvidenceMinute: number;
  latestEvidenceMinute: number;
}

export interface CivilizationTransformation {
  transformation:
    | 'ResourceBuffering'
    | 'ManagedFoodProduction'
    | 'MetallurgicalProduction'
    | 'AdvancedTooling'
    | 'KnowledgeDiffusion'
    | string;
  active: boolean;
  magnitude01: number;
  evidenceCount: number;
  supportingTechnologyCount: number;
}

export interface SocietyResidentStatus {
  residentId: string;
  role:
    | 'Generalist'
    | 'Forager'
    | 'Craftsperson'
    | 'Farmer'
    | 'Metallurgist'
    | 'Educator'
    | 'Caregiver'
    | 'Storekeeper'
    | string;
  roleStrength01: number;
  practicedTechnologyCount: number;
  successfulTechniqueUses: number;
}

export interface SocietyDemand {
  material: string;
  desiredUnits: number;
  availableUnits: number;
  deficitUnits: number;
  demand01: number;
}

export interface SocietyCoordinationDirective {
  residentId: string;
  task:
    | 'None'
    | 'ProvisionFood'
    | 'ProvisionWater'
    | 'MaterialSupply'
    | 'ToolProduction'
    | 'Cultivation'
    | 'Metallurgy'
    | 'SharedStorage'
    | 'Education'
    | 'Care'
    | 'Inquiry'
    | string;
  material: string;
  technique: string;
  priority01: number;
  institutionBacked: boolean;
  resourceDisposition:
    | 'PersonalReserve'
    | 'HouseholdReserve'
    | 'TradableSurplus'
    | 'SharedSurplus'
    | string;
}

export interface SocietyInstitution {
  kind:
    | 'LearningCircle'
    | 'ProductionNetwork'
    | 'StorageCommons'
    | 'CareNetwork'
    | 'ExchangeNetwork'
    | 'InquiryCircle'
    | string;
  active: boolean;
  strength01: number;
  evidenceCount: number;
}

export interface SocietyWorldPayload {
  livingResidentCount: number;
  specializedResidentCount: number;
  educatorCount: number;
  producerCount: number;
  caregiverCount: number;
  storekeeperCount: number;
  recentTeachingReceipts: number;
  exchangeFactCount: number;
  apprenticeshipCount: number;
  tradePartnershipCount: number;
  institutionMembershipCount: number;
  activeInstitutionCount: number;
  sharedContributionFactCount: number;
  durableRecordFactCount: number;
  recordMediaUnits: number;
  coordinatedResidentCount: number;
  recordStage:
    | 'Ephemeral'
    | 'OralTradition'
    | 'RepeatedTradition'
    | 'ProtoRecordkeeping'
    | string;
  residents: SocietyResidentStatus[];
  demands: SocietyDemand[];
  coordination: SocietyCoordinationDirective[];
  institutions: SocietyInstitution[];
}

export interface CivilizationTradeRoute {
  id: string;
  firstSettlement: string;
  secondSettlement: string;
  firstGridX: number;
  firstGridY: number;
  secondGridX: number;
  secondGridY: number;
  partnerCount: number;
  exchangeCount: number;
  distanceGrid: number;
  active: boolean;
}

export interface CivilizationSettlement {
  id: string;
  gridX: number;
  gridY: number;
  residentCount: number;
  facilityCount: number;
  operationalFacilityCount: number;
  plannedFacilityCount: number;
  storageSiteCount: number;
  active: boolean;
  established: boolean;
}

export interface CivilizationEraEvidence {
  id: string;
  satisfied: boolean;
}

export interface CivilizationEraObservation {
  currentEra: { id: string; ordinal: number };
  evidence: CivilizationEraEvidence[];
  nextEra: string | null;
  nextEraRequirements: CivilizationEraEvidence[];
}

export interface CivilizationWorldPayload {
  inventionCultures?: ArtifactCulture[];
  constructionPatterns?: { facilityKind: number; completed: number; operational: number; uses: number; materials: { material: string; delivered: number }[] }[];
  era?: CivilizationEraObservation;
  available?: boolean;
  minute?: number;
  society?: SocietyWorldPayload;
  settlementCount?: number;
  activeSettlementCount?: number;
  residentAssignedSettlementCount?: number;
  settlements?: CivilizationSettlement[];
  tradeRouteCount?: number;
  activeTradeRouteCount?: number;
  interSettlementPartnershipCount?: number;
  interSettlementExchangeEvidenceCount?: number;
  tradeRoutes?: CivilizationTradeRoute[];
  resourceNodeCount?: number;
  depletedResourceNodeCount?: number;
  totalResourceUnits?: number;
  storageSiteCount?: number;
  totalStoredUnits?: number;
  facilityCount?: number;
  plannedFacilityCount?: number;
  underConstructionFacilityCount?: number;
  operationalFacilityCount?: number;
  techniqueFactCount?: number;
  transmissionReceiptCount?: number;
  uniqueKnownTechniqueTypes?: number;
  uniqueReproducibleTechniqueTypes?: number;
  knownTechniqueOwners?: number;
  reproducibleTechniqueOwners?: number;
  commonTechnologyCount?: number;
  decliningTechnologyCount?: number;
  lostTechnologyCount?: number;
  establishedTechnologyCount?: number;
  contestedTechnologyCount?: number;
  resistedTechnologyCount?: number;
  activeTransformationCount?: number;
  technologyPopulation?: CivilizationTechnologyPopulation[];
  transformations?: CivilizationTransformation[];
  resources?: CivilizationWorldResource[];
  storages?: CivilizationWorldStorage[];
  facilities?: CivilizationWorldFacility[];
  recentDiscoveries?: CivilizationDiscovery[];
}

export interface WorldSmartObject {
  id: string;
  kind: string;
  gridX: number;
  gridY: number;
  reservedById: string;
  useDurationTicks: number;
  effectPerTick: ResidentNeeds;
}

export interface WorldSanitationSite {
  id: string;
  kind: 'DesignatedArea' | 'DugPit' | string;
  gridX: number;
  gridY: number;
  establishedBy: string;
  establishedMinute: number;
  active: boolean;
  useCount: number;
  improvementWork: number;
  improvedBy: string;
  improvedMinute: number;
}

export interface WorldObjectsPayload {
  available?: boolean;
  smartObjects?: WorldSmartObject[];
  sanitationSites?: WorldSanitationSite[];
}

export interface RuntimeClient {
  newGame(worldSeed: string, populationSeed: string, generationVersion: number): boolean;
  newEarthGame?: (seed: string, latitude: number, longitude: number, generationVersion: number) => boolean;
  earthScenarioJson?: () => string;
  earthSolarJson?: () => string;
  runMinutes(minutes: number): void;
  saveSnapshotBase64?: () => string;
  restoreSnapshotBase64?: (encoded: string) => boolean;
  worldOverviewJson(): string;
  residentRuntimeJson?: () => string;
  residentsJson(): string;
  cognitiveCausalJournalJson?: (residentId: string) => string;
  cognitiveRequestJson?: (residentId: string, trigger: string) => string;
  submitLocalCognitiveProposal?: (
    actor: string, observedMinute: number, worldSeed: string,
    intent: string, priority: number, targetResident: string,
    rationaleDigest: string, observedTrigger: string,
    observedFingerprint: string,
  ) => boolean;
  autonomousGoalCandidatesJson?: (residentId: string, trigger: string) => string;
  dynamicEnvironmentJson?: (x: number, y: number) => string;
  recentSocialEventsJson?: (maxEvents: number) => string;
  civilizationWorldJson?: (maxRecentDiscoveries: number) => string;
  civilizationWorldWindowJson?: (
    maxRecentDiscoveries: number,
    centerChunkX: number,
    centerChunkY: number,
    radiusChunks: number,
  ) => string;
  worldObjectsJson?: () => string;
  humanTracesWindowJson?: (x: number, y: number, radius: number) => string;
  terrainWindowJson(x: number, y: number, radius: number): string;
  delete?: () => void;
}

export interface CoreModule {
  LifeLensWebClient: new () => RuntimeClient;
}




