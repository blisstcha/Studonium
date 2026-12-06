import { getPlanet, planetImageUrl } from '../planets/planets.catalog';

// Los cambios dependen del porcentaje estudiado, por lo que sirven para cualquier duración.
export function getFocusPlanetStage(progress: number): 0 | 1 | 2 {
  return progress >= 70 ? 2 : progress >= 30 ? 1 : 0;
}

export default function FocusPlanet({ stage, planetId }: { stage: 0 | 1 | 2; planetId: string }) {
  const planet = getPlanet(planetId);
  return (
    <div className="studonium-focus-planet" role="img" aria-label={`${planet.name}: ${planet.stages[stage].description}`} data-stage={stage + 1} data-planet-id={planet.id}>
      {planet.stages.map((phase, index) => (
        <img key={phase.image} src={planetImageUrl(phase.image)} alt="" aria-hidden="true" draggable={false}
          width={1024} height={1024} decoding="async" className={index === stage ? 'is-visible' : ''} />
      ))}
    </div>
  );
}
