import { SiGooglemaps } from 'react-icons/si';
import { FiArrowUpRight } from 'react-icons/fi';

const mapsUrl = 'https://maps.app.goo.gl/5cNzZQKMKThawLUs8';

export default function VenueSection() {
  return (
    <section id="venue" aria-labelledby="venue-title" className="venue-section">
      <div className="venue-container">
        <div className="venue-photos" aria-label="Photos of the IIIT Delhi venue">
          <div className="venue-photo venue-photo-main">
            <img
              src="/assets/venue/iiit-delhi-auditorium.webp"
              alt="Auditorium at IIIT Delhi, with rows of red seats and a presentation stage"
              width="1440"
              height="1080"
              loading="lazy"
              decoding="async"
            />
          </div>
          <div className="venue-photo venue-photo-secondary">
            <img
              src="/assets/venue/iiit-delhi-lecture-hall.webp"
              alt="Lecture hall at IIIT Delhi, with tiered rows of blue seats"
              width="554"
              height="554"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>

        <div className="venue-copy">
          <span className="venue-eyebrow">the place to make it happen</span>
          <h2 id="venue-title" className="venue-title">THE VENUE.</h2>
          <p className="venue-name">IIIT Delhi</p>
          <address className="venue-address">
            Okhla Industrial Estate, Phase III, near Govind Puri Metro Station, Shyam Nagar, Okhla Industrial Estate, New Delhi, Delhi 110020
          </address>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open IIIT Delhi in Google Maps (opens in a new tab)"
            className="venue-map-link"
          >
            <SiGooglemaps aria-hidden="true" className="text-lg" />
            Open in Google Maps
            <FiArrowUpRight aria-hidden="true" className="text-lg" />
          </a>
        </div>
      </div>
    </section>
  );
}
