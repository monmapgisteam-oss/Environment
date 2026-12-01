/*
  АМЬТНЫ АНГИ — авран хамгаалсан амьтдын зүйлийг бүлэглэнэ.

  ⚠⚠ АНГИЛАЛ НЬ МАЯГТЫНХ (хэрэглэгч 2026-12-01, Survey123 маягтын "Амьтны анги"
  сонголтыг заан: "edgeeriig ehnii ss deerh shg angilah ym bn"): Хөхтөн · Шувуу ·
  Мөлхөгч (могой) · Мөлхөгч (гүрвэл) · Хоёр нутагтан · Загас, дээр нь
  ШАВЖ (маягтад байхгүй ч хэрэглэгч нэмүүлсэн: "Шавж орно"). Анхны
  "Хөхтөн, Жигүүртэн, Мөлхөгчид, Шавж" хувилбар ОРЛОГДСОН. Яст мэлхий "Бусад"-д.

  ⚠ `A03` бүртгэлд АНГИЙН талбар БАЙХГҮЙ — латин нэрийн эхний үгээр (төрөл,
  эсвэл "Chiroptera", "Aves", "Pisces" гэх мэт нэг үгт нэр), олдохгүй бол монгол
  нэрийн түлхүүр үгээр. Маягтаар ирсэн бүртгэл маягтын ӨӨРИЙН ангитай (`angi`)
  — тэр нь давуу.
  ⚠ Монгол түлхүүр үгийн ДАРААЛАЛ чухал: "сармаахай" доторх "сар" нь шувуу
  биш тул хөхтөн ЭХЭЛЖ шалгагдана.
  ⚠ Бүртгэлийн 2026-09 оны хуулбарын 70 зүйлийг шалгасан. Шинэ зүйл "Бусад"-д
  орвол латин төрлийг энд нэмнэ.
*/

export const ANIMAL_CLASSES = [
  "Хөхтөн",
  /* Маягтын "Шувуу" — дэлгэцэд "Жигүүртэн" (хэрэглэгч 2026-12-01: "шувуу-жигүүртэн") */
  "Жигүүртэн",
  "Мөлхөгч (могой)",
  "Мөлхөгч (гүрвэл)",
  "Хоёр нутагтан",
  "Загас",
  /* Маягтад байхгүй — хэрэглэгч 2026-12-01: "Шавж орно" */
  "Шавж",
] as const;
export const OTHER_CLASS = "Бусад";

const [MAMMAL, BIRD, SNAKE, LIZARD, AMPHIBIAN, FISH, INSECT] = ANIMAL_CLASSES;

const GENERA: [string, string[]][] = [
  [
    MAMMAL,
    [
      "capreolus", "cervus", "vespertilio", "chiroptera", "myotis", "plecotus",
      "eptesicus", "nyctalus", "mustela", "mustelidae", "vulpes", "canis", "ursus",
      "meles", "martes", "vormela", "neovison", "lutra", "lynx", "felis",
      "otocolobus", "panthera", "marmota", "sciurus", "pteromys", "tamias",
      "spermophilus", "urocitellus", "ochotona", "lepus", "rattus", "mus",
      "microtus", "cricetulus", "phodopus", "allactaga", "dipus", "castor",
      "mesechinus", "hemiechinus", "erinaceus", "procapra", "gazella", "ovis",
      "capra", "alces", "moschus", "sus", "equus", "bos", "mammalia",
    ],
  ],
  [
    BIRD,
    [
      "aves", "falco", "tadorna", "anas", "anser", "cygnus", "aythya", "netta",
      "mergus", "bucephala", "buteo", "aquila", "haliaeetus", "milvus", "accipiter",
      "circus", "gypaetus", "aegypius", "pandion", "corvus", "pica", "pyrrhocorax",
      "bubo", "otus", "strix", "asio", "athene", "hirundo", "delichon", "riparia",
      "apus", "scolopax", "gallinago", "tringa", "numenius", "vanellus",
      "charadrius", "larus", "phalacrocorax", "ardea", "egretta", "nycticorax",
      "ciconia", "grus", "anthropoides", "podiceps", "fulica", "parus", "turdus",
      "dendrocopos", "picus", "dryocopus", "bombycilla", "gallus", "phasianus",
      "perdix", "alectoris", "lagopus", "tetrao", "columba", "columbidae",
      "streptopelia", "syrrhaptes", "emberiza", "oenanthe", "passer", "sturnus",
      "motacilla", "lanius", "upupa", "cuculus", "ficedula", "phoenicurus", "otis",
    ],
  ],
  [
    SNAKE,
    [
      "gloydius", "elaphe", "natrix", "ophiophagus", "orientocoluber",
      "lampropeltis", "coluber", "hierophis", "vipera", "python", "pantherophis",
      "serpentes",
    ],
  ],
  [
    LIZARD,
    [
      "eremias", "phrynocephalus", "lacerta", "zootoca", "teratoscincus",
      "cyrtopodion", "alsophylax", "lacertilia", "sauria",
    ],
  ],
  [
    AMPHIBIAN,
    [
      "bufo", "bufotes", "strauchbufo", "pseudepidalea", "rana", "hyla",
      "salamandrella", "pelophylax", "amphibia", "anura",
    ],
  ],
  [
    FISH,
    [
      "pisces", "thymallus", "brachymystax", "hucho", "esox", "carassius",
      "cyprinus", "perca", "leuciscus", "rutilus", "lota", "barbatula", "actinopterygii",
    ],
  ],
  [
    INSECT,
    [
      "anthophila", "apis", "bombus", "vespa", "vespula", "formicidae", "insecta",
      "coleoptera", "carabus", "lucanus", "lepidoptera", "papilio", "parnassius",
      "odonata", "mantis", "locusta",
    ],
  ],
];

const BY_GENUS = new Map<string, string>(GENERA.flatMap(([k, gs]) => gs.map((g) => [g, k] as const)));

/* Монгол нэрийн түлхүүр үг — латин нэр хоосон, танигдаагүй үед */
const RULES: [RegExp, string][] = [
  [
    /сармаахай|багваахай|гөрөөс|буга|хүрнэ|үнэг|тарвага|зээр|чоно|баавгай|дорго|булга|зараа|хонь|ямаа|янгир|хэрэм|шүлүүс|солонго|туулай|зурам|оготно|чандага|хулгана|харх|минж|халиу|мануул|ирвэс|хандгай|гахай|хөхтөн/,
    MAMMAL,
  ],
  [/могой/, SNAKE],
  [/гүрвэл/, LIZARD],
  [/яст мэлхий/, OTHER_CLASS],
  [/мэлхий|(^|\s)бах($|\s)|хоёр нутагтан/, AMPHIBIAN],
  [/загас|цурхай|хадран|зэвэг|алгана|мөрөгү/, FISH],
  [/зөгий|шоргоолж|шорголж|цох|эрвээхэй|соно|царцаа|шавж|хэдгэнэ|ялаа/, INSECT],
  [
    /шувуу|шонхор|хэрээ|ангир|нугас|галуу|хун|тогоруу|бүргэд|элээ|тагтаа|хараацай|ураацай|жунгаа|харцага|тоншуул|бялзуухай|хөөндэй|шумбуур|хараалж|чогчиго|чогчого|дэглий|гогой|ууль|уйл|хөмрөг|хөхбух|хомноот|орволго|тахиа|ятуу|хиазаат|сар$|сар\s/,
    BIRD,
  ],
];

/**
 * Зүйлийн анги. `formClass` — маягтын "Амьтны анги" (байвал давуу, жагсаалтад
 * таарвал); эс бөгөөс латин нэрээр, эс бөгөөс монгол нэрээр.
 */
/** Маягтын ангийн нэр → дэлгэцийн нэр */
const FORM_ALIAS: Record<string, string> = { Шувуу: "Жигүүртэн" };

export function animalClass(species: string, latin: string, formClass?: string): string {
  const raw = formClass?.trim();
  const f = raw ? (FORM_ALIAS[raw] ?? raw) : raw;
  if (f && (ANIMAL_CLASSES as readonly string[]).includes(f)) return f;
  /* Эхний үг — төрөл (эсвэл баг, ангийн нэг үгт нэр) */
  const genus = latin.toLowerCase().match(/[a-z]+/)?.[0];
  const byLatin = genus ? BY_GENUS.get(genus) : undefined;
  if (byLatin) return byLatin;
  const s = species.toLocaleLowerCase("mn-MN").trim();
  for (const [re, k] of RULES) if (re.test(s)) return k;
  return OTHER_CLASS;
}
