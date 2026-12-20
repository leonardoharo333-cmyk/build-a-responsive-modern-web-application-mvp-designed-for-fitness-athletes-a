import Image from "next/image";
import { SCENES, sceneSrc, type SceneId } from "@/lib/imagery";
import type { PersonaId } from "@/lib/personas";

/**
 * Calm scene matched to the vibe and today's state. Decorative support only: the status is
 * always stated in text elsewhere. Hidden when printing; no motion (nothing to reduce).
 */
export function SceneBanner({ vibe, scene, compact = false, priority = false }: { vibe: PersonaId; scene: SceneId; compact?: boolean; priority?: boolean }) {
  const s = SCENES[scene];
  return (
    <figure className="overflow-hidden rounded-card border border-line bg-surface print:hidden" data-testid="scene-banner" data-scene={scene}>
      <div className={compact ? "relative aspect-[16/5] sm:aspect-[16/3.2]" : "relative aspect-[16/7] sm:aspect-[16/5]"}>
        <Image
          src={sceneSrc(vibe, scene)}
          alt={s.alt[vibe]}
          width={1600}
          height={500}
          priority={priority}
          sizes="(min-width: 1152px) 1152px, 100vw"
          className="h-full w-full object-cover object-[72%_50%]"
        />
      </div>
      {!compact && <figcaption className="border-t border-line px-(--card-pad) py-2 text-sm text-muted">{s.caption[vibe]}</figcaption>}
    </figure>
  );
}
