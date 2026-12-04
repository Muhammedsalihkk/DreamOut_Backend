import { z } from 'zod';

const nonEmptyTrimmed = (message: string) =>
  z.string({ error: message }).trim().min(1, message);

// ============================
// Auth & User Schemas
// ============================

export const loginSchema = z.object({
  email: nonEmptyTrimmed('Email is required').email('Invalid email format'),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});

export const registerUserSchema = z.object({
  email: nonEmptyTrimmed('Email is required and must be a valid string').email(
    'Invalid email format'
  ),
  name: z.string({ error: 'Name must be a string' }).trim().min(1, 'Name cannot be empty').max(120).optional().nullable(),
  password: z
    .string({ error: 'Password must be a string' })
    .min(6, 'Password must be at least 6 characters')
    .optional()
    .nullable(),
  avatar: z.string({ error: 'Avatar must be a string URL' }).max(2048).optional().nullable(),
});

export const updateUserSchema = z.object({
  email: nonEmptyTrimmed('Email must be a valid string')
    .email('Invalid email format')
    .optional(),
  name: z.string({ error: 'Name must be a string' }).trim().min(1, 'Name cannot be empty').max(120).optional().nullable(),
  password: z
    .string({ error: 'Password must be a string' })
    .min(6, 'Password must be at least 6 characters')
    .optional()
    .nullable(),
  avatar: z.string({ error: 'Avatar must be a string URL' }).max(2048).optional().nullable(),
});

export const forgotPasswordSchema = z.object({
  email: nonEmptyTrimmed('Email is required').email('Invalid email format'),
});

// ============================
// Discovery & Destination Schemas
// ============================

export const discoverySearchQuerySchema = z.object({
  q: z
    .string({ error: 'Destination search query is required' })
    .trim()
    .min(1, 'Destination search query is required')
    .max(200, 'Destination search query is too long'),
});

export const discoveryDiscoverBodySchema = z
  .object({
    query: z.string().trim().max(200).optional(),
    q: z.string().trim().max(200).optional(),
  })
  .refine((data) => Boolean((data.query && data.query.length > 0) || (data.q && data.q.length > 0)), {
    message: 'Destination search query is required',
  });

export const destinationSuggestQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
});

// ============================
// Place Schemas
// ============================

export const resolvePlaceBodySchema = z.object({
  name: nonEmptyTrimmed('Place name is required').max(200, 'Place name is too long'),
  category: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(5000).nullable().optional(),
  shortSummary: z.string().max(1000).nullable().optional(),
  location: z.string().max(250).nullable().optional(),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  primaryImage: z.string().max(2048).nullable().optional(),
  images: z.array(z.string().max(2048)).max(20).optional(),
  destinationName: z.string().trim().max(150).nullable().optional(),
  externalRef: z
    .object({
      provider: nonEmptyTrimmed('External provider is required').max(60),
      externalId: nonEmptyTrimmed('External ID is required').max(255),
      rawPayload: z.any().optional(),
    })
    .optional(),
});

// ============================
// Route & RouteStop Schemas
// ============================

export const numericIdParamSchema = z.object({
  id: z.coerce.number({ error: 'Invalid numeric ID' }).int().positive('Invalid numeric ID'),
});

export const createRouteSchema = z.object({
  title: nonEmptyTrimmed('Title is required and must be a non-empty string').max(
    150,
    'Title must not exceed 150 characters'
  ),
  category: nonEmptyTrimmed('Category is required and must be a non-empty string').max(50),
  coverImage: z.string().max(2048).nullable().optional(),
  shortDescription: z.string().max(1000).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  location: z.string().max(150).nullable().optional(),
  difficulty: z.string().max(50).optional(),
  visibility: z.string().max(50).optional(),
  distance: z.string().max(50).nullable().optional(),
  duration: z.string().max(50).nullable().optional(),
  places: z.array(z.any()).optional(),
  highlights: z.array(z.any()).optional(),
});

export const updateRouteSchema = z.object({
  title: z
    .string({ error: 'Title must be a non-empty string' })
    .trim()
    .min(1, 'Title must be a non-empty string')
    .max(150, 'Title must not exceed 150 characters')
    .optional(),
  category: z.string().trim().min(1).max(50).optional(),
  coverImage: z.string().max(2048).nullable().optional(),
  shortDescription: z.string().max(1000).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  location: z.string().max(150).nullable().optional(),
  difficulty: z.string().max(50).optional(),
  visibility: z.string().max(50).optional(),
  distance: z.string().max(50).nullable().optional(),
  duration: z.string().max(50).nullable().optional(),
  places: z.array(z.any()).optional(),
  highlights: z.array(z.any()).optional(),
});

export const addRouteStopBodySchema = z.object({
  placeId: nonEmptyTrimmed('Canonical placeId is required').max(150),
});

export const removeRouteStopParamsSchema = z.object({
  id: z.coerce.number({ error: 'Invalid route ID' }).int().positive('Invalid route ID'),
  placeId: nonEmptyTrimmed('placeId is required').max(150),
});

// ============================
// Saved-Item Schemas
// ============================

export const savedNumericParamSchema = z.object({
  id: z.coerce.number({ error: 'Invalid ID' }).int().positive('Invalid ID'),
});

export const savedSlugOrIdParamSchema = z.object({
  id: nonEmptyTrimmed('Invalid identifier').max(180),
});

// ============================
// Journeys, Comments & Media Schemas
// ============================

export const startJourneyBodySchema = z.object({
  routeId: z.coerce.number({ error: 'Valid routeId is required' }).int().positive('Valid routeId is required'),
});

export const createCommentBodySchema = z.object({
  text: nonEmptyTrimmed('Comment text is required').max(2000),
  routeId: z.coerce.number().int().positive().optional(),
  spotId: z.coerce.number().int().positive().optional(),
  placeId: z.string().trim().min(1).max(150).optional(),
  parentId: z.coerce.number().int().positive().optional(),
});
