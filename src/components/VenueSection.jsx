import { SiGooglemaps } from 'react-icons/si';
import { FiArrowUpRight } from 'react-icons/fi';

const mapsUrl = 'https://maps.app.goo.gl/5cNzZQKMKThawLUs8';

export default function VenueSection() {
  return (
    <section id="venue" aria-labelledby="venue-title" className="border-t border-[#07090e]/10 bg-[#F9F7EB] py-24 sm:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 sm:px-10 lg:grid-cols-[.85fr_1.15fr] lg:gap-20">
        <div className="max-w-xl lg:order-2 lg:justify-self-end lg:text-right">
          <span className="inline-flex rounded-full bg-[#07090e] px-4 py-1.5 text-xs font-medium tracking-wide text-[#F9F7EB]">the place to make it happen</span>
          <h2 id="venue-title" className="mt-7 font-malevice text-[clamp(3.2rem,7vw,6rem)] font-black leading-[.88] text-[#07090e]">
            THE<br />VENUE.
          </h2>
          <p className="mt-7 font-malevice text-2xl leading-tight text-[#07090e] sm:text-3xl">IIIT Delhi</p>
          <address className="mt-3 max-w-md not-italic text-base leading-relaxed text-[#07090e]/65 sm:text-lg lg:ml-auto">
            Okhla Industrial Estate, Phase III, near Govind Puri Metro Station, Shyam Nagar, Okhla Industrial Estate, New Delhi, Delhi 110020
          </address>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open IIIT Delhi in Google Maps (opens in a new tab)"
            className="mt-8 inline-flex min-h-[3.25rem] items-center justify-center gap-3 rounded-full border-2 border-[#07090e] bg-[#07090e] px-7 py-3 text-sm font-bold leading-none text-[#F9F7EB] transition-colors duration-200 hover:bg-transparent hover:text-[#07090e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#07090e] lg:ml-auto"
          >
            <SiGooglemaps aria-hidden="true" className="text-lg" />
            Open in Google Maps
            <FiArrowUpRight aria-hidden="true" className="text-lg" />
          </a>
        </div>

        <div className="grid min-w-0 grid-cols-[1.45fr_.8fr] items-end gap-3 sm:gap-5 lg:order-1" aria-label="Photos of the IIIT Delhi venue">
          <div className="aspect-[4/3] overflow-hidden rounded-[1.6rem] border-2 border-[#07090e] bg-[#ddd8cc] sm:rounded-[2.25rem]">
            <img
              src="/assets/venue/iiit-delhi-auditorium.webp"
              alt="Auditorium at IIIT Delhi, with rows of red seats and a presentation stage"
              width="1440"
              height="1080"
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="mb-4 aspect-[3/4] overflow-hidden rounded-[1.3rem] border-2 border-[#07090e] bg-[#ddd8cc] sm:mb-8 sm:rounded-[2rem]">
            <img
              src="/assets/venue/iiit-delhi-lecture-hall.webp"
              alt="Lecture hall at IIIT Delhi, with tiered rows of blue seats"
              width="554"
              height="554"
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
