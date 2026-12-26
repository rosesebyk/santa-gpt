import { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { COMIC_PAGES } from '../data/storyData';
import { audioFx } from '../game/audioFx';
import { ResilientImage } from './ResilientImage';

interface ComicReaderScreenProps {
  initialPage: number;
  onComplete: () => void;
}

export function ComicReaderScreen({ initialPage, onComplete }: ComicReaderScreenProps) {
  const [currentPage, setCurrentPage] = useState(
    Math.max(0, Math.min(COMIC_PAGES.length - 1, initialPage))
  );

  const page = COMIC_PAGES[currentPage];
  const isFirstPage = currentPage === 0;
  const isLastPage = currentPage === COMIC_PAGES.length - 1;

  const goToPage = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(COMIC_PAGES.length - 1, idx));
    setCurrentPage(clamped);
    audioFx.play('page_turn');
  }, []);

  const handleNext = useCallback(() => {
    if (isLastPage) {
      onComplete();
    } else {
      goToPage(currentPage + 1);
    }
  }, [currentPage, goToPage, isLastPage, onComplete]);

  const handleBack = useCallback(() => {
    if (!isFirstPage) {
      goToPage(currentPage - 1);
    }
  }, [currentPage, goToPage, isFirstPage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBack, handleNext]);

  // Preload adjacent comic page for instant crisp page turns
  useEffect(() => {
    const next = COMIC_PAGES[currentPage + 1];
    if (next) {
      const img = new Image();
      img.src = next.src;
    }
  }, [currentPage]);

  return (
    <section
      id="screen-comic"
      className="relative h-screen w-full bg-dark-surface-container-lowest overflow-hidden flex items-center justify-center px-14 sm:px-24 py-3 md:py-4 animate-screen-in"
    >
      {/* Centered portrait comic page resized cleanly to fit the viewport with zero cropping */}
      <div
        key={page.index}
        className="relative flex items-center justify-center h-full max-h-full max-w-full rounded-lg overflow-hidden border-2 border-dark-outline-variant shadow-2xl bg-white animate-screen-in"
      >
        <ResilientImage
          src={page.src}
          alt={page.alt}
          fallbackTitle={page.caption}
          className="block h-full w-auto max-h-[calc(100vh-2rem)] max-w-[calc(100vw-8.5rem)] sm:max-w-[calc(100vw-13rem)] object-contain select-none"
        />
      </div>

      {/* Left floating Back control */}
      <button
        id="btn-comic-back"
        type="button"
        disabled={isFirstPage}
        onClick={handleBack}
        aria-label="Previous page"
        className="fixed left-2 sm:left-5 top-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-3 rounded-full bg-dark-surface-container/90 hover:bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:border-dark-primary shadow-2xl backdrop-blur-sm transition-all duration-state-change disabled:opacity-0 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary"
      >
        <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        <span className="hidden md:inline text-label-lg uppercase">Back</span>
      </button>

      {/* Right floating Next / Continue control */}
      <button
        id="btn-comic-next"
        type="button"
        onClick={handleNext}
        aria-label={isLastPage ? 'Continue to hero selection' : 'Next page'}
        className="fixed right-2 sm:right-5 top-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-3 rounded-full bg-dark-primary hover:brightness-110 text-dark-on-primary shadow-2xl backdrop-blur-sm transition-transform duration-state-change hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary"
      >
        <span className="hidden md:inline text-label-lg uppercase">
          {isLastPage ? 'Continue' : 'Next'}
        </span>
        <ArrowRight className="w-5 h-5" aria-hidden="true" />
      </button>
    </section>
  );
}
