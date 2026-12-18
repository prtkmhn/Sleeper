// Types for the Deep Garden WebGPU engine (built from ./engine/*.js by scripts/vite-plugin-garden.ts).
declare module 'virtual:garden-engine' {
  export interface GardenSceneInput {
    place?: number; depth?: number; night?: number; glow?: number; tint?: number[]; tintAmt?: number;
    rain?: number; tempo?: number; species?: string[]; seed?: number;
  }
  export interface GardenHost {
    scene?: GardenSceneInput;
    /** Quality level 0 (best) .. 3; null picks from the device. */
    level?: number | null;
    progress?: (message: string, fraction: number) => void;
    onLost?: (message: string) => void;
  }
  export interface Garden {
    setScene(s: GardenSceneInput): void;
    /** breath 0..1 and a beat pulse 0..1 from the music, every frame. */
    setLevel(breath: number, beat: number): void;
    /** Stir the water at a screen point (-1..1) with strength s. */
    stir(nx: number, ny: number, s: number): void;
    start(): void;
    stop(): void;
    readonly level: number;
    readonly animals: string[];
    inspect(kind: string, yaw?: number): void;
    destroy(): void;
  }
  export default function createGarden(canvas: HTMLCanvasElement, host: GardenHost): Promise<Garden>;
}
