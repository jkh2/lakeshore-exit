// Local tangent plane around Northerly Island. X east, Z south, Y up, in metres.
export function geo(lat: number, lon: number) {
  return { x: (lon + 87.608) * 82850, z: (41.8638 - lat) * 111050 };
}

type Profile = readonly (readonly [number, number])[];

// [south, east] sampled off the orthoimage. The beach is widened around the
// original DZ to keep the target, spectators and formation final approaches.
export const COAST: Profile = [
  [-60000, -15000],
  [-31400, -12100],
  [-26400, -9500],
  [-25000, -9000],
  [-23800, -8420],
  [-22700, -7690],
  [-22000, -6900],
  [-21200, -6080],
  [-20600, -6140],
  [-19300, -5400],
  [-18800, -5040],
  [-17900, -5280],
  [-16400, -4920],
  [-15300, -4980],
  [-14000, -4660],
  [-13200, -4310],
  [-12600, -4240],
  [-11800, -3960],
  [-10900, -3750],
  [-10000, -3530],
  [-9320, -3180],
  [-8630, -3010],
  [-8120, -2230],
  [-7850, -2060],
  [-7690, -2760],
  [-6950, -2420],
  [-6300, -2030],
  [-5840, -1560],
  [-5600, -1230],
  [-5530, -1020],
  [-5400, -1310],
  [-5200, -1420],
  [-4710, -1380],
  [-4400, -1280],
  [-4230, -1000],
  [-4170, -928],
  [-3610, -540],
  [-3600, 460],
  [-3330, 462],
  [-3325, -355],
  [-3320, -315],
  [-3310, -140],
  [-3300, 475],
  [-3250, 475],
  [-3230, -120],
  [-3170, -140],
  [-3020, -140],
  [-3000, -385],
  [-2740, -395],
  [-2700, -405],
  [-2540, -395],
  [-2320, -434],
  [-2140, -555],
  [-2040, -675],
  [-690, -680],
  [-600, -640],
  [-545, -438],
  [-480, -382],
  [-420, -385],
  [-350, -436],
  [-345, 100],
  [-338, 140],
  [-302, 181],
  [-260, 160],
  [-221, 131],
  [-216, 72],
  [-185, 58],
  [-163, 107],
  [-145, 139],
  [-136, 157],
  [-126, 159],
  [-116, 157],
  [-103, 151],
  [-89, 146],
  [-75, 144],
  [-52, 139],
  [-33, 137],
  [-14, 138],
  [7, 136],
  [29, 137],
  [53, 141],
  [69, 142],
  [85, 146],
  [106, 153],
  [120, 161],
  [135, 166],
  [146, 164],
  [161, 158],
  [226, 160],
  [265, 117],
  [319, 160],
  [409, 168],
  [418, 85],
  [548, 77],
  [641, 104],
  [990, 84],
  [1158, 103],
  [1171, -148],
  [1190, -148],
  [1195, -251],
  [1211, -305],
  [1280, -141],
  [1480, -102],
  [1730, -130],
  [1910, -50],
  [2130, -137],
  [2470, -23],
  [2740, 52],
  [3090, 301],
  [3540, 420],
  [5500, 1630],
  [8300, 2390],
  [11000, 3100],
  [13500, 5800],
  [17500, 6500],
  [20300, 10400],
  [22200, 16800],
  [24500, 19500],
  [27000, 20700],
  [40000, 49000],
  [60000, 80000],
];

export function shoreAt(z: number) {
  let a = COAST[0]!;
  for (const b of COAST) {
    if (z < b[0]) return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0] || 1);
    a = b;
  }
  return a[1];
}

// Burnham Harbor lies between the stadium and Northerly Island.
export const HARBOR = [
  [-225, -401, -213],
  [-145, -442, -157],
  [-64, -449, -141],
  [90, -445, -136],
  [321, -421, -165],
  [509, -395, -130],
  [650, -363, -167],
  [831, -277, -142],
  [978, -226, -161],
  [1158, -188, -148],
  [1200, -236, -133],
] as const;

export function inLake(x: number, z: number) {
  if (x > shoreAt(z)) return true;
  if (z < HARBOR[0][0]) return false;
  for (let i = 1; i < HARBOR.length; i++) {
    const a = HARBOR[i - 1]!,
      b = HARBOR[i]!;
    if (z > b[0]) continue;
    const t = (z - a[0]) / (b[0] - a[0]);
    return x > a[1] + t * (b[1] - a[1]) && x < a[2] + t * (b[2] - a[2]);
  }
  return false;
}

// Inscribed safe rectangle for approach guidance. The public sand extends
// to the two breakwaters beyond it. Scoring and the ground mesh share this curve.
export const BEACH = { x0: 34, x1: 127, z0: -77, z1: 77 };
export function dunesAt(z: number) {
  const end = Math.max(0, (Math.abs(z) - 65) / 70);
  return (
    23 +
    2.6 * Math.sin(z * 0.08) +
    1.8 * Math.sin(z * 0.16) +
    3 * Math.cos(z * 0.029) +
    131 * end * end * end
  );
}
export function onSand(x: number, z: number) {
  return x >= dunesAt(z) && x <= shoreAt(z);
}
export const GRANT_PARK = { x0: -1110, x1: -745, z0: -2070, z1: -694 };
export const CAMPUS = { x0: -920, x1: -650, z0: -592, z1: -411 };
export const OPEN_GROUND = [
  GRANT_PARK,
  CAMPUS,
  { x0: -730, x1: -690, z0: -2025, z1: -710 },
  { x0: -86, x1: 62, z0: 483, z1: 1132 },
  { x0: -367, x1: 30, z0: -303, z1: -253 },
  { x0: -234, x1: 431, z0: -3590, z1: -3331 },
];

// Straight stretches for animated traffic, shared by the lights. [x,z,x,z]
export const DRIVE = [-742, -2110, -756, -752] as const;
