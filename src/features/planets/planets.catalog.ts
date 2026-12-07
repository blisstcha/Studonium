import gardenSeed from '../../assets/planets/garden-seed.webp';
import gardenGrowing from '../../assets/planets/garden-growing.webp';
import gardenFinal from '../../assets/planets/garden-final.webp';
import neonSeed from '../../assets/planets/neon-seed.webp';
import neonGrowing from '../../assets/planets/neon-growing.webp';
import neonFinal from '../../assets/planets/neon-final.webp';
import candySeed from '../../assets/planets/candy-seed.webp';
import candyGrowing from '../../assets/planets/candy-growing.webp';
import candyFinal from '../../assets/planets/candy-final.webp';

// Vite fingerprints these small images and applies the configured deployment base.
// Logical keys stay stable while every UI uses the same optimized source.
const PLANET_IMAGES: Record<string, string> = {
  'focus/planet-seed.png': gardenSeed,
  'focus/planet-growing.png': gardenGrowing,
  'focus/planet-bloom.png': gardenFinal,
  'planets/fantasy-seed.png': neonSeed,
  'planets/fantasy-growing.png': neonGrowing,
  'planets/fantasy-final-clean.webp': neonFinal,
  'planets/candy-seed.png': candySeed,
  'planets/candy-growing.png': candyGrowing,
  'planets/candy-final.png': candyFinal,
};

export interface PlanetStage { image: string; label: string; description: string }
export interface StudyPlanet {
  id: string;
  name: string;
  description: string;
  price: number;
  tone: 'forest' | 'fantasy' | 'candy';
  stages: readonly [PlanetStage, PlanetStage, PlanetStage];
}

export const DEFAULT_PLANET_ID = 'jardin-sereno';

export const STUDY_PLANETS: readonly StudyPlanet[] = [
  {
    id: DEFAULT_PLANET_ID, name: 'Jardín sereno', price: 0, tone: 'forest',
    description: 'Un pequeño brote que se convierte en un mundo lleno de vida.',
    stages: [
      { image: 'focus/planet-seed.png', label: 'Un pequeño comienzo', description: 'Un pequeño planeta morado con un brote verde.' },
      { image: 'focus/planet-growing.png', label: 'Tu planeta está creciendo', description: 'Un planeta con un árbol joven, flores y una cascada.' },
      { image: 'focus/planet-bloom.png', label: 'Tu planeta ha florecido', description: 'Un planeta lleno de vida, con un gran árbol y una cascada.' },
    ],
  },
  {
    id: 'portal-neon', name: 'Portal de neón', price: 3000, tone: 'fantasy',
    description: 'Setas luminosas, cascadas de luz y un portal a otro universo.',
    stages: [
      { image: 'planets/fantasy-seed.png', label: 'Una chispa de magia', description: 'Un pequeño mundo morado con una seta rosa luminosa y césped turquesa.' },
      { image: 'planets/fantasy-growing.png', label: 'Un mundo luminoso', description: 'Un árbol de setas resplandeciente crece junto a un sendero rosa y un arroyo de luz.' },
      { image: 'planets/fantasy-final-clean.webp', label: 'Tu portal se ha abierto', description: 'Un gran mundo fantástico con un portal brillante, un árbol mágico y una cascada de neón.' },
    ],
  },
  {
    id: 'orbita-dulce', name: 'Órbita dulce', price: 3000, tone: 'candy',
    description: 'Un mundo de galleta, nubes de azúcar y ríos de caramelo.',
    stages: [
      { image: 'planets/candy-seed.png', label: 'Una dulce idea', description: 'Un pequeño planeta de galleta con glaseado rosa y un osito de gominola.' },
      { image: 'planets/candy-growing.png', label: 'Tu mundo toma sabor', description: 'Un planeta con piruletas, nubes de azúcar, gominolas y un pequeño río de caramelo.' },
      { image: 'planets/candy-final.png', label: 'Tu universo de dulces', description: 'Un gran planeta de dulces con nata, fresas, piruletas y una cascada de caramelo.' },
    ],
  },
];

export function findPlanet(id: string | null | undefined): StudyPlanet | undefined {
  return STUDY_PLANETS.find((planet) => planet.id === id);
}

export function getPlanet(id: string | null | undefined): StudyPlanet {
  return findPlanet(id) ?? STUDY_PLANETS[0];
}

export function planetImageUrl(image: string): string {
  return PLANET_IMAGES[image] ?? gardenSeed;
}

