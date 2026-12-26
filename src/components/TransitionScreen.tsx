import type { HeroId } from '../data/storyData';

interface TransitionScreenProps {
  hero: HeroId;
}

export function TransitionScreen({ hero }: TransitionScreenProps) {
  const heroName = hero === 'thoran' ? 'Thoran' : 'Irumbu Man';

  return (
    <section
      id="screen-transition"
      className="min-h-screen w-full bg-dark-surface-container-lowest flex flex-col items-center justify-center text-center px-gutter-lg animate-screen-in"
    >
      <span className="text-label-sm text-dark-primary tracking-widest uppercase mb-gutter-sm">
        CHAPTER I • CHRISTMAS CITY
      </span>
      <h2 className="font-headline text-display-lg-mobile md:text-display-lg text-dark-on-surface tracking-wide mb-gutter-sm">
        THE MISSION BEGINS
      </h2>
      <p className="text-body-md text-dark-on-surface-variant">
        Deploying {heroName} into Christmas City...
      </p>
    </section>
  );
}
