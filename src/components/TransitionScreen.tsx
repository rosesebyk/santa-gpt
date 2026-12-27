import type { HeroId } from '../data/storyData';

interface TransitionScreenProps {
  hero: HeroId;
  level: 1 | 2;
}

export function TransitionScreen({ hero, level }: TransitionScreenProps) {
  const heroName = hero === 'thoran' ? 'Thoran' : 'Irumbu Man';
  const isLab = level === 1;

  return (
    <section
      id="screen-transition"
      className="min-h-screen w-full bg-dark-surface-container-lowest flex flex-col items-center justify-center text-center px-gutter-lg animate-screen-in"
    >
      <span className="text-label-sm text-dark-primary tracking-widest uppercase mb-gutter-sm">
        {isLab ? 'LEVEL 1 • METRIC LAB' : 'LEVEL 2 • CHRISTMAS CITY'}
      </span>
      <h2 className="font-headline text-display-lg-mobile md:text-display-lg text-dark-on-surface tracking-wide mb-gutter-sm">
        {isLab ? 'INFILTRATION BEGINS' : 'THE FINAL BATTLE'}
      </h2>
      <p className="text-body-md text-dark-on-surface-variant">
        {isLab
          ? `Deploying ${heroName} into the Metric Lab...`
          : `Deploying ${heroName} into Christmas City...`}
      </p>
    </section>
  );
}
