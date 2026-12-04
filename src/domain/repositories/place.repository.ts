import { Place, PlaceExternalId, VideoContent } from '../entities/place.entity';

export interface CreatePlaceData {
  destinationId?: string | null;
  canonicalKey: string;
  name: string;
  normalizedName: string;
  category: string;
  description?: string | null;
  shortSummary?: string | null;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  primaryImage?: string | null;
  images?: string[];
  legacySpotId?: number | null;
}

export interface UpdatePlaceData {
  destinationId?: string | null;
  description?: string | null;
  shortSummary?: string | null;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  primaryImage?: string | null;
  images?: string[];
  legacySpotId?: number | null;
}

export interface UpsertExternalRefData {
  placeId: string;
  provider: string;
  externalId: string;
  rawPayload?: any;
}

export interface IPlaceRepository {
  findById(id: string): Promise<Place | null>;
  findByLegacySpotId(spotId: number): Promise<Place | null>;
  findByCanonicalKey(canonicalKey: string): Promise<Place | null>;
  findByExternalRef(provider: string, externalId: string): Promise<Place | null>;
  findByNormalizedName(normalizedName: string): Promise<Place[]>;
  findByDestinationId(destinationId: string): Promise<Place[]>;
  searchPlaces(params: {
    query?: string;
    destinationId?: string;
    category?: string;
    limit?: number;
  }): Promise<Place[]>;
  create(data: CreatePlaceData): Promise<Place>;
  update(id: string, data: UpdatePlaceData): Promise<Place>;
  upsertExternalRef(data: UpsertExternalRefData): Promise<PlaceExternalId>;
  findVideosByPlaceId(placeId: string): Promise<VideoContent[]>;
  findRoutesUsingPlace(placeId: string): Promise<
    Array<{
      id: number;
      title: string;
      coverImage: string | null;
      distance: string | null;
      duration: string | null;
      placesCount: number;
    }>
  >;
  recomputeRouteUsageCount(placeId: string): Promise<number>;
}
