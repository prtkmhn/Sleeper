import type { Stage, StageWorld } from '../../core/stage';

type Rock = [x: number, z: number, radius: number, rise?: number];
type Kelp = [x: number, z: number, height: number, layer: 'near' | 'middle' | 'far'];
type Coral = [x: number, z: number, size: number, form: 'branch' | 'brain' | 'fan', color: string];

export interface Environment {
  world: StageWorld;
  prop: string;
  floor?: [offset: number, amplitude: number, dark: string, sand: string];
  rocks?: Rock[];
  kelp?: Kelp[];
  kelpColors?: [base: string, tip: string];
  coral?: Coral[];
  sponges?: Rock[];
  reefWall?: boolean;
  surface?: 'moon' | 'overhead' | 'sunrise' | 'swell' | 'calm' | 'wind' | 'rain';
}

// X frames the swim lane, Z layers silhouettes behind the cast and puts larger
// shapes at the edge of the foreground. Heights are relative to the stage band.
const layouts: Record<string, Environment> = {
  sleep: {
    world: 'abyss', prop: 'soft sediment floor far below',
    floor: [-23, 0.75, '#192038', '#333951'],
    sponges: [[-17, 12, 2.2], [19, 16, 2.6], [-28, -23, 3.5]],
  },
  lullaby: { world: 'abyss', prop: 'a moon glow far above', surface: 'moon' },
  hibernation: {
    world: 'abyss', prop: 'dark seafloor with pale sediment ripples',
    floor: [-18, 0.25, '#090c1b', '#292b40'],
  },
  odyssey: { world: 'abyss', prop: 'no floor, vast void' },
  study: {
    world: 'kelp', prop: 'tall kelp stalks',
    floor: [-13, 1.2, '#384133', '#73764e'],
    rocks: [[-13, 19, 4], [13, 15, 4.6], [-22, -17, 6], [23, -36, 8], [-39, -57, 9]],
    kelp: [[-13, 19, 27, 'near'], [13, 15, 29, 'near'], [-16, -2, 30, 'middle'],
      [20, -16, 34, 'middle'], [-28, -35, 38, 'far'], [29, -52, 43, 'far'], [-41, -58, 40, 'far']],
    kelpColors: ['#4a4a12', '#c9a02c'],
  },
  relax: {
    world: 'kelp', prop: 'kelp canopy at the surface',
    floor: [-18, 0.38, '#5e5a72', '#b8a18d'],
    rocks: [[-18, 11, 2.6], [23, -6, 3], [-33, -42, 4.9]],
    kelp: [[-14, 14, 38, 'near'], [15, 14, 37, 'near'],
      [-21, -11, 41, 'middle'], [24, -15, 39, 'middle'], [-31, -37, 45, 'far'], [31, -49, 46, 'far']],
    kelpColors: ['#4b3a22', '#a97f45'],
  },
  rain: {
    world: 'kelp', prop: 'rocks on the floor', surface: 'rain',
    floor: [-11, 0.9, '#263733', '#59675b'],
    rocks: [[-13, 12, 5.6], [14, 15, 4.8], [-9, -8, 3.1], [12, -14, 3.8], [-29, -36, 9], [30, -42, 10]],
    kelp: [[-15, 12, 22, 'near'], [16, 15, 23, 'near'],
      [-20, -14, 27, 'middle'], [24, -31, 32, 'far'], [-29, -36, 28, 'far']],
    kelpColors: ['#2f3d1c', '#7f8c3c'],
  },
  nature: {
    world: 'kelp', prop: 'surface visible with wind ripples', surface: 'wind',
    floor: [-20, 0.7, '#38645a', '#83987a'],
    rocks: [[-19, 14, 5], [20, 11, 4], [28, -28, 7]],
    kelp: [[-15, 15, 30, 'near'], [15, 11, 37, 'near'],
      [23, -5, 40, 'middle'], [-25, -22, 38, 'middle'], [35, -39, 42, 'far'], [-33, -52, 43, 'far']],
    kelpColors: ['#3a5414', '#a3b73a'],
  },
  focus: {
    world: 'lagoon', prop: 'white sand',
    floor: [-10, 0.33, '#aab7ae', '#fff3db'],
    rocks: [[-8.8, 12, 3.7], [14, 4, 3.1], [-23, -30, 5.3]],
    coral: [[-8.8, 12, 4.5, 'branch', '#ea845f'], [14, 4, 3.05, 'brain', '#e4b967'],
      [-23, -30, 4.1, 'fan', '#b16d84']],
  },
  deeperfocus: {
    world: 'lagoon', prop: 'a deep reef wall dropping away',
    reefWall: true,
    coral: [[-9.5, 15, 3.6, 'branch', '#8d81c5'], [-13.7, 3, 4.1, 'brain', '#65c1a9'],
      [-19.5, -13, 4.8, 'fan', '#876fac'], [-22, -26, 4.4, 'branch', '#699eb5']],
  },
  uplift: {
    world: 'lagoon', prop: 'shallow bright reef top',
    floor: [-11, 0.75, '#aeb398', '#f4dba5'],
    rocks: [[-10.5, 15, 5, 1.1], [11.6, 9, 5.5, 1.15], [-18, -10, 6.2, 0.75], [24, -26, 8, 0.7]],
    coral: [[-10.5, 15, 5.4, 'branch', '#fa9661'], [11.6, 9, 5.3, 'fan', '#ff8cba'],
      [-18, -10, 4.6, 'brain', '#f1bb63'], [24, -26, 4.5, 'branch', '#ed8985']],
  },
  recovery: {
    world: 'lagoon', prop: 'sand flat',
    floor: [-8, 0.12, '#bba39e', '#ffe1c9'],
    rocks: [[-14, 11, 2.5, 0.45], [15, 4, 3, 0.42], [26, -34, 5.2, 0.48]],
  },
  move: { world: 'coral', prop: 'the surface overhead, sky through it', surface: 'overhead', floor: [-17, .51, '#386379', '#b8cfcb'] },
  wake: { world: 'coral', prop: 'sunrise in the sky through the surface', surface: 'sunrise', floor: [-16, .49, '#4e696e', '#e4bd98'] },
  ocean: { world: 'coral', prop: 'big rolling swells on the surface', surface: 'swell', floor: [-22, .86, '#163047', '#486078'] },
  skipping: { world: 'coral', prop: 'calm bright surface overhead', surface: 'calm', floor: [-10, .29, '#739794', '#f4e6b7'] },
};

export function environmentFor(stage: Stage): Environment | undefined {
  const layout = layouts[stage.id];
  if (layout?.world === stage.world && stage.look.props.includes(layout.prop)) return layout;
}
