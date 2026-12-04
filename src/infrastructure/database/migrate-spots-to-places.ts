import { prisma } from './prisma';
import { PrismaDestinationRepository } from './repositories/prisma-destination.repository';
import { PrismaPlaceRepository } from './repositories/prisma-place.repository';
import {
  PlaceIdentityService,
  normalizePlaceText,
  slugifyDestination,
} from '../../application/services/place-identity.service';

function extractDestinationNameFromLocation(location?: string | null): string | null {
  if (!location) return null;
  const parts = location
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    // Prefer city/district segment before state/country when available
    return parts[parts.length - 2];
  }
  return parts[0] || null;
}

/**
 * Safely migrates existing legacy Spot records and Route.places JSON stops
 * into canonical Place, Destination, and RouteStop rows without modifying or deleting spots.
 */
export async function migrateExistingSpotsAndRoutesToCanonicalPlaces() {
  const destinationRepo = new PrismaDestinationRepository(prisma);
  const placeRepo = new PrismaPlaceRepository(prisma);
  const identityService = new PlaceIdentityService(placeRepo);

  console.log('Starting non-destructive migration of Spot & Route.places -> Place & RouteStop...');

  // 1. Migrate legacy Spot rows into canonical Places
  const spots = await prisma.spot.findMany({ orderBy: { id: 'asc' } });
  const spotIdToPlaceId = new Map<number, string>();

  for (const spot of spots) {
    const destName = extractDestinationNameFromLocation(spot.location);
    let destinationId: string | null = null;
    let destinationSlug: string | null = null;

    if (destName) {
      const slug = slugifyDestination(destName);
      const norm = normalizePlaceText(destName);
      if (slug && norm) {
        const existingDest = await destinationRepo.findByNormalizedName(norm);
        if (existingDest) {
          destinationId = existingDest.id;
          destinationSlug = existingDest.slug;
        } else {
          const createdDest = await prisma.destination.create({
            data: {
              name: destName,
              slug,
              normalizedName: norm,
              latitude: spot.latitude,
              longitude: spot.longitude,
              discoveryStatus: 'READY',
            },
          });
          destinationId = createdDest.id;
          destinationSlug = createdDest.slug;
        }
      }
    }

    const place = await identityService.resolveOrCreatePlace({
      name: spot.name,
      category: spot.category || 'Attraction',
      description: spot.description,
      location: spot.location,
      latitude: Number(spot.latitude),
      longitude: Number(spot.longitude),
      primaryImage: spot.image,
      images: spot.image ? [spot.image] : [],
      destinationId,
      destinationSlug,
      legacySpotId: spot.id,
      externalRef: {
        provider: 'legacy_spot',
        externalId: String(spot.id),
      },
    });

    spotIdToPlaceId.set(spot.id, place.id);
  }

  console.log(`Resolved ${spotIdToPlaceId.size} legacy spots into canonical Places.`);

  // 2. Migrate existing Routes' places JSON into canonical RouteStop rows + enrich JSON with placeId
  const routes = await prisma.route.findMany({ orderBy: { id: 'asc' } });
  let stopsSynced = 0;

  for (const route of routes) {
    const rawPlaces = Array.isArray(route.places) ? (route.places as any[]) : [];
    if (rawPlaces.length === 0) continue;

    const updatedJsonPlaces: any[] = [];

    for (let idx = 0; idx < rawPlaces.length; idx++) {
      const item = rawPlaces[idx] || {};
      const order = Number(item.order || idx + 1);
      const numericSpotId = item.spotId ? Number(String(item.spotId).replace(/\D/g, '')) : NaN;

      let resolvedPlaceId: string | null = item.placeId ? String(item.placeId) : null;
      if (resolvedPlaceId) {
        const exists = await placeRepo.findById(resolvedPlaceId);
        if (!exists) resolvedPlaceId = null;
      }

      if (!resolvedPlaceId && !isNaN(numericSpotId) && spotIdToPlaceId.has(numericSpotId)) {
        resolvedPlaceId = spotIdToPlaceId.get(numericSpotId)!;
      }

      if (!resolvedPlaceId && item.name) {
        const destName = extractDestinationNameFromLocation(item.location || route.location);
        const dest = destName ? await destinationRepo.findByNormalizedName(normalizePlaceText(destName)) : null;

        const canonical = await identityService.resolveOrCreatePlace({
          name: item.name,
          category: item.category || route.category || 'Attraction',
          location: item.location || route.location,
          primaryImage: item.image || null,
          images: item.image ? [item.image] : [],
          destinationId: dest?.id ?? null,
          destinationSlug: dest?.slug ?? null,
        });
        resolvedPlaceId = canonical.id;
      }

      if (resolvedPlaceId) {
        await prisma.routeStop.upsert({
          where: {
            routeId_stopOrder: {
              routeId: route.id,
              stopOrder: order,
            },
          },
          create: {
            routeId: route.id,
            placeId: resolvedPlaceId,
            stopOrder: order,
            distanceFromStart: item.distanceFromStart ?? null,
          },
          update: {
            placeId: resolvedPlaceId,
            distanceFromStart: item.distanceFromStart ?? null,
          },
        });
        await placeRepo.recomputeRouteUsageCount(resolvedPlaceId);
        stopsSynced++;
      }

      updatedJsonPlaces.push({
        ...item,
        ...(resolvedPlaceId ? { placeId: resolvedPlaceId } : {}),
      });
    }

    await prisma.route.update({
      where: { id: route.id },
      data: { places: updatedJsonPlaces },
    });
  }

  // 3. Backfill legacy SavedItem.spotId -> SavedItem.placeId
  const savedSpotItems = await prisma.savedItem.findMany({
    where: {
      spotId: { not: null },
      placeId: null,
    },
  });

  for (const saved of savedSpotItems) {
    if (!saved.spotId) continue;
    const mappedPlaceId = spotIdToPlaceId.get(saved.spotId);
    if (mappedPlaceId) {
      await prisma.savedItem.update({
        where: { id: saved.id },
        data: { placeId: mappedPlaceId },
      });
    }
  }

  console.log(`Synced ${stopsSynced} RouteStop rows and ${savedSpotItems.length} SavedItem place links.`);
}

if (require.main === module) {
  migrateExistingSpotsAndRoutesToCanonicalPlaces()
    .then(() => {
      console.log('Migration finished successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
