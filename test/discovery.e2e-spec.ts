import request from 'supertest';
import app from '../src/app';
import { JwtService } from '../src/infrastructure/security/jwt.service';

describe('Discovery-First Architecture (e2e)', () => {
  const validToken = JwtService.generateToken({ userId: 1, email: 'tester@dreamout.app' });

  describe('Legacy Manual Spot APIs removed', () => {
    it('GET /api/spots should return 404', async () => {
      const response = await request(app).get('/api/spots');
      expect(response.status).toBe(404);
    });

    it('POST /api/spots should return 404', async () => {
      const response = await request(app).post('/api/spots').send({ name: 'Test', category: 'Food' });
      expect(response.status).toBe(404);
    });
  });

  describe('Discovery & Canonical Place validation', () => {
    it('GET /api/discovery/search without q should return 400 validation error', async () => {
      const response = await request(app).get('/api/discovery/search');
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Destination search query is required');
    });

    it('POST /api/discovery/discover with empty query should return 400 validation error', async () => {
      const response = await request(app).post('/api/discovery/discover').send({ query: '   ' });
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Destination search query is required');
    });

    it('POST /api/places/resolve without JWT should return 401', async () => {
      const response = await request(app).post('/api/places/resolve').send({ name: 'Pykara Falls' });
      expect(response.status).toBe(401);
    });

    it('POST /api/places/resolve with valid JWT and missing place name should return 400', async () => {
      const response = await request(app)
        .post('/api/places/resolve')
        .set('Authorization', `Bearer ${validToken}`)
        .send({ category: 'Waterfall' });
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Place name is required');
    });

    it('POST /api/routes/1/stops without JWT should return 401', async () => {
      const response = await request(app).post('/api/routes/1/stops').send({ placeId: 'c1' });
      expect(response.status).toBe(401);
    });

    it('POST /api/routes/1/stops with valid JWT and missing placeId should return 400', async () => {
      const response = await request(app)
        .post('/api/routes/1/stops')
        .set('Authorization', `Bearer ${validToken}`)
        .send({});
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Canonical placeId is required');
    });
  });
});
