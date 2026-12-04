import {
  Destination,
  DestinationSearchHistoryItem,
  DiscoveryJob,
} from '../../domain/entities/destination.entity';
import { Place } from '../../domain/entities/place.entity';
import { IDestinationRepository } from '../../domain/repositories/destination.repository';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { IAiDiscoveryProvider } from '../ports/ai-discovery-provider.port';
import {
  PlaceIdentityService,
  normalizePlaceText,
  slugifyDestination,
} from './place-identity.service';

export interface DiscoverySearchResult {
  destination: Destination;
  places: Place[];
  discoveryJob: DiscoveryJob;
  isAiPendingIntegration: boolean;
  aiStatusMessage: string;
}

/**
 * Discovery Orchestrator implementing the architecture:
 * Destination Search -> Discovery Orchestrator -> External Data Providers
 * -> AI Analysis -> Place Identity Matching -> Database -> API Response.
 */
export class DiscoveryOrchestratorService {
  constructor(
    private destinationRepository: IDestinationRepository,
    private placeRepository: IPlaceRepository,
    private placeIdentityService: PlaceIdentityService,
    private aiDiscoveryProvider: IAiDiscoveryProvider
  ) {}

  async discoverDestination(params: {
    query: string;
    userId?: number | null;
  }): Promise<DiscoverySearchResult> {
    const cleanName = (params.query || '').trim();
    if (!cleanName) {
      throw new Error('Destination query is required');
    }

    const slug = slugifyDestination(cleanName);
    const normalizedName = normalizePlaceText(cleanName);

    // Step 1: Resolve or create canonical Destination record and increment real searchCount
    const destination = await this.destinationRepository.createOrIncrementSearch({
      name: cleanName,
      slug,
      normalizedName,
    });

    // Record real user search history
    await this.destinationRepository.recordSearchHistory({
      userId: params.userId ?? null,
      destinationId: destination.id,
      query: cleanName,
    });

    // Step 2: Check existing canonical places stored in DB for this destination or location query
    const existingPlaces = await this.placeRepository.searchPlaces({
      destinationId: destination.id,
      limit: 50,
    });
    const textMatchedPlaces = await this.placeRepository.searchPlaces({
      query: cleanName,
      limit: 50,
    });

    const mergedExistingMap = new Map<string, Place>();
    for (const p of [...existingPlaces, ...textMatchedPlaces]) {
      mergedExistingMap.set(p.id, p);
    }

    // Step 3: Invoke provider-independent AI + External Provider foundation
    const aiResponse = await this.aiDiscoveryProvider.discoverDestinationAttractions({
      destinationName: destination.name,
      destinationSlug: destination.slug,
      existingPlaceNames: Array.from(mergedExistingMap.values()).map((p) => p.name),
    });

    // Step 4: If future AI/external provider returns candidates, resolve each through Place Identity Service
    if (aiResponse.status === 'COMPLETED' && aiResponse.attractions.length > 0) {
      for (const candidate of aiResponse.attractions) {
        const canonicalPlace = await this.placeIdentityService.resolveOrCreatePlace({
          ...candidate,
          destinationId: destination.id,
          destinationSlug: destination.slug,
        });
        mergedExistingMap.set(canonicalPlace.id, canonicalPlace);
      }

      await this.destinationRepository.updateDiscoveryStatus(
        destination.id,
        'READY',
        new Date()
      );
    }

    const jobStatus =
      aiResponse.status === 'COMPLETED'
        ? 'COMPLETED'
        : mergedExistingMap.size > 0
        ? 'READY_FROM_CACHE'
        : 'PENDING_AI_INTEGRATION';

    const discoveryJob = await this.destinationRepository.createDiscoveryJob({
      destinationId: destination.id,
      query: cleanName,
      status: jobStatus,
      providerSummary: {
        provider: aiResponse.providerName,
        configured: this.aiDiscoveryProvider.isConfigured(),
        existingPlacesMatched: mergedExistingMap.size,
      },
      errorMessage: null,
    });

    const places = Array.from(mergedExistingMap.values());
    const isAiPendingIntegration =
      !this.aiDiscoveryProvider.isConfigured() && aiResponse.status === 'NOT_INTEGRATED';

    return {
      destination: (await this.destinationRepository.findBySlugOrId(destination.id)) || destination,
      places,
      discoveryJob,
      isAiPendingIntegration,
      aiStatusMessage:
        aiResponse.message ||
        (isAiPendingIntegration
          ? 'External AI attraction discovery is not integrated yet. Showing existing DreamOut places.'
          : 'Discovery completed.'),
    };
  }

  async getDiscoveryHome(userId?: number | null): Promise<{
    recentSearches: DestinationSearchHistoryItem[];
    popularDestinations: Destination[];
    aiConfigured: boolean;
  }> {
    const [recentSearches, popularDestinations] = await Promise.all([
      this.destinationRepository.findRecentSearches(userId ?? null, 10),
      this.destinationRepository.findPopular(12),
    ]);

    return {
      recentSearches,
      popularDestinations,
      aiConfigured: this.aiDiscoveryProvider.isConfigured(),
    };
  }
}
