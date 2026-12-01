import { useState } from 'react';
import { Calendar, ArrowUpRight, Building2 } from 'lucide-react';
import { HallCatalogItem } from '../types/booking';
import { formatCurrency } from '../lib/format';

interface VenueCollectionProps {
  halls: HallCatalogItem[];
  onBookHall: (hall: HallCatalogItem) => void;
  onCheckAvailability: (hallName: string) => void;
}

function VenueImage({ src, alt, title }: { src: string; alt: string; title: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full bg-[#EAE6DF] flex flex-col items-center justify-center p-6 text-center">
        <Building2 className="w-8 h-8 text-[#78716C] mb-2" />
        <span className="font-display text-lg text-[#181816]">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
    />
  );
}

export function VenueCollection({ halls, onBookHall, onCheckAvailability }: VenueCollectionProps) {
  return (
    <section id="venues" className="py-16 lg:py-20 border-b border-[#E5E1D8]">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wider text-[#14532D] uppercase mb-2">
              Curated Pavilions
            </p>
            <h2 className="font-display text-3xl lg:text-4xl font-semibold text-[#181816] tracking-tight text-balance">
              Four architectural spaces built for multi-day celebrations
            </h2>
          </div>
          <p className="text-sm text-[#5C5852] max-w-md leading-relaxed">
            Every pavilion enforces exclusive single-event date locking, dedicated bridal suites,
            and transparent base tariff schedules with optional in-house culinary service.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10">
          {halls.map((hall) => (
            <article
              key={hall.id}
              className="group bg-white border border-[#E5E1D8] rounded-xl overflow-hidden flex flex-col transition-colors hover:border-[#C9C2B5]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#F3F1EC]">
                <VenueImage src={hall.imageUrl} alt={`${hall.name} banquet hall`} title={hall.name} />
              </div>

              <div className="p-6 lg:p-7 flex-1 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#5C5852] mb-2">
                    <span>{hall.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{hall.location}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Up to {hall.maxCapacity} Guests</span>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 mb-3">
                    <h3 className="font-display text-2xl font-semibold text-[#181816]">
                      {hall.name}
                    </h3>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-base font-semibold text-[#181816] tabular-nums">
                        {formatCurrency(hall.baseRent)}
                      </span>
                      <span className="block text-[11px] text-[#5C5852]">Base Hall Tariff</span>
                    </div>
                  </div>

                  <p className="text-sm text-[#5C5852] leading-relaxed mb-5">
                    {hall.description}
                  </p>

                  <div className="pt-4 border-t border-[#F0EDE6] grid grid-cols-2 gap-y-2 gap-x-4 text-xs text-[#44403C]">
                    <div className="tabular-nums">{hall.bridalSuites} Bridal Suites</div>
                    <div className="tabular-nums">{hall.parkingSpaces} Valet Parking Bays</div>
                    <div>{hall.airConditioned ? 'Climate Controlled AC' : 'Open-Air Ventilation'}</div>
                    <div>{hall.amenities[3] || 'Backup Power Ready'}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#E5E1D8]">
                  <button
                    type="button"
                    onClick={() => onCheckAvailability(hall.name)}
                    className="inline-flex items-center gap-2 text-sm font-medium text-[#181816] hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0 py-2 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Check Dates</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onBookHall(hall)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Book Pavilion</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
