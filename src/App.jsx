import React from 'react';
import HeroSection from './components/HeroSection';
import SecondSection from './components/SecondSection';
import HowToWinSection from './components/HowToWinSection';
import LootSection from './components/LootSection';
import SponsorsSection from './components/SponsorsSection';
import Footer from './components/Footer';

function App() {
  return (
    <main className="w-full min-h-screen bg-black">
      <HeroSection />
      <SecondSection />
      <HowToWinSection />
      <LootSection />
      <SponsorsSection />
      <Footer />
    </main>
  );
}

export default App;
