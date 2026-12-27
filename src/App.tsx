/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { ComicReaderScreen } from './components/ComicReaderScreen';
import { GameScreen } from './components/GameScreen';
import { HeroSelectScreen } from './components/HeroSelectScreen';
import { MainMenuScreen } from './components/MainMenuScreen';
import { TransitionScreen } from './components/TransitionScreen';
import { COMIC_PAGES, type HeroId, type ScreenId } from './data/storyData';
import { audioFx } from './game/audioFx';

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('menu');
  const [comicInitialPage, setComicInitialPage] = useState(0);
  const [selectedHero, setSelectedHero] = useState<HeroId>('thoran');
  const [level, setLevel] = useState<1 | 2>(1);
  const transitionTimerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const launchTransitionToGame = () => {
    setScreen('transition');
    window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => {
      setScreen('game');
    }, 1250);
  };

  const handleStart = () => {
    audioFx.init();
    setLevel(1);
    setComicInitialPage(0);
    setScreen('comic');
  };

  const handleComicComplete = () => {
    setScreen('select');
  };

  const handleRevisitComic = () => {
    setComicInitialPage(COMIC_PAGES.length - 1);
    setScreen('comic');
  };

  const handleConfirmHero = () => {
    audioFx.init();
    launchTransitionToGame();
  };

  const handleNextLevel = () => {
    audioFx.init();
    setLevel(2);
    launchTransitionToGame();
  };

  const handleSwitchHero = () => {
    setScreen('select');
  };

  return (
    <div className="min-h-screen w-full bg-dark-surface-container-lowest text-dark-on-surface font-body">
      {screen === 'menu' && <MainMenuScreen onStart={handleStart} />}
      {screen === 'comic' && (
        <ComicReaderScreen
          initialPage={comicInitialPage}
          onComplete={handleComicComplete}
        />
      )}
      {screen === 'select' && (
        <HeroSelectScreen
          selectedHero={selectedHero}
          selectedLevel={level}
          onSelectHero={setSelectedHero}
          onSelectLevel={setLevel}
          onRevisitComic={handleRevisitComic}
          onConfirmHero={handleConfirmHero}
        />
      )}
      {screen === 'transition' && <TransitionScreen hero={selectedHero} level={level} />}
      {screen === 'game' && (
        <GameScreen
          hero={selectedHero}
          level={level}
          onNextLevel={handleNextLevel}
          onSwitchHero={handleSwitchHero}
        />
      )}
    </div>
  );
}
