import {
  Destination,
  DestinationSearchHistoryItem,
  DiscoveryJob,
} from '../entities/destination.entity';

export interface CreateDestinationData {
  name: string;
  slug: string;
  normalizedName: string;
  country?: string | null;
  state?: string | null;
  overview?: string | null;
  coverImage?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  discoveryStatus?: string;
}

export interface IDestinationRepository {
  findBySlugOrId(slugOrId: string): Promise<Destination | null>;
  findByNormalizedName(normalizedName: string): Promise<Destination | null>;
  searchDestinations(query: string, limit?: number): Promise<Destination[]>;
  findPopular(limit?: number): Promise<Destination[]>;
  createOrIncrementSearch(data: CreateDestinationData): Promise<Destination>;
  updateDiscoveryStatus(
    id: string,
    status: string,
    lastDiscoveredAt?: Date
  ): Promise<Destination>;
  recordSearchHistory(params: {
    userId?: number | null;
    destinationId?: string | null;
    query: string;
  }): Promise<DestinationSearchHistoryItem>;
  findRecentSearches(userId?: number | null, limit?: number): Promise<DestinationSearchHistoryItem[]>;
  createDiscoveryJob(params: {
    destinationId: string;
    query: string;
    status: string;
    providerSummary?: any;
    errorMessage?: string | null;
  }): Promise<DiscoveryJob>;
}
