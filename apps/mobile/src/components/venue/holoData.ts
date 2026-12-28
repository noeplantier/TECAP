import type { VenueCategory } from '@tecap/supabase-types';
import { cityName } from '../../lib/figures';
import { categoryLabel } from '../../lib/pro';
import { venuePhotoUrl } from '../../services';
import type { HoloVenue } from './HoloCard';

/** What a holographic card shows, from a venue's own published sheet. Nothing is filled in. */
export function holoVenue(venue: {
  name: string;
  category: VenueCategory | null;
  vibe: string | null;
  city_slug: string;
  photo_paths: string[];
  logo_path: string | null;
}): HoloVenue {
  return {
    name: venue.name,
    category: categoryLabel(venue.category) ?? '',
    vibe: venue.vibe ?? '',
    city: cityName(venue.city_slug),
    photoUrl: venue.photo_paths[0] ? venuePhotoUrl(venue.photo_paths[0]) : undefined,
    logoUrl: venue.logo_path ? venuePhotoUrl(venue.logo_path) : undefined,
  };
}
