import { Injectable } from '@nestjs/common';
import { INTERNAL_COORDINATE_SYSTEM } from '@trek/shared';
import {
  autocompletePlaces,
  getPlaceDetails,
  getPlaceDetailsExpanded,
  reverseGeocode,
  searchPlaces,
} from '../../../services/mapsService';
import type {
  MapAutocompleteInput,
  MapDetailsInput,
  MapProvider,
  MapReverseInput,
  MapSearchInput,
} from './map-provider';

/** Existing Google Places + OpenStreetMap behaviour behind the provider API. */
@Injectable()
export class GlobalMapProvider implements MapProvider {
  readonly id = 'global';
  readonly nativeCoordinateSystem = INTERNAL_COORDINATE_SYSTEM;

  search(input: MapSearchInput) {
    return searchPlaces(input.userId, input.query, input.language, input.locationBias);
  }

  autocomplete(input: MapAutocompleteInput) {
    return autocompletePlaces(input.userId, input.input, input.language, input.locationBias);
  }

  details(input: MapDetailsInput) {
    return input.expanded
      ? getPlaceDetailsExpanded(input.userId, input.placeId, input.language, input.refresh)
      : getPlaceDetails(input.userId, input.placeId, input.language);
  }

  reverse(input: MapReverseInput) {
    return reverseGeocode(String(input.point.lat), String(input.point.lng), input.language);
  }
}
