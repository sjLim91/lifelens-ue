const missingTranslations = new Set<string>();

function translated(
  domain: string,
  value: string | undefined,
  labels: Record<string, string>,
  fallback: string,
): string {
  const key = value?.trim();
  if (!key) return fallback;
  if (/[가-힣]/.test(key)) return key;
  const label = labels[key];
  if (label) return label;

  const token = `${domain}:${key}`;
  if (!missingTranslations.has(token)) {
    missingTranslations.add(token);
    console.error(`[LifeLens 한글 UI] 번역 등록 누락: ${token}`);
  }
  return fallback;
}

export const KOREAN_SEX_LABELS: Record<string, string> = {
  Male: '남성',
  Female: '여성',
};

export const KOREAN_LIFE_STAGE_LABELS: Record<string, string> = {
  Baby: '영아',
  Toddler: '유아',
  Child: '아동',
  Teen: '청소년',
  YoungAdult: '청년',
  Adult: '성인',
  MiddleAge: '중년',
  Elderly: '노년',
};

export const KOREAN_ACTIVITY_KIND_LABELS: Record<string, string> = {
  Idle: '대기',
  Physical: '생활 행동',
  Social: '사회 행동',
  Civilization: '문명 활동',
  Parenting: '돌봄',
  KnowledgeTeaching: '지식 전수',
  Trade: '정착지 교역',
};

export const KOREAN_PRESENTATION_KIND_LABELS: Record<string, string> = {
  None: '행동 없음',
  Physical: '생활 행동',
  Social: '사회 행동',
  Civilization: '문명 활동',
  Parenting: '돌봄',
  KnowledgeTeaching: '지식 전수',
  Trade: '정착지 교역',
};

export const KOREAN_PRESENTATION_PHASE_LABELS: Record<string, string> = {
  Idle: '대기',
  Moving: '이동 중',
  Interacting: '행동 중',
};

export const KOREAN_GOAL_LABELS: Record<string, string> = {
  Idle: '대기',
  Eat: '식사',
  Drink: '물 마시기',
  Sleep: '수면',
  UseToilet: '용변',
  Wash: '씻기',
};

export const KOREAN_SOCIAL_INTENT_LABELS: Record<string, string> = {
  None: '사회 행동 없음',
  Approach: '다가가기',
  Avoid: '피하기',
  Repair: '관계 회복',
  Comfort: '위로하기',
  FamilyPlanning: '가족 계획 제안',
};

export const KOREAN_CIVILIZATION_INTENT_LABELS: Record<string, string> = {
  None: '작업 없음',
  Gather: '채집',
  Hunt: '사냥·현장 식사',
  Store: '저장',
  Retrieve: '꺼내기',
  Explore: '자원 탐색',
  Experiment: '실험',
  Craft: '제작',
};

export const KOREAN_PARENTING_ACTION_LABELS: Record<string, string> = {
  Feed: '먹이기',
  PutToSleep: '재우기',
  Bathe: '씻기기',
  ToiletAssist: '용변 돕기',
  Hold: '안아주기',
  Play: '함께 놀기',
  Educate: '가르치기',
  Discipline: '훈육',
  Comfort: '달래기',
  HealthCare: '돌보기',
};

export const KOREAN_FACILITY_ACTION_LABELS: Record<string, string> = {
  None: '시설 작업 없음',
  Plan: '계획하기',
  DeliverMaterial: '자재 운반',
  Work: '건설 작업',
  Repair: '수리',
  Improve: '증축·개축',
  Fuel: '연료 넣기',
  Ignite: '불 붙이기',
  CollectCharcoal: '숯 회수',
  LoadSmeltCharge: '제련 재료 투입',
  CollectMetal: '금속 회수',
  Plant: '씨앗 심기',
  Water: '물주기',
  Tend: '밭 돌보기',
  Harvest: '수확',
};

// Preserve Core MaterialKind order for saved exchange propositions (checked in CI).
export const KOREAN_MATERIAL_LABELS: Record<string, string> = {
  Unknown: '미확인 자원',
  Stone: '돌',
  Flint: '부싯돌',
  Wood: '나무',
  Fiber: '섬유',
  Clay: '점토',
  Water: '물',
  PlantFood: '식물성 먹거리',
  Bone: '뼈',
  Hide: '가죽',
  CopperOre: '구리 광석',
  TinOre: '주석 광석',
  IronOre: '철 광석',
  Charcoal: '숯',
  CopperMetal: '구리',
  TinMetal: '주석',
  Bronze: '청동',
};

export const KOREAN_ITEM_LABELS: Record<string, string> = {
  RawMaterial: '원재료',
  SharpFlake: '날카로운 석편',
  StoneCuttingTool: '석제 절단 도구',
  Cordage: '끈',
  SimpleContainer: '단순 용기',
  FuelBundle: '연료 묶음',
  DiggingStick: '굴착 막대',
  StoneHammer: '돌망치',
  BronzeAxe: '청동 도끼',
  BronzePick: '청동 곡괭이',
  RecordTablet: '기록판',
  PrimitiveWrap: '원시 섬유 몸가리개',
};

export const KOREAN_CAPABILITY_LABELS: Record<string, string> = {
  Cut: '절단',
  Chop: '벌목',
  ControlFire: '불 다루기',
  Bind: '결속',
  CarryLiquid: '액체 운반',
  Sanitation: '위생 관리',
  StoreGoods: '물자 저장',
  Dig: '굴착',
  Strike: '타격·채광',
  SmeltMetal: '금속 제련',
  CultivateFood: '식량 재배',
  AlloyMetal: '금속 합금',
  WearProtection: '보온·보호 의복',
};

export const KOREAN_TECHNOLOGY_POPULATION_STATE_LABELS: Record<string, string> = {
  Unknown: '미발견',
  Observed: '관찰됨',
  Reproducible: '재현 가능',
  Operational: '운용 가능',
  Diffusing: '확산 중',
  Common: '보편화',
  Declining: '쇠퇴 중',
  Lost: '소실',
};

export const KOREAN_TECHNOLOGY_ADOPTION_DISPOSITION_LABELS: Record<string, string> = {
  Unaware: '미인지',
  Learning: '학습 중',
  Blocked: '운용 조건 부족',
  Evaluating: '평가 중',
  Adopting: '채택 중',
  Established: '개인 정착',
  Resistant: '수용 저항',
};

export const KOREAN_TECHNOLOGY_SOCIAL_ADOPTION_LABELS: Record<string, string> = {
  Unavailable: '사회 미도달',
  Learning: '사회 학습 중',
  Blocked: '운용 기반 부족',
  Available: '채택 가능',
  Emerging: '채택 확산 중',
  Contested: '수용·저항 공존',
  Established: '사회 정착',
  Resisted: '사회적 저항',
  Declining: '채택 쇠퇴',
  Lost: '기술 소실',
};

export const KOREAN_SOCIETY_ROLE_LABELS: Record<string, string> = {
  Generalist: '일반 생활인',
  Forager: '채집 전문',
  Craftsperson: '제작 전문',
  Farmer: '농경 전문',
  Metallurgist: '금속 전문',
  Educator: '교육 전문',
  Caregiver: '돌봄 전문',
  Storekeeper: '저장·분배 전문',
};

export const KOREAN_SOCIETY_COORDINATION_TASK_LABELS: Record<string, string> = {
  None: '조정 없음',
  ProvisionFood: '식량 확보',
  ProvisionWater: '물 확보',
  MaterialSupply: '생산 재료 확보',
  ToolProduction: '도구 생산',
  Cultivation: '재배 담당',
  Metallurgy: '금속 생산 담당',
  SharedStorage: '공동 저장 관리',
  Education: '교육 담당',
  Care: '돌봄 담당',
  Inquiry: '탐구·연구',
};

export const KOREAN_SOCIETY_RESOURCE_DISPOSITION_LABELS: Record<string, string> = {
  PersonalReserve: '개인 비축 우선',
  HouseholdReserve: '가구 비축 우선',
  TradableSurplus: '교환 가능 여유분',
  SharedSurplus: '공동 기여 여유분',
};

export const KOREAN_SOCIETY_INSTITUTION_LABELS: Record<string, string> = {
  LearningCircle: '학습망',
  ProductionNetwork: '생산 협업망',
  StorageCommons: '공동 저장 체계',
  CareNetwork: '돌봄망',
  ExchangeNetwork: '교환망',
  InquiryCircle: '탐구 공동체',
};

export const KOREAN_COLLECTIVE_RECORD_STAGE_LABELS: Record<string, string> = {
  Ephemeral: '개별 기억 단계',
  OralTradition: '구전 전승',
  RepeatedTradition: '반복 전승',
  ProtoRecordkeeping: '기록 전단계',
};

export const KOREAN_CIVILIZATION_TRANSFORMATION_LABELS: Record<string, string> = {
  ResourceBuffering: '자원 비축 체계',
  ManagedFoodProduction: '관리형 식량 생산',
  MetallurgicalProduction: '금속 생산 체계',
  AdvancedTooling: '고급 도구 사용',
  KnowledgeDiffusion: '지식 확산',
};

export const KOREAN_TECHNIQUE_LABELS: Record<string, string> = {
  None: '기술 없음',
  SharpFlake: '날카로운 석편 제작',
  ChippedStoneTool: '뗀석기 제작',
  FireMaking: '불 피우기',
  FiberCordage: '섬유 끈 만들기',
  SimpleContainer: '단순 용기 만들기',
  DesignatedSanitationArea: '위생 구역 지정',
  DugSanitationPit: '위생 구덩이 만들기',
  PrimitiveStorage: '원시 저장',
  DiggingStick: '굴착 막대 제작',
  StoneHammer: '돌망치 제작',
  CopperSmelting: '구리 제련',
  Cultivation: '재배',
  TinSmelting: '주석 제련',
  BronzeAlloying: '청동 합금',
  BronzeAxe: '청동 도끼 제작',
  BronzePick: '청동 곡괭이 제작',
  PrimitiveWrap: '섬유 몸가리개 제작',
};

export const KOREAN_FACILITY_KIND_LABELS: Record<string, string> = {
  PrimitiveStorage: '원시 저장소',
  FirePit: '화덕',
  WorkSurface: '작업대',
  SleepingPlace: '잠자리',
  Shelter: '쉼터',
  Furnace: '제련로',
  CultivatedPlot: '재배지',
};

export const KOREAN_FACILITY_STATE_LABELS: Record<string, string> = {
  Planned: '계획',
  UnderConstruction: '건설 중',
  Operational: '가동 중',
  Ruined: '파손',
};

export const KOREAN_OBJECT_KIND_LABELS: Record<string, string> = {
  Bed: '잠자리',
  Toilet: '화장실',
  Sink: '씻는 곳',
  Fridge: '식량 보관소',
  Chair: '의자',
  Table: '작업대',
  Sofa: '휴식 장소',
};

export const KOREAN_ROMANCE_STAGE_LABELS: Record<string, string> = {
  Dating: '연애 중',
  Engaged: '약혼',
  Married: '결혼',
  Separated: '별거',
  Divorced: '이혼',
  Widowed: '사별',
  FormerPartners: '이전 연인',
};

export const KOREAN_KINSHIP_LABELS: Record<string, string> = {
  Unrelated: '친족 아님',
  Self: '본인',
  Parent: '부모',
  Child: '자녀',
  Sibling: '형제자매',
  HalfSibling: '이복·반형제',
  Spouse: '배우자',
  Grandparent: '조부모',
  Grandchild: '손자녀',
  InLaw: '인척',
};

export const KOREAN_PREGNANCY_STAGE_LABELS: Record<string, string> = {
  FirstTrimester: '임신 1기',
  SecondTrimester: '임신 2기',
  ThirdTrimester: '임신 3기',
  Due: '출산 예정',
  Completed: '임신 종료',
};

export const KOREAN_WEATHER_LABELS: Record<string, string> = {
  Clear: '맑음',
  Cloudy: '흐림',
  Rain: '비',
  Snow: '눈',
  Fog: '안개',
  Storm: '폭풍',
  Heat: '고온',
  Cold: '한랭',
};

export const KOREAN_BIOME_LABELS: Record<string, string> = {
  TemperateForest: '온대림',
  Meadow: '초원',
  Plains: '평야',
  Hills: '구릉',
  Wetland: '습지',
  DryScrub: '건조 관목지',
  ColdSteppe: '한랭 스텝',
  RockyHighland: '바위 고지대',
  Coast: '해안',
  Ocean: '대양',
};

export const KOREAN_TRAIT_LABELS: Record<string, string> = {
  resilience: '회복력',
  creativity: '창의성',
  discipline: '규율',
  compassion: '공감·연민',
  adaptability: '적응력',
  boldness: '대담성',
  perseverance: '끈기',
  resourcefulness: '생활력',
};

export const KOREAN_LIFE_CONDITION_LABELS: Record<string, string> = {
  physicalHealth: '신체 건강',
  energyCapacity: '에너지',
  movementCapacity: '이동 능력',
  reproductivePotential: '생식 잠재',
  workCapacity: '작업 능력',
  appearanceAgeFactor: '외형 노화',
  lifeGoalFamilyFocus: '가족 지향',
  familyRoleSalience: '가족 역할',
};

export const KOREAN_GENETICS_LABELS: Record<string, string> = {
  faceShape: '얼굴형',
  eyePigment: '눈 색소',
  hairPigment: '머리 색소',
  skinTone: '피부 톤',
  heightPotential: '키 잠재',
  buildPotential: '체격 잠재',
  healthPotential: '건강 잠재',
  learningPotential: '학습 잠재',
  temperamentSensitivity: '기질 민감도',
};

export const KOREAN_DEVELOPMENT_LABELS: Record<string, string> = {
  attachment: '애착',
  confidence: '자신감',
  stress: '스트레스',
  socialSkill: '사회성',
  emotionalSecurity: '정서 안정',
  disciplineInternalization: '규율 내면화',
  learningSupport: '학습 지원',
  health: '발달 건강',
};

export const KOREAN_KNOWLEDGE_SOURCE_LABELS: Record<string, string> = {
  Unknown: '출처 미확인',
  SelfDiscovery: '직접 발견',
  DirectWitness: '직접 목격',
  Teaching: '전수받음',
};

export const KOREAN_MEMORY_SOURCE_LABELS: Record<string, string> = {
  DirectWitness: '직접 목격',
  ToldByOther: '전해 들음',
  Inferred: '추론',
};

export const KOREAN_SOCIAL_EVENT_LABELS: Record<string, string> = {
  PositiveInteraction: '좋은 상호작용',
  Help: '도움',
  Comfort: '위로',
  Conflict: '갈등',
  Betrayal: '배신',
  Rejection: '거절',
  Apology: '사과',
  Intimacy: '친밀한 교류',
  Commitment: '관계 약속',
};

export const KOREAN_SOCIAL_PRESENTATION_LEVEL_LABELS: Record<string, string> = {
  Everyday: '일상',
  Meaningful: '의미 있음',
  Important: '중요',
};

export const KOREAN_SANITATION_SITE_KIND_LABELS: Record<string, string> = {
  DesignatedArea: '지정 위생 구역',
  DugPit: '위생 구덩이',
};

export const KOREAN_SEASON_LABELS: Record<string, string> = {
  Spring: '봄',
  Summer: '여름',
  Autumn: '가을',
  Winter: '겨울',
};

export const KOREAN_PRECIPITATION_LABELS: Record<string, string> = {
  None: '강수 없음',
  Rain: '비',
  Snow: '눈',
};

export const KOREAN_SURFACE_WATER_KIND_LABELS: Record<string, string> = {
  None: '지표수 없음',
  Spring: '샘',
  Stream: '개울',
  River: '강',
  Lake: '호수',
  Wetland: '습지',
  Coast: '해안',
  Ocean: '바다',
};

export const KOREAN_WATER_SALINITY_LABELS: Record<string, string> = {
  Fresh: '민물',
  Brackish: '기수',
  Salt: '바닷물',
};

export const KOREAN_LIFE_EVENT_LABELS: Record<string, string> = {
  Birth: '출생',
  LifeStageChanged: '생애 단계 변화',
  DatingStarted: '연애 시작',
  Engaged: '약혼',
  Married: '결혼',
  CohabitationStarted: '동거 시작',
  PregnancyStarted: '임신 시작',
  ChildBorn: '자녀 출생',
  ParentingMilestone: '육아 변화',
  Separated: '별거',
  Divorced: '이혼',
  PartnerWidowed: '배우자 사별',
  HouseholdChanged: '가구 변화',
  Death: '사망',
  Bereavement: '상실',
};

export const KOREAN_KNOWLEDGE_LEVEL_LABELS: Record<string, string> = {
  Unknown: '알려지지 않음',
  Observed: '관찰됨',
  Hypothesized: '가설 단계',
  Understood: '이해함',
  Reproducible: '재현 가능',
  Practiced: '숙련 중',
  Mastered: '숙달',
};

export const KOREAN_MEMORY_TOKEN_LABELS: Record<string, string> = {
  death: '사망',
  already_reached_before_action: '실행 전에 이미 목표에 도달함',
  achieved_during_action: '실제 실행 중 신뢰 목표에 도달함',
  progress_but_not_achieved: '신뢰가 높아졌지만 목표에는 미달함',
  not_achieved_no_progress: '신뢰 진전 없이 목표에 미달함',
  experienced_unsanitary_surroundings: '비위생적인 주변 환경을 경험함',
  positive_interaction: '좋은 상호작용',
  help: '도움',
  comfort: '위로',
  conflict: '갈등',
  betrayal: '배신',
  rejection: '거절',
  apology: '사과',
  intimacy: '친밀한 교류',
  commitment: '관계 약속',
  social_event: '사회적 사건',
};

export const KOREAN_MEMORY_TAG_LABELS: Record<string, string> = {
  death: '사망',
  loss: '상실',
  family: '가족',
  // Core Death.h tags the surviving spouse's bereavement with "partner".
  partner: '배우자',
  mind_perception_v1: '주변 감지',
  resource_observation_v1: '과거 자원 관찰',
  gather_assessment_v1: '채집 목표 재평가',
  'civilization:experiment:primitive_storage': '원시 저장소 실험',
  'civilization:craft:primitive_storage:deliver_material': '원시 저장소 자재 운반',
  'civilization:craft:primitive_storage:plan': '원시 저장소 제작 계획',
  'civilization:gather:wood': '나무 채집',
  'civilization:gather:flint': '부싯돌 채집',
  'civilization:gather:clay': '점토 채집',
  person: '사람',
  resource: '자원',
  animal: '동물',
  // Core perceptionSubjectName: PerceptionSubject::Fire is recorded as
  // "place", PerceptionSubject::Residue as "trace".
  place: '장소',
  trace: '흔적',
  predator_encounter: '포식자 조우',
  // Core ResidentPredatorResponse records an actual attack on the resident;
  // the following tag is the attacking animal's ID.
  predator_contact_injury: '포식자 접촉 부상',
  // Core ResidentLocalResourceMemory: an inferred, not a confirmed, nearby
  // resource signal.
  proximity_resource_inference: '근처 자원 신호 감지',
  // Core AutonomousSocialOutcomeLearning records only the actor's own mood
  // after a completed Approach/Repair action.
  social_self_outcome: '사회 행동 후 내 기분',
  improved: '좋아짐',
  worsened: '나빠짐',
  direct: '직접 경험',
  action_experience: '실제 행동 경험',
  'core_context:parenting': '돌봄',
  success: '성공',
  failure: '실패',
  eat: '식사',
  drink: '물 마시기',
  sleep: '수면',
  use_toilet: '배변',
  wash: '위생 관리',
  goal_action_feedback: '실제 행동의 목표 평가',
  self_trust: '자신의 신뢰 변화',
  approach: '다가가기',
  repair: '관계 회복',
  environment: '환경',
  contamination: '오염',
  human_waste: '배설물',
  avoidance: '회피',
  sanitation: '위생',
  direct_witness: '직접 목격',
  rumor: '전해 들음',
  social: '사회',
  positive: '긍정',
  negative: '부정',
  positive_interaction: '좋은상호작용',
  help: '도움',
  comfort: '위로',
  // Core-confirmed injury support records transfer, not use or recovery.
  injury_care_provision: '부상 주민 물품 지원',
  plant_food: KOREAN_MATERIAL_LABELS.PlantFood,
  portable_water: '휴대한 물',
  given: '전달함',
  received: '받음',
  conflict: '갈등',
  betrayal: '배신',
  rejection: '거절',
  apology: '사과',
  intimacy: '친밀',
  commitment: '약속',
};

export const KOREAN_BELIEF_LABELS: Record<string, string> = {
  human_waste_contamination_is_a_recurring_sanitation_problem: '인간 배설물 오염이 반복되는 위생 문제다',
  is_friendly: '친근한 사람이다',
  is_reliable: '믿고 맡길 수 있다',
  is_caring: '나를 돌봐준다',
  is_safe: '안전한 사람이다',
  is_trustworthy: '신뢰할 수 있다',
  romantically_interested: '연애 감정이 있다',
  wants_repair: '관계를 회복하고 싶어 한다',
  is_committed: '관계를 지킬 의지가 있다',
};

export const KOREAN_PERSON_NAME_LABELS: Record<string, string> = {
  Minjun: '민준',
  Doyun: '도윤',
  Seojun: '서준',
  Jiho: '지호',
  Hyunwoo: '현우',
  Taeyun: '태윤',
  Junho: '준호',
  Siwoo: '시우',
  Gunwoo: '건우',
  Joon: '준',
  Minseok: '민석',
  Jaeho: '재호',
  Seoyun: '서윤',
  Hayun: '하윤',
  Jia: '지아',
  Sua: '수아',
  Minseo: '민서',
  Yerin: '예린',
  Chaewon: '채원',
  Naeun: '나은',
  Jiwon: '지원',
  Yuna: '유나',
  Soyeon: '소연',
  Eunji: '은지',
  Yejun: '예준',
  Eunwoo: '은우',
  Juwon: '주원',
  Hajun: '하준',
  Sunwoo: '선우',
  Yunho: '윤호',
  Jinwoo: '진우',
  Minho: '민호',
  Woojin: '우진',
  Seungmin: '승민',
  Jisung: '지성',
  Jaeyun: '재윤',
  Seoa: '서아',
  Arin: '아린',
  Dayeon: '다연',
  Jiyu: '지유',
  Eunseo: '은서',
  Sena: '세나',
  Yeji: '예지',
  Nari: '나리',
  Haeun: '하은',
  Bomin: '보민',
  Somin: '소민',
  Chaeyeon: '채연',
  Harin: '하린',
  Minjae: '민재',
  Taehun: '태훈',
};

function normalizeObserverToken(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[\s-]+/g, '_')
    .toLowerCase();
}

export function formatResidentName(value: string | undefined): string {
  const text = value?.trim();
  if (!text) return '이름 미확인';
  if (/[가-힣]/.test(text)) return text;

  const exact = KOREAN_PERSON_NAME_LABELS[text];
  if (exact) return exact;

  const suffixed = text.match(/^([A-Za-z]+)(\d+)$/);
  if (suffixed) {
    const base = KOREAN_PERSON_NAME_LABELS[suffixed[1]];
    if (base) return `${base}${suffixed[2]}`;
  }

  const token = `주민이름:${text}`;
  if (!missingTranslations.has(token)) {
    missingTranslations.add(token);
    console.error(`[LifeLens 한글 UI] 번역 등록 누락: ${token}`);
  }
  return `미등록 이름(${text})`;
}

export function formatSex(value: string | undefined): string {
  return translated('성별', value, KOREAN_SEX_LABELS, '성별 미확인');
}

export function formatLifeStage(value: string | undefined): string {
  return translated('생애단계', value, KOREAN_LIFE_STAGE_LABELS, '생애단계 미확인');
}

export function formatActivity(value: string | undefined): string {
  const labels = {
    ...KOREAN_GOAL_LABELS,
    ...KOREAN_SOCIAL_INTENT_LABELS,
    ...KOREAN_CIVILIZATION_INTENT_LABELS,
    ...KOREAN_PARENTING_ACTION_LABELS,
    ...KOREAN_PRESENTATION_KIND_LABELS,
  };
  return translated('행동', value, labels, '행동 확인 중');
}

export function formatActivityKind(value: string | undefined): string {
  return translated('행동분류', value, KOREAN_ACTIVITY_KIND_LABELS, '행동 분류 확인 중');
}

export function formatPresentationKind(value: string | undefined): string {
  return translated('표현행동종류', value, KOREAN_PRESENTATION_KIND_LABELS, '행동 종류 확인 중');
}

export function formatPresentationPhase(value: string | undefined): string {
  return translated('표현행동단계', value, KOREAN_PRESENTATION_PHASE_LABELS, '행동 단계 확인 중');
}

export function formatSocialIntent(value: string | undefined): string {
  return translated('사회행동', value, KOREAN_SOCIAL_INTENT_LABELS, '사회 행동 확인 중');
}

export function formatCivilizationIntent(value: string | undefined): string {
  return translated('문명행동', value, KOREAN_CIVILIZATION_INTENT_LABELS, '작업 확인 중');
}

export function formatParentingAction(value: string | undefined): string {
  return translated('돌봄행동', value, KOREAN_PARENTING_ACTION_LABELS, '돌봄 행동 확인 중');
}

export function formatFacilityAction(value: string | undefined): string {
  return translated('시설행동', value, KOREAN_FACILITY_ACTION_LABELS, '시설 작업 확인 중');
}

export function formatMaterial(value: string | undefined): string {
  return translated('자원', value, KOREAN_MATERIAL_LABELS, '미확인 자원');
}

export function formatItem(value: string | undefined): string {
  return translated('물품', value, KOREAN_ITEM_LABELS, '미확인 물품');
}

export function formatTechnique(value: string | undefined): string {
  return translated('기술', value, KOREAN_TECHNIQUE_LABELS, '미확인 기술');
}

export function formatFacilityKind(value: string | undefined): string {
  return translated('시설종류', value, KOREAN_FACILITY_KIND_LABELS, '미확인 시설');
}

export function formatFacilityState(value: string | undefined): string {
  return translated('시설상태', value, KOREAN_FACILITY_STATE_LABELS, '시설 상태 확인 중');
}

export function formatObjectKind(value: string | undefined): string {
  return translated('생활오브젝트', value, KOREAN_OBJECT_KIND_LABELS, '생활 장소');
}

export function formatWeather(value: string | undefined): string {
  return translated('날씨', value, KOREAN_WEATHER_LABELS, '날씨 확인 중');
}

export function formatBiome(value: string | undefined): string {
  return translated('생물군계', value, KOREAN_BIOME_LABELS, '환경 확인 중');
}

export function formatPartnerStage(value: string | undefined): string {
  return translated('연애단계', value, KOREAN_ROMANCE_STAGE_LABELS, '관계 단계 확인 중');
}

export function formatKinship(value: string | undefined): string {
  return translated('친족관계', value, KOREAN_KINSHIP_LABELS, '가족 관계');
}

export function formatPregnancyStage(value: string | undefined): string {
  return translated('임신단계', value, KOREAN_PREGNANCY_STAGE_LABELS, '임신 단계 확인 중');
}

export function formatTrait(value: string | undefined): string {
  return translated('성향', value, KOREAN_TRAIT_LABELS, '성향 항목 확인 중');
}

export function formatLifeCondition(value: string | undefined): string {
  return translated('신체상태', value, KOREAN_LIFE_CONDITION_LABELS, '신체 상태 확인 중');
}

export function formatGenetics(value: string | undefined): string {
  return translated('유전항목', value, KOREAN_GENETICS_LABELS, '유전 항목 확인 중');
}

export function formatDevelopment(value: string | undefined): string {
  return translated('발달항목', value, KOREAN_DEVELOPMENT_LABELS, '발달 항목 확인 중');
}

export function formatKnowledgeSource(value: string | undefined): string {
  return translated('지식출처', value, KOREAN_KNOWLEDGE_SOURCE_LABELS, '지식 출처 확인 중');
}

export function formatMemorySource(value: string | undefined): string {
  return translated('기억출처', value, KOREAN_MEMORY_SOURCE_LABELS, '기억 출처 확인 중');
}

export function formatSocialEvent(value: string | undefined): string {
  return translated('사회사건', value, KOREAN_SOCIAL_EVENT_LABELS, '사회 사건 확인 중');
}

export function formatSocialPresentationLevel(value: string | undefined): string {
  return translated('사회사건등급', value, KOREAN_SOCIAL_PRESENTATION_LEVEL_LABELS, '사건 중요도 확인 중');
}

export function formatSanitationSiteKind(value: string | undefined): string {
  return translated('위생시설종류', value, KOREAN_SANITATION_SITE_KIND_LABELS, '위생 장소 확인 중');
}

export function formatSeason(value: string | undefined): string {
  return translated('계절', value, KOREAN_SEASON_LABELS, '계절 확인 중');
}

export function formatPrecipitation(value: string | undefined): string {
  return translated('강수', value, KOREAN_PRECIPITATION_LABELS, '강수 상태 확인 중');
}

export function formatSurfaceWaterKind(value: string | undefined): string {
  return translated('지표수종류', value, KOREAN_SURFACE_WATER_KIND_LABELS, '물 종류 확인 중');
}

export function formatWaterSalinity(value: string | undefined): string {
  return translated('염도', value, KOREAN_WATER_SALINITY_LABELS, '염도 확인 중');
}

export function formatLifeEvent(value: string | undefined): string {
  return translated('생애사건', value, KOREAN_LIFE_EVENT_LABELS, '생애 사건 확인 중');
}

export function formatKnowledgeLevel(value: string | undefined): string {
  return translated('지식수준', value, KOREAN_KNOWLEDGE_LEVEL_LABELS, '지식 수준 확인 중');
}

export function formatLocationText(value: string | undefined): string {
  const text = value?.trim();
  if (!text) return '';
  if (/[가-힣]/.test(text)) return text;
  const actionToken = text.match(/^personal-goal-token:([1-9]\d*)$/);
  if (actionToken) return `실제 행동 #${actionToken[1]}`;
  // Core stores resource node IDs as unsigned 64-bit integers.
  const resourceNode = text.match(/^resource-node:([1-9][0-9]{0,19})$/);
  if (resourceNode && BigInt(resourceNode[1]) <= 18446744073709551615n) {
    return '자원 지점 #' + resourceNode[1];
  }
  const grid = text.match(/^grid\s*[:(]?\s*(-?\d+)\s*[,/]\s*(-?\d+)\s*\)?$/i);
  if (grid) return `좌표 ${grid[1]}, ${grid[2]}`;
  const known: Record<string, string> = {
    nearby: '주변',
    home: '거주지',
    shelter: '쉼터',
    outdoors: '야외',
    world: '월드',
    'civilization-worksite': '문명 작업 현장',
    'society-organization': '사회 조직',
    'personal experience': '직접 경험',
    'settlement-exchange': '정착지 물자 교환',
    simulation: '시뮬레이션',
    'personal social experience': '직접 겪은 사회적 경험',
  };
  return translated('장소', text, known, '장소 정보 확인 중');
}

function civilizationTechniqueFromStatement(text: string): string | null {
  const match = text.match(/^demonstrated civilization technique:([A-Za-z][A-Za-z0-9_]*)$/);
  return match?.[1] ?? null;
}

const orderedMaterialLabels = Object.values(KOREAN_MATERIAL_LABELS);

// SocietyEconomy.h records two distinct, non-Unknown MaterialKind ordinals.
function societyExchangeText(text: string): string | null {
  const pair = text.match(/^exchange:([1-9]\d*):([1-9]\d*)$/);
  if (!pair || pair[1] === pair[2]) return null;
  const first = orderedMaterialLabels[Number(pair[1])];
  const second = orderedMaterialLabels[Number(pair[2])];
  return first && second ? `물자 교환: ${first} ↔ ${second}` : null;
}

// ResidentGatherAssessment.h owns the persisted reason names and their order.
const gatherAssessmentCauses = [
  ['source-exhausted', '자원 고갈'],
  ['source-removed', '자원 지점 사라짐'],
  ['access-unavailable', '자원 지점에 접근할 수 없음'],
  ['route-blocked', '이동 경로 막힘'],
  ['deadline-insufficient', '남은 시간 부족'],
  ['local-competition', '다른 주민과 자원 경쟁'],
  ['survival-priority', '생존 행동이 우선'],
  ['container-missing', '필요한 용기가 없음'],
  ['unspecified-failure', '원인 미확인'],
  ['progress', '진행 상황 확인'],
] as const;
const gatherAssessmentPrefix = '자원 목표 재평가: ';

// Return a recognized internal key for grouping only, never as a visible tag.
export function gatherAssessmentPayload(
  what: string | undefined, where: string | undefined, minute: number | undefined, tags: string[],
): string | null {
  if (tags.length !== 2 || tags[0] !== 'gather_assessment_v1' || minute === undefined
    || !Number.isSafeInteger(minute) || minute < 0) return null;
  const fields = tags[1].match(/^([1-9]\d{0,19}) ([1-9]\d{0,19}) ([1-9]\d{0,19}) ([0-9]) (0|-?[1-9]\d{0,9}) (0|[1-9]\d{0,9}) ([01]) ([01])$/);
  if (!fields) return null;
  const [, goal, token, node, cause, deadline, quantity, failed] = fields;
  if (![goal, token, node].every(isObservedId) || Number(quantity) > 2147483647
    || Number(deadline) < -2147483648 || Number(deadline) > 2147483647
    || Math.abs(Number(deadline) - minute) > 120
    || (failed === '1' && ['4', '5', '6', '9'].includes(cause))) return null;
  return what === gatherAssessmentPrefix + gatherAssessmentCauses[Number(cause)][0]
    && where === 'resource-node:' + node ? tags[1] : null;
}

export function formatMemoryText(value: string | undefined): string {
  const text = value?.trim();
  if (!text) return '기억 내용 미확인';
  // This exact Core receipt records successful care, not which kind of care.
  const careTarget = text.match(/^실제 행동 CoreContext:Parenting 대상 ([1-9]\d*) 결과: parenting-performed$/)?.[1];
  if (careTarget && isObservedId(careTarget)) return `실제 돌봄 행동 · 대상 #${careTarget} · 수행 완료`;
  if (text.startsWith(gatherAssessmentPrefix)) {
    const cause = gatherAssessmentCauses.find(([name]) => text === gatherAssessmentPrefix + name);
    if (cause) return gatherAssessmentPrefix + cause[1];
  }
  const action = text.match(/^실제 문명 행동 (Civilization:Experiment:PrimitiveStorage|Civilization:Craft:PrimitiveStorage:(?:DeliverMaterial|Plan)|Civilization:Gather:(?:Wood|Flint|Clay)) (수행에 성공했다|수행을 시도했지만 실패했다)$/);
  if (action) {
    return `${KOREAN_MEMORY_TAG_LABELS[normalizeObserverToken(action[1])]} · ${action[2] === '수행에 성공했다' ? '성공' : '시도 실패'}`;
  }
  if (/[가-힣]/.test(text)) return text;
  const exchange = societyExchangeText(text);
  if (exchange) return exchange;

  // Core SocietyInstitutionKind ordinal, as used by membership propositions.
  const institution = text.match(/^institution:([0-5])$/i);
  if (institution) {
    const kinds = ['LearningCircle', 'ProductionNetwork', 'StorageCommons',
      'CareNetwork', 'ExchangeNetwork', 'InquiryCircle'];
    return `${KOREAN_SOCIETY_INSTITUTION_LABELS[kinds[Number(institution[1])]]} 구성원`;
  }

  const technique = civilizationTechniqueFromStatement(text);
  if (technique) return `${formatTechnique(technique)} 시연을 목격함`;

  const normalized = normalizeObserverToken(text);
  return translated(
    '기억내용',
    normalized,
    KOREAN_MEMORY_TOKEN_LABELS,
    `미등록 기억(${text})`,
  );
}

function isObservedId(value: string): boolean {
  return /^(0|[1-9]\d{0,19})$/.test(value) && (value.length < 20 || value <= '18446744073709551615');
}

export function formatMemoryTag(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const artifact = text.match(/^Civilization:Experiment:Artifact:(\d+):(\d+)$/);
  if (artifact) {
    const actions: Record<string, string> = { '17': '재료 조합 실험', '18': '발명품 보수',
      '19': '제작법 기록', '20': '발명품 가열 작업', '21': '제작 기록 학습' };
    return `${actions[artifact[1]] ?? '발명 작업'} #${artifact[2]}`;
  }

  // Core perception and resource observations describe past evidence, not current stock.
  const subject = text.match(/^subject:(.+)$/)?.[1];
  if (subject && isObservedId(subject)) return subject === '0' ? '관찰 대상 미확인' : `관찰 대상 #${subject}`;
  const node = text.match(/^node:(.+)$/)?.[1];
  if (node && node !== '0' && isObservedId(node)) return `자원 지점 #${node}`;
  const observations = text.match(/^observations:([1-9]\d{0,3})$/)?.[1];
  if (observations && Number(observations) <= 4096) return `관찰 ${observations}회`;
  const material = text.match(/^material:([1-9]\d?)$/)?.[1];
  if (material && orderedMaterialLabels[Number(material)]) return `관찰 자원: ${orderedMaterialLabels[Number(material)]}`;
  const quantity = text.match(/^quantity:([1-9]\d{0,9})$/)?.[1];
  if (quantity && Number(quantity) <= 2147483647) return `관찰 당시 수량 ${quantity}`;

  if (/^fact:\d+$/i.test(text) || /^hop:\d+$/i.test(text)) return null;
  if (/[가-힣]/.test(text)) return text;
  const normalized = normalizeObserverToken(text);
  return translated(
    '기억태그',
    normalized,
    KOREAN_MEMORY_TAG_LABELS,
    `미등록 태그(${text})`,
  );
}

export function formatBelief(value: string | undefined): string {
  const text = value?.trim();
  if (!text) return '믿음 내용 미확인';
  if (/[가-힣]/.test(text)) return text;
  const exchange = societyExchangeText(text);
  if (exchange) return exchange;
  const ownTrust = text.match(/^experienced-self-trust-goal-progress:(Approach|Repair)$/);
  if (ownTrust) return `${ownTrust[1] === 'Approach' ? '다가가기' : '관계 회복'}가 나의 신뢰 목표에 미친 영향`;
  // Core records the actor's own felt mood change after an executed Approach or
  // Repair action toward this person. It is neither the partner's trust nor
  // proof that the relationship goal was achieved.
  const ownSocialMood = text.match(/^experienced-social-self-mood:(Approach|Repair)$/);
  if (ownSocialMood) return `${ownSocialMood[1] === 'Approach' ? '다가가기' : '관계 회복'} 행동 후 내 기분 변화 경험`;
  const actionOutcome = text.match(/^experienced-action-outcome:(Eat|Drink|Sleep|UseToilet|Wash)$/);
  if (actionOutcome) return `${KOREAN_GOAL_LABELS[actionOutcome[1]]}를 직접 시도한 결과`;

  // Core's personal evidence is a record of attempts, not a guaranteed harvest.
  const gatherOutcome = text.match(/^experienced-action-outcome:Civilization:Gather:([A-Za-z][A-Za-z0-9]*)$/);
  const material = gatherOutcome?.[1];
  if (material && material !== 'Unknown' && Object.prototype.hasOwnProperty.call(KOREAN_MATERIAL_LABELS, material)) {
    return `${KOREAN_MATERIAL_LABELS[material]} 채집 시도에서 얻은 경험`;
  }

  // Core learns from the delivery attempt, independently of facility work or construction.
  if (text === 'experienced-action-outcome:Civilization:Craft:None:DeliverMaterial') {
    return '시설 자재 운반 시도에서 얻은 경험';
  }
  if (text === 'experienced-action-outcome:Civilization:Craft:PrimitiveStorage:DeliverMaterial') {
    return '원시 저장소 자재 운반 시도에서 얻은 경험';
  }

  if (text === 'experienced-action-outcome:Civilization:Craft:None:Work') {
    return '시설 공사 시도에서 얻은 경험';
  }
  // The Core belief records experience of a RepairArtifact attempt; it
  // is not the paid repair receipt and need not imply a successful repair.
  const artifactRepair = value === text
    ? text.match(/^experienced-action-outcome:Civilization:Experiment:Artifact:18:([1-9]\d{0,19})$/)?.[1]
    : undefined;
  if (artifactRepair && isObservedId(artifactRepair)) return '발명품 수리 시도에서 얻은 경험';
  const artifactRead = text.match(/^experienced-action-outcome:Civilization:Experiment:Artifact:21:(.+)$/)?.[1];
  if (artifactRead && artifactRead !== '0' && isObservedId(artifactRead)) return '제작 기록 읽기 시도에서 얻은 경험';

  if (text === 'experienced-action-outcome:Civilization:Experiment:PrimitiveStorage') {
    return '원시 저장소 실험에서 얻은 경험';
  }

  if (text === 'experienced-action-outcome:Civilization:Experiment:SimpleContainer') {
    return '단순 용기 만들기 실험에서 얻은 경험';
  }

  // Core SocietyInstitutionKind ordinal, as used by membership propositions.
  const institution = text.match(/^institution:([0-5])$/i);
  if (institution) {
    const kinds = ['LearningCircle', 'ProductionNetwork', 'StorageCommons',
      'CareNetwork', 'ExchangeNetwork', 'InquiryCircle'];
    return `${KOREAN_SOCIETY_INSTITUTION_LABELS[kinds[Number(institution[1])]]} 구성원`;
  }

  const technique = civilizationTechniqueFromStatement(text);
  if (technique) return `‘${formatTechnique(technique)}’ 기술을 시연했다`;

  const normalized = normalizeObserverToken(text);
  return translated(
    '믿음',
    normalized,
    KOREAN_BELIEF_LABELS,
    `미등록 믿음(${text})`,
  );
}

export const KOREAN_AUTONOMOUS_GOAL_LABELS = {
  button: 'Core 자율 목표 미리보기',
  description: '무료 로컬 Core가 주민별로 제안한 목표입니다. 이 목표는 아직 실제 행동에 영향을 주지 않습니다.',
  unavailable: '현재 Core 런타임에서 목표 후보를 읽을 수 없습니다.',
  empty: '현재 생성된 목표 후보가 없습니다.',
  simulatedTime: '시뮬레이션', minute: '분', proposal: '제안', count: '개',
  priority: '우선도', trust: '신뢰', livelihood: '보유 재료',
  alive: '생존 유지', unknown: '현재 표시할 수 없는 목표',
  atMost: '이하', atLeast: '이상',
  Hunger: '허기', Thirst: '갈증', Sleep: '피로',
  Bladder: '배뇨', Hygiene: '위생',
} as const;

export const KOREAN_SHADOW_LABELS = {
  title: '고급 관찰 · 인지 에이전트',
  description: 'Core가 제공한 목표와 실제 행동을 읽기 전용으로 관찰합니다.',
  singleModelNote: '언어 추론은 Qwen 하나만 사용합니다. 별도 모델 연결과 그림자 추론은 사용하지 않습니다.',
  endpoint: '로컬 서버 주소', model: '로컬 모델 이름',
  enable: '관찰 켜기', disable: '관찰 끄기 · 요청 취소', automatic: '선택 주민 자동 관찰',
  sample: '현재 문맥 관찰', resident: '주민', time: '관찰 시뮬레이션 시각',
  currentAction: '현재 실제 행동', sampledAction: '관찰 당시 실제 행동',
  intent: '제안 의도', target: '제안 대상', rationale: '판단 이유',
  validation: '관찰용 계약 검증', validationNote: '스키마·허용 의도·살아 있는 대상 확인이며 Core 실행 승인이 아닙니다.',
  reason: '처리 사유', personality: '성격', emotion: '감정', memory: '중요 기억',
  belief: '중요 신념', relationship: '관계', needs: '현재 욕구',
  empty: '관찰 결과가 없습니다.', none: '없음', unavailable: '문맥 확인 불가',
  rationaleUnavailable: '한국어 판단 이유가 제공되지 않았습니다.',
  history: '최근 관찰 기록', provider: '제공자', context: '사용한 Core 문맥',
  budget: '최소 15초 간격 · 자동 관찰은 30분 진행 후 · 동시 1건 · 6초 제한 · 주민당 최근 3건',
  minute: '분', unknown: '미등록 문맥', trust: '신뢰', affection: '애정', conflict: '갈등',
} as const;
const KOREAN_COGNITIVE_INTENT_LABELS: Record<string, string> = {
  ImproveFoodSecurity: '식량 확보 개선', ImproveWaterSecurity: '물 확보 개선',
  ImproveShelter: '주거 개선', ImproveSanitation: '위생 개선', AcquireMaterials: '재료 확보',
  CraftUsefulTools: '유용한 도구 제작', ExpandCultivation: '경작 확대', ExploreOpportunity: '기회 탐색',
  CooperateWithResident: '주민과 협력', ResolveConflict: '갈등 해결', TeachKnowledge: '지식 전수',
  TradeWithResident: '주민과 교역', CareForDependent: '부양 대상 돌봄', MigrateHousehold: '가구 이주 검토',
};
const KOREAN_COGNITION_STATE_LABELS: Record<string, string> = {
  disabled: '관찰 꺼짐', ready: '관찰 준비', pending: '로컬 모델 응답 대기',
  configuration_error: '루프백 주소와 로컬 모델 이름을 확인하세요.', context_unavailable: 'Core 문맥을 읽을 수 없습니다.',
  validated: '관찰용 검증 통과 · 실행 안 함', rejected: '거절', timeout: '응답 시간 초과',
  error: '제공자 오류', cancelled: '요청 취소', stale: '시간이 지난 응답 폐기',
  busy: '호출 한도 도달', unavailable: '제공자 결과 없음',
  invalid_json: '잘못된 JSON', invalid_schema: '스키마 또는 허용 의도 불일치',
  http_error: '로컬 서버 연결 오류', malformed_response: '잘못된 제공자 응답',
  provider_error: '로컬 제공자 처리 실패', no_proposal: '제안 없음', context_error: '문맥 읽기 실패',
  target_unavailable: '대상 주민이 없거나 사망함',
};
const KOREAN_COGNITIVE_CONTEXT_LABELS: Record<string, string> = {
  hunger: '배고픔', thirst: '갈증', sleep: '수면', bladder: '배설', hygiene: '위생',
  introversion: '내향성', conscientiousness: '성실성', openness: '개방성', agreeableness: '친화성',
  emotionalStability: '정서 안정', empathy: '공감', impulsiveness: '충동성', riskTolerance: '위험 감수',
  ambition: '야망', patience: '인내', sociability: '사교성', curiosity: '호기심', orderliness: '질서 선호', adaptability: '적응성',
  joy: '기쁨', sadness: '슬픔', anger: '분노', fear: '두려움', embarrassment: '부끄러움', pride: '자부심',
  jealousy: '질투', affection: '애정', anxiety: '불안', relief: '안도', grief: '애도',
  valence: '감정 방향', arousal: '각성', intensity: '강도',
};
export function formatCognitiveIntent(value: string): string {
  return translated('인지의도', value, KOREAN_COGNITIVE_INTENT_LABELS, KOREAN_SHADOW_LABELS.unknown);
}
export function formatCognitionState(value: string): string {
  return translated('인지관찰', value, KOREAN_COGNITION_STATE_LABELS, KOREAN_SHADOW_LABELS.unknown);
}
export function formatCognitiveContext(value: string): string {
  return translated('인지문맥', value, KOREAN_COGNITIVE_CONTEXT_LABELS, KOREAN_SHADOW_LABELS.unknown);
}

export function formatCognitiveProvider(value: string): string {
  return translated('인지제공자', value, {
    'local-openai-compatible': '무료 로컬 호환 모델',
    'free-local-test': '무료 로컬 검증 제공자',
    'free-local-fixture': '무료 로컬 검증 제공자',
    'deterministic-free-local-fixture': '결정적 로컬 검증 제공자',
  }, '로컬 제공자');
}

