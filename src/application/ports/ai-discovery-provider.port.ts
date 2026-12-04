import { VideoPlatform } from '../../domain/entities/place.entity';

export interface ExternalProviderRefInput {
  provider: string;
  externalId: string;
  rawPayload?: any;
}

export interface ExternalPlaceCandidate {
  name: string;
  category?: string;
  description?: string | null;
  shortSummary?: string | null;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  primaryImage?: string | null;
  images?: string[];
  externalRef?: ExternalProviderRefInput;
}

export interface AiExtractedVideoInput {
  platform: VideoPlatform;
  externalVideoId?: string | null;
  title?: string | null;
  creatorHandle?: string | null;
  videoUrl: string;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  aiSummary?: string | null;
  metadata?: any;
}

export interface AiDiscoveryRequest {
  destinationName: string;
  destinationSlug: string;
  existingPlaceNames: string[];
}

export interface AiDiscoveryResponse {
  status: 'NOT_INTEGRATED' | 'COMPLETED' | 'FAILED';
  providerName: string;
  destinationOverview?: string | null;
  attractions: ExternalPlaceCandidate[];
  message?: string;
}

export interface AiVideoAnalysisRequest {
  placeId: string;
  placeName: string;
  destinationName?: string | null;
}

export interface AiVideoAnalysisResponse {
  status: 'NOT_INTEGRATED' | 'COMPLETED' | 'FAILED';
  providerName: string;
  videos: AiExtractedVideoInput[];
  message?: string;
}

/**
 * Provider-independent port for future AI + external discovery integrations
 * (OpenAI, Gemini, Google Places, Instagram/YouTube scrapers, etc.).
 * AI providers NEVER generate permanent DreamOut Place IDs.
 */
export interface IAiDiscoveryProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  discoverDestinationAttractions(request: AiDiscoveryRequest): Promise<AiDiscoveryResponse>;
  discoverPlaceVideos(request: AiVideoAnalysisRequest): Promise<AiVideoAnalysisResponse>;
}
