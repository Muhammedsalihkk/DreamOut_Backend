export type VideoPlatform = 'instagram_reel' | 'youtube_short' | 'youtube_video';

export interface PlaceExternalId {
  id: string;
  placeId: string;
  provider: string;
  externalId: string;
  rawPayload?: any;
  createdAt: Date;
}

export interface VideoContent {
  id: string;
  placeId: string;
  platform: VideoPlatform | string;
  externalVideoId: string | null;
  title: string | null;
  creatorHandle: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  publishedAt: Date | null;
  aiSummary: string | null;
  metadata?: any;
  createdAt: Date;
  updatedAt: Date;
}

export interface Place {
  id: string;
  destinationId: string | null;
  canonicalKey: string;
  name: string;
  normalizedName: string;
  category: string;
  description: string | null;
  shortSummary: string | null;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  primaryImage: string | null;
  images: string[];
  legacySpotId: number | null;
  routeUsageCount: number;
  saveCount: number;
  createdAt: Date;
  updatedAt: Date;
  externalRefs?: PlaceExternalId[];
  videoContents?: VideoContent[];
  destination?: {
    id: string;
    name: string;
    slug: string;
    state?: string | null;
    country?: string | null;
  } | null;
}
