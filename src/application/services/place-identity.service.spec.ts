import {
  PlaceIdentityService,
  buildCanonicalPlaceKey,
  normalizePlaceText,
  slugifyDestination,
} from './place-identity.service';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { Place } from '../../domain/entities/place.entity';

describe('PlaceIdentityService', () => {
  let service: PlaceIdentityService;
  let mockRepo: jest.Mocked<IPlaceRepository>;

  const basePlace: Place = {
    id: 'ck_dreamout_place_001',
    destinationId: 'dest_ooty',
    canonicalKey: 'ooty::botanical-garden',
    name: 'Botanical Garden',
    normalizedName: 'botanical garden',
    category: 'Garden',
    description: 'Famous botanical garden in Ooty',
    shortSummary: null,
    location: 'Ooty, Tamil Nadu',
    latitude: 11.4102,
    longitude: 76.695,
    primaryImage: 'https://example.com/bg.jpg',
    images: ['https://example.com/bg.jpg'],
    legacySpotId: null,
    routeUsageCount: 0,
    saveCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    externalRefs: [],
    videoContents: [],
    destination: null,
  };

  beforeEach(() => {
    mockRepo = {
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
    service = new PlaceIdentityService(mockRepo);
  });

  it('normalizes text and builds deterministic canonical keys', () => {
    expect(normalizePlaceText('  Ooty — Botanical Garden! ')).toBe('ooty botanical garden');
    expect(slugifyDestination('Ooty Hills')).toBe('ooty-hills');
    expect(
      buildCanonicalPlaceKey({
        name: 'Botanical Garden',
        destinationSlug: 'ooty',
      })
    ).toBe('ooty::botanical-garden');
  });

  it('resolves existing canonical Place by external provider ref and preserves DreamOut CUID', async () => {
    mockRepo.findByExternalRef.mockResolvedValue(basePlace);
    mockRepo.findById.mockResolvedValue(basePlace);

    const resolved = await service.resolveOrCreatePlace({
      name: 'Government Botanical Garden',
      externalRef: { provider: 'google_places', externalId: 'ChIJ_Ooty_BG' },
    });

    expect(resolved.id).toBe('ck_dreamout_place_001');
    expect(mockRepo.create).not.toHaveBeenCalled();
    expect(mockRepo.upsertExternalRef).toHaveBeenCalledWith(
      expect.objectContaining({
        placeId: 'ck_dreamout_place_001',
        provider: 'google_places',
        externalId: 'ChIJ_Ooty_BG',
      })
    );
  });

  it('deduplicates by proximity when same attraction is discovered without external ref', async () => {
    mockRepo.findByExternalRef.mockResolvedValue(null);
    mockRepo.findByCanonicalKey.mockResolvedValue(null);
    mockRepo.findByNormalizedName.mockResolvedValue([basePlace]);
    mockRepo.findById.mockResolvedValue(basePlace);

    const resolved = await service.resolveOrCreatePlace({
      name: 'Botanical Garden',
      latitude: 11.4105,
      longitude: 76.6952,
      externalRef: { provider: 'openstreetmap', externalId: 'osm_999' },
    });

    expect(resolved.id).toBe('ck_dreamout_place_001');
    expect(mockRepo.create).not.toHaveBeenCalled();
    expect(mockRepo.upsertExternalRef).toHaveBeenCalledWith(
      expect.objectContaining({
        placeId: 'ck_dreamout_place_001',
        provider: 'openstreetmap',
        externalId: 'osm_999',
      })
    );
  });

  it('creates a new Place when no canonical match exists', async () => {
    mockRepo.findByExternalRef.mockResolvedValue(null);
    mockRepo.findByCanonicalKey.mockResolvedValue(null);
    mockRepo.findByNormalizedName.mockResolvedValue([]);
    mockRepo.create.mockResolvedValue({ ...basePlace, id: 'ck_new_place', name: 'Pykara Falls' });
    mockRepo.findById.mockResolvedValue({ ...basePlace, id: 'ck_new_place', name: 'Pykara Falls' });

    const created = await service.resolveOrCreatePlace({
      name: 'Pykara Falls',
      destinationSlug: 'ooty',
      category: 'Waterfall',
    });

    expect(created.id).toBe('ck_new_place');
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalKey: 'ooty::pykara-falls',
        name: 'Pykara Falls',
        normalizedName: 'pykara falls',
      })
    );
  });
});
