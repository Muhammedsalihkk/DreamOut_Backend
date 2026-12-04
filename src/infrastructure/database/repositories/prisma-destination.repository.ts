import { PrismaClient } from '@prisma/client';
import {
  Destination,
  DestinationSearchHistoryItem,
  DiscoveryJob,
} from '../../../domain/entities/destination.entity';
import {
  CreateDestinationData,
  IDestinationRepository,
} from '../../../domain/repositories/destination.repository';

export class PrismaDestinationRepository implements IDestinationRepository {
  constructor(private prisma: PrismaClient) {}

  private mapDestination(d: any): Destination {
    return {
      id: d.id,
      name: d.name,
      slug: d.slug,
      normalizedName: d.normalizedName,
      country: d.country ?? null,
      state: d.state ?? null,
      overview: d.overview ?? null,
      coverImage: d.coverImage ?? null,
      latitude: d.latitude !== null && d.latitude !== undefined ? Number(d.latitude) : null,
      longitude: d.longitude !== null && d.longitude !== undefined ? Number(d.longitude) : null,
      searchCount: d.searchCount ?? 0,
      discoveryStatus: d.discoveryStatus || 'PENDING',
      lastDiscoveredAt: d.lastDiscoveredAt ?? null,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      placesCount: d._count?.places ?? undefined,
    };
  }

  async findBySlugOrId(slugOrId: string): Promise<Destination | null> {
    const dest = await this.prisma.destination.findFirst({
      where: {
        OR: [{ id: slugOrId }, { slug: slugOrId }, { normalizedName: slugOrId.toLowerCase() }],
      },
      include: {
        _count: { select: { places: true } },
      },
    });
    return dest ? this.mapDestination(dest) : null;
  }

  async findByNormalizedName(normalizedName: string): Promise<Destination | null> {
    const dest = await this.prisma.destination.findUnique({
      where: { normalizedName },
      include: { _count: { select: { places: true } } },
    });
    return dest ? this.mapDestination(dest) : null;
  }

  async searchDestinations(query: string, limit = 10): Promise<Destination[]> {
    const q = query.trim();
    const rows = await this.prisma.destination.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { state: { contains: q, mode: 'insensitive' } },
              { country: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: { _count: { select: { places: true } } },
      orderBy: [{ searchCount: 'desc' }, { updatedAt: 'desc' }],
      take: limit,
    });
    return rows.map((r) => this.mapDestination(r));
  }

  async findPopular(limit = 12): Promise<Destination[]> {
    const rows = await this.prisma.destination.findMany({
      include: { _count: { select: { places: true } } },
      orderBy: [{ searchCount: 'desc' }, { updatedAt: 'desc' }],
      take: limit,
    });
    return rows.map((r) => this.mapDestination(r));
  }

  async createOrIncrementSearch(data: CreateDestinationData): Promise<Destination> {
    const existing = await this.prisma.destination.findFirst({
      where: {
        OR: [{ normalizedName: data.normalizedName }, { slug: data.slug }],
      },
    });

    if (existing) {
      const updated = await this.prisma.destination.update({
        where: { id: existing.id },
        data: {
          searchCount: { increment: 1 },
        },
        include: { _count: { select: { places: true } } },
      });
      return this.mapDestination(updated);
    }

    const created = await this.prisma.destination.create({
      data: {
        name: data.name,
        slug: data.slug,
        normalizedName: data.normalizedName,
        country: data.country ?? null,
        state: data.state ?? null,
        overview: data.overview ?? null,
        coverImage: data.coverImage ?? null,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        searchCount: 1,
        discoveryStatus: data.discoveryStatus || 'PENDING',
      },
      include: { _count: { select: { places: true } } },
    });

    return this.mapDestination(created);
  }

  async updateDiscoveryStatus(
    id: string,
    status: string,
    lastDiscoveredAt?: Date
  ): Promise<Destination> {
    const updated = await this.prisma.destination.update({
      where: { id },
      data: {
        discoveryStatus: status,
        ...(lastDiscoveredAt ? { lastDiscoveredAt } : {}),
      },
      include: { _count: { select: { places: true } } },
    });
    return this.mapDestination(updated);
  }

  async recordSearchHistory(params: {
    userId?: number | null;
    destinationId?: string | null;
    query: string;
  }): Promise<DestinationSearchHistoryItem> {
    const row = await this.prisma.destinationSearchHistory.create({
      data: {
        userId: params.userId ?? null,
        destinationId: params.destinationId ?? null,
        query: params.query.trim(),
      },
      include: {
        destination: {
          include: { _count: { select: { places: true } } },
        },
      },
    });
    return {
      id: row.id,
      userId: row.userId,
      destinationId: row.destinationId,
      query: row.query,
      createdAt: row.createdAt,
      destination: row.destination ? this.mapDestination(row.destination) : null,
    };
  }

  async findRecentSearches(
    userId?: number | null,
    limit = 10
  ): Promise<DestinationSearchHistoryItem[]> {
    const rows = await this.prisma.destinationSearchHistory.findMany({
      where: userId ? { userId } : undefined,
      include: {
        destination: {
          include: { _count: { select: { places: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit * 2,
    });

    // Deduplicate by query/destination keeping the latest search
    const seen = new Set<string>();
    const deduped: DestinationSearchHistoryItem[] = [];
    for (const r of rows) {
      const key = (r.destinationId || r.query).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push({
        id: r.id,
        userId: r.userId,
        destinationId: r.destinationId,
        query: r.query,
        createdAt: r.createdAt,
        destination: r.destination ? this.mapDestination(r.destination) : null,
      });
      if (deduped.length >= limit) break;
    }

    return deduped;
  }

  async createDiscoveryJob(params: {
    destinationId: string;
    query: string;
    status: string;
    providerSummary?: any;
    errorMessage?: string | null;
  }): Promise<DiscoveryJob> {
    return this.prisma.discoveryJob.create({
      data: {
        destinationId: params.destinationId,
        query: params.query,
        status: params.status,
        providerSummary: params.providerSummary ?? null,
        errorMessage: params.errorMessage ?? null,
      },
    });
  }
}
