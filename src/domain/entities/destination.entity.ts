export interface Destination {
  id: string;
  name: string;
  slug: string;
  normalizedName: string;
  country: string | null;
  state: string | null;
  overview: string | null;
  coverImage: string | null;
  latitude: number | null;
  longitude: number | null;
  searchCount: number;
  discoveryStatus: string;
  lastDiscoveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  placesCount?: number;
}

export interface DiscoveryJob {
  id: string;
  destinationId: string;
  query: string;
  status: string;
  providerSummary: any;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DestinationSearchHistoryItem {
  id: string;
  userId: number | null;
  destinationId: string | null;
  query: string;
  createdAt: Date;
  destination?: Destination | null;
}
