import React, { useState, useEffect } from 'react';
import HeroSection from './components/HeroSection';
import SecondSection from './components/SecondSection';
import HowToWinSection from './components/HowToWinSection';
import LootSection from './components/LootSection';
import SponsorsSection from './components/SponsorsSection';
import Footer from './components/Footer';
import RegisterPage from './components/RegisterPage';

function App() {
  const [isRegisterPage, setIsRegisterPage] = useState(
    window.location.hash === '#register'
  );

  useEffect(() => {
    const handleHashChange = () => {
      setIsRegisterPage(window.location.hash === '#register');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (isRegisterPage) {
    return <RegisterPage onBack={() => { window.location.hash = ''; }} />;
  }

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
