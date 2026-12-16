import React, { useState, useEffect } from 'react';
import WaterPreloader from './components/WaterPreloader';
import HeroSection from './components/HeroSection';
import SecondSection from './components/SecondSection';
import HowToWinSection from './components/HowToWinSection';
import LootSection from './components/LootSection';
import SponsorsSection from './components/SponsorsSection';
import Footer from './components/Footer';
import RegisterPage from './components/RegisterPage';
import AccountPage from './components/AccountPage';
import FaqSection from './components/FaqSection';

function App() {
  const [route, setRoute] = useState(window.location.hash);
  const [transitioning, setTransitioning] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash);
      window.setTimeout(() => setTransitioning(false), 260);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const start = () => setTransitioning(true);
    window.addEventListener('axolotl:route-transition', start);
    return () => window.removeEventListener('axolotl:route-transition', start);
  }, []);

  const backHome = () => { window.location.hash = ''; };
  const page = route === '#register' ? <RegisterPage onBack={backHome} /> : route === '#sign-in' ? <AccountPage onBack={backHome} /> : route === '#forgot-password' ? <AccountPage mode="forgot" onBack={backHome} /> : route === '#projects' ? <AccountPage mode="projects" onBack={backHome} /> : <main className="w-full min-h-screen bg-black"><HeroSection /><SecondSection /><HowToWinSection /><LootSection /><SponsorsSection /><FaqSection /><Footer /></main>;

  return <>{page}<div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-[100] bg-[#07090e] transition-all duration-300 ${transitioning ? 'scale-100 opacity-80' : 'scale-110 opacity-0'}`} />{loading && <WaterPreloader onComplete={() => setLoading(false)} />}</>;
}

export default App;
