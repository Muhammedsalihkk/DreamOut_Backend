import { PrismaClient } from '@prisma/client';
import {
  CreateRouteData,
  IRouteRepository,
  UpdateRouteData,
} from '../../../domain/repositories/route.repository';
import { Route, RouteStopItem } from '../../../domain/entities/route.entity';
import { PrismaPlaceRepository } from './prisma-place.repository';
import { PlaceIdentityService } from '../../../application/services/place-identity.service';

export class PrismaRouteRepository implements IRouteRepository {
  private placeRepo: PrismaPlaceRepository;
  private placeIdentityService: PlaceIdentityService;

  constructor(private prisma: PrismaClient) {
    this.placeRepo = new PrismaPlaceRepository(prisma);
    this.placeIdentityService = new PlaceIdentityService(this.placeRepo);
  }

  private get routeInclude() {
    return {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatar: true,
        },
      },
      stops: {
        orderBy: { stopOrder: 'asc' as const },
        include: {
          place: {
            select: {
              id: true,
              name: true,
              category: true,
              location: true,
              primaryImage: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      },
    };
  }

  private mapToEntity(route: any): Route {
    const mappedStops: RouteStopItem[] | undefined = Array.isArray(route.stops)
      ? route.stops.map((s: any) => ({
          id: s.id,
          routeId: s.routeId,
          placeId: s.placeId,
          stopOrder: s.stopOrder,
          distanceFromStart: s.distanceFromStart ?? null,
          notes: s.notes ?? null,
          place: s.place
            ? {
                id: s.place.id,
                name: s.place.name,
                category: s.place.category,
                location: s.place.location ?? null,
                primaryImage: s.place.primaryImage ?? null,
                latitude:
                  s.place.latitude !== null && s.place.latitude !== undefined
                    ? Number(s.place.latitude)
                    : null,
                longitude:
                  s.place.longitude !== null && s.place.longitude !== undefined
                    ? Number(s.place.longitude)
                    : null,
              }
            : undefined,
        }))
      : undefined;

    // Ensure places JSON exposes canonical placeId when stops are synced
    const rawPlaces = Array.isArray(route.places) ? route.places : [];
    const enrichedPlaces =
      rawPlaces.length > 0
        ? rawPlaces.map((p: any, idx: number) => {
            const matchedStop = mappedStops?.find((st) => st.stopOrder === (p.order || idx + 1));
            return {
              ...p,
              placeId: p.placeId || matchedStop?.placeId,
            };
          })
        : mappedStops?.map((st) => ({
            id: st.id,
            placeId: st.placeId,
            spotId: st.placeId,
            order: st.stopOrder,
            name: st.place?.name || 'Place',
            category: st.place?.category || 'Attraction',
            location: st.place?.location || route.location || '',
            distanceFromStart: st.distanceFromStart || (st.stopOrder === 1 ? '0 km' : `${((st.stopOrder - 1) * 1.8).toFixed(1)} km`),
            image: st.place?.primaryImage || '',
          })) || [];

    return {
      id: route.id,
      userId: route.userId,
      title: route.title,
      coverImage: route.coverImage ?? null,
      shortDescription: route.shortDescription ?? null,
      description: route.description ?? null,
      location: route.location ?? null,
      category: route.category,
      difficulty: route.difficulty,
      visibility: route.visibility,
      distance: route.distance ?? null,
      duration: route.duration ?? null,
      places: enrichedPlaces,
      stops: mappedStops,
      highlights: route.highlights ?? [],
      likesCount: route.likesCount,
      commentsCount: route.commentsCount,
      createdAt: route.createdAt,
      updatedAt: route.updatedAt,
      user: route.user
        ? {
            id: route.user.id,
            name: route.user.name,
            email: route.user.email,
            avatar: (route.user as any).avatar ?? null,
          }
        : undefined,
    };
  }

  /**
   * Resolves incoming route stops to canonical Place IDs and synchronizes RouteStop rows.
   */
  private async syncRouteStops(routeId: number, rawPlaces: any[], routeLocation?: string | null): Promise<any[]> {
    if (!Array.isArray(rawPlaces)) return [];

    // Collect previously linked placeIds so their usage count can be recomputed after sync
    const existingStops = await this.prisma.routeStop.findMany({
      where: { routeId },
      select: { placeId: true },
    });
    const impactedPlaceIds = new Set(existingStops.map((s) => s.placeId));

    await this.prisma.routeStop.deleteMany({ where: { routeId } });

    const enrichedPlaces: any[] = [];

    for (let idx = 0; idx < rawPlaces.length; idx++) {
      const p = rawPlaces[idx] || {};
      const order = idx + 1;

      let resolvedPlaceId: string | null = p.placeId ? String(p.placeId) : null;
      if (resolvedPlaceId) {
        const existing = await this.placeRepo.findById(resolvedPlaceId);
        if (!existing) resolvedPlaceId = null;
      }

      // Check legacySpotId fallback
      if (!resolvedPlaceId && p.spotId) {
        const spotIdStr = String(p.spotId);
        const byPlaceId = await this.placeRepo.findById(spotIdStr);
        if (byPlaceId) {
          resolvedPlaceId = byPlaceId.id;
        } else if (/^\d+$/.test(spotIdStr)) {
          const byLegacy = await this.placeRepo.findByLegacySpotId(Number(spotIdStr));
          if (byLegacy) resolvedPlaceId = byLegacy.id;
        }
      }

      // Resolve or create canonical Place if name is supplied
      if (!resolvedPlaceId && p.name) {
        const canonical = await this.placeIdentityService.resolveOrCreatePlace({
          name: String(p.name),
          category: p.category || 'Attraction',
          location: p.location || routeLocation || null,
          latitude: p.latitude !== undefined && p.latitude !== null ? Number(p.latitude) : null,
          longitude: p.longitude !== undefined && p.longitude !== null ? Number(p.longitude) : null,
          primaryImage: p.image || null,
          images: p.image ? [p.image] : [],
        });
        resolvedPlaceId = canonical.id;
      }

      if (resolvedPlaceId) {
        impactedPlaceIds.add(resolvedPlaceId);
        await this.prisma.routeStop.create({
          data: {
            routeId,
            placeId: resolvedPlaceId,
            stopOrder: order,
            distanceFromStart: p.distanceFromStart || (order === 1 ? '0 km' : `${((order - 1) * 1.8).toFixed(1)} km`),
            notes: p.notes ?? null,
          },
        });
      }

      enrichedPlaces.push({
        ...p,
        order,
        ...(resolvedPlaceId ? { placeId: resolvedPlaceId, spotId: p.spotId || resolvedPlaceId } : {}),
      });
    }

    for (const pid of impactedPlaceIds) {
      await this.placeRepo.recomputeRouteUsageCount(pid).catch(() => {});
    }

    return enrichedPlaces;
  }

  async create(data: CreateRouteData): Promise<Route> {
    const created = await this.prisma.route.create({
      data: {
        userId: data.userId,
        title: data.title,
        coverImage: data.coverImage,
        shortDescription: data.shortDescription,
        description: data.description,
        location: data.location,
        category: data.category,
        difficulty: data.difficulty ?? 'Moderate',
        visibility: data.visibility ?? 'Public',
        distance: data.distance,
        duration: data.duration,
        places: data.places ?? [],
        highlights: data.highlights,
      },
      include: this.routeInclude,
    });

    if (Array.isArray(data.places) && data.places.length > 0) {
      const enrichedPlaces = await this.syncRouteStops(created.id, data.places, created.location);
      const updated = await this.prisma.route.update({
        where: { id: created.id },
        data: { places: enrichedPlaces },
        include: this.routeInclude,
      });
      return this.mapToEntity(updated);
    }

    return this.mapToEntity(created);
  }

  async findAll(): Promise<Route[]> {
    const routes = await this.prisma.route.findMany({
      orderBy: { createdAt: 'desc' },
      include: this.routeInclude,
    });
    return routes.map((r) => this.mapToEntity(r));
  }

  async findById(id: number): Promise<Route | null> {
    const route = await this.prisma.route.findUnique({
      where: { id },
      include: this.routeInclude,
    });
    return route ? this.mapToEntity(route) : null;
  }

  async update(id: number, data: UpdateRouteData): Promise<Route> {
    let enrichedPlaces = data.places;
    if (Array.isArray(data.places)) {
      enrichedPlaces = await this.syncRouteStops(id, data.places, data.location);
    }

    const updated = await this.prisma.route.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.coverImage !== undefined && { coverImage: data.coverImage }),
        ...(data.shortDescription !== undefined && { shortDescription: data.shortDescription }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.location !== undefined && { location: data.location }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.difficulty !== undefined && { difficulty: data.difficulty }),
        ...(data.visibility !== undefined && { visibility: data.visibility }),
        ...(data.distance !== undefined && { distance: data.distance }),
        ...(data.duration !== undefined && { duration: data.duration }),
        ...(enrichedPlaces !== undefined && { places: enrichedPlaces }),
        ...(data.highlights !== undefined && { highlights: data.highlights }),
        ...(data.likesCount !== undefined && { likesCount: data.likesCount }),
        ...(data.commentsCount !== undefined && { commentsCount: data.commentsCount }),
      },
      include: this.routeInclude,
    });
    return this.mapToEntity(updated);
  }

  async delete(id: number): Promise<Route> {
    const stops = await this.prisma.routeStop.findMany({
      where: { routeId: id },
      select: { placeId: true },
    });
    const deleted = await this.prisma.route.delete({
      where: { id },
      include: this.routeInclude,
    });
    for (const s of stops) {
      await this.placeRepo.recomputeRouteUsageCount(s.placeId).catch(() => {});
    }
    return this.mapToEntity(deleted);
  }
}
