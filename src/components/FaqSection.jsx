import { useState } from 'react';

const questions = [
  ['Who can participate?', 'Anyone ready to make a game can join. Solo builders and teams are welcome.'],
  ['What should I bring?', 'Bring your laptop, charger, and the tools you like to create with.'],
  ['Can I submit a team project?', 'Yes. Sign in once project submissions open to create or join a team submission.'],
  ['How will projects be reviewed?', 'Judges review the playable build, presentation, documentation, and the impact of the idea.'],
];

export default function FaqSection() {
  const [open, setOpen] = useState(0);
  return <section id="faq" className="bg-[#F9F7EB] px-6 py-24 text-[#07090e] sm:px-10 sm:py-32"><div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[.7fr_1.3fr]"><div><span className="text-xs font-bold uppercase tracking-[.2em] text-[#07090e]/55">Need to know</span><h2 className="mt-4 font-malevice text-5xl font-black leading-[.86] sm:text-7xl">FAQ.</h2></div><div className="divide-y divide-[#07090e]/15 border-y border-[#07090e]/15">{questions.map(([question, answer], index) => <button key={question} type="button" onClick={() => setOpen(open === index ? -1 : index)} className="w-full py-6 text-left"><span className="flex items-center justify-between gap-4 font-space text-lg font-semibold">{question}<span className="text-2xl">{open === index ? '−' : '+'}</span></span>{open === index && <p className="mt-3 max-w-2xl leading-relaxed text-[#07090e]/65">{answer}</p>}</button>)}</div></div></section>;
}
