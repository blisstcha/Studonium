export const FOCUS_PLANET_STAGES = [
  { image: 'planet-seed.png', label: 'Un pequeño comienzo', description: 'Un pequeño planeta morado con un brote verde.' },
  { image: 'planet-growing.png', label: 'Tu planeta está creciendo', description: 'Un planeta con un árbol joven, flores y una cascada.' },
  { image: 'planet-bloom.png', label: 'Tu planeta ha florecido', description: 'Un planeta lleno de vida, con un gran árbol y una cascada.' },
] as const;

// Los cambios dependen del porcentaje estudiado, por lo que sirven para cualquier duración.
export function getFocusPlanetStage(progress: number): 0 | 1 | 2 {
  return progress >= 70 ? 2 : progress >= 30 ? 1 : 0;
}

export default function FocusPlanet({ stage }: { stage: 0 | 1 | 2 }) {
  return (
    <div className="studonium-focus-planet" role="img" aria-label={FOCUS_PLANET_STAGES[stage].description} data-stage={stage + 1}>
      {FOCUS_PLANET_STAGES.map((planet, index) => (
        <img key={planet.image} src={`${import.meta.env.BASE_URL}focus/${planet.image}`} alt="" aria-hidden="true" draggable={false}
          width={1024} height={1024} decoding="async" className={index === stage ? 'is-visible' : ''} />
      ))}
    </div>
  );
}
