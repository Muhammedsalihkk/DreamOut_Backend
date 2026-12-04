import { Place } from '../../domain/entities/place.entity';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { ExternalPlaceCandidate } from '../ports/ai-discovery-provider.port';

export function normalizePlaceText(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugifyDestination(value: string): string {
  const normalized = normalizePlaceText(value);
  return normalized.replace(/\s+/g, '-');
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Generates a deterministic deduplication key for canonical place matching.
 * This is NEVER used as the primary ID (DreamOut CUID is the permanent Place ID).
 */
export function buildCanonicalPlaceKey(params: {
  name: string;
  destinationSlug?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location?: string | null;
}): string {
  const normName = normalizePlaceText(params.name).replace(/\s+/g, '-');
  if (params.destinationSlug) {
    return `${slugifyDestination(params.destinationSlug)}::${normName}`;
  }
  if (
    params.latitude !== null &&
    params.latitude !== undefined &&
    params.longitude !== null &&
    params.longitude !== undefined
  ) {
    // ~1.1km grid bucket (2 decimal places) so nearby references to the same attraction match
    return `geo:${params.latitude.toFixed(2)},${params.longitude.toFixed(2)}::${normName}`;
  }
  if (params.location) {
    const locBucket = normalizePlaceText(params.location.split(',')[0] || params.location).replace(
      /\s+/g,
      '-'
    );
    return `loc:${locBucket}::${normName}`;
  }
  return `global::${normName}`;
}

export interface ResolvePlaceInput extends ExternalPlaceCandidate {
  destinationId?: string | null;
  destinationSlug?: string | null;
  legacySpotId?: number | null;
}

export class PlaceIdentityService {
  constructor(private placeRepository: IPlaceRepository) {}

  /**
   * Resolves a place candidate (from external provider, AI extraction, map pick, or legacy Spot)
   * into a permanent DreamOut canonical Place ID, preventing duplicates and attaching external refs.
   */
  async resolveOrCreatePlace(input: ResolvePlaceInput): Promise<Place> {
    const trimmedName = (input.name || '').trim();
    if (!trimmedName) {
      throw new Error('Place name is required to resolve canonical identity');
    }

    const normalizedName = normalizePlaceText(trimmedName);

    // 1. Exact external provider reference match (e.g., google_places:ChIJ...)
    if (input.externalRef?.provider && input.externalRef?.externalId) {
      const byExt = await this.placeRepository.findByExternalRef(
        input.externalRef.provider,
        input.externalRef.externalId
      );
      if (byExt) {
        return this.enrichExistingPlace(byExt, input);
      }
    }

    // 2. Legacy Spot ID match (during backward-compatible transition)
    if (input.legacySpotId) {
      const byLegacy = await this.placeRepository.findByLegacySpotId(input.legacySpotId);
      if (byLegacy) {
        return this.enrichExistingPlace(byLegacy, input);
      }
    }

    // 3. Deterministic canonical key match
    const canonicalKey = buildCanonicalPlaceKey({
      name: trimmedName,
      destinationSlug: input.destinationSlug,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      location: input.location ?? null,
    });

    const byKey = await this.placeRepository.findByCanonicalKey(canonicalKey);
    if (byKey) {
      return this.enrichExistingPlace(byKey, input);
    }

    // 4. Fuzzy / proximity match by normalized name + geo proximity (<= 1.0 km) or same destination
    const nameCandidates = await this.placeRepository.findByNormalizedName(normalizedName);
    for (const candidate of nameCandidates) {
      const sameDestination =
        input.destinationId &&
        candidate.destinationId &&
        input.destinationId === candidate.destinationId;

      const closeByCoords =
        input.latitude !== null &&
        input.latitude !== undefined &&
        input.longitude !== null &&
        input.longitude !== undefined &&
        candidate.latitude !== null &&
        candidate.longitude !== null &&
        haversineDistanceKm(
          input.latitude,
          input.longitude,
          candidate.latitude,
          candidate.longitude
        ) <= 1.0;

      const sameLocationArea =
        input.location &&
        candidate.location &&
        normalizePlaceText(input.location.split(',')[0] || '') ===
          normalizePlaceText(candidate.location.split(',')[0] || '');

      if (sameDestination || closeByCoords || sameLocationArea) {
        return this.enrichExistingPlace(candidate, input);
      }
    }

    // 5. No existing match found -> create new canonical Place with DreamOut-generated CUID
    const imagesList = Array.isArray(input.images)
      ? input.images.filter(Boolean)
      : input.primaryImage
      ? [input.primaryImage]
      : [];

    const created = await this.placeRepository.create({
      destinationId: input.destinationId ?? null,
      canonicalKey,
      name: trimmedName,
      normalizedName,
      category: (input.category || 'Attraction').trim(),
      description: input.description ?? null,
      shortSummary: input.shortSummary ?? null,
      location: input.location ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      primaryImage: input.primaryImage ?? imagesList[0] ?? null,
      images: imagesList,
      legacySpotId: input.legacySpotId ?? null,
    });

    if (input.externalRef?.provider && input.externalRef?.externalId) {
      await this.placeRepository.upsertExternalRef({
        placeId: created.id,
        provider: input.externalRef.provider,
        externalId: input.externalRef.externalId,
        rawPayload: input.externalRef.rawPayload ?? null,
      });
    }

    return (await this.placeRepository.findById(created.id)) || created;
  }

  private async enrichExistingPlace(existing: Place, input: ResolvePlaceInput): Promise<Place> {
    if (input.externalRef?.provider && input.externalRef?.externalId) {
      await this.placeRepository.upsertExternalRef({
        placeId: existing.id,
        provider: input.externalRef.provider,
        externalId: input.externalRef.externalId,
        rawPayload: input.externalRef.rawPayload ?? null,
      });
    }

    const mergedImages = Array.from(
      new Set([...(existing.images || []), ...(input.images || []), ...(input.primaryImage ? [input.primaryImage] : [])])
    ).filter(Boolean);

    const needsUpdate =
      (!existing.destinationId && input.destinationId) ||
      (!existing.description && input.description) ||
      (!existing.primaryImage && input.primaryImage) ||
      (!existing.legacySpotId && input.legacySpotId) ||
      mergedImages.length > (existing.images || []).length;

    if (needsUpdate) {
      await this.placeRepository.update(existing.id, {
        ...(existing.destinationId ? {} : { destinationId: input.destinationId ?? null }),
        ...(existing.description ? {} : { description: input.description ?? null }),
        ...(existing.primaryImage ? {} : { primaryImage: input.primaryImage ?? null }),
        ...(existing.legacySpotId ? {} : { legacySpotId: input.legacySpotId ?? null }),
        images: mergedImages,
      });
    }

    return (await this.placeRepository.findById(existing.id)) || existing;
  }
}
