import { DiscoveryOrchestratorService } from './discovery-orchestrator.service';
import { PlaceIdentityService } from './place-identity.service';
import { PlaceholderAiDiscoveryProvider } from '../../infrastructure/ai/placeholder-ai-discovery.provider';
import { IDestinationRepository } from '../../domain/repositories/destination.repository';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { Destination } from '../../domain/entities/destination.entity';

describe('DiscoveryOrchestratorService', () => {
  let orchestrator: DiscoveryOrchestratorService;
  let mockDestRepo: jest.Mocked<IDestinationRepository>;
  let mockPlaceRepo: jest.Mocked<IPlaceRepository>;

  const ootyDest: Destination = {
    id: 'dest_ooty_01',
    name: 'Ooty',
    slug: 'ooty',
    normalizedName: 'ooty',
    country: 'India',
    state: 'Tamil Nadu',
    overview: null,
    coverImage: null,
    latitude: 11.4102,
    longitude: 76.695,
    searchCount: 1,
    discoveryStatus: 'PENDING',
    lastDiscoveredAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    mockDestRepo = {
      findBySlugOrId: jest.fn(),
      findByNormalizedName: jest.fn(),
      searchDestinations: jest.fn(),
      findPopular: jest.fn(),
      createOrIncrementSearch: jest.fn(),
      updateDiscoveryStatus: jest.fn(),
      recordSearchHistory: jest.fn(),
      findRecentSearches: jest.fn(),
      createDiscoveryJob: jest.fn(),
    };

    mockPlaceRepo = {
      findById: jest.fn(),
      findByLegacySpotId: jest.fn(),
      findByCanonicalKey: jest.fn(),
      findByExternalRef: jest.fn(),
      findByNormalizedName: jest.fn(),
      findByDestinationId: jest.fn(),
      searchPlaces: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsertExternalRef: jest.fn(),
      findVideosByPlaceId: jest.fn(),
      findRoutesUsingPlace: jest.fn(),
      recomputeRouteUsageCount: jest.fn(),
    };

    const identityService = new PlaceIdentityService(mockPlaceRepo);
    const aiProvider = new PlaceholderAiDiscoveryProvider();
    orchestrator = new DiscoveryOrchestratorService(
      mockDestRepo,
      mockPlaceRepo,
      identityService,
      aiProvider
    );
  });

  it('records destination search, logs PENDING_AI_INTEGRATION job, and returns real DB state without fabricated places', async () => {
    mockDestRepo.createOrIncrementSearch.mockResolvedValue(ootyDest);
    mockDestRepo.recordSearchHistory.mockResolvedValue({
      id: 'hist_1',
      userId: 10,
      destinationId: ootyDest.id,
      query: 'Ooty',
      createdAt: new Date(),
    });
    mockPlaceRepo.searchPlaces.mockResolvedValue([]);
    mockDestRepo.createDiscoveryJob.mockResolvedValue({
      id: 'job_1',
      destinationId: ootyDest.id,
      query: 'Ooty',
      status: 'PENDING_AI_INTEGRATION',
      providerSummary: { provider: 'unconfigured', configured: false, existingPlacesMatched: 0 },
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mockDestRepo.findBySlugOrId.mockResolvedValue(ootyDest);

    const res = await orchestrator.discoverDestination({ query: 'Ooty', userId: 10 });

    expect(res.destination.slug).toBe('ooty');
    expect(res.places).toEqual([]);
    expect(res.isAiPendingIntegration).toBe(true);
    expect(res.discoveryJob.status).toBe('PENDING_AI_INTEGRATION');
    expect(mockDestRepo.recordSearchHistory).toHaveBeenCalledWith({
      userId: 10,
      destinationId: ootyDest.id,
      query: 'Ooty',
    });
  });
});
