import { PrismaClient } from '@prisma/client';
import { Place, PlaceExternalId, VideoContent } from '../../../domain/entities/place.entity';
import {
  CreatePlaceData,
  IPlaceRepository,
  UpdatePlaceData,
  UpsertExternalRefData,
} from '../../../domain/repositories/place.repository';

export class PrismaPlaceRepository implements IPlaceRepository {
  constructor(private prisma: PrismaClient) {}

  private mapPlace(p: any): Place {
    return {
      id: p.id,
      destinationId: p.destinationId ?? null,
      canonicalKey: p.canonicalKey,
      name: p.name,
      normalizedName: p.normalizedName,
      category: p.category,
      description: p.description ?? null,
      shortSummary: p.shortSummary ?? null,
      location: p.location ?? null,
      latitude: p.latitude !== null && p.latitude !== undefined ? Number(p.latitude) : null,
      longitude: p.longitude !== null && p.longitude !== undefined ? Number(p.longitude) : null,
      primaryImage: p.primaryImage ?? null,
      images: Array.isArray(p.images) ? p.images : [],
      legacySpotId: p.legacySpotId ?? null,
      routeUsageCount: p.routeUsageCount ?? p._count?.routeStops ?? 0,
      saveCount: p.saveCount ?? p._count?.savedItems ?? 0,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      externalRefs: Array.isArray(p.externalRefs) ? p.externalRefs : undefined,
      videoContents: Array.isArray(p.videoContents) ? p.videoContents : undefined,
      destination: p.destination
        ? {
            id: p.destination.id,
            name: p.destination.name,
            slug: p.destination.slug,
            state: p.destination.state ?? null,
            country: p.destination.country ?? null,
          }
        : null,
    };
  }

  private get defaultInclude() {
    return {
      destination: {
        select: { id: true, name: true, slug: true, state: true, country: true },
      },
      externalRefs: true,
      videoContents: {
        orderBy: { createdAt: 'desc' as const },
      },
      _count: {
        select: { routeStops: true, savedItems: true },
      },
    };
  }

  async findById(id: string): Promise<Place | null> {
    const place = await this.prisma.place.findUnique({
      where: { id },
      include: this.defaultInclude,
    });
    return place ? this.mapPlace(place) : null;
  }

  async findByLegacySpotId(spotId: number): Promise<Place | null> {
    const place = await this.prisma.place.findUnique({
      where: { legacySpotId: spotId },
      include: this.defaultInclude,
    });
    return place ? this.mapPlace(place) : null;
  }

  async findByCanonicalKey(canonicalKey: string): Promise<Place | null> {
    const place = await this.prisma.place.findUnique({
      where: { canonicalKey },
      include: this.defaultInclude,
    });
    return place ? this.mapPlace(place) : null;
  }

  async findByExternalRef(provider: string, externalId: string): Promise<Place | null> {
    const ref = await this.prisma.placeExternalId.findUnique({
      where: {
        provider_externalId: { provider, externalId },
      },
      include: {
        place: {
          include: this.defaultInclude,
        },
      },
    });
    return ref?.place ? this.mapPlace(ref.place) : null;
  }

  async findByNormalizedName(normalizedName: string): Promise<Place[]> {
    const rows = await this.prisma.place.findMany({
      where: { normalizedName },
      include: this.defaultInclude,
    });
    return rows.map((r) => this.mapPlace(r));
  }

  async findByDestinationId(destinationId: string): Promise<Place[]> {
    const rows = await this.prisma.place.findMany({
      where: { destinationId },
      include: this.defaultInclude,
      orderBy: [{ routeUsageCount: 'desc' }, { saveCount: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => this.mapPlace(r));
  }

  async searchPlaces(params: {
    query?: string;
    destinationId?: string;
    category?: string;
    limit?: number;
  }): Promise<Place[]> {
    const q = params.query?.trim();
    const cat = params.category?.trim();

    const rows = await this.prisma.place.findMany({
      where: {
        ...(params.destinationId ? { destinationId: params.destinationId } : {}),
        ...(cat && cat.toLowerCase() !== 'all'
          ? { category: { contains: cat, mode: 'insensitive' } }
          : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { location: { contains: q, mode: 'insensitive' } },
                { category: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: this.defaultInclude,
      orderBy: [{ routeUsageCount: 'desc' }, { saveCount: 'desc' }, { createdAt: 'desc' }],
      take: params.limit ?? 50,
    });

    return rows.map((r) => this.mapPlace(r));
  }

  async create(data: CreatePlaceData): Promise<Place> {
    const created = await this.prisma.place.create({
      data: {
        destinationId: data.destinationId ?? null,
        canonicalKey: data.canonicalKey,
        name: data.name,
        normalizedName: data.normalizedName,
        category: data.category,
        description: data.description ?? null,
        shortSummary: data.shortSummary ?? null,
        location: data.location ?? null,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        primaryImage: data.primaryImage ?? null,
        images: data.images ?? [],
        legacySpotId: data.legacySpotId ?? null,
      },
      include: this.defaultInclude,
    });
    return this.mapPlace(created);
  }

  async update(id: string, data: UpdatePlaceData): Promise<Place> {
    const updated = await this.prisma.place.update({
      where: { id },
      data: {
        ...(data.destinationId !== undefined ? { destinationId: data.destinationId } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.shortSummary !== undefined ? { shortSummary: data.shortSummary } : {}),
        ...(data.location !== undefined ? { location: data.location } : {}),
        ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
        ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
        ...(data.primaryImage !== undefined ? { primaryImage: data.primaryImage } : {}),
        ...(data.images !== undefined ? { images: data.images } : {}),
        ...(data.legacySpotId !== undefined ? { legacySpotId: data.legacySpotId } : {}),
      },
      include: this.defaultInclude,
    });
    return this.mapPlace(updated);
  }

  async upsertExternalRef(data: UpsertExternalRefData): Promise<PlaceExternalId> {
    return this.prisma.placeExternalId.upsert({
      where: {
        provider_externalId: {
          provider: data.provider,
          externalId: data.externalId,
        },
      },
      create: {
        placeId: data.placeId,
        provider: data.provider,
        externalId: data.externalId,
        rawPayload: data.rawPayload ?? null,
      },
      update: {
        rawPayload: data.rawPayload ?? undefined,
      },
    });
  }

  async findVideosByPlaceId(placeId: string): Promise<VideoContent[]> {
    return this.prisma.videoContent.findMany({
      where: { placeId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findRoutesUsingPlace(placeId: string): Promise<
    Array<{
      id: number;
      title: string;
      coverImage: string | null;
      distance: string | null;
      duration: string | null;
      placesCount: number;
    }>
  > {
    const stops = await this.prisma.routeStop.findMany({
      where: { placeId },
      include: {
        route: {
          include: {
            _count: { select: { stops: true } },
          },
        },
      },
    });

    const seen = new Set<number>();
    const results: Array<{
      id: number;
      title: string;
      coverImage: string | null;
      distance: string | null;
      duration: string | null;
      placesCount: number;
    }> = [];

    for (const s of stops) {
      if (!s.route || seen.has(s.route.id)) continue;
      seen.add(s.route.id);
      const jsonCount = Array.isArray(s.route.places) ? (s.route.places as any[]).length : 0;
      results.push({
        id: s.route.id,
        title: s.route.title,
        coverImage: s.route.coverImage,
        distance: s.route.distance,
        duration: s.route.duration,
        placesCount: Math.max(s.route._count?.stops ?? 0, jsonCount),
      });
    }

    return results;
  }

  async recomputeRouteUsageCount(placeId: string): Promise<number> {
    const count = await this.prisma.routeStop.count({ where: { placeId } });
    await this.prisma.place.update({
      where: { id: placeId },
      data: { routeUsageCount: count },
    });
    return count;
  }
}
