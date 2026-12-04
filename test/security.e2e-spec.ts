import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app';
import { prisma } from '../src/infrastructure/database/prisma';
import { config } from '../src/infrastructure/config/env';
import { JwtService } from '../src/infrastructure/security/jwt.service';

describe('Phase 1 Security, Authentication, Ownership & Validation (e2e)', () => {
  const userAToken = JwtService.generateToken({ userId: 10, email: 'usera@dreamout.app' });
  const userBToken = JwtService.generateToken({ userId: 20, email: 'userb@dreamout.app' });
  const expiredToken = jwt.sign(
    { userId: 10, email: 'usera@dreamout.app' },
    config.jwtSecret,
    { expiresIn: '-10s' }
  );

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('JWT Middleware Enforcement (Missing / Invalid / Expired / Valid)', () => {
    it('rejects missing JWT with 401 across protected endpoints', async () => {
      const checks = [
        request(app).get('/api/saved'),
        request(app).post('/api/saved/place/ooty-pykara-falls'),
        request(app).get('/api/notifications'),
        request(app).patch('/api/notifications/1/read'),
        request(app).post('/api/notifications/read-all'),
        request(app).get('/api/journeys/user/me'),
        request(app).post('/api/journeys/start').send({ routeId: 1 }),
        request(app).post('/api/routes').send({ title: 'Ooty Trail', category: 'Mountains' }),
        request(app).patch('/api/routes/1').send({ title: 'Edited' }),
        request(app).delete('/api/routes/1'),
        request(app).post('/api/comments').send({ text: 'Nice!' }),
        request(app).delete('/api/comments/1'),
        request(app).post('/api/connections/follow/2'),
        request(app).post('/api/stories').send({ image: 'https://example.com/a.jpg' }),
        request(app).delete('/api/stories/1'),
        request(app).post('/api/moments').send({ caption: 'Great view' }),
        request(app).delete('/api/moments/1'),
        request(app).patch('/api/users/10').send({ name: 'New' }),
        request(app).delete('/api/users/10'),
      ];

      const responses = await Promise.all(checks);
      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.body.message).toMatch(/Authentication token/i);
      }
    });

    it('rejects invalid JWT signature with 401', async () => {
      const badToken = jwt.sign({ userId: 10 }, 'wrong-signing-secret-123456');
      const res = await request(app)
        .get('/api/saved')
        .set('Authorization', `Bearer ${badToken}`);

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Invalid authentication token');
    });

    it('rejects expired JWT with 401', async () => {
      const res = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Authentication token has expired');
    });

    it('uses JWT userId and ignores spoofed userId in request body or query', async () => {
      const findManySpy = jest.spyOn(prisma.savedItem, 'findMany').mockResolvedValue([]);

      const res = await request(app)
        .get('/api/saved?userId=999')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 10 },
        })
      );
    });
  });

  describe('Ownership Validation (403 Forbidden for cross-user access)', () => {
    it('prevents User A from updating or deleting User B routes (403)', async () => {
      jest.spyOn(prisma.route, 'findUnique').mockResolvedValue({
        id: 50,
        userId: 20,
        title: 'User B Private Route',
        coverImage: null,
        shortDescription: null,
        description: null,
        location: 'Ooty',
        category: 'Nature',
        difficulty: 'Moderate',
        visibility: 'Public',
        distance: null,
        duration: null,
        places: [],
        highlights: [],
        likesCount: 0,
        commentsCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const patchRes = await request(app)
        .patch('/api/routes/50')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ title: 'Hijacked Title' });
      expect(patchRes.status).toBe(403);

      const deleteRes = await request(app)
        .delete('/api/routes/50')
        .set('Authorization', `Bearer ${userAToken}`);
      expect(deleteRes.status).toBe(403);

      const addStopRes = await request(app)
        .post('/api/routes/50/stops')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ placeId: 'place-cuid-1' });
      expect(addStopRes.status).toBe(403);
    });

    it('allows User B (owner) to update their own route (200)', async () => {
      const existing = {
        id: 50,
        userId: 20,
        title: 'User B Route',
        coverImage: null,
        shortDescription: null,
        description: null,
        location: 'Ooty',
        category: 'Nature',
        difficulty: 'Moderate',
        visibility: 'Public',
        distance: null,
        duration: null,
        places: [],
        highlights: [],
        likesCount: 0,
        commentsCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      jest.spyOn(prisma.route, 'findUnique').mockResolvedValue(existing as any);
      jest.spyOn(prisma.route, 'update').mockResolvedValue({ ...existing, title: 'Updated Title' } as any);
      jest.spyOn(prisma.routeStop, 'findMany').mockResolvedValue([]);

      const res = await request(app)
        .patch('/api/routes/50')
        .set('Authorization', `Bearer ${userBToken}`)
        .send({ title: 'Updated Title' });

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Updated Title');
    });

    it('prevents User A from viewing a Private route belonging to User B (403)', async () => {
      jest.spyOn(prisma.route, 'findUnique').mockResolvedValue({
        id: 51,
        userId: 20,
        title: 'Secret Route',
        category: 'Nature',
        visibility: 'Private',
        places: [],
        highlights: [],
      } as any);

      const res = await request(app)
        .get('/api/routes/51')
        .set('Authorization', `Bearer ${userAToken}`);
      expect(res.status).toBe(403);
    });

    it('prevents User A from accessing or mutating User B journeys (403)', async () => {
      jest.spyOn(prisma.journey, 'findUnique').mockResolvedValue({
        id: 90,
        userId: 20,
        routeId: 50,
        status: 'IN_PROGRESS',
        currentSpotIndex: 0,
        exploredSpots: [],
        totalDuration: null,
        startedAt: new Date(),
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const getRes = await request(app)
        .get('/api/journeys/90')
        .set('Authorization', `Bearer ${userAToken}`);
      expect(getRes.status).toBe(403);

      const progressRes = await request(app)
        .patch('/api/journeys/90/progress')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ currentSpotIndex: 1 });
      expect(progressRes.status).toBe(403);
    });

    it('prevents User A from marking User B notification as read (403)', async () => {
      jest.spyOn(prisma.notification, 'findUnique').mockResolvedValue({
        id: 30,
        userId: 20,
        isRead: false,
      } as any);

      const res = await request(app)
        .patch('/api/notifications/30/read')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(403);
    });

    it('prevents User A from deleting User B comment, moment, story, or account (403)', async () => {
      jest.spyOn(prisma.comment, 'findUnique').mockResolvedValue({ id: 40, userId: 20 } as any);
      jest.spyOn(prisma.moment, 'findUnique').mockResolvedValue({ id: 60, userId: 20 } as any);
      jest.spyOn(prisma.story, 'findUnique').mockResolvedValue({ id: 70, userId: 20 } as any);

      const [cRes, mRes, sRes, uRes] = await Promise.all([
        request(app).delete('/api/comments/40').set('Authorization', `Bearer ${userAToken}`),
        request(app).delete('/api/moments/60').set('Authorization', `Bearer ${userAToken}`),
        request(app).delete('/api/stories/70').set('Authorization', `Bearer ${userAToken}`),
        request(app)
          .patch('/api/users/20')
          .set('Authorization', `Bearer ${userAToken}`)
          .send({ name: 'Hijacked' }),
      ]);

      expect(cRes.status).toBe(403);
      expect(mRes.status).toBe(403);
      expect(sRes.status).toBe(403);
      expect(uRes.status).toBe(403);
    });
  });

  describe('Zod Request Validation (400 Bad Request)', () => {
    it('rejects invalid registration password length', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'newuser@dreamout.app', password: '123' });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('at least 6 characters');
    });

    it('rejects invalid route creation payloads', async () => {
      const res = await request(app)
        .post('/api/routes')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ title: '   ', category: 'Mountains' });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Title is required');
    });

    it('rejects invalid coordinates on POST /api/places/resolve', async () => {
      const res = await request(app)
        .post('/api/places/resolve')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ name: 'Ooty Lake', latitude: 999, longitude: 76.68 });

      expect(res.status).toBe(400);
    });

    it('rejects invalid saved route numeric ID parameter', async () => {
      const res = await request(app)
        .post('/api/saved/route/not-a-number')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Invalid');
    });
  });

  describe('Production Environment Startup Safety', () => {
    it('throws in production when JWT secret is missing or insecure', () => {
      jest.isolateModules(() => {
        const prevEnv = { ...process.env };
        process.env.NODE_ENV = 'production';
        process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/dreamout';
        delete process.env.JWT_SECRET;
        delete process.env.JWT_ACCESS_SECRET;

        expect(() => {
          require('../src/infrastructure/config/env');
        }).toThrow(/Missing required JWT_SECRET/i);

        process.env = prevEnv;
      });
    });
  });
});
