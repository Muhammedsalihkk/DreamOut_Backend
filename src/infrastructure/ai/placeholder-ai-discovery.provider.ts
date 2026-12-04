import {
  AiDiscoveryRequest,
  AiDiscoveryResponse,
  AiVideoAnalysisRequest,
  AiVideoAnalysisResponse,
  IAiDiscoveryProvider,
} from '../../application/ports/ai-discovery-provider.port';

/**
 * Foundation-only provider when no external AI/scraping integration is configured yet.
 * Never returns fabricated attractions, ratings, reviews, or video links.
 */
export class PlaceholderAiDiscoveryProvider implements IAiDiscoveryProvider {
  readonly providerName = 'unconfigured';

  isConfigured(): boolean {
    return false;
  }

  async discoverDestinationAttractions(
    request: AiDiscoveryRequest
  ): Promise<AiDiscoveryResponse> {
    return {
      status: 'NOT_INTEGRATED',
      providerName: this.providerName,
      destinationOverview: null,
      attractions: [],
      message: `AI discovery provider not integrated yet for destination "${request.destinationName}".`,
    };
  }

  async discoverPlaceVideos(request: AiVideoAnalysisRequest): Promise<AiVideoAnalysisResponse> {
    return {
      status: 'NOT_INTEGRATED',
      providerName: this.providerName,
      videos: [],
      message: `AI video discovery provider not integrated yet for place "${request.placeName}".`,
    };
  }
}
